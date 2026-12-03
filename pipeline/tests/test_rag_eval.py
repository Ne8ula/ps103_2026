"""RAG eval harness (eval/rag_eval.py): compliance scoring, retrieval metrics, dataset ids."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest

_PATH = Path(__file__).resolve().parents[1] / "eval" / "rag_eval.py"
_spec = importlib.util.spec_from_file_location("rag_eval", _PATH)
rag_eval = importlib.util.module_from_spec(_spec)
sys.modules["rag_eval"] = rag_eval  # dataclasses look their module up while the file runs
_spec.loader.exec_module(rag_eval)


def note(nid, step, kind="requirement", severity="warning", text="", after=None):
    return {"id": nid, "step_id": step, "kind": kind, "severity": severity, "text": text, "after_step_id": after}


LABELS = {
    "gold": {
        "steps": {"s01": {"applies": "full"}, "s02": {"applies": "other_case"}, "s03": {"applies": "silent"}},
        "valid_conflicts": [{"steps": ["s01"], "any": ["20 seconds"]}],
        "expected_notes": [{"about": "power", "steps": ["s01"], "any": ["power"]},
                           {"about": "seated", "steps": ["s03"], "any": ["seated"]}],
        "desired_notes": [{"about": "scope", "any": ["stock"]}],
        "inapplicable_values": [{"about": "one screw", "steps": ["s02"], "any": ["1 screw"]},
                                {"about": "sink", "any": ["handwashing sink"]}],
        "expected_procedure_steps": {"min": 2, "max": 3},
    },
    "notes": {"c1": {"verdict": "correct"}, "c2": {"verdict": "not_applicable", "redundant": True},
              "c3": {"verdict": "wrong_step", "severity_ok": False}},
}


def report():
    return {
        "steps": [
            {"step_id": "s01", "notes": [note("c1", "s01", text="Power off first."),
                                         note("c4", "s01", "conflict", text="Scrub for 20 seconds, not 5.")]},
            {"step_id": "s02", "notes": [note("c2", "s02", "conflict", text="The SOP uses 1 screw.")]},
            {"step_id": "s03", "notes": [note("c3", "s03", "conflict", "critical", text="Power must be off.")]},
        ],
        "global_notes": [note("g1", None, "missing_step", "critical", text="Use a handwashing sink.")],
        "sop_procedure": [{"id": "P1"}, {"id": "P2"}],
    }


def test_compliance_gold_scores():
    s = rag_eval.score_compliance(LABELS, report())
    assert s["notes"] == 5 and s["conflicts"] == 3
    assert s["false_conflicts"] == 2 and s["false_conflict_rate"] == round(2 / 3, 3)  # c4 is a listed valid conflict
    assert s["critical"] == 2 and s["critical_false"] == 2  # c3: false conflict; g1: pushes an inapplicable value
    assert s["notes_on_other_case_steps"] == 1 and s["notes_on_silent_steps"] == 1
    assert {h["note"] for h in s["inapplicable_value_hits"]} == {"c2", "g1"}
    assert s["expected_notes_found"] == "1/2" and s["expected_notes_missing"] == ["seated"]
    assert s["desired_notes_found"] == "0/1"
    assert s["procedure_steps_extracted"] == 2 and s["procedure_ok"] is True


def test_compliance_labelled_verdicts():
    lab = rag_eval.score_compliance(LABELS, report())["labelled"]
    assert lab["notes"] == 3 and sorted(lab["unlabelled"]) == ["c4", "g1"]
    assert lab["verdicts"]["correct"] == 1 and lab["verdicts"]["not_applicable"] == 1 and lab["verdicts"]["wrong_step"] == 1
    assert lab["correct_rate"] == round(1 / 3, 3) and lab["redundant"] == 1 and lab["severity_wrong"] == 1


def test_rank_metrics_and_auroc():
    m = rag_eval.rank_metrics([1, 3, None, 6])
    assert m["hit@1"] == 0.25 and m["hit@3"] == 0.5 and m["hit@5"] == 0.5
    assert m["mrr"] == round((1 + 1 / 3 + 1 / 6) / 4, 3)
    assert rag_eval.auroc([0.9, 0.8], [0.1, 0.85]) == 0.75
    assert rag_eval.auroc([0.5], [0.5]) == 0.5
    assert rag_eval.auroc([], [0.1]) is None


def test_build_query_adds_the_current_step():
    item = {"q": "How tight?", "step": "s11"}
    assert rag_eval.build_query(item, "plain", {"s11": "Tighten the center screw"}) == "How tight?"
    assert rag_eval.build_query(item, "step", {"s11": "Tighten the center screw"}).endswith("(current step: Tighten the center screw)")


def test_step_and_expert_chunks_from_the_recorded_project():
    qset = {"name": "x1c", "project": "demo/capture/home/x1c-wiper-mod-livestream-a21371"}
    steps = rag_eval.step_chunks(qset)
    assert steps[0].id == "step:s01" and steps[0].text.startswith("Clear and remove the glass top cover.")
    expert = {c.id: c.text for c in rag_eval.expert_chunks(qset)}
    assert "expert:q005" in expert and "hex driver" in expert["expert:q005"]


def test_sources_are_ids_or_quotes():
    from tutorialgen.schemas.compliance import DocChunk

    chunk = DocChunk(id="sop:d01:3", doc_id="d01", doc_name="SOP", text="Rinse under clean, running warm water; then apply soap.")
    step = DocChunk(id="step:s01", doc_id="steps", doc_name="tutorial", text="Rinse under clean, running warm water.")
    assert rag_eval.source_matches({"sop": "running  WARM water"}, chunk)
    assert not rag_eval.source_matches({"sop": "running warm water"}, step)  # quotes resolve to SOP chunks only
    assert rag_eval.source_matches("step:s01", step) and not rag_eval.source_matches("step:s02", step)


def test_build_query_with_history():
    item = {"q": "And the scrubbing part?", "step": "s02", "history": ["How long should I wash my hands?"]}
    q = rag_eval.build_query(item, "hist", {"s02": "Scrub hands"})
    assert q == "How long should I wash my hands? And the scrubbing part? (current step: Scrub hands)"


def test_datasets_reference_existing_ids():
    if not rag_eval.DATASETS.exists():
        pytest.skip("no datasets")
    assert rag_eval.check_datasets() == []
