"""Learner chat: answer a question about a tutorial from its steps, the expert's answers and the documents.

    POST /projects/{id}/chat  (tutorialgen.api)  ->  answer_question()

Retrieval is the setup measured best on the learner question sets (eval/rag/*.questions.yaml,
eval/results/rag/EXPERIMENTS.md): one corpus of document chunks, tutorial steps and expert answers;
the question plus the current step's title as the query; small-to-big (80-word children searched,
their 300-word parents returned); BM25 + dense fused, MiniLM cross-encoder re-ranking; top 5.

The document chunks are the compliance stage's index (built here if the stage has not run, with the
same settings, so it is shared); the children's vectors are cached in ``chat/index/``.

Answering: one LLM call (``learner_chat``) over the top chunks with numbered sentences; it returns
``answerable``, sentence citations, the answer and step references. Then, in code:

- a question whose best re-ranker score is below ``refuse_below`` is not answerable, without an LLM
  call (on the question sets, answerable questions never scored below -2.5; uncovered ones did);
- citations must name sentences that were shown; an answer that is answerable but cites nothing
  valid, or states a number that is in no evidence shown, becomes "not covered" (the learner never
  sees an uncited claim as if it came from the documents);
- step references must be steps of this tutorial; steps cited as evidence are added.

With ``hand_session`` (the learner's camera, ``tutorialgen.learner``) the model also gets what their
hands did on the step (prompts/learner_chat_hands.md). Such a question is not refused on the
re-ranker score, an answer about the learner's own hands needs no citation (``from_hands``), and the
call is not written to the LLM cache: deleting the camera session must leave no copy behind.
"""

from __future__ import annotations

import json
import hashlib
import logging
import os
import re
import threading
import time
from dataclasses import dataclass
from typing import Literal
from urllib.parse import urlsplit

import numpy as np
from pydantic import BaseModel, ConfigDict, Field

from .answers import QUESTIONS, load_answers
from .config import Config
from .llm import CachedLLM, LLMRequest, LLMSettings, _resolve, make_provider
from .llm.base import LLMError
from .learner import UnknownSession, hand_context
from .llm.fake import fake_handler
from .project import Project
from .repair_sources import REPORT as REPAIR_REPORT, enrich
from .prompts import load_prompt
from .rag import (DocSource, EmbeddingSettings, Hit, HybridRetriever, Index, format_chunk,
                  lift_to_parents, load_or_build_index, make_embedder, split_children)
from .rag.index import embed_text
from .rag.notes import SentenceRef, Shown, chunk_sentences, resolve_citations
from .rag.rerank import CrossEncoderReranker
from .rag.text import numbers
from .schemas import ComplianceReport, QuestionSet, Step, StepList
from .schemas.compliance import DocChunk
from .schemas.learner import HandContext

log = logging.getLogger(__name__)

TASK = "learner_chat"
HANDS_TASK = "learner_chat_hands"
STEPS = ("refine/steps.json", "draft/steps.json")
INDEX_DIR = "compliance/index"
CHAT_DIR = "chat"
NOT_COVERED = "The tutorial and its documents do not cover this."
NOT_CHECKED = "I could not check that answer against your hand data, so I am not showing it. Please ask again."


class UnknownStep(ValueError):
    """The request names a step this tutorial does not have."""


# ---- API bodies --------------------------------------------------------------------------------


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=4000)


class VideoAnchor(BaseModel):
    step_id: str | None = None
    task_id: str | None = Field(default=None, max_length=300)
    member_ids: list[str] = Field(default_factory=list, max_length=256)
    recording_time: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    source_time: float = Field(ge=0, allow_inf_nan=False, description="Seconds in the unedited ingested video excerpt")
    chapter: str = Field(max_length=300)


class ReviewedAnswer(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=500)
    answer: str = Field(min_length=1, max_length=2000)


class ChatGuidance(BaseModel):
    entries: list[ReviewedAnswer] = Field(max_length=24)


def save_guidance(project: Project, guidance: ChatGuidance) -> str:
    version = hashlib.sha256(guidance.model_dump_json().encode()).hexdigest()
    project.write(f"chat/guidance/{version}.json", guidance)
    return version


def load_guidance(project: Project, version: str) -> ChatGuidance:
    path = f"chat/guidance/{version}.json"
    if not project.exists(path):
        raise LookupError("This course's reviewed chat guidance is unavailable.")
    return project.read(path, ChatGuidance)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    step_id: str | None = Field(default=None, description="the step the learner is on, e.g. s02")
    history: list[ChatTurn] = Field(default=[], max_length=40, description="earlier turns, oldest first")
    hand_session: str | None = Field(default=None, max_length=40, description="the learner camera's session id "
                                     "(web: learnerHands.sessionId); adds what their hands did on the step")
    playback: VideoAnchor | None = None
    mentions: list[VideoAnchor] = Field(default_factory=list, max_length=12)
    guidance_version: str | None = Field(default=None, pattern=r"^[0-9a-f]{64}$")


class ChatCitation(BaseModel):
    source: Literal["document", "tutorial", "expert", "official", "community"]
    url: str | None = None
    source_type: str | None = None
    doc_name: str
    page: int | None = None
    quote: str = Field(description="the cited sentences, verbatim")
    chunk_id: str
    step_id: str | None = Field(default=None, description="tutorial citations: the step quoted")
    source_time: float | None = Field(default=None, description="Start of the cited timed action, in original recording seconds")


class ChatResponse(BaseModel):
    answer: str
    answerable: bool = Field(description="false: the tutorial and its documents do not cover the question")
    citations: list[ChatCitation]
    step_refs: list[str] = Field(description="video steps the answer points to, for jump-to-timestamp links")
    hand_data: Literal["good", "partial", "poor", "no_data", "unavailable"] | None = Field(
        default=None, description="tracking quality of the hand data the model was given; null: none was asked for; "
                                  "unavailable: the session could not be read, answered without it")
    from_hands: bool = Field(default=False, description="the answer says something about the learner's own hands")


# ---- LLM output --------------------------------------------------------------------------------


class ChatOutput(BaseModel):
    """Task 'learner_chat'."""

    model_config = ConfigDict(extra="forbid")
    answerable: bool = Field(description="true only if the evidence states the answer")
    citations: list[SentenceRef] = Field(description="the sentences that state the answer; [] if not answerable")
    answer: str = Field(description="two to four plain sentences for the learner")
    step_refs: list[str] = Field(description="ids of the video steps the answer points to, e.g. ['s02']")


@fake_handler(TASK)
def _fake_chat(req: LLMRequest) -> ChatOutput:
    first = req.context.get("first_chunk")
    return ChatOutput(answerable=first is not None,
                      citations=[SentenceRef(chunk_id=first, sentence_ids=[1])] if first else [],
                      answer=f"[fake LLM] an answer to: {req.context.get('question', '')}",
                      step_refs=[req.context["step_id"]] if req.context.get("step_id") else [])


class ChatWithHandsOutput(ChatOutput):
    """Task 'learner_chat_hands'."""

    used_hand_data: bool = Field(description="true if the answer says something taken from the learner's hand data")


@fake_handler(HANDS_TASK)
def _fake_chat_hands(req: LLMRequest) -> ChatWithHandsOutput:
    return ChatWithHandsOutput(answerable=True, citations=[], used_hand_data=True,
                               answer=f"[fake LLM] about your hands: {req.context.get('question', '')}",
                               step_refs=[req.context["step_id"]] if req.context.get("step_id") else [])


class _Unsaved:
    """An LLM call that leaves nothing on disk (for prompts holding the learner's hand data)."""

    def __init__(self, provider):
        self.provider = provider

    def call(self, request: LLMRequest):
        return self.provider.generate(request), None


# ---- settings ----------------------------------------------------------------------------------


class ChatSettings(BaseModel):
    quote_local_answers: bool = True
    local_extractive: bool = False
    top_k: int = 5                  # evidence chunks shown to the LLM
    candidates: int = 60            # fused candidates re-ranked (children and steps/answers)
    refuse_below: float = -3.0      # best re-ranker score under which nothing is retrieved worth answering from
    history_turns: int = 6          # earlier turns shown to the LLM
    child_words: int = 80


def provider_status(config):
    settings = config.section("llm", LLMSettings)
    name = _resolve(settings)
    key = {"gemini":"GEMINI_API_KEY", "openai":"OPENAI_API_KEY", "chat":settings.api_key_env}.get(name)
    return {"provider":name,"generation_available":settings.replay or not key or bool(os.environ.get(key))}


# ---- corpus and retriever (cached per project) -------------------------------------------------


@dataclass
class _Corpus:
    chunks: list[DocChunk]
    vectors: np.ndarray


@dataclass
class _Ready:
    key: tuple
    steps: list[Step]
    parents: dict[str, DocChunk]
    retriever: HybridRetriever
    reranker: CrossEncoderReranker | None
    scope: str
    repair_refs: dict
    repair_by_step: dict


_lock = threading.Lock()
_ready: dict[str, _Ready] = {}
_models: dict[tuple, object] = {}


def _model(key: tuple, make):
    with _lock:
        if key not in _models:
            _models[key] = make()
        return _models[key]


def load_steps(project: Project) -> list[Step]:
    for rel in STEPS:
        if project.exists(rel):
            return project.read(rel, StepList).steps
    return []


def step_chunk(st: Step) -> DocChunk:
    parts = [st.title + ".", st.instruction, *st.details, *st.cautions]
    if st.tools:
        parts.append("Tools: " + ", ".join(st.tools) + ".")
    return DocChunk(id=f"step:{st.id}", doc_id="steps", doc_name="tutorial", text=" ".join(p for p in parts if p))


def expert_chunks(project: Project) -> list[DocChunk]:
    asked = {q.id: q.text for q in project.read(QUESTIONS, QuestionSet).questions} if project.exists(QUESTIONS) else {}
    return [DocChunk(id=f"expert:{a.question_id}", doc_id="expert", doc_name="expert answers",
                     text=f"{asked.get(a.question_id, '')} Answer: {a.text}".strip())
            for a in load_answers(project).answers]


def _scope_text(project: Project) -> str:
    if not project.exists("compliance/compliance.json"):
        return "Scope of the documents: not checked."
    scope = project.read("compliance/compliance.json", ComplianceReport).scope
    if scope is None:
        return "Scope of the documents: not checked."
    binds = "they bind this video" if scope.binding else "they do NOT bind this video's audience or case"
    return f"The documents cover: {scope.document_scope}\nThis video: {scope.video_case}\nSo {binds}."


def _mtime(project: Project, rel: str) -> float:
    p = project.path(rel)
    return p.stat().st_mtime if p.exists() else 0.0


def _children(index: Index, project: Project, embedder, words: int) -> _Corpus:
    """Small-to-big children of the index's chunks, with vectors cached next to the chat data."""
    kids = split_children(index.chunks, max_words=words)
    sig = json.dumps({"index": index.manifest.model_dump(mode="json", exclude={"build_seconds"}),
                      "words": words, "n": len(kids)}, sort_keys=True, default=str)
    d = project.path(f"{CHAT_DIR}/index")
    meta, vec = d / "children.json", d / "children.npy"
    if meta.exists() and vec.exists() and json.loads(meta.read_text()).get("sig") == sig:
        return _Corpus(kids, np.load(vec))
    t0 = time.perf_counter()
    vectors = embedder.embed_documents([embed_text(c) for c in kids]) if kids else np.zeros((0, 1), np.float32)
    d.mkdir(parents=True, exist_ok=True)
    np.save(vec, np.asarray(vectors, np.float32))
    meta.write_text(json.dumps({"sig": sig}))
    log.info("chat: embedded %d child chunks in %.1fs", len(kids), time.perf_counter() - t0)
    return _Corpus(kids, np.asarray(vectors, np.float32))


def prepare(project: Project, config: Config, version: str | None = None) -> _Ready:
    """The project's chat corpus and retriever, rebuilt when the steps, answers or documents change."""
    from .stages.compliance import ComplianceSettings   # stage module: imported late

    docs = project.manifest.documents
    key = (tuple((d.id, d.sha) for d in docs), _mtime(project, STEPS[0]), _mtime(project, STEPS[1]),
           _mtime(project, "inputs/answers.json"), _mtime(project, QUESTIONS), _mtime(project, "compliance/compliance.json"))
    key += (version, _mtime(project, REPAIR_REPORT))
    cached = _ready.get(str(project.root))
    if cached is not None and cached.key == key:
        return cached

    cs = config.section("compliance", ComplianceSettings)
    chat = config.section("chat", ChatSettings)
    emb = config.section("embeddings", EmbeddingSettings)
    embedder = _model(("embed", emb.provider, emb.model), lambda: make_embedder(emb))
    steps = load_steps(project)
    extra = [step_chunk(st) for st in steps] + expert_chunks(project)
    report = json.loads(project.path(REPAIR_REPORT).read_text(encoding="utf-8")) if project.exists(REPAIR_REPORT) else {}
    repair_refs = {}
    for ref in enrich(report)["sources"]:
        if ref.get("kind") not in ("official", "community") or not ref.get("excerpt", "").strip():
            continue
        url = urlsplit(ref.get("url", ""))
        if url.scheme not in ("http", "https") or not url.hostname:
            continue
        chunk_id = f"repair:{ref['id']}"
        repair_refs[chunk_id] = ref
        label = {"official":"Official Bambu Lab guidance", "creator":"Mod creator instructions"}.get(
            ref.get("source_type",ref["kind"]), "Community repair")
        extra.append(DocChunk(id=chunk_id, doc_id=chunk_id, doc_name=ref["title"],
                              section=label, text=ref["excerpt"]))
    if version:
        guidance = load_guidance(project, version)
        extra += [DocChunk(id=f"expert:studio-{i}", doc_id="expert", doc_name="expert answers",
                          text=f"{item.question} Answer: {item.answer}") for i,item in enumerate(guidance.entries)]

    parents: dict[str, DocChunk] = {}
    units: list[DocChunk] = []
    vectors = []
    if docs:
        sources = [DocSource(d.id, d.name, project.path(d.path), d.path, d.sha) for d in docs]
        index = load_or_build_index(project.path(INDEX_DIR), sources, embedder, cs.chunk_words, cs.chunk_overlap_words,
                                    cs.min_chunk_words, cs.strip_priority_markers)
        parents = {c.id: c for c in index.chunks}
        kids = _children(index, project, embedder, chat.child_words)
        units, vectors = kids.chunks, [kids.vectors] if len(kids.chunks) else []
    if extra:
        vectors.append(np.asarray(embedder.embed_documents([embed_text(c) for c in extra]), np.float32))
    corpus = _Corpus(units + extra, np.vstack(vectors) if vectors else np.zeros((0, 1), np.float32))
    use_rerank = cs.rerank == "on" or (cs.rerank == "auto" and emb.provider != "hash")
    reranker = _model(("rerank", cs.rerank_model), lambda: CrossEncoderReranker(cs.rerank_model, emb.threads, emb.cache_dir)) \
        if use_rerank else None
    ready = _Ready(key, steps, parents, HybridRetriever(corpus, embedder, cs.rrf_k, cs.candidate_pool, cs.skip_references),
                   reranker, _scope_text(project), repair_refs, report.get("by_step", {}))
    _ready[str(project.root)] = ready
    return ready


# ---- answering ---------------------------------------------------------------------------------


def _source(chunk_id: str) -> Literal["document", "tutorial", "expert"]:
    return "tutorial" if chunk_id.startswith("step:") else "expert" if chunk_id.startswith("expert:") else "document"


def retrieve(ready: _Ready, question: str, step: Step | None, s: ChatSettings, anchor_ids=(), *,
             limit_actions=False, reference_type=None) -> list[Hit]:
    query = f"{question} (current step: {step.title})" if step else question
    hits = ready.retriever.search([query], s.candidates)[0]
    step_ids = set(anchor_ids)
    if step:
        step_ids.add(step.id)
    allowed = {f"repair:{ref_id}" for sid in step_ids for ref_id in ready.repair_by_step.get(sid, [])}
    hits = [h for h in hits if h.chunk.id not in ready.repair_refs or h.chunk.id in allowed]
    if limit_actions:
        hits = [h for h in hits if not h.chunk.id.startswith("step:") or h.chunk.id[5:] in step_ids]
    if reference_type:
        hits = [h for h in hits if (r:=ready.repair_refs.get(h.chunk.id)) and r.get("source_type",r["kind"])==reference_type]
    if ready.reranker is not None and hits:
        hits = ready.reranker.rerank(query, hits)
    return lift_to_parents(hits, ready.parents, top_k=s.top_k)


def learner_hands(project: Project, req: ChatRequest, config: Config) -> tuple[HandContext | None, str | None]:
    """(what the learner's hands did, ``ChatResponse.hand_data``). A session that cannot be read (deleted,
    or recorded on another server) does not fail the question."""
    if not req.hand_session:
        return None, None
    try:
        anchor = req.mentions[0] if req.mentions else req.playback
        ctx = hand_context(project, req.hand_session, req.step_id, config, task_id=anchor.task_id if anchor else None)
    except (UnknownSession, LookupError) as exc:
        log.info("chat: answering without hand data: %s", exc)
        return None, "unavailable"
    return ctx, ctx.quality


def chat_request(req: ChatRequest, ready: _Ready, hits: list[Hit], step: Step | None, s: ChatSettings,
                 hands: HandContext | None = None) -> LLMRequest:
    prompt = load_prompt(TASK)
    turns = req.history[-s.history_turns:]
    history = "\n".join(f"{t.role}: {t.text}" for t in turns) or "(none)"
    on = f"{step.id} {step.title}: {step.instruction}" if step else "no particular step"
    for kind, anchor in ([("Watching", req.playback)] if req.playback else []) + [("Mention", a) for a in req.mentions]:
        on += f"\n{kind}: {anchor.chapter} at source time {anchor.source_time:.2f}s"
        if anchor.recording_time is not None:
            on += f" (original recording {anchor.recording_time:.2f}s)"
    task, schema, system, version = TASK, ChatOutput, prompt.system, prompt.version
    user = prompt.render(scope=ready.scope, step=on, history=history, question=req.question,
                         chunks="\n\n".join(format_chunk(h.chunk) for h in hits))
    if hands is not None:
        extra = load_prompt(HANDS_TASK)
        task, schema = HANDS_TASK, ChatWithHandsOutput
        system, version = f"{system}\n\n{extra.system}", f"{version}+{extra.version}"
        user = f"{user}\n\n{extra.render(hands=hands.text)}"
    return LLMRequest(
        task=task, system=system, schema=schema, prompt_version=version, user=user,
        context={"question": req.question, "step_id": step.id if step else None,
                 "first_chunk": hits[0].chunk.id if hits else None},
    )


class PassageSelection(BaseModel):
    sentences: list[int] = Field(description="Numbers of the passages that directly answer this question, or an empty list")


class SourceQuote(BaseModel):
    quote: str = Field(description="Verbatim words that answer the question. Empty when the passage does not say.")


def quote_reference(llm, req, chunk):
    request = LLMRequest(task="reference_quote",schema=SourceQuote,prompt_version="1",
        system="Copy the words from this source that directly answer the question, or return an empty string. Do not paraphrase.",
        user=json.dumps({"question":req.question,"history":[t.model_dump() for t in req.history[-6:]],
                         "source":chunk.doc_name,"passage":chunk.text}))
    selected,key = llm.call(request)
    phrase = selected.quote.strip().casefold().rstrip(".")
    for i,line in enumerate(chunk_sentences(chunk),1):
        if phrase and re.search(r"(?<!\w)"+re.escape(phrase)+r"(?!\w)",line.casefold()):
            return ChatOutput(answerable=True,answer=line,step_refs=[],
                              citations=[SentenceRef(chunk_id=chunk.id,sentence_ids=[i])]),key
    return ChatOutput(answerable=False,answer="",citations=[],step_refs=[]),key


def select_passages(llm, req, hits):
    passages = []
    for hit in hits:
        chunk = hit.chunk
        for i, sentence in enumerate(chunk_sentences(chunk), 1):
            if sentence.endswith("?"):
                continue
            passages.append((chunk,i,sentence))
    evidence = "\n".join(f"{n}. [{c.doc_name}, {c.section or c.id}] {s}" for n,(c,i,s) in enumerate(passages,1))
    request = LLMRequest(task="learner_passages",schema=PassageSelection,prompt_version="1",
        system="Select up to three numbered passages that directly answer the learner. Output [] when the requested information is missing. A related topic alone is insufficient. Distinguish factory instructions and the modification. The learner will see exactly the selected text.",
        user=f"{req.model_dump_json(exclude_none=True)}\nEvidence:\n{evidence}")
    result,key = llm.call(request)
    refs, lines = [], []
    for n in dict.fromkeys(result.sentences):
        if 1<=n<=len(passages) and len(refs)<3:
            chunk,i,line = passages[n-1]
            refs.append(SentenceRef(chunk_id=chunk.id,sentence_ids=[i]))
            lines.append(line)
    return ChatOutput(answerable=bool(refs),citations=refs,answer=" ".join(lines),step_refs=[]),key


def answer_question(project: Project, req: ChatRequest, config: Config | None = None, llm=None, *, trace=None) -> ChatResponse:
    """Raises UnknownStep for an unknown ``step_id`` and LookupError when there is nothing to answer from."""
    config = config or project.config()
    s = config.section("chat", ChatSettings)
    if req.guidance_version:
        entries = load_guidance(project, req.guidance_version).entries
        match = next(((i,e) for i,e in enumerate(entries) if e.question.casefold()==req.question.strip().casefold()), None)
        if match:
            valid_ids = {st.id for st in load_steps(project)}
            for ident in [req.step_id, *(a.step_id for a in req.mentions), req.playback.step_id if req.playback else None]:
                if ident and ident not in valid_ids:
                    raise UnknownStep(ident)
            i, entry = match
            return ChatResponse(answer=entry.answer, answerable=True, step_refs=[], citations=[
                ChatCitation(source="expert",doc_name="Expert guidance",quote=entry.answer,chunk_id=f"expert:studio-{i}")])
    if llm is None and not provider_status(config)["generation_available"]:
        raise LLMError("No model credential is configured for this project.")
    ready = prepare(project, config, req.guidance_version)
    if not ready.retriever.index.chunks:
        raise LookupError("nothing to answer from yet: add documents or run the pipeline through 'draft'")
    steps = {st.id: st for st in ready.steps}
    if req.step_id is not None and req.step_id not in steps:
        raise UnknownStep(req.step_id)
    hands, hand_data = learner_hands(project, req, config)
    step = steps.get(req.step_id or (hands.step_id if hands else None))

    anchors = req.mentions or ([req.playback] if req.playback else [])
    located = {}
    timed_cues = {}
    for anchor in anchors:
        if anchor.step_id and anchor.step_id not in steps:
            raise UnknownStep(anchor.step_id)
        target = steps.get(anchor.step_id) or next((st for st in steps.values() if st.start<=anchor.source_time<st.end), None)
        if target:
            cues = located.setdefault(target.id, [])
            for phase in target.substeps:
                if phase.start<=anchor.source_time<phase.end:
                    cues.append(phase.caption)
                    timed_cues.setdefault(target.id, []).append((phase.caption,phase.start))
    query = " ".join([req.question, *(steps[i].title for i in located), *(c for cues in located.values() for c in cues)])
    scoped = {sid for anchor in (req.mentions or anchors) for sid in [anchor.step_id,*anchor.member_ids] if sid in steps}
    if not req.mentions and step:
        scoped.add(step.id)
    for sid in scoped:
        for ref_id in ready.repair_by_step.get(sid, []):
            ref = ready.repair_refs.get(f"repair:{ref_id}", {})
            if ref.get("question","").casefold() == req.question.strip().casefold():
                return ChatResponse(answer=ref["excerpt"],answerable=True,step_refs=[],citations=[
                    ChatCitation(source=ref["kind"],source_type=ref.get("source_type"),doc_name=ref["title"],
                                 url=ref["url"],quote=ref["excerpt"],chunk_id=f"repair:{ref_id}")])
    target_step = steps.get(req.mentions[0].step_id) if req.mentions else step
    reference_type = None
    if anchors:
        # A request about a particular guide needs that guide's passage. Comparisons need both procedures.
        creator = re.search(r"\b(?:creator|steinwipe) (?:guide|manual)\b",req.question,re.I)
        factory = re.search(r"\b(?:factory|bambu(?: lab)?) (?:guide|manual)\b",req.question,re.I)
        if creator and not factory:
            reference_type = "creator"
    hits = retrieve(ready, query, target_step, s, scoped or located, limit_actions=bool(anchors),
                    reference_type=reference_type)
    if trace is not None:
        trace["retrieved"] = [{"id": h.chunk.id, "score": h.score,
                               "sha256": hashlib.sha256(h.chunk.text.encode()).hexdigest()} for h in hits]
    # "am I holding it right?" matches no document well: with hand data, the model decides
    weak = ready.reranker is not None and bool(hits) and hits[0].score < s.refuse_below
    if not hits or (weak and hands is None):
        return ChatResponse(answer=NOT_COVERED, answerable=False, citations=[], step_refs=[], hand_data=hand_data)

    # Make the actual cited moments available even if retrieval selected a different chapter.
    anchored_hits = []
    for ident, captions in located.items():
        if reference_type:
            continue
        chunk = step_chunk(steps[ident])
        if captions:
            chunk.text += " " + ". ".join(dict.fromkeys(captions)) + "."
        hits = [h for h in hits if h.chunk.id != chunk.id]
        anchored_hits.append(Hit(chunk=chunk,score=0,bm25_rank=None,dense_rank=None))
    hits = anchored_hits + hits
    if llm is None:
        provider = make_provider(config)
        llm = CachedLLM(provider, project.path(f"{CHAT_DIR}/llm_cache"))
    if req.hand_session and isinstance(llm, CachedLLM):
        llm = _Unsaved(llm.provider)
    if reference_type and len(hits)==1 and isinstance(llm,CachedLLM) and llm.provider.name=="ollama":
        out,key = quote_reference(llm,req,hits[0].chunk)
    elif s.local_extractive and isinstance(llm, CachedLLM) and llm.provider.name=="ollama":
        out, key = select_passages(llm, req, hits)
    else:
        out, key = llm.call(chat_request(req, ready, hits, step, s, hands))
    from_hands = hands is not None and getattr(out, "used_hand_data", False)
    if trace is not None and not req.hand_session:
        trace["shown"] = [h.chunk.id for h in hits]
        trace["model_output"] = out.model_dump()
        trace["served_by"] = json.loads((llm.cache_dir / f"{key}.json").read_text()).get("served_by")

    shown = Shown()
    for h in hits:
        shown.add(h.chunk)
    resolved = resolve_citations(out.citations, shown)
    evidence = " ".join(c.quote for c in resolved.citations)
    if from_hands:
        evidence += " " + hands.text
    answer = out.answer.strip()
    grounded = bool(resolved.citations) or from_hands
    if out.answerable and (not grounded or numbers(answer) - numbers(evidence)):
        why = "no valid citation" if not grounded else f"numbers not in the evidence {sorted(numbers(answer) - numbers(evidence))}"
        log.info("chat: answer withheld (%s): %r", why, "(about the learner's hands)" if hands else answer[:120])
        return ChatResponse(answer=NOT_CHECKED if from_hands else NOT_COVERED, answerable=False, citations=[],
                            step_refs=[], hand_data=hand_data)
    if not out.answerable:
        # about the learner's hands, "I can see X but not Y" is worth showing; otherwise the standard refusal
        return ChatResponse(answer=(answer or NOT_COVERED) if from_hands else NOT_COVERED, answerable=False, citations=[],
                            step_refs=[x for x in out.step_refs if x in steps], hand_data=hand_data,
                            from_hands=from_hands)

    # Small local models sometimes reverse a cited instruction when paraphrasing (e.g. power on/off).
    # Keep their answerability decision and show the passages they actually selected.
    if not from_hands and isinstance(llm, (CachedLLM, _Unsaved)) and llm.provider.name=="ollama" and s.quote_local_answers:
        answer = " ".join(s for s in resolved.sentences if not s.rstrip().endswith("?")).strip()
        if not answer:
            return ChatResponse(answer=NOT_COVERED,answerable=False,citations=[],step_refs=[])

    by_chunk: dict[str, ChatCitation] = {}      # one citation per chunk: separate sentence runs joined
    for c in resolved.citations:
        if (have := by_chunk.get(c.chunk_id)) is not None:
            have.quote = f"{have.quote} … {c.quote}"
            continue
        ref = ready.repair_refs.get(c.chunk_id)
        src = ref["kind"] if ref else _source(c.chunk_id)
        by_chunk[c.chunk_id] = ChatCitation(source=src, doc_name=c.doc_name, page=c.page, quote=c.quote, chunk_id=c.chunk_id,
                                            url=ref["url"] if ref else None, source_type=ref.get("source_type") if ref else None,
                                            step_id=c.chunk_id.removeprefix("step:") if src == "tutorial" else None)
    citations = list(by_chunk.values())
    for citation in citations:
        for caption,start in timed_cues.get(citation.step_id, []):
            if caption.strip() and caption.casefold() in citation.quote.casefold():
                citation.source_time = start
                break
    refs = list(dict.fromkeys([x for x in out.step_refs if x in steps] +
                              [c.step_id for c in citations if c.step_id in steps]))
    return ChatResponse(answer=answer, answerable=True, citations=citations, step_refs=refs, hand_data=hand_data,
                        from_hands=from_hands)


__all__ = ["ChatCitation", "ChatRequest", "ChatResponse", "ChatSettings", "ChatTurn", "ChatWithHandsOutput",
           "UnknownStep", "answer_question"]
