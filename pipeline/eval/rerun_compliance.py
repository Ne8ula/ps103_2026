"""Re-run the compliance stage of a recorded project on a copy, with another LLM or other settings.

    python eval/rerun_compliance.py demo/capture/home/x1c-wiper-mod-livestream-a21371 --tag new \\
        --llm ollama:qwen2.5:7b-instruct [--set scope_check=false ...] [--code <other pipeline checkout>]

The copy goes to eval/.cache/llm-runs/<project name>.<tag>/ (gitignored); the recorded project is not
touched. The copy's LLM cache is emptied, so nothing is replayed from the recorded run. Files Git LFS
or copyright keep out of the checkout are filled from eval/.cache: the Bambu page (samples/fetch.py)
and the Food Code index vectors (see eval/rag/README.md). ``--code`` runs another checkout of
tutorialgen (e.g. a worktree at the commit before a change), for a before/after with the same model.
``--reuse <tag>`` starts the copy's LLM cache from an earlier re-run's, so the calls whose prompts did not
change are replayed and only new or changed ones go to the model (e.g. a new review step).
Score the result with ``python eval/rag_eval.py compliance <labels> --report <copy>/compliance/compliance.json``.
"""

from __future__ import annotations

import argparse
import json
import logging
import shutil
import sys
import time
from pathlib import Path

PIPELINE = Path(__file__).resolve().parents[1]
CACHE = PIPELINE / "eval" / ".cache"


def _value(text: str):
    low = text.lower()
    if low in ("true", "false"):
        return low == "true"
    try:
        return int(text)
    except ValueError:
        try:
            return float(text)
        except ValueError:
            return text


def prepare(src: Path, tag: str, reuse: str | None = None) -> Path:
    dest = CACHE / "llm-runs" / f"{src.name}.{tag}"
    if dest.exists():
        shutil.rmtree(dest)
    ignore = shutil.ignore_patterns("*.mp4", "*.webm", "*.mov", "render", "hands", "llm_cache")
    shutil.copytree(src, dest, ignore=ignore)
    if reuse:
        shutil.copytree(CACHE / "llm-runs" / f"{src.name}.{reuse}" / "llm_cache", dest / "llm_cache")
    else:
        (dest / "llm_cache").mkdir()
    manifest = json.loads((dest / "project.json").read_text())
    for doc in manifest.get("documents", []):
        path = dest / doc["path"]
        for candidate in (PIPELINE / "samples" / "data" / doc["name"], CACHE / doc["name"]):
            if candidate.exists() and candidate.stat().st_size > 400 and (not path.exists() or path.stat().st_size < 400):
                path.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(candidate, path)
    vectors = dest / "compliance" / "index" / "embeddings.npy"
    if vectors.exists() and vectors.stat().st_size < 400:  # LFS pointer
        cached = sorted(CACHE.glob("hand-washing-index-embeddings*.npy")) if "hand-washing" in src.name else []
        if cached:
            shutil.copy(cached[0], vectors)
        else:
            vectors.unlink()
    return dest


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("project", type=Path)
    ap.add_argument("--tag", required=True)
    ap.add_argument("--llm", default="ollama:qwen2.5:7b-instruct", help="provider:model")
    ap.add_argument("--set", action="append", default=[], help="compliance setting, e.g. scope_check=false")
    ap.add_argument("--reuse", help="tag of an earlier re-run whose LLM answers to replay")
    ap.add_argument("--code", type=Path, help="pipeline directory whose tutorialgen to run (default: this one)")
    args = ap.parse_args(argv)

    sys.path.insert(0, str((args.code or PIPELINE).resolve()))
    from tutorialgen.config import Config
    from tutorialgen.llm import CachedLLM, make_provider
    from tutorialgen.project import Project
    from tutorialgen.stages import StageContext
    from tutorialgen.stages import compliance

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    dest = prepare((PIPELINE / args.project).resolve() if not args.project.is_absolute() else args.project, args.tag, args.reuse)
    provider, model = args.llm.split(":", 1)
    overrides = {"llm": {"provider": provider, "model": model, "fallback_models": [], "timeout_s": 600 if provider == "ollama" else 180},
                 "compliance": {k: _value(v) for k, v in (s.split("=", 1) for s in args.set)}}
    project = Project.load(dest)
    config = Config.load(dest / "config.yaml", overrides)
    ctx = StageContext(project=project, config=config, llm=CachedLLM(make_provider(config), project.path("llm_cache")),
                       log=logging.getLogger("rerun.compliance"))
    t0 = time.perf_counter()
    compliance.run(ctx)
    print(f"{dest / 'compliance' / 'compliance.json'} ({time.perf_counter() - t0:.0f}s, code {args.code or 'this checkout'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
