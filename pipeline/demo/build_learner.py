"""Build a learner page for any finished project: the tutorial video with subtitles and a step sidebar.

    python demo/build_learner.py <project id or folder> <out_dir> [--title "PCB Soldering"]

Reuses the demo builder's pieces (compression under artifact limits, step-card detection, subtitle
re-timing through the edit list). Writes <out_dir>/learner.html and <out_dir>/media/tutorial.mp4.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from build_demo import PIPELINE, card_runs, encode_under, kept_segments, tutorial_cues

from tutorialgen.edit import subtitle_lines
from tutorialgen.project import Project
from tutorialgen.schemas import ComplianceReport, StepList, Transcript, VideoMeta
from tutorialgen.stages.render import RenderConfig


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("project", help="project id under projects/, or a project folder")
    ap.add_argument("out_dir")
    ap.add_argument("--title", default=None)
    args = ap.parse_args()

    folder = Path(args.project)
    p = Project.load(folder if (folder / "project.json").exists() else PIPELINE / "projects" / args.project)
    out = Path(args.out_dir)
    meta = p.read("ingest/meta.json", VideoMeta)
    steps = [s.model_dump(mode="json") for s in p.read("refine/steps.json", StepList).steps]
    tr = p.read("transcript/transcript.json", Transcript)
    edl = json.loads(p.path("edit/edl.json").read_text()) if p.exists("edit/edl.json") else None
    edits = {e["step_id"]: e for e in edl["steps"]} if edl and edl["enabled"] else {}
    notes = {}
    if p.exists("compliance/compliance.json"):
        for sc in p.read("compliance/compliance.json", ComplianceReport).steps:
            notes[sc.step_id] = [{"kind": n.kind, "severity": n.severity, "text": n.text,
                                  "source": Path(n.citations[0].doc_name).stem.replace("-", " ") if n.citations else None}
                                 for n in sc.notes]

    tutorial = p.path("render/tutorial.mp4")
    encode_under(tutorial, out / "media" / "tutorial.mp4")
    runs, tut_dur = card_runs(tutorial)
    if len(runs) == len(steps) + 1:  # the intro card runs straight into step 1's card
        intro = p.config().raw("render").get("intro_seconds", RenderConfig().intro_seconds)
        runs = [(runs[0][0], runs[0][0] + intro), (runs[0][0] + intro, runs[0][1]), *runs[1:]]
    if len(runs) != len(steps) + 2:
        raise SystemExit(f"found {len(runs)} card runs for {len(steps)} steps; cannot place steps in the video")
    offsets = [{"card": round(runs[i + 1][0], 2), "clip": round(runs[i + 1][1], 2), "end": round(runs[i + 2][0], 2)}
               for i in range(len(steps))]

    lines = [{"start": l.start, "end": l.end, "text": l.text} for l in subtitle_lines(tr)]
    kept = [kept_segments(s, edits.get(s["id"])) for s in steps]
    title = args.title or meta.title or p.manifest.name
    cues = tutorial_cues(lines, steps, offsets, title, tut_dur, kept)
    data = {
        "title": title, "source_duration": meta.duration, "tutorial_duration": round(tut_dur, 1),
        "steps": steps, "offsets": offsets, "kept": kept, "notes": [notes.get(s["id"], []) for s in steps],
        "lines": lines, "subs": [[round(a, 2), round(b, 2), t] for a, b, t in cues],
        "cut": [[[u["start"], u["end"]] for u in edits[s["id"]]["units"] if u["action"] == "cut"] if s["id"] in edits else [] for s in steps],
    }
    html = Path(__file__).with_name("learner_template.html").read_text()
    html = html.replace("__TITLE__", title).replace("__DATA__", json.dumps(data).replace("</", "<\\/"))
    (out / "learner.html").write_text(html)
    print(f"wrote {out / 'learner.html'} ({len(html) // 1024} KB), {len(steps)} steps, "
          f"tutorial {tut_dur / 60:.1f} min from {meta.duration / 60:.1f} min, "
          f"video {(out / 'media' / 'tutorial.mp4').stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
