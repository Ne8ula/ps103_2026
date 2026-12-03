"""Score the compliance re-runs in eval/.cache/llm-runs/ (eval/rerun_compliance.py) on the gold labels.

    python eval/score_llm_runs.py            # -> eval/results/rag/LLM_RUNS.md

A run is ``<project name>.<tag>``; the labels are the compliance dataset whose ``project`` (or a
``held_out_runs`` entry) ends with that project name. Per-note verdicts are cleared: note ids of a
new run do not name the labelled notes, so only the gold checks apply (false conflicts, false
critical, notes on steps the documents do not cover for this case, values from another case, the
notes an expert expects). ``applies`` agreement compares the stage's per-step coverage call
(scope check) with the gold one.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rag_eval import CACHE, DATASETS, PIPELINE, RESULTS, load_yaml, score_compliance  # noqa: E402


def labels_for(project: str) -> dict | None:
    for p in sorted(DATASETS.glob("*.compliance.yaml")):
        lab = load_yaml(p)
        if any(Path(x).name == project for x in [lab["project"], *(lab.get("held_out_runs") or [])]):
            return {**lab, "notes": {}}
    return None


def _covered(applies: str) -> bool:
    return applies in ("full", "partial")


def score_run(run: Path, tag: str | None = None) -> dict | None:
    project, own_tag = run.name.rsplit(".", 1) if tag is None else (run.name, tag)
    tag = tag or own_tag
    labels = labels_for(project)
    report_path = run / "compliance" / "compliance.json"
    if labels is None or not report_path.exists():
        return None
    report = json.loads(report_path.read_text())
    s = score_compliance(labels, report)
    gold_steps = labels["gold"].get("steps", {})
    calls = [(st.get("applies"), gold_steps[st["step_id"]]["applies"]) for st in report.get("steps", [])
             if st.get("applies") and gold_steps.get(st["step_id"], {}).get("applies")]
    scope = report.get("scope") or {}
    return {"set": labels["name"], "run": tag, **s,
            "relation": scope.get("relation"), "binding": scope.get("binding"),
            "gold_binding": labels.get("document", {}).get("binds_video"),
            "applies_agree": f"{sum(a == g for a, g in calls)}/{len(calls)}" if calls else None,
            "covered_agree": f"{sum(_covered(a) == _covered(g) for a, g in calls)}/{len(calls)}" if calls else None,
            "applies_wrong": [f"{st['step_id']}:{st.get('applies')}≠{gold_steps[st['step_id']]['applies']}"
                              for st in report.get("steps", []) if st.get("applies")
                              and gold_steps.get(st["step_id"], {}).get("applies") not in (None, st.get("applies"))],
            "reviewed": len(report.get("reviewed") or [])}


def table(rows: list[dict]) -> list[str]:
    head = ["Set", "Run", "Notes", "Conflicts (false)", "Critical (false)", "On other-case steps", "On silent steps",
            "Inapplicable values", "Expected notes", "Desired notes", "Procedure steps", "Scope: relation / binding (gold)",
            "Coverage calls agree (covered or not)", "Review changes"]
    out = ["| " + " | ".join(head) + " |", "|" + " --- |" * len(head)]
    for r in rows:
        out.append("| " + " | ".join(str(x) for x in [
            r["set"], r["run"], r["notes"], f"{r['conflicts']} ({r['false_conflicts']})", f"{r['critical']} ({r['critical_false']})",
            r["notes_on_other_case_steps"], r["notes_on_silent_steps"], len(r["inapplicable_value_hits"]),
            r["expected_notes_found"], r["desired_notes_found"],
            "not run" if r["procedure_steps_extracted"] is None else r["procedure_steps_extracted"],
            "-" if r["relation"] is None else f"{r['relation']} / {r['binding']} ({r['gold_binding']})",
            f"{r['applies_agree']} ({r['covered_agree']})" if r["applies_agree"] else "-", r["reviewed"]]) + " |")
    return out


def _finished(run: Path) -> bool:
    """The copy starts with the recorded report (copied with its old time); a finished re-run rewrote it."""
    report, cache = run / "compliance" / "compliance.json", run / "llm_cache"
    return report.exists() and cache.exists() and report.stat().st_mtime > cache.stat().st_birthtime


def main() -> int:
    runs = sorted(p for p in (CACHE / "llm-runs").iterdir() if p.is_dir() and not p.name.rsplit(".", 1)[1].startswith("dry") and _finished(p))
    recorded = [PIPELINE / x for p in sorted(DATASETS.glob("*.compliance.yaml"))
                for x in [load_yaml(p)["project"], *(load_yaml(p).get("held_out_runs") or [])][:1]]
    rows = [r for r in [*(score_run(p, "gemini (recorded, no review)") for p in recorded), *(score_run(p) for p in runs)] if r]
    rows.sort(key=lambda r: (r["set"], not r["run"].startswith("gemini"), r["run"].split("-")[0], r["run"]))
    lines = ["# Compliance stage with a local LLM", "",
             "Written by `python eval/score_llm_runs.py` from the re-runs in `eval/.cache/llm-runs/` "
             "(`eval/rerun_compliance.py`, Ollama on an M4 MacBook, 24 GB). `before` runs the code at the "
             "last commit, `after*` this checkout at four points of 3 Dec 2026. Gold checks only "
             "(see the script's docstring).", "",
             "- `before`: the code at the last commit (no scope check, no review).",
             "- `after`: scope check, expert answers, review rules; procedure prompt decoupled from applicability.",
             "- `after2`: + step-prompt rules (expert answers are not documents; no \"nothing applies\" findings), "
             "home-step rule for references, empty-finding rule.",
             "- `after3`: + coverage judged by the action, not the audience (audience is `binding`); a caution must "
             "name a hazard, otherwise it is a requirement.",
             "- `after4`: + the entailment check (`rag/support.py`, one call per note that survives the review); "
             "the other calls are replayed from `after3` (`rerun_compliance.py --reuse after3`). Off by default (see SUPPORT.md).",
             "- `gemini-after`: the current code (as `after3`) with Gemini (gemini-3-flash-preview, the model that "
             "served the recorded runs) in place of Qwen.",
             "- `gemini-after2`: + when the documents do not bind the video, the step prompt names what they cover and "
             "rules out findings that exist only in their own setting; a requirement naming a hazard on an uncovered "
             "step becomes a caution instead of being dropped. Gemini as `gemini-after`; the step prompt change is not "
             "yet re-run with Qwen.", "", *table(rows), ""]
    for r in rows:
        extra = []
        if r["expected_notes_missing"]:
            extra.append("expected but missing: " + "; ".join(r["expected_notes_missing"]))
        if r["inapplicable_value_hits"]:
            extra.append("values from another case: " + ", ".join(f"{h['about']} ({h['note']})" for h in r["inapplicable_value_hits"]))
        if r["applies_wrong"]:
            extra.append("coverage calls that differ from gold: " + ", ".join(r["applies_wrong"]))
        if extra:
            lines.append(f"- **{r['set']} / {r['run']}**: " + " — ".join(extra))
    text = "\n".join(lines) + "\n"
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "LLM_RUNS.md").write_text(text)
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
