"""Prepare the reviewed guide from the supplied local recording."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path
from tempfile import NamedTemporaryFile

import cv2
from tutorialgen.project import Manifest, VideoInput, now_iso
from tutorialgen.schemas.media import VideoMeta
from tutorialgen.schemas.steps import Step, StepList

HERE = Path(__file__).resolve().parent
LOCAL = HERE.parent / "pipeline/.local-demo"
PROJECT = "nozzle-cleaning"
SOURCE_HASH = "3fb4a439c5642f99db67c9a7b261946b58eacde8f976174c752413e70103c67a"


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
    for path, artifact in [("ingest/meta.json", meta), ("refine/steps.json", StepList(revision=0, steps=steps)),
                           ("project.json", manifest)]:
        (root / path).write_text(artifact.model_dump_json(indent=2), encoding="utf-8")
    print(f"Prepared {len(steps)} chapters in {root}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    prepare(parser.parse_args().source)
