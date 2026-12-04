"""Prepare the reviewed guide from the supplied local recording."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory

import cv2
from tutorialgen.project import Manifest, VideoInput, now_iso
from tutorialgen.render.learner import Plan, Task, build_guide
from tutorialgen.schemas.media import VideoMeta
from tutorialgen.schemas.steps import Step, StepList
from tutorialgen.schemas.tutorial import Tutorial, TutorialStep

HERE = Path(__file__).resolve().parent
LOCAL = HERE.parent / "pipeline/.local-demo"
PROJECT = "nozzle-cleaning"
SOURCE_HASH = "3fb4a439c5642f99db67c9a7b261946b58eacde8f976174c752413e70103c67a"

# Continuous excerpts from the reviewed recording. Coordinates center the study on
# the control or moving part, including touchscreen shots where the camera pans.
STUDIES = {
    "s01": (5.9, 9.1, (.39, .57), "observed", "Watch the touchscreen light up."),
    "s02": (21, 26, (.53, .65), "observed", "Follow the bed as it approaches the toolhead."),
    "s03": (33, 36.7, (.52, .45), "lift_cover", "Watch the glass lift clear of the frame."),
    "s04": (43.4, 46.9, (.49, .51), "observed", "Watch the front cover come away from the toolhead."),
    "s05": (49.2, 53.3, (.57, .53), "observed", "Follow the nozzle target on the touchscreen."),
    "s06": (66.4, 71.3, (.50, .36), "observed", "Watch where the feed tube separates from the toolhead."),
    "s07": (97.1, 101.5, (.52, .56), "filament_feed", "Follow the extruded strand below the nozzle."),
    "s08": (104, 108, (.32, .66), "observed", "Watch the nozzle target change to 190 °C."),
    "s09": (129, 133.4, (.78, .29), "filament_pull", "Watch the filament leave the feed opening."),
    "s10": (137, 141.8, (.30, .66), "observed", "Watch the second heating target being entered."),
    "s11": (167, 170, (.55, .65), "filament_feed", "Follow the new strand below the nozzle."),
    "s12": (193.5, 197.5, (.78, .27), "filament_pull", "Watch the second length of filament come free."),
    "s13": (199, 201.3, (.44, .56), "observed", "Watch the nozzle heating target being cleared."),
    "s14": (207.4, 210.6, (.51, .48), "observed", "Watch the front cover seat on the toolhead."),
}


def render_studies(root, media, steps, meta):
    visuals = root / "render/visuals"
    visuals.mkdir(parents=True, exist_ok=True)
    actions, tasks, centers = [], [], {}
    for step in steps:
        start, end, center, movement, focus = STUDIES[step.id]
        if not step.start <= start < end <= step.end:
            raise ValueError(f"Study falls outside chapter {step.id}")
        actions.append(step.model_copy(update={"start": start, "end": end}))
        tasks.append(Task(first=step.id, title=step.title, action_step=step.id, phase=0,
                          focus=focus, movement=movement))
        centers[step.id] = center
    with TemporaryDirectory(dir=visuals.parent) as tmp:
        guide = build_guide(actions, [], root / media, Path(tmp), plan=Plan(tasks=tasks, tips=[]), focus_points=centers)
        for task in guide["tasks"]:
            motion = task["motion"]
            if not motion or not motion.get("schematic"):
                raise ValueError(f"Missing study for {task['title']}")
            for key in ("file", "schematic"):
                src = Path(tmp) / motion[key]
                name = f"{src.stem}-{hashlib.sha256(src.read_bytes()).hexdigest()[:16]}.jpg"
                # Publish from the served directory so the file inherits its read
                # permissions. The renderer's private temporary directory doesn't.
                with NamedTemporaryFile(dir=visuals, delete=False) as handle:
                    staged = Path(handle.name)
                try:
                    shutil.copyfile(src, staged)
                    staged.replace(visuals / name)
                finally:
                    staged.unlink(missing_ok=True)
                motion[key] = name
    tutorial = Tutorial(project_id=PROJECT, title=meta.title, source=meta.source, revision=0, generated_at=now_iso(),
                        llm="reviewed", steps=[TutorialStep(step=s) for s in steps], learner_guide=guide)
    (root / "render/tutorial.json").write_text(tutorial.model_dump_json(indent=2), encoding="utf-8")


def prepare(source):
    with source.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != SOURCE_HASH:
            raise ValueError("This chapter guide requires the reviewed 4Z7fkiYbQqc recording.")
    root = LOCAL / "projects" / PROJECT
    for directory in ("ingest", "refine", "draft/keyframes"):
        (root / directory).mkdir(parents=True, exist_ok=True)
    media = "ingest/" + SOURCE_HASH + ".mp4"
    target = root / media
    if not target.exists() or target.stat().st_size != source.stat().st_size:
        with NamedTemporaryFile(dir=target.parent, delete=False) as handle:
            temp = Path(handle.name)
        try:
            shutil.copyfile(source, temp)
            temp.replace(target)
        finally:
            temp.unlink(missing_ok=True)
    capture = cv2.VideoCapture(str(source))
    try:
        steps = []
        for i, (start, end, title, instruction, outcome) in enumerate(json.loads((HERE / "nozzle-guide.json").read_text("utf-8")), 1):
            sid = f"s{i:02}"
            capture.set(cv2.CAP_PROP_POS_MSEC, (start + end) * 500)
            ok, image = capture.read()
            if not ok:
                raise ValueError(f"Cannot decode chapter {i}")
            encoded, jpeg = cv2.imencode(".jpg", cv2.resize(image, (480, 270)))
            if not encoded:
                raise ValueError(f"Cannot encode chapter {i}")
            data = jpeg.tobytes()
            frame = f"draft/keyframes/{sid}-{hashlib.sha256(data).hexdigest()[:16]}.jpg"
            (root / frame).write_bytes(data)
            steps.append(Step(id=sid, index=i, start=start, end=end, title=title, instruction=instruction,
                              expected_result=outcome, confidence=1, keyframe_paths=[frame]))
    finally:
        capture.release()
    name = "Clean a Bambu X1 Carbon nozzle"
    meta = VideoMeta(source="https://www.youtube.com/watch?v=4Z7fkiYbQqc", source_kind="file", title=name,
                     duration=215.759819, fps=30000/1001, width=1920, height=1080, frame_count=6464,
                     has_audio=True, video_path=media)
    manifest = Manifest(id=PROJECT, name=name, created_at=now_iso(), video=VideoInput(kind="file", source=media))
    render_studies(root, media, steps, meta)
    for path, artifact in [("ingest/meta.json", meta), ("refine/steps.json", StepList(revision=0, steps=steps)),
                           ("project.json", manifest)]:
        (root / path).write_text(artifact.model_dump_json(indent=2), encoding="utf-8")
    print(f"Prepared {len(steps)} chapters in {root}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    prepare(parser.parse_args().source)
