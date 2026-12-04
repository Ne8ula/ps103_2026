"""Score the learner chat (tutorialgen/chat.py, POST /projects/{id}/chat) on the learner question sets.

    python eval/chat_eval.py --llm gemini:gemini-3-flash-preview     # -> results/rag/CHAT.md

Each question of eval/rag/*.questions.yaml goes through ``answer_question`` as the endpoint calls it
(its step as ``step_id``, its ``history`` as earlier user turns). The project is the newest finished
re-run copy in eval/.cache/llm-runs/ when there is one (it holds the files LFS and copyright keep out
of the checkout, and the chat files it writes stay out of the repo), else the recorded project.

Per answerable question: answered (answerable true), cites a gold source (a cited chunk holds a gold
quote, or is the gold step / expert answer), and the answer holds one of ``answer_any``. Per question
that should be refused: refused (answerable false).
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

from tutorialgen.chat import ChatRequest, ChatTurn, answer_question, prepare  # noqa: E402
from tutorialgen.project import Project  # noqa: E402
from tutorialgen.rag import quote_in_text  # noqa: E402


def project_for(qset: dict) -> Path:
    name = Path(qset["project"]).name
    copies = sorted((p for p in (CACHE / "llm-runs").glob(f"{name}.*") if (p / "compliance" / "index" / "manifest.json").exists()
                     and not p.name.rsplit(".", 1)[1].startswith("dry")), key=lambda p: p.stat().st_mtime, reverse=True)
    return copies[0] if copies else PIPELINE / qset["project"]


def _gold_cited(item: dict, cited: list[str], texts: dict[str, str]) -> bool:
    for s in item.get("sources", []):
        if isinstance(s, dict):
            if any(not c.startswith(("step:", "expert:")) and quote_in_text(s["sop"], texts.get(c, ""), min_chars=8) for c in cited):
                return True
        elif s in cited:
            return True
    return False


def run_set(path: Path, llm: str) -> dict:
    qset = load_yaml(path)
    root = project_for(qset)
    project = Project(root)
    provider, model = llm.split(":", 1)
    config = project.config({"llm": {"provider": provider, "model": model, "fallback_models": [], "timeout_s": 180}})
    t0 = time.perf_counter()
    ready = prepare(project, config)
    setup = time.perf_counter() - t0
    texts = {**{c.id: c.text for c in ready.parents.values()}, **{c.id: c.text for c in ready.retriever.index.chunks}}
    rows = []
    for item in qset["questions"]:
        req = ChatRequest(question=item["q"], step_id=item.get("step"),
                          history=[ChatTurn(role="user", text=h) for h in item.get("history") or []])
        t0 = time.perf_counter()
        res = answer_question(project, req, config)
        secs = time.perf_counter() - t0
        cited = [c.chunk_id for c in res.citations]
        row = {"id": item["id"], "q": item["q"], "refuse": bool(item.get("refuse")), "answerable": res.answerable,
               "answer": res.answer, "cited": cited, "step_refs": res.step_refs, "seconds": round(secs, 1)}
        if not item.get("refuse"):
            row["gold_cited"] = _gold_cited(item, cited, texts)
            row["keyword"] = any(k.lower() in res.answer.lower() for k in item.get("answer_any", []))
        rows.append(row)
        mark = "refused" if not res.answerable else "answered"
        print(f"{qset['name']:>14} {item['id']:>4} {mark:<8} gold={row.get('gold_cited', '-')!s:<5} kw={row.get('keyword', '-')!s:<5} "
              f"{secs:5.1f}s  {res.answer[:70]}", flush=True)
    return {"set": qset["name"], "project": str(root.relative_to(PIPELINE)), "llm": llm, "setup_seconds": round(setup, 1),
            "rows": rows}


def summary(r: dict) -> list[str]:
    ans = [x for x in r["rows"] if not x["refuse"]]
    ref = [x for x in r["rows"] if x["refuse"]]
    answered = [x for x in ans if x["answerable"]]
    called = [x["seconds"] for x in r["rows"] if x["seconds"] > 0.2]
    return [r["set"], r["llm"], f"{len(answered)}/{len(ans)}",
            f"{sum(x['gold_cited'] for x in answered)}/{len(answered)}", f"{sum(x['keyword'] for x in answered)}/{len(answered)}",
            f"{sum(not x['answerable'] for x in ref)}/{len(ref)}",
            f"{sorted(called)[len(called) // 2]:.1f}" if called else "cached"]


def write(results: list[dict]) -> None:
    head = ["Questions", "LLM", "Answered", "Answer cites a gold source", "Answer has the expected keyword",
            "Uncovered questions refused", "Median s/question"]
    lines = ["# Learner chat (POST /projects/{id}/chat)", "",
             "Written by `python eval/chat_eval.py`. Each question of `eval/rag/*.questions.yaml` goes through "
             "`tutorialgen.chat.answer_question` as the endpoint calls it. Gold source and keyword checks are lenient "
             "proxies (a gold quote in a cited chunk; one expected keyword in the answer), not a reading of each answer.", "",
             "| " + " | ".join(head) + " |", "|" + " --- |" * len(head), *("| " + " | ".join(summary(r)) + " |" for r in results), ""]
    for r in results:
        lines += [f"## {r['set']} / {r['llm']}", "", f"Project: `{r['project']}`; corpus setup {r['setup_seconds']} s.", "",
                  "| Id | Question | Answered | Gold cited | Keyword | Answer |", "|" + " --- |" * 6]
        for x in r["rows"]:
            exp = "refuse" if x["refuse"] else ""
            ok = (not x["answerable"]) if x["refuse"] else None
            lines.append(f"| {x['id']} | {x['q'].replace('|', '/')} | {'yes' if x['answerable'] else 'no'}{' ✓' if ok else ' ✗' if ok is False else ''}"
                         f"{' (' + exp + ')' if exp else ''} | {x.get('gold_cited', '-')} | {x.get('keyword', '-')} | "
                         f"{x['answer'].replace('|', '/').replace(chr(10), ' ')} |")
        lines.append("")
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "CHAT.md").write_text("\n".join(lines) + "\n")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--llm", default="gemini:gemini-3-flash-preview", help="provider:model")
    ap.add_argument("sets", nargs="*", type=Path, help="question sets (default: all)")
    args = ap.parse_args(argv)
    runs = RESULTS / "runs"
    runs.mkdir(parents=True, exist_ok=True)
    for path in args.sets or sorted(DATASETS.glob("*.questions.yaml")):
        res = run_set(path, args.llm)
        (runs / f"chat.{res['set']}.{args.llm.replace(':', '_').replace('/', '_')}.json").write_text(json.dumps(res, indent=1))
    write([json.loads(p.read_text()) for p in sorted(runs.glob("chat.*.json"))])
    print((RESULTS / "CHAT.md").read_text().split("\n## ")[0])
    return 0


if __name__ == "__main__":
    sys.exit(main())
