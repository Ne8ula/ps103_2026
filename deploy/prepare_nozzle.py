"""Prepare the reviewed guide from the supplied local recording."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path
from tempfile import NamedTemporaryFile

import cv2
from tutorialgen.project import Manifest, VideoInput, now_iso
from tutorialgen.render.schematics import GRID, render_schematic
from tutorialgen.schemas.media import VideoMeta
from tutorialgen.schemas.steps import Step, StepList, SubStep
from tutorialgen.schemas.tutorial import Tutorial, TutorialStep

HERE = Path(__file__).resolve().parent
LOCAL = HERE.parent / "pipeline/.local-demo"
PROJECT = "nozzle-cleaning"
SOURCE_HASH = "3fb4a439c5642f99db67c9a7b261946b58eacde8f976174c752413e70103c67a"
GUIDE_MEDIA = f"ingest/{SOURCE_HASH}-clean-v1.mp4"


def prepare_video(source, target):
    # The white titles occupy the top band. Preserve frame timestamps and the
    # bottom edge of the work area while maintaining the guide's 16:9 viewport.
    if target.is_file():
        return
    with NamedTemporaryFile(dir=target.parent, suffix=".mp4", delete=False) as handle:
        staged = Path(handle.name)
    try:
        subprocess.run([
            "ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(source),
            "-map", "0:v:0", "-an", "-sn", "-dn", "-map_metadata", "-1", "-map_chapters", "-1",
            "-vf", "crop=1632:918:144:162,setsar=1", "-c:v", "libx264", "-preset", "fast",
            "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(staged),
        ], check=True)
        staged.replace(target)
    finally:
        staged.unlink(missing_ok=True)

# Each drawing has a comparison excerpt and timed actions from the same chapter.
STUDIES = {
    "s01": (5.9, 9.1, "screen_on", "Watch the touchscreen light up.",
            [(3,"Switch on the printer"), (6.8,"Check the touchscreen")]),
    "s02": (21, 26, "home_bed", "Follow the bed as it approaches the toolhead.",
            [(10,"Select Home"), (14,"Watch the axes move into position")]),
    "s03": (33, 36.7, "lift_cover", "Watch the glass lift clear of the frame.",
            [(30,"Take hold of the glass cover"), (34,"Lift it clear of the frame")]),
    "s04": (43.4, 46.9, "cover_out", "Watch the front cover come away from the toolhead.",
            [(37,"Lower the bed using the Z control"), (43,"Remove the front cover")]),
    "s05": (49.2, 53.3, "target_260", "Follow the nozzle target on the touchscreen.",
            [(48,"Open the nozzle temperature control"), (50,"Set the target to 260 °C")]),
    "s06": (66.4, 71.3, "tube_out", "Watch where the feed tube separates from the toolhead.",
            [(66,"Disconnect the feed tube"), (72,"Retract and withdraw the old filament")]),
    "s07": (97.1, 101.5, "filament_feed", "Follow the extruded strand below the nozzle.",
            [(78,"Insert clean filament"), (84,"Extrude filament"), (97,"Look for the strand below the nozzle")]),
    "s08": (104, 108, "target_190", "Watch the nozzle target change to 190 °C.",
            [(104,"Set the target to 190 °C"), (108,"Watch the nozzle temperature fall")]),
    "s09": (129, 133.4, "filament_pull", "Watch the filament leave the feed opening.",
            [(123,"Pull the filament free"), (132,"Inspect the withdrawn tip")]),
    "s10": (137, 141.8, "target_220", "Watch the second heating target being entered.",
            [(134,"Return to the nozzle temperature control"), (137,"Set the target to 220 °C")]),
    "s11": (167, 170, "filament_feed", "Follow the new strand below the nozzle.",
            [(149,"Feed filament into the toolhead"), (163,"Check for a second extruded strand")]),
    "s12": (193.5, 197.5, "filament_pull", "Watch the second length of filament come free.",
            [(174,"Set the target to 190 °C"), (188,"Withdraw the filament again")]),
    "s13": (199, 201.3, "heat_off", "Watch the nozzle heating target being cleared.",
            [(199,"Turn off nozzle heating"), (201,"Let the nozzle cool")]),
    "s14": (207.4, 210.6, "cover_in", "Watch the front cover seat on the toolhead.",
            [(204,"Reconnect the feed tube"), (207.4,"Refit the toolhead cover"), (211,"Replace the glass top")]),
}


def render_studies(root, steps, meta):
    visuals = root / "render/visuals"
    visuals.mkdir(parents=True, exist_ok=True)
    tasks = []
    for i, step in enumerate(steps, 1):
        start, end, kind, focus, _ = STUDIES[step.id]
        if not step.start <= start < end <= step.end:
            raise ValueError(f"Study falls outside chapter {step.id}")
        with NamedTemporaryFile(dir=visuals, suffix=".jpg", delete=False) as handle:
            staged = Path(handle.name)
        try:
            if not render_schematic(kind, staged):
                raise ValueError(f"Missing illustration for {step.title}")
            name = f"diagram-{i}-{hashlib.sha256(staged.read_bytes()).hexdigest()[:16]}.jpg"
            staged.replace(visuals / name)
        finally:
            staged.unlink(missing_ok=True)
        motion = {"file": name, "schematic": name, "start": start, "end": end, "ratio": 16/9, "grid": GRID}
        tasks.append({"title": step.title, "members": [step.id], "action": step.id, "focus": focus, "motion": motion})
    guide = {"tasks": tasks, "tips": []}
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
    target = root / GUIDE_MEDIA
    prepare_video(source, target)
    capture = cv2.VideoCapture(str(target))
    try:
        frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
        fps = capture.get(cv2.CAP_PROP_FPS)
        width, height = (int(capture.get(prop)) for prop in (cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT))
        if frame_count != 6464 or abs(fps - 30000/1001) > .001 or (width, height) != (1632, 918):
            raise ValueError("Prepared recording does not match the chapter timeline or framing.")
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
            cues = STUDIES[sid][4]
            bounds = [t for t, _ in cues] + [end]
            if bounds[0] != start or any(a >= b for a,b in zip(bounds,bounds[1:])):
                raise ValueError(f"Invalid action times for {sid}")
            phases = [SubStep(start=t, end=to, caption=label) for (t,label),to in zip(cues,bounds[1:])]
            steps.append(Step(substeps=phases, id=sid, index=i, start=start, end=end, title=title, instruction=instruction,
                              expected_result=outcome, confidence=1, keyframe_paths=[frame]))
    finally:
        capture.release()
    name = "Clean a Bambu X1 Carbon nozzle"
    meta = VideoMeta(source="https://www.youtube.com/watch?v=4Z7fkiYbQqc", source_kind="file", title=name,
                     duration=frame_count/fps, fps=fps, width=width, height=height, frame_count=frame_count,
                     has_audio=False, video_path=GUIDE_MEDIA)
    manifest = Manifest(id=PROJECT, name=name, created_at=now_iso(), video=VideoInput(kind="file", source=GUIDE_MEDIA))
    render_studies(root, steps, meta)
    for path, artifact in [("ingest/meta.json", meta), ("refine/steps.json", StepList(revision=0, steps=steps)),
                           ("project.json", manifest)]:
        (root / path).write_text(artifact.model_dump_json(indent=2), encoding="utf-8")
    print(f"Prepared {len(steps)} chapters in {root}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    prepare(parser.parse_args().source)
