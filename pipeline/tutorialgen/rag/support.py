"""Entailment check: is each compliance note true according to the sentences it cites and the video step?

The code-level review (rag.judge) catches notes whose *form* is wrong (a conflict without two values, a
critical without a requirement). It cannot tell whether the words are right: "at least 15 seconds"
citing "a 10-15 second scrub", "install the wiper with care" citing "install the new wiper", "the
video does not mention rinsing" on a step that says rinse. A lexical overlap check was tried and does
not separate these (the model paraphrases), so each note goes to an LLM call (``compliance_support``)
that splits it into claims and checks each one against the cited chunks (shown whole, cited sentences
marked) or the step text. Then, in code:

- supported: kept; its citations become the sentences the check names, when they resolve;
- partial: the text becomes ``revised_text`` (only what holds) when there is one and its numbers are
  in the chunks shown or the step; a conflict becomes a requirement, and a ``sop_value`` not worded
  as in the chunks is cleared; otherwise dropped;
- unsupported: dropped.

Every change is logged like the review's. Scope notes are not checked (their wording is the scope
call's own summary, grounded separately).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol

from ..llm import LLMRequest
from ..prompts import load_prompt
from ..schemas.compliance import ComplianceNote, DocChunk
from .notes import Shown, SupportOutput, chunk_sentences, resolve_citations
from .text import numbers, squash

TASK = "compliance_support"


class _LLM(Protocol):
    def call(self, request: LLMRequest) -> tuple[SupportOutput, str]: ...


@dataclass
class SupportResult:
    notes: list[ComplianceNote] = field(default_factory=list)
    changes: list[str] = field(default_factory=list)
    verdicts: dict[str, str] = field(default_factory=dict)   # note id -> supported | partial | unsupported
    calls: dict[str, str] = field(default_factory=dict)      # note id -> LLM cache key


def _cited_ids(chunk: DocChunk, quote: str, ids: list[int]) -> set[int]:
    sents = chunk_sentences(chunk)
    q = squash(quote)
    by_id = {i for i in ids if 1 <= i <= len(sents) and squash(sents[i - 1]) in q}
    return by_id or {n for n, s in enumerate(sents, start=1) if (t := squash(s)) and t in q}


def locate(note: ComplianceNote, chunks: dict[str, DocChunk]) -> list[tuple[DocChunk, set[int]]]:
    """The chunks a note cites, each with the ids of the cited sentences. A citation whose chunk id no
    longer holds its quote (an index rebuilt with another chunker) is looked up by its quote; one found
    nowhere is shown as a chunk of its own."""
    out: dict[str, tuple[DocChunk, set[int]]] = {}
    for n, c in enumerate(note.citations):
        chunk = chunks.get(c.chunk_id)
        if chunk is None or squash(c.quote)[:80] not in squash(chunk.text):
            q = squash(c.quote)[:80]
            chunk = next((x for x in chunks.values() if q and q in squash(x.text)), None)
        if chunk is None:
            chunk = DocChunk(id=f"{c.chunk_id}~q{n + 1}", doc_id=c.chunk_id.split(":")[0], doc_name=c.doc_name,
                             page=c.page, text=c.quote)
        ids = _cited_ids(chunk, c.quote, c.sentence_ids)
        prev = out.get(chunk.id)
        out[chunk.id] = (chunk, (prev[1] if prev else set()) | ids)
    return list(out.values())


def format_marked(chunk: DocChunk, cited: set[int]) -> str:
    pages = "" if chunk.page is None else f'{chunk.page}{f"-{chunk.page_end}" if chunk.page_end else ""}'
    head = f'<chunk id="{chunk.id}" document="{chunk.doc_name}" pages="{pages}" section="{chunk.section or ""}">'
    lines = [f"[S{n}]{' (cited)' if n in cited else ''} {s}" for n, s in enumerate(chunk_sentences(chunk), start=1)]
    return "\n".join([head, *lines, "</chunk>"])


def support_request(note: ComplianceNote, located: list[tuple[DocChunk, set[int]]], step: str) -> LLMRequest:
    prompt = load_prompt(TASK)
    return LLMRequest(
        task=TASK, system=prompt.system, schema=SupportOutput,
        user=prompt.render(kind=note.kind, severity=note.severity, text=note.text, sop_value=note.sop_value or "none",
                           video_value=note.video_value or "none", step=step or "none",
                           chunks="\n\n".join(format_marked(c, ids) for c, ids in located)),
        context={"note": note.model_dump(mode="json"),
                 "cited": [{"chunk_id": c.id, "sentence_ids": sorted(ids)} for c, ids in located]},
        prompt_version=prompt.version,
    )


def check_support(llm: _LLM, notes: list[ComplianceNote], chunks: dict[str, DocChunk], step_texts: dict[str, str],
                  whole_video: str) -> SupportResult:
    """``step_texts``: step id -> the step as shown to the check; ``whole_video``: every step, for notes
    without a step (missing steps)."""
    out = SupportResult()
    for n in notes:
        if n.kind == "scope":
            out.notes.append(n)
            continue
        located = locate(n, chunks)
        step = step_texts.get(n.step_id or "", "") if n.step_id else whole_video
        res, key = llm.call(support_request(n, located, step))
        out.verdicts[n.id], out.calls[n.id] = res.verdict, key
        shown = Shown()
        for c, _ in located:
            shown.add(c)
        support = resolve_citations(res.support, shown)
        n = n.model_copy(deep=True)
        why = "; ".join(c.claim for c in res.claims if not c.holds)[:120]

        if res.verdict == "unsupported":
            out.changes.append(f"{n.id}: dropped (not supported by its sources: {why or n.text[:60]!r})")
            continue
        if res.verdict == "partial":
            revised = (res.revised_text or "").strip()
            grounded = numbers(" ".join(c.text for c, _ in located)) | numbers(step)
            if not revised:
                out.changes.append(f"{n.id}: dropped (partly supported, nothing left worth saying: {why!r})")
                continue
            if bad := numbers(revised) - grounded:
                out.changes.append(f"{n.id}: dropped (partly supported; revision adds numbers {sorted(bad)})")
                continue
            out.changes.append(f"{n.id}: revised (partly supported: {why!r}) -> {revised[:80]!r}")
            n.text = revised
            if n.sop_value and squash(n.sop_value).strip(" .") not in squash(" ".join(c.text for c, _ in located)):
                n.sop_value = None      # the value the note quoted is part of what did not hold
            if n.kind == "conflict":
                n.kind, n.video_value = "requirement", None
                if n.severity == "critical":
                    n.severity = "warning"
        if support.citations and all(c.chunk_id in chunks for c in support.citations):
            n.citations = support.citations
            if n.sop_value and numbers(n.sop_value) - numbers(" ".join(support.sentences)):
                n.sop_value = None
        out.notes.append(n)
    return out
