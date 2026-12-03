"""Code-level review of compliance notes: rules the LLM keeps breaking, enforced after it answers.

Measured on the labelled runs (eval/rag/*.compliance.yaml), most wrong notes are not retrieval
failures. They are judgment failures: a value from the SOP's case pushed onto a video doing something
else, "conflicts" between values that are not the same thing, "critical" on text that requires
nothing, and the same note repeated on every step. ``review_notes`` applies these rules in order
and logs every change:

0. Caution: a caution must name a hazard (heat, power, sharp or moving parts, contamination ...) in its
   text or cited sentences. Without one it is a procedure instruction ("remove only one screw")
   dressed as a caution to slip past the scope rules, and it is treated as a requirement.
1. Scope (when the document's scope is known, see ``compliance_scope``): if the document does not bind
   this video's audience or case, nothing is critical and nothing is a conflict (both become advice).
   On a step the document covers only for another case (``other_case``: the same action on other
   hardware, parts or materials; a different audience is ``binding``, not this) and on a step it says nothing about (``silent``), requirements and conflicts are
   dropped; cautions stay, at most a warning. A requirement there that names a hazard in its text and
   in its cited sentences ("power off the printer before moving the toolhead by hand") is a safety
   precondition that carries over to any case: it becomes a caution instead of being dropped.
2. Conflict: needs the SOP value and the video value; for durations, temperatures and quantities both
   must hold a number, and the video value must come from the step. Otherwise it is a requirement.
3. Critical: only a conflict or a missing step whose cited sentences require it (shall, must, do not,
   never, warning ...). Otherwise warning.
4. Home step: a requirement, conflict or reference that cites only sentences of document procedure steps (P1..)
   belongs to the video steps the coverage check matched to those P steps; on any other step it is
   dropped ("power off the printer" is a note for the first step, not for every step after it).
5. Empty findings: a note whose point is that nothing applies ("the documents do not specify ...",
   "consistent with", "does not contradict") is dropped; it tells the learner nothing. ("The video
   does not mention X" is a finding and stays.)
6. Repeats: a note citing the same sentences as an earlier note of the same kind is dropped, and so is
   a requirement whose value the step already states.

A lexical "is the note supported by its citations" check was tried and does not separate correct
notes from unsupported ones (the model paraphrases); support needs an entailment model, not word
overlap.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from ..schemas.compliance import ComplianceNote, SopProcedureStep
from .text import numbers, squash, tokenize

APPLIES = ("full", "partial", "other_case", "silent")
_REQUIRES = re.compile(r"\b(shall|must|required|requires|do not|don't|never|prohibited|warning|danger)\b", re.I)
_VALUE_TYPES = {"duration", "temperature", "quantity"}
_HAZARD = re.compile(
    r"\b(hot|heat\w*|burn\w*|fire|power(?:ed)? (?:off|down)|unplug\w*|electric\w*|shock|voltage|sharp|cut\w*|"
    r"pinch\w*|moving|injur\w*|hazard\w*|danger\w*|safety|toxic|fumes?|chemical\w*|"
    r"contaminat\w*|recontaminat\w*|pathogen\w*|bacteri\w*|microb\w*|germs?|virus\w*|illness|infect\w*|"
    r"allerg\w*|eyes?|skin|gloves?)\b", re.I)
_EMPTY = re.compile(
    r"\b(?:documents?|sops?|guides?|manuals?|codes?|instructions|procedures?) (?:do|does) not (?:specify|mention|address|cover)\b"
    r"|\b(?:is|are|remains?) consistent with\b|\b(?:does|do) not (?:contradict|conflict with)\b"
    r"|\bno (?:conflicts?|contradictions?|issues?)\b|\bnothing (?:to report|applies)\b", re.I)


@dataclass
class Review:
    notes: list[ComplianceNote] = field(default_factory=list)
    changes: list[str] = field(default_factory=list)


def _cited(n: ComplianceNote) -> str:
    return " ".join(c.quote for c in n.citations)


def _grounded_in(value: str, text: str) -> bool:
    toks = set(tokenize(value))
    return bool(toks) and len(toks & set(tokenize(text))) * 2 >= len(toks)


def _home_steps(n: ComplianceNote, procedure: list[SopProcedureStep]) -> set[str] | None:
    """Video steps matched to the procedure steps whose sentences ``n`` cites; None if some citation is
    not a procedure step's sentence (then the note may be about something else)."""
    homes: set[str] = set()
    for c in n.citations:
        q = squash(c.quote)
        owners = [p for p in procedure if p.video_step_ids and any(
            (pq := squash(pc.quote)) and (q in pq or pq in q) for pc in p.citations)]
        if not owners:
            return None
        for p in owners:
            homes |= set(p.video_step_ids)
    return homes


def review_notes(notes: list[ComplianceNote], step_texts: dict[str, str], applies: dict[str, str] | None = None,
                 binding: bool | None = None, procedure: list[SopProcedureStep] | None = None) -> Review:
    """``step_texts``: step id -> the step's own text. ``applies``: step id -> full | partial | other_case |
    silent (None = unknown, the scope rules are skipped). ``binding``: False if the documents do not
    bind this video's audience or case. ``procedure``: the documents' procedure with its coverage
    (video_step_ids), for the home-step rule."""
    out = Review()
    seen: set[tuple[str, str]] = set()
    for n in notes:
        n = n.model_copy(deep=True)
        step = step_texts.get(n.step_id or "", "")
        where = applies.get(n.step_id) if applies and n.step_id else None

        # 0. caution
        if n.kind == "caution" and not _HAZARD.search(n.text + " " + _cited(n)):
            out.changes.append(f"{n.id}: caution -> requirement (names no hazard: {n.text[:60]!r})")
            n.kind = "requirement"

        # 1. scope
        if binding is False and (n.kind == "conflict" or n.severity == "critical"):
            was = f"{n.kind}/{n.severity}"
            n.kind = "requirement" if n.kind == "conflict" else n.kind
            n.video_value = None
            n.severity = "warning" if n.severity == "critical" else n.severity
            out.changes.append(f"{n.id}: {was} -> {n.kind}/{n.severity} (the documents do not bind this video's case)")
        if where in ("other_case", "silent"):
            if n.kind in ("requirement", "conflict") and _HAZARD.search(n.text) and _HAZARD.search(_cited(n)):
                out.changes.append(f"{n.id}: {n.kind} -> caution (a safety precondition on a step the documents cover "
                                   f"{'for another case' if where == 'other_case' else 'not at all'})")
                n.kind, n.video_value = "caution", None
            if n.kind in ("requirement", "conflict"):
                out.changes.append(f"{n.id}: dropped ({n.kind} on a step the documents cover {'for another case' if where == 'other_case' else 'not at all'})")
                continue
            if n.severity == "critical":
                n.severity = "warning"
                out.changes.append(f"{n.id}: critical -> warning ({where} step)")

        # 2. conflict
        if n.kind == "conflict":
            why = None
            if not (n.sop_value and n.video_value):
                why = "no SOP value or no video value"
            elif (n.requirement_type in _VALUE_TYPES) and not (numbers(n.sop_value) and numbers(n.video_value)):
                why = f"a {n.requirement_type} conflict without a number on both sides"
            elif not _grounded_in(n.video_value, step):
                why = "the video value is not in the step"
            if why:
                out.changes.append(f"{n.id}: conflict -> requirement ({why})")
                n.kind, n.video_value = "requirement", None
                if n.severity == "critical":
                    n.severity = "warning"

        # 3. critical
        if n.severity == "critical" and not (n.kind in ("conflict", "missing_step") and _REQUIRES.search(_cited(n))):
            out.changes.append(f"{n.id}: critical -> warning (not a conflict or missing step with a cited requirement)")
            n.severity = "warning"

        # 4. home step
        if n.step_id and n.kind in ("requirement", "conflict", "reference") and procedure:
            homes = _home_steps(n, procedure)
            if homes is not None and n.step_id not in homes:
                out.changes.append(f"{n.id}: dropped (its sentences belong to step(s) {', '.join(sorted(homes))})")
                continue

        # 5. empty findings
        if n.kind in ("requirement", "reference", "caution") and _EMPTY.search(n.text) and not n.sop_value:
            out.changes.append(f"{n.id}: dropped (says nothing applies: {n.text[:60]!r})")
            continue

        # 6. repeats
        key = (n.kind, squash(_cited(n)))
        if key in seen:
            out.changes.append(f"{n.id}: dropped (repeats an earlier {n.kind} on the same sentences)")
            continue
        if n.kind == "requirement" and n.sop_value and step and squash(n.sop_value).strip(" .") in squash(step):
            out.changes.append(f"{n.id}: dropped (the step already says {n.sop_value!r})")
            continue
        seen.add(key)
        out.notes.append(n)
    return out


def review_all(step_notes: list[list[ComplianceNote]], global_notes: list[ComplianceNote], step_texts: dict[str, str],
               applies: dict[str, str] | None = None, binding: bool | None = None,
               procedure: list[SopProcedureStep] | None = None) -> tuple[list[list[ComplianceNote]], list[ComplianceNote], list[str]]:
    """``review_notes`` over every note of a run in one pass (steps in order, then global notes), so a
    repeat on a later step is caught; returns the notes regrouped as given."""
    flat = [n for notes in step_notes for n in notes] + list(global_notes)
    rv = review_notes(flat, step_texts, applies, binding, procedure)
    kept = {n.id: n for n in rv.notes}
    regrouped = [[kept[n.id] for n in notes if n.id in kept] for notes in step_notes]
    return regrouped, [kept[n.id] for n in global_notes if n.id in kept], rv.changes
