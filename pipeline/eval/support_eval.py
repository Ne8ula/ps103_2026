"""Score the entailment check (tutorialgen/rag/support.py) on labelled notes.

    python eval/support_eval.py --llm ollama:qwen2.5:14b-instruct [--llm ...]   # -> results/rag/SUPPORT.md

Notes: the labelled notes of the recorded runs (eval/rag/*.compliance.yaml, ``notes:``) and the
labelled notes of the local re-runs (eval/rag/support.yaml). A note labelled correct should be kept
(as is or revised), one labelled unsupported dropped, one partially_supported revised or dropped.
not_applicable and wrong_step notes are about scope, not support: they are listed, not scored.
Answers are cached in eval/.cache/llm_cache_support; per-model results in results/rag/runs/support.*.json.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from rag_eval import CACHE, DATASETS, PIPELINE, RESULTS, load_yaml  # noqa: E402

from tutorialgen.config import Config  # noqa: E402
from tutorialgen.llm import CachedLLM, make_provider  # noqa: E402
from tutorialgen.rag.support import check_support  # noqa: E402
from tutorialgen.schemas.compliance import ComplianceNote, DocChunk  # noqa: E402
from tutorialgen.schemas.steps import StepList  # noqa: E402
from tutorialgen.stages.compliance import step_text  # noqa: E402

GOOD = {"correct": {"kept", "revised"}, "partially_supported": {"revised", "dropped"}, "unsupported": {"dropped"}}


def _chunks(project: Path) -> dict[str, DocChunk]:
    """The project's index, or (when it is not committed: the Bambu page) the newest re-run copy's."""
    paths = [project / "compliance" / "index" / "chunks.json",
             *sorted((CACHE / "llm-runs").glob(f"{project.name}.*/compliance/index/chunks.json"),
                     key=lambda p: p.stat().st_mtime, reverse=True)]
    for p in paths:
        if p.exists():
            return {c["id"]: DocChunk.model_validate(c) for c in json.loads(p.read_text())["chunks"]}
    return {}


def items() -> list[dict]:
    """(set, project, note, gold verdict, reason) for every labelled note."""
    out = []
    projects = {}
    for p in sorted(DATASETS.glob("*.compliance.yaml")):
        lab = load_yaml(p)
        project = PIPELINE / lab["project"]
        projects[project.name] = (lab["name"], project)
        report = json.loads((project / "compliance" / "compliance.json").read_text())
        notes = {n["id"]: n for n in [n for s in report["steps"] for n in s["notes"]] + report["global_notes"]}
        for nid, v in (lab.get("notes") or {}).items():
            out.append({"set": lab["name"], "run": "recorded", "project": project, "note": notes[nid],
                        "gold": v["verdict"], "reason": v.get("reason", "")})
    for it in load_yaml(DATASETS / "support.yaml")["items"]:
        name, tag = it["run"].rsplit(".", 1)
        label, project = projects[name]
        out.append({"set": label, "run": tag, "project": project, "note": it["note"], "gold": it["verdict"],
                    "reason": it.get("reason", "")})
    return out


def run_model(llm_spec: str) -> dict:
    provider, model = llm_spec.split(":", 1)
    config = Config.load(None, {"llm": {"provider": provider, "model": model, "fallback_models": [], "timeout_s": 600 if provider == "ollama" else 180}})
    llm = CachedLLM(make_provider(config), CACHE / "llm_cache_support")
    rows, ctx = [], {}
    for it in items():
        project = it["project"]
        if project not in ctx:
            steps = StepList.model_validate_json((project / "refine" / "steps.json").read_text()).steps
            texts = {st.id: f"{st.id}. {step_text(st)}" for st in steps}
            ctx[project] = (_chunks(project), texts, "\n".join(texts.values()))
        chunks, texts, whole = ctx[project]
        note = ComplianceNote.model_validate(it["note"])
        t0 = time.perf_counter()
        res = check_support(llm, [note], chunks, texts, whole)
        secs = time.perf_counter() - t0
        kept = res.notes[0] if res.notes else None
        action = "dropped" if kept is None else ("revised" if kept.text != note.text else "kept")
        rows.append({"set": it["set"], "run": it["run"], "id": note.id, "gold": it["gold"], "reason": it["reason"],
                     "text": note.text, "verdict": res.verdicts.get(note.id), "action": action,
                     "revised": kept.text if action == "revised" else None, "change": "; ".join(res.changes),
                     "seconds": round(secs, 1), "call": res.calls.get(note.id)})
        print(f"{it['set']:>14} {it['run']:>14} {note.id:>11} gold={it['gold']:<20} -> {res.verdicts.get(note.id):<11} {action:<8} {secs:5.1f}s",
              flush=True)
    return {"llm": llm_spec, "rows": rows}


def summary(res: dict) -> list:
    rows = res["rows"]
    scored = [r for r in rows if r["gold"] in GOOD]
    good = [r for r in scored if r["action"] in GOOD[r["gold"]]]

    def count(gold: str, action: str) -> int:
        return sum(r["gold"] == gold and r["action"] == action for r in rows)

    new = [r for r in rows if r["seconds"] > 0.5]
    return [res["llm"], f"{len(good)}/{len(scored)}",
            *(f"{count(g, 'kept')} / {count(g, 'revised')} / {count(g, 'dropped')}"
              for g in ("correct", "partially_supported", "unsupported", "not_applicable", "wrong_step")),
            f"{sum(r['seconds'] for r in new) / len(new):.0f}" if new else "cached"]


def write(results: list[dict]) -> None:
    head = ["LLM", "Right action", "correct: kept / revised / dropped", "partially supported", "unsupported",
            "not applicable (not scored)", "wrong step (not scored)", "s/note"]
    lines = ["# Entailment check (compliance_support)", "",
             "Written by `python eval/support_eval.py`. Each labelled note goes through "
             "`tutorialgen/rag/support.py` alone. The right action: a correct note is kept (as is or revised), "
             "an unsupported one dropped, a partially supported one revised or dropped. Notes: the recorded "
             "Gemini runs' labelled notes (eval/rag/*.compliance.yaml) and the 14B re-runs' (eval/rag/support.yaml).", "",
             "Result with qwen2.5 14B (3 Dec 2026): not usable. It keeps every correct note, but drops none of the 5 "
             "unsupported ones (3 are only reworded, 2 pass) and passes 2 of the 3 partly supported ones, among them "
             "\"at least 15 seconds\" citing a 10-15 second scrub. Several revisions add a new false claim about the video "
             "(\"the video does not mention drying\" on a step that says to dry). `support_check` is off by default; try "
             "it with a stronger model as the checker, and check numbers in code (an obligation table).", "",
             "With gemini-3-flash-preview as the checker (3 Dec 2026): 23/27 right actions (14B: 20/27). It keeps every "
             "correct note and handles all 3 partly supported ones, \"at least 15 seconds\" among them; of the 5 unsupported "
             "notes it drops 1 and rewrites 4, some of them into a correct note (\"power off first\" without the made-up "
             "reason). Not yet tried inside the full stage (`support_check` is still off).", "",
             "| " + " | ".join(head) + " |", "|" + " --- |" * len(head),
             *("| " + " | ".join(summary(r)) + " |" for r in results), ""]
    for r in results:
        lines += [f"## {r['llm']}", "", "| Set | Run | Note | Gold | Check | Action | Note text / revision |", "|" + " --- |" * 7]
        for x in r["rows"]:
            text = x["text"].replace("|", "/")
            if x["revised"]:
                text += f" **→** {x['revised'].replace('|', '/')}"
            mark = "" if x["gold"] not in GOOD else (" ✓" if x["action"] in GOOD[x["gold"]] else " ✗")
            lines.append(f"| {x['set']} | {x['run']} | {x['id']} | {x['gold']} | {x['verdict']} | {x['action']}{mark} | {text} |")
        lines.append("")
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "SUPPORT.md").write_text("\n".join(lines) + "\n")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--llm", action="append", help="provider:model (repeatable)")
    args = ap.parse_args(argv)
    runs = RESULTS / "runs"
    runs.mkdir(parents=True, exist_ok=True)
    for spec in args.llm or ["ollama:qwen2.5:14b-instruct"]:
        res = run_model(spec)
        (runs / f"support.{spec.replace(':', '_').replace('/', '_')}.json").write_text(json.dumps(res, indent=1))
    write([json.loads(p.read_text()) for p in sorted(runs.glob("support.*.json"))])
    print((RESULTS / "SUPPORT.md").read_text())
    return 0


if __name__ == "__main__":
    sys.exit(main())
