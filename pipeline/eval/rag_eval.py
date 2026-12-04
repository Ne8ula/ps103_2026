"""RAG evaluation: compliance notes against hand labels, and retrieval for learner questions.

Datasets live in eval/rag/ (see eval/rag/README.md). Usage, from pipeline/:

    python eval/rag_eval.py check                       # every id in the datasets exists
    python eval/rag_eval.py compliance eval/rag/x1c-wiper-mod.compliance.yaml [--report <compliance.json>]
    python eval/rag_eval.py retrieval eval/rag/hand-washing.questions.yaml [--corpus all|sop|manual|manual+all]
        [--query plain|step|hist] [--headers section|path|none] [--chunks base|s2b] [--embed MODEL] [--rerank NAME] [--mix]
    python eval/rag_eval.py review                      # rag.judge applied to the recorded runs (no LLM)
    python eval/rag_eval.py experiments [hand-washing]  # retrieval grid, one change at a time -> EXPERIMENTS.md
    python eval/rag_eval.py all                         # check, compliance + review, baseline retrieval -> SUMMARY.md

``compliance`` scores any compliance.json (default: the labelled project's) on gold labels that do not
depend on note ids, plus the per-note verdicts where the ids match the labelled run.
``retrieval`` builds the evidence corpus of the learner-assistant design (SOP chunks, tutorial steps,
expert answers), retrieves each question with the compliance stage's retriever (BM25 + dense, RRF,
optional cross-encoder re-rank) and reports hit@k and MRR, plus how well the top score separates
answerable questions from ones the tutorial does not cover.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import yaml

PIPELINE = Path(__file__).resolve().parents[1]
DATASETS = PIPELINE / "eval" / "rag"
CACHE = PIPELINE / "eval" / ".cache"
RESULTS = PIPELINE / "eval" / "results" / "rag"
sys.path.insert(0, str(PIPELINE))

VERDICTS = ("correct", "partially_supported", "unsupported", "not_applicable", "wrong_step")


def load_yaml(path: str | Path) -> dict:
    return yaml.safe_load(Path(path).read_text())


def _has(text: str, keywords: list[str]) -> bool:
    t = (text or "").lower()
    return any(k.lower() in t for k in keywords)


def _in_steps(note: dict, rule: dict) -> bool:
    return not rule.get("steps") or note.get("step_id") in rule["steps"] or note.get("after_step_id") in rule["steps"]


# ---------------------------------------------------------------- compliance


def all_notes(report: dict) -> list[dict]:
    return [n for st in report.get("steps", []) for n in st.get("notes", [])] + list(report.get("global_notes") or [])


def score_compliance(labels: dict, report: dict) -> dict:
    gold = labels["gold"]
    steps = gold.get("steps", {})
    notes = all_notes(report)
    applies = lambda n: steps.get(n.get("step_id"), {}).get("applies")  # noqa: E731

    def conflict_ok(n: dict) -> bool:
        return any(_in_steps(n, v) and _has(n["text"], v["any"]) for v in gold.get("valid_conflicts") or [])

    conflicts = [n for n in notes if n.get("kind") == "conflict"]
    false_conflicts = [n for n in conflicts if not conflict_ok(n)]
    critical = [n for n in notes if n.get("severity") == "critical"]
    on_other_case = [n for n in notes if applies(n) == "other_case"]
    on_silent = [n for n in notes if applies(n) == "silent" and n.get("kind") != "reference"]
    value_hits = [{"about": r["about"], "note": n["id"]} for r in gold.get("inapplicable_values") or []
                  for n in notes if _in_steps(n, r) and _has(n["text"], r["any"])]
    pushed = {h["note"] for h in value_hits}
    critical_false = [n for n in critical if (n.get("kind") == "conflict" and not conflict_ok(n))
                      or applies(n) in ("other_case", "silent") or n["id"] in pushed]
    expected = [any(_in_steps(n, e) and _has(n["text"], e["any"]) for n in notes) for e in gold.get("expected_notes") or []]
    desired = [any(_has(n["text"], e["any"]) for n in notes) for e in gold.get("desired_notes") or []]
    # Runs recorded before the stage extracted the document procedure have no sop_procedure at all.
    procedure = len(report["sop_procedure"] or []) if "sop_procedure" in report else None
    want = gold.get("expected_procedure_steps") or {}

    out = {
        "notes": len(notes),
        "conflicts": len(conflicts),
        "false_conflicts": len(false_conflicts),
        "false_conflict_rate": round(len(false_conflicts) / len(conflicts), 3) if conflicts else None,
        "critical": len(critical),
        "critical_false": len(critical_false),
        "notes_on_other_case_steps": len(on_other_case),
        "notes_on_silent_steps": len(on_silent),
        "inapplicable_value_hits": value_hits,
        "expected_notes_found": f"{sum(expected)}/{len(expected)}",
        "expected_notes_missing": [e["about"] for e, ok in zip(gold.get("expected_notes") or [], expected) if not ok],
        "desired_notes_found": f"{sum(desired)}/{len(desired)}",
        "procedure_steps_extracted": procedure,
        "procedure_ok": (want.get("min", 0) <= procedure <= want.get("max", 10 ** 6)) if want and procedure is not None else None,
    }

    labelled = labels.get("notes") or {}
    matched = [n for n in notes if n["id"] in labelled and labelled[n["id"]]["verdict"] in VERDICTS]
    if matched:
        verdicts = Counter(labelled[n["id"]]["verdict"] for n in matched)
        flags = lambda key, val: sum(1 for n in matched if labelled[n["id"]].get(key) is val)  # noqa: E731
        out["labelled"] = {
            "notes": len(matched),
            "unlabelled": [n["id"] for n in notes if n["id"] not in labelled],
            "verdicts": {v: verdicts.get(v, 0) for v in VERDICTS},
            "correct_rate": round(verdicts.get("correct", 0) / len(matched), 3),
            "redundant": flags("redundant", True),
            "severity_wrong": flags("severity_ok", False),
            "kind_wrong": flags("kind_ok", False),
        }
    return out


def run_compliance(path: Path, report_path: Path | None = None, save: bool = True) -> dict:
    labels = load_yaml(path)
    report_path = report_path or PIPELINE / labels["project"] / "compliance" / "compliance.json"
    result = {"labels": str(path.relative_to(PIPELINE)), "report": str(report_path.relative_to(PIPELINE)
              if report_path.is_relative_to(PIPELINE) else report_path), **score_compliance(labels, json.loads(report_path.read_text()))}
    if save:
        RESULTS.mkdir(parents=True, exist_ok=True)
        (RESULTS / f"{labels['name']}.compliance.json").write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    return result


def run_review(path: Path, save: bool = True, project_dir: str | None = None) -> list[dict]:
    """The code-level review (rag.judge) applied to the recorded run's notes, no LLM needed:
    baseline, rules alone, and rules with the gold scope (what a perfect compliance_scope call would
    give: per-step applicability and whether the document binds the video)."""
    from tutorialgen.rag.judge import review_all
    from tutorialgen.schemas.compliance import ComplianceReport

    labels = load_yaml(path)
    if project_dir:  # note ids of another run name other notes: score the gold labels only
        labels = {**labels, "notes": {}}
    project = PIPELINE / (project_dir or labels["project"])
    raw = json.loads((project / "compliance" / "compliance.json").read_text())
    report = ComplianceReport.model_validate(raw)
    steps = json.loads((project / "refine" / "steps.json").read_text())["steps"]
    texts = {st["id"]: " ".join([st["title"], st.get("instruction") or "", *st.get("details", []), *st.get("tools", []),
                                 *st.get("materials", []), *st.get("cautions", []), st.get("expected_result") or ""])
             for st in steps}
    gold_applies = {k: v["applies"] for k, v in labels["gold"]["steps"].items()}
    binds = labels["document"].get("binds_video")
    rows = []
    for name, applies, binding in (("recorded run", None, None), ("+ review rules", None, None),
                                   ("+ review rules + gold scope", gold_applies, binds)):
        r = report.model_copy(deep=True)
        changes: list[str] = []
        if name != "recorded run":
            per_step, r.global_notes, changes = review_all([st.notes for st in r.steps], r.global_notes, texts, applies,
                                                           binding, r.sop_procedure)
            for st, notes in zip(r.steps, per_step):
                st.notes = notes
        dumped = json.loads(r.model_dump_json())
        if "sop_procedure" not in raw:  # keep "procedure extraction not run" visible for old runs
            dumped.pop("sop_procedure")
        score = score_compliance(labels, dumped)
        rows.append({"labels": str(path.relative_to(PIPELINE)), "report": f"{name}{' (' + project_dir + ')' if project_dir else ''}",
                     **score, "changes": changes})
    if save:
        RESULTS.mkdir(parents=True, exist_ok=True)
        suffix = f".{Path(project_dir).name}" if project_dir else ""
        (RESULTS / f"{labels['name']}.review{suffix}.json").write_text(json.dumps(rows, indent=2, ensure_ascii=False) + "\n")
    return rows


# ---------------------------------------------------------------- corpus


@dataclass
class Corpus:
    """Duck-types rag.index.Index for HybridRetriever: ``chunks`` and L2-normalized ``vectors``."""
    chunks: list
    vectors: np.ndarray


def _is_lfs_pointer(path: Path) -> bool:
    return path.exists() and path.stat().st_size < 400 and path.read_bytes().startswith(b"version https://git-lfs")


MANUAL = CACHE / "bambu-x1-manual"


def _doc_title(path: Path) -> str:
    if path.suffix == ".md":
        first = path.read_text(errors="replace").split("\n", 1)[0]
        if first.startswith("# "):
            return first[2:].strip()
    return path.stem


def _chunk_file(doc_id: str, path: Path) -> list:
    """Chunks of one SOP file with the compliance stage's default settings, cached as JSON (parsing the
    668-page Food Code takes a while)."""
    from tutorialgen.rag import chunk_blocks, load_document
    from tutorialgen.schemas.compliance import DocChunk

    if (not path.exists() or _is_lfs_pointer(path)) and (CACHE / path.name).exists():
        path = CACHE / path.name  # the LFS file downloaded by hand (see eval/rag/README.md)
    if not path.exists() or _is_lfs_pointer(path):
        raise FileNotFoundError(f"{path} is missing; run python samples/fetch.py / python eval/fetch_corpora.py")
    key = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    cached = CACHE / "chunks" / f"{doc_id}-{path.stem}-{key}.json"
    if cached.exists():
        return [DocChunk(**c) for c in json.loads(cached.read_text())]
    chunks = chunk_blocks(doc_id, _doc_title(path), load_document(path).blocks)
    cached.parent.mkdir(parents=True, exist_ok=True)
    cached.write_text(json.dumps([c.model_dump() for c in chunks]))
    return chunks


def _prefixed(chunks: list) -> list:
    return [c.model_copy(update={"id": f"sop:{c.id}", "parent_id": f"sop:{c.parent_id}" if c.parent_id else None})
            for c in chunks]


def sop_chunks(qset: dict, corpus: str = "sop") -> list:
    """SOP chunks with ``sop:`` ids. ``corpus`` sop: the question set's SOP file; manual: the 20-page
    Bambu X1 maintenance manual (eval/fetch_corpora.py) in its place."""
    if corpus.startswith("manual"):
        pages = sorted(MANUAL.glob("*.md"))
        if not pages:
            raise FileNotFoundError(f"{MANUAL} is empty; run python eval/fetch_corpora.py")
        return _prefixed([c for n, page in enumerate(pages, 1) for c in _chunk_file(f"d{n:02d}", page)])
    return _prefixed(_chunk_file("d01", PIPELINE / qset["sop"]))


def step_chunks(qset: dict) -> list:
    from tutorialgen.schemas.compliance import DocChunk

    steps = json.loads((PIPELINE / qset["project"] / "refine" / "steps.json").read_text())["steps"]
    out = []
    for s in steps:
        parts = [s["title"] + ".", s.get("instruction") or ""] + list(s.get("details") or []) + list(s.get("cautions") or [])
        if s.get("tools"):
            parts.append("Tools: " + ", ".join(s["tools"]) + ".")
        out.append(DocChunk(id=f"step:{s['id']}", doc_id="steps", doc_name="tutorial", section=None,
                            text=" ".join(p for p in parts if p)))
    return out


def expert_chunks(qset: dict) -> list:
    from tutorialgen.schemas.compliance import DocChunk

    project = PIPELINE / qset["project"]
    answers_path, questions_path = project / "inputs" / "answers.json", project / "questions" / "questions.json"
    if not answers_path.exists():
        return []
    asked = {q["id"]: q["text"] for q in json.loads(questions_path.read_text())["questions"]} if questions_path.exists() else {}
    out = []
    for a in json.loads(answers_path.read_text())["answers"]:
        qid = a["question_id"]
        out.append(DocChunk(id=f"expert:{qid}", doc_id="expert", doc_name="expert answers", section=None,
                            text=f"{asked.get(qid, '')} Answer: {a['text']}".strip()))
    return out


def embed_cached(chunks: list, embedder, tag: str, headers: str = "section") -> np.ndarray:
    """Chunk vectors, cached in eval/.cache by model and embedded text (the Food Code takes minutes on CPU)."""
    from tutorialgen.rag.index import embed_text

    texts = [embed_text(c, headers) for c in chunks]
    key = hashlib.sha256((embedder.name + "\x00" + "\x00".join(texts)).encode()).hexdigest()[:16]
    path = CACHE / f"{tag}-{key}.npy"
    if path.exists():
        return np.load(path)
    vectors = embedder.embed_documents(texts).astype(np.float32)
    CACHE.mkdir(parents=True, exist_ok=True)
    np.save(path, vectors)
    return vectors


def seed_cache_from_project(qset: dict, embedder) -> None:
    """Reuse the project's committed index vectors (downloaded from Git LFS into eval/.cache by hand, or
    present when LFS is installed) when the re-chunked SOP matches the committed chunks text for text."""
    from tutorialgen.rag.index import embed_text
    from tutorialgen.schemas.compliance import DocIndex

    index_dir = PIPELINE / qset["project"] / "compliance" / "index"
    vec_path = index_dir / "embeddings.npy"
    candidates = [vec_path] if not _is_lfs_pointer(vec_path) else []
    candidates += sorted(CACHE.glob(f"{qset['name']}-index-embeddings*.npy"))
    manifest, committed = index_dir / "manifest.json", index_dir / "chunks.json"
    if not candidates or not manifest.exists() or json.loads(manifest.read_text())["embedding_model"] != embedder.name:
        return
    try:
        chunks = sop_chunks(qset)
    except FileNotFoundError:
        return
    old = DocIndex.model_validate_json(committed.read_text()).chunks
    vectors = np.load(candidates[0])
    if len(vectors) != len(chunks) or [c.text for c in old] != [c.text for c in chunks]:
        return
    texts = [embed_text(c) for c in chunks]
    key = hashlib.sha256((embedder.name + "\x00" + "\x00".join(texts)).encode()).hexdigest()[:16]
    target = CACHE / f"{qset['name']}-sop-{key}.npy"
    if not target.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        np.save(target, vectors.astype(np.float32))


# ---------------------------------------------------------------- retrieval metrics


def rank_metrics(ranks: list[int | None], ks: tuple[int, ...] = (1, 3, 5)) -> dict:
    """``ranks``: 1-based rank of the first relevant result per question (None = not retrieved)."""
    n = len(ranks)
    if not n:
        return {}
    out = {f"hit@{k}": round(sum(1 for r in ranks if r is not None and r <= k) / n, 3) for k in ks}
    out["mrr"] = round(sum(1 / r for r in ranks if r) / n, 3)
    return out


def auroc(positive: list[float], negative: list[float]) -> float | None:
    """P(a random answerable question's top score > a random uncovered one's); 0.5 = no separation."""
    if not positive or not negative:
        return None
    wins = sum((p > q) + 0.5 * (p == q) for p in positive for q in negative)
    return round(wins / (len(positive) * len(negative)), 3)


def build_query(item: dict, mode: str, step_titles: dict[str, str]) -> str:
    """plain: the question. step: + the current step's title. hist: + the learner's previous turn too
    (a follow-up like "And the scrubbing part?" carries no topic of its own)."""
    q = item["q"]
    if mode == "hist" and item.get("history"):
        q = f"{item['history'][-1]} {q}"
    if mode in ("step", "hist") and item.get("step") in step_titles:
        q = f"{q} (current step: {step_titles[item['step']]})"
    return q


def source_matches(source, chunk) -> bool:
    """A source is an evidence id ("step:s02", "expert:q003") or {sop: "<quote>"}: any SOP chunk whose
    text contains the quote. Quotes keep the labels valid when the SOP is re-chunked."""
    from tutorialgen.rag import quote_in_text

    if isinstance(source, dict):
        return chunk.id.startswith("sop:") and quote_in_text(source["sop"], chunk.text, min_chars=8)
    return chunk.id == source


def source_label(source) -> str:
    return f'sop~"{source["sop"][:40]}"' if isinstance(source, dict) else source


@dataclass(frozen=True)
class Variant:
    """One retrieval configuration. Defaults = the compliance stage today."""
    corpus: str = "all"          # sop | all (sop + steps + expert answers) | manual | manual+all
    query: str = "plain"         # plain | step | hist
    headers: str = "section"     # section | path | none   (what is embedded and re-ranked with the text)
    chunks: str = "base"         # base (300 words) | s2b (80-word children, parents returned)
    embed: str = "BAAI/bge-small-en-v1.5"
    rerank: str | None = "Xenova/ms-marco-MiniLM-L-6-v2"
    mix: bool = False            # every source (SOP, step, expert) gets a place in the top 5
    pool: int = 30               # candidates re-ranked
    llm: str = "ollama:qwen2.5:7b-instruct"  # provider:model for --query rewrite
    rerank_all: bool = False     # --query rewrite: re-rank by the best score over question and rewrites

    @property
    def name(self) -> str:
        short = lambda m: m.split("/")[-1] if m else "none"  # noqa: E731
        q = f"rewrite-{self.llm.split(':', 1)[1]}" if self.query == "rewrite" else self.query
        q += "-maxrr" if self.query == "rewrite" and self.rerank_all else ""
        return (f"{self.corpus}.{q}.h-{self.headers}.{self.chunks}.e-{short(self.embed)}"
                f".r-{short(self.rerank)}{'.mix' if self.mix else ''}")


RERANKERS = {"minilm6": "Xenova/ms-marco-MiniLM-L-6-v2", "minilm12": "Xenova/ms-marco-MiniLM-L-12-v2",
             "jina-turbo": "jinaai/jina-reranker-v1-turbo-en", "bge-m3-int8": "BAAI/bge-reranker-v2-m3-int8",
             "bge-base": "BAAI/bge-reranker-base", "none": None}
_models: dict = {}


def _embedder(model: str):
    from tutorialgen.rag import EmbeddingSettings, make_embedder

    if model not in _models:
        _models[model] = make_embedder(EmbeddingSettings(model=model))
    return _models[model]


def _reranker(model: str, headers: str):
    from tutorialgen.rag import CrossEncoderReranker

    key = ("rerank", model)
    if key not in _models:
        _models[key] = CrossEncoderReranker(model)
    r = _models[key]
    r.headers = headers
    return r


def _rewriter(llm: str):
    """A cached LLM for query rewriting (eval/.cache/llm_cache_rewrite)."""
    from tutorialgen.config import Config
    from tutorialgen.llm import CachedLLM, make_provider

    key = ("llm", llm)
    if key not in _models:
        provider, model = llm.split(":", 1)
        config = Config.load(None, {"llm": {"provider": provider, "model": model, "fallback_models": [], "timeout_s": 300}})
        _models[key] = CachedLLM(make_provider(config), CACHE / "llm_cache_rewrite")
    return _models[key]


def _source_of(hit) -> str:
    return hit.chunk.id.split(":", 1)[0]


def run_retrieval(path: Path, v: Variant = Variant(), save: bool = True) -> dict:
    from tutorialgen.rag import HybridRetriever, ensure_sources, lift_to_parents, split_children

    qset = load_yaml(path)
    embedder = _embedder(v.embed)
    seed_cache_from_project(qset, embedder)
    sop = sop_chunks(qset, v.corpus)
    extra = step_chunks(qset) + expert_chunks(qset) if v.corpus.endswith("all") else []
    parents = {c.id: c for c in sop}
    units = split_children(sop) if v.chunks == "s2b" else sop
    tag = f"{qset['name']}-{v.corpus.split('+')[0]}{'-s2b' if v.chunks == 's2b' else ''}"
    vectors = np.vstack([embed_cached(units, embedder, tag, v.headers)] +
                        ([embed_cached(extra, embedder, f"{qset['name']}-extra", v.headers)] if extra else []))
    chunks = units + extra
    retriever = HybridRetriever(Corpus(chunks, vectors), embedder, pool=50, skip_references=True, headers=v.headers)
    reranker = _reranker(v.rerank, v.headers) if v.rerank else None
    returned = sop + extra  # what a hit can be after small-to-big lifting
    titles = {c.id.removeprefix("step:"): c.text.split(".")[0] for c in step_chunks(qset)}
    steps_by_id = {c.id.removeprefix("step:"): c.text[:300] for c in step_chunks(qset)}
    names = list(dict.fromkeys(c.doc_name for c in sop))
    doc_names = names if len(names) <= 4 else names[:3] + [f"and {len(names) - 3} more pages of the same manual"]

    per_q, ranks, ranks_all, top_answerable, top_refuse, ctx_words = [], [], [], [], [], []
    by_kind: dict[str, list[int | None]] = {"sop": [], "tutorial": []}
    import time

    if reranker is not None:  # load the model before timing
        reranker.scores("warm up", ["warm up"])
    retriever.search(["warm up"], 1)
    t0 = time.perf_counter()
    for item in qset["questions"]:
        depth = v.pool * (2 if v.chunks == "s2b" else 1)
        if v.query == "rewrite":
            from tutorialgen.rag import Facet
            from tutorialgen.rag.rewrite import rewrite_request

            base_q = build_query(item, "step", titles)
            st = steps_by_id.get(item.get("step"))
            out, _ = _rewriter(v.llm).call(rewrite_request(item["q"], st, item.get("history") or [], doc_names))
            q = out.standalone + (f" (current step: {titles[item['step']]})" if item.get("step") in titles else "")
            facets = [Facet("query", base_q)] + [Facet("rewrite", x) for x in out.queries[:3] if x.strip()]
            hits = retriever.search_facets([facets], depth)[0]
            q_log = {"standalone": out.standalone, "queries": out.queries[:3]}
        else:
            q = build_query(item, v.query, titles)
            hits = retriever.search([q], depth)[0]
            q_log = None
        if reranker is not None and q_log and v.rerank_all:
            # score each candidate against the question and every rewrite; keep its best score
            from tutorialgen.rag.index import embed_text as _et
            texts = [_et(h.chunk, reranker.headers) for h in hits]
            best = np.max([reranker.scores(x, texts) for x in [q, *q_log["queries"]]], axis=0)
            for h, sc in zip(hits, best):
                h.score = float(sc)
            hits = sorted(hits, key=lambda h: -h.score)
        elif reranker is not None:
            hits = reranker.rerank(q, hits)
        if v.chunks == "s2b":
            hits = lift_to_parents(hits, parents)
        if v.mix:
            hits = ensure_sources(hits, _source_of, top=5)
        got = [h.chunk for h in hits]
        top = hits[0].score if hits else 0.0
        ctx_words.append(sum(len(c.text.split()) for c in got[:5]))
        row = {"id": item["id"], "q": item["q"], "query": q, "top": [c.id for c in got[:5]], "top_score": round(float(top), 4)}
        if q_log:
            row["rewrite"] = q_log
        if item.get("refuse"):
            top_refuse.append(top)
            row["refuse"] = True
            per_q.append(row)
            continue
        # Sources this corpus can satisfy at all (steps and expert answers are absent from sop-only runs).
        want = [s for s in item["sources"] if any(source_matches(s, c) for c in returned)]
        if not want:
            row["skipped"] = "no source in this corpus"
            per_q.append(row)
            continue
        first_of = [next((i + 1 for i, c in enumerate(got) if source_matches(s, c)), None) for s in want]
        found = [r for r in first_of if r is not None]
        first = min(found) if found else None
        ranks.append(first)
        ranks_all.append(max(first_of) if len(found) == len(first_of) else None)
        by_kind["sop" if all(isinstance(s, dict) for s in want) else "tutorial"].append(first)
        top_answerable.append(top)
        row.update({"sources": [source_label(s) for s in want], "rank": first, "rank_all": ranks_all[-1]})
        per_q.append(row)

    seconds = (time.perf_counter() - t0) / max(1, len(qset["questions"]))
    result = {
        "questions": str(path.relative_to(PIPELINE)),
        "variant": v.name,
        "seconds_per_query": round(seconds, 3),
        "config": {"corpus": v.corpus, "query": v.query, "headers": v.headers, "chunks": v.chunks, "embedding": v.embed,
                   "reranker": v.rerank, "mix": v.mix, "units": len(chunks)},
        "answerable": len(ranks),
        "refuse": len(top_refuse),
        **rank_metrics(ranks),
        "all@5": round(sum(1 for r in ranks_all if r is not None and r <= 5) / len(ranks_all), 3) if ranks_all else None,
        "context_words@5": round(sum(ctx_words) / len(ctx_words)) if ctx_words else None,
        "by_source": {k: {"n": len(x), **rank_metrics(x)} for k, x in by_kind.items() if x},
        "missed@5": [r["id"] for r in per_q if "rank" in r and (r["rank"] is None or r["rank"] > 5)],
        "refuse_auroc": auroc(top_answerable, top_refuse),
        "per_question": per_q,
    }
    if save:
        (RESULTS / "runs").mkdir(parents=True, exist_ok=True)
        filename = f"{qset['name']}.{v.name}.json".replace(":", "_").replace("/", "_").replace("\\", "_")
        (RESULTS / "runs" / filename).write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    return result


# ---------------------------------------------------------------- dataset check


def check_datasets(datasets: Path = DATASETS) -> list[str]:
    """Every note id, step id, chunk id and expert id the datasets name exists. Returns the problems.
    SOP chunk ids are only checked when the SOP text is available (the Bambu page is not committed)."""
    problems = []
    for path in sorted(datasets.glob("*.compliance.yaml")):
        labels = load_yaml(path)
        report = json.loads((PIPELINE / labels["project"] / "compliance" / "compliance.json").read_text())
        note_ids = {n["id"] for n in all_notes(report)}
        step_ids = {s["id"] for s in json.loads((PIPELINE / labels["project"] / "refine" / "steps.json").read_text())["steps"]}
        for nid, lab in (labels.get("notes") or {}).items():
            if nid not in note_ids:
                problems.append(f"{path.name}: note {nid} not in the recorded run")
            if lab.get("verdict") not in VERDICTS:
                problems.append(f"{path.name}: note {nid} has verdict {lab.get('verdict')!r}")
        for nid in note_ids - set(labels.get("notes") or {}):
            problems.append(f"{path.name}: note {nid} of the recorded run is not labelled")
        for sid, st in labels["gold"]["steps"].items():
            if sid not in step_ids:
                problems.append(f"{path.name}: step {sid} not in refine/steps.json")
            if st.get("applies") not in ("full", "partial", "other_case", "silent"):
                problems.append(f"{path.name}: step {sid} applies={st.get('applies')!r}")
        for sid in step_ids - set(labels["gold"]["steps"]):
            problems.append(f"{path.name}: step {sid} has no gold label")
    for path in sorted(datasets.glob("*.questions.yaml")):
        qset = load_yaml(path)
        known = {c.id for c in step_chunks(qset) + expert_chunks(qset)}
        corpora = {}
        for corpus in ("sop", "manual"):
            try:
                corpora[corpus] = sop_chunks(qset, corpus)
            except FileNotFoundError:
                pass
        seen = set()
        for item in qset["questions"]:
            if item["id"] in seen:
                problems.append(f"{path.name}: duplicate id {item['id']}")
            seen.add(item["id"])
            if item.get("refuse"):
                if item.get("sources"):
                    problems.append(f"{path.name}: {item['id']} is refuse but has sources")
                continue
            if not item.get("sources"):
                problems.append(f"{path.name}: {item['id']} has no sources")
            for s in item.get("sources", []):
                if isinstance(s, dict):
                    if "sop" in corpora and not any(source_matches(s, c) for c in corpora["sop"]):
                        problems.append(f"{path.name}: {item['id']} quote not in the SOP: {s['sop']!r}")
                elif s.startswith("sop:"):
                    problems.append(f"{path.name}: {item['id']} names SOP chunk {s}; quote the SOP instead")
                elif s not in known:
                    problems.append(f"{path.name}: {item['id']} source {s} does not exist")
            if item.get("step") and f"step:{item['step']}" not in known:
                problems.append(f"{path.name}: {item['id']} step {item['step']} does not exist")
    return problems


# ---------------------------------------------------------------- reporting


def _pct(x: float | None) -> str:
    return "-" if x is None else f"{x:.0%}"


def compliance_table(compliance: list[dict]) -> list[str]:
    lines = ["| Labels | Report | Notes | Correct (labelled) | Conflicts | False conflicts | Critical | False critical | Notes on other-case steps | Notes on silent steps | Inapplicable values pushed | Expected notes | Desired notes | SOP procedure steps |",
             "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for c in compliance:
        lab = c.get("labelled", {})
        ok = {True: "ok", False: "wrong", None: "-"}[c["procedure_ok"]]
        proc = "not run" if c["procedure_steps_extracted"] is None else f"{c['procedure_steps_extracted']} ({ok})"
        lines.append(f"| {Path(c['labels']).stem} | {c['report']} | {c['notes']} | {_pct(lab.get('correct_rate'))} | {c['conflicts']} | "
                     f"{c['false_conflicts']} | {c['critical']} | {c['critical_false']} | {c['notes_on_other_case_steps']} | "
                     f"{c['notes_on_silent_steps']} | {len(c['inapplicable_value_hits'])} | {c['expected_notes_found']} | "
                     f"{c['desired_notes_found']} | {proc} |")
    return lines


def retrieval_table(retrieval: list[dict]) -> list[str]:
    lines = ["| Questions | Corpus | Query | Headers | Chunks | Embedding | Re-ranker | Mix | Answerable | hit@1 | hit@3 | hit@5 | all@5 | MRR | Refuse AUROC | Words in top 5 | s/query (CPU) | Missed at 5 |",
             "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    short = lambda m: (m or "none").split("/")[-1]  # noqa: E731
    for r in retrieval:
        c = r["config"]
        lines.append(f"| {Path(r['questions']).stem.removesuffix('.questions')} | {c['corpus']} | {c['query']} | {c['headers']} | {c['chunks']} | "
                     f"{short(c['embedding'])} | {short(c['reranker'])} | {'yes' if c['mix'] else '-'} | {r['answerable']} | "
                     f"{_pct(r.get('hit@1'))} | {_pct(r.get('hit@3'))} | {_pct(r.get('hit@5'))} | {_pct(r.get('all@5'))} | "
                     f"{r.get('mrr', '-')} | {r['refuse_auroc'] if r['refuse_auroc'] is not None else '-'} | "
                     f"{r.get('context_words@5') or '-'} | {r.get('seconds_per_query', '-')} | {', '.join(r['missed@5']) or '-'} |")
    return lines


def summary_markdown(compliance: list[dict], retrieval: list[dict]) -> str:
    lines = ["# RAG eval summary", "", "Written by `python eval/rag_eval.py all`. Datasets: eval/rag/.", "",
             "## Compliance notes (recorded runs, and the code-level review applied to them)", "",
             "`+ review rules`: rag.judge on the recorded notes. `+ gold scope`: the same with the labelled per-step "
             "applicability and binding, i.e. what a perfect `compliance_scope` call would give (an upper bound). "
             "Held-out runs are scored on the gold labels only.", ""] + compliance_table(compliance)
    lines += ["", "Verdicts of the labelled notes:", "", "| Labels | " + " | ".join(VERDICTS) + " | redundant | severity wrong |",
              "| --- |" + " --- |" * (len(VERDICTS) + 2)]
    for c in compliance:
        lab = c.get("labelled")
        if lab:
            lines.append(f"| {Path(c['labels']).stem} / {c['report']} | " + " | ".join(str(lab["verdicts"][v]) for v in VERDICTS)
                         + f" | {lab['redundant']} | {lab['severity_wrong']} |")
    lines += ["", "## Retrieval for learner questions", ""] + retrieval_table(retrieval)
    lines += ["", "hit@k: a relevant source in the top k. all@5: every listed source in the top 5. Refuse AUROC: how well the "
              "top retrieval score separates answerable questions from ones the tutorial does not cover (0.5 = not at all). "
              "Words in top 5: what the answering model would read.", ""]
    return "\n".join(lines)


def _grid(base: Variant) -> list[Variant]:
    """One change at a time against ``base``."""
    from dataclasses import replace

    return [base, replace(base, rerank=None), replace(base, query="hist"), replace(base, headers="path"),
            replace(base, chunks="s2b"), replace(base, rerank=RERANKERS["minilm12"]),
            replace(base, rerank=RERANKERS["jina-turbo"]), replace(base, rerank=RERANKERS["bge-m3-int8"]),
            replace(base, embed="BAAI/bge-base-en-v1.5"), replace(base, mix=True)]


def _combos(base: Variant) -> list[Variant]:
    """The single changes that helped, combined."""
    from dataclasses import replace

    m3 = RERANKERS["bge-m3-int8"]
    return [base, replace(base, mix=True), replace(base, rerank=m3), replace(base, chunks="s2b", rerank=m3),
            replace(base, chunks="s2b", rerank=m3, headers="path"), replace(base, chunks="s2b", rerank=m3, mix=True),
            replace(base, headers="path", rerank=m3)]


COMBOS = {"hand-washing": _combos(Variant(corpus="all", query="step")),
          "x1c-wiper-mod": _combos(Variant(corpus="manual+all", query="step"))}

EXPERIMENTS = {
    # The Food Code is the hard case: 1236 chunks, the rule and its annex rationale compete.
    "hand-washing": _grid(Variant(corpus="all", query="step")),
    # The wiper page alone is 3 chunks; inside the 20-page manual it competes with similar pages.
    "x1c-wiper-mod": _grid(Variant(corpus="manual+all", query="step")),
}


def run_experiments(names: list[str], grid: dict | None = None, out: str = "EXPERIMENTS.md") -> str:
    results = []
    for name in names:
        path = DATASETS / f"{name}.questions.yaml"
        for v in (grid or EXPERIMENTS)[name]:
            print(f"[{name}] {v.name}", flush=True)
            results.append(run_retrieval(path, v))
    lines = ["# Retrieval experiments", "", "Written by `python eval/rag_eval.py experiments`. The first row per question set is the "
             "baseline (the compliance stage's retriever with the current step in the query); each other row changes one thing.",
             ""] + retrieval_table(results)
    text = "\n".join(lines) + "\n"
    (RESULTS / out).write_text(text)
    return text


BASELINE_GRID = [Variant(corpus="sop", rerank=None), Variant(corpus="sop"), Variant(corpus="all"), Variant(corpus="all", query="step")]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check")
    c = sub.add_parser("compliance")
    c.add_argument("labels", type=Path)
    c.add_argument("--report", type=Path, help="a compliance.json to score (default: the labelled project's)")
    r = sub.add_parser("retrieval")
    r.add_argument("questions", type=Path)
    r.add_argument("--corpus", choices=["all", "sop", "manual", "manual+all"], default="all")
    r.add_argument("--query", choices=["plain", "step", "hist", "rewrite"], default="plain")
    r.add_argument("--llm", default="ollama:qwen2.5:7b-instruct", help="provider:model for --query rewrite")
    r.add_argument("--rerank-all", action="store_true", help="--query rewrite: re-rank by the best score over all rewrites")
    r.add_argument("--headers", choices=["section", "path", "none"], default="section")
    r.add_argument("--chunks", choices=["base", "s2b"], default="base")
    r.add_argument("--embed", default="BAAI/bge-small-en-v1.5")
    r.add_argument("--rerank", choices=sorted(RERANKERS), default="minilm6")
    r.add_argument("--mix", action="store_true")
    sub.add_parser("review")
    e = sub.add_parser("experiments")
    e.add_argument("names", nargs="*", default=list(EXPERIMENTS))
    e.add_argument("--combos", action="store_true", help="the helpful changes combined -> EXPERIMENTS_COMBOS.md")
    sub.add_parser("all")
    args = ap.parse_args(argv)

    if args.cmd == "check":
        problems = check_datasets()
        print("\n".join(problems) or "datasets ok")
        return 1 if problems else 0
    if args.cmd == "compliance":
        print(json.dumps(run_compliance(args.labels.resolve(), args.report), indent=2, ensure_ascii=False))
        return 0
    if args.cmd == "retrieval":
        v = Variant(args.corpus, args.query, args.headers, args.chunks, args.embed, RERANKERS[args.rerank], args.mix,
                    llm=args.llm, rerank_all=args.rerank_all)
        res = run_retrieval(args.questions.resolve(), v)
        print(json.dumps({k: x for k, x in res.items() if k != "per_question"}, indent=2, ensure_ascii=False))
        return 0

    if args.cmd == "review":
        rows = []
        for p in sorted(DATASETS.glob("*.compliance.yaml")):
            rows += run_review(p)
            for other in load_yaml(p).get("held_out_runs") or []:
                rows += run_review(p, project_dir=other)
        print("\n".join(compliance_table(rows)))
        for row in rows:
            if row["changes"]:
                print(f"\n{Path(row['labels']).stem} / {row['report']}:\n  " + "\n  ".join(row["changes"]))
        return 0
    if args.cmd == "experiments":
        print(run_experiments(args.names, COMBOS, "EXPERIMENTS_COMBOS.md") if args.combos else run_experiments(args.names))
        return 0

    problems = check_datasets()
    if problems:
        print("\n".join(problems))
        return 1
    for p in sorted(DATASETS.glob("*.compliance.yaml")):
        run_compliance(p)
    comp = []
    for p in sorted(DATASETS.glob("*.compliance.yaml")):
        comp += run_review(p)
        for other in load_yaml(p).get("held_out_runs") or []:
            comp += run_review(p, project_dir=other)
    retr = [run_retrieval(p, v) for p in sorted(DATASETS.glob("*.questions.yaml")) for v in BASELINE_GRID]
    text = summary_markdown(comp, retr)
    (RESULTS / "SUMMARY.md").write_text(text)
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
