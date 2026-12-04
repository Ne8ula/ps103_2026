# LLM query rewriting (negative result)

`python eval/rag_eval.py retrieval <questions> --query rewrite [--rerank-all]` asks a local LLM
(default `ollama:qwen2.5:7b-instruct`, prompt `tutorialgen/prompts/learner_query_rewrite.md`) for a
standalone question plus 2-3 queries in the documents' vocabulary. The step query and the rewrites
are fused as facets (RRF); the re-ranker scores the standalone question plus the step title
(`--rerank-all`: the best score over the question and every rewrite). Rewrites are cached in
`eval/.cache/llm_cache_rewrite`; each run's rewrites are in `runs/*.rewrite-*.json` (`rewrite` field).

| Questions | Setup | hit@1 | hit@5 | all@5 | MRR | Refuse AUROC | s/query | Missed at 5 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hand-washing | baseline (step query, MiniLM-L6) | 52% | 76% | 52% | 0.645 | 0.933 | 1.2 | h04, h07, h09, h14, h23, h24 |
| hand-washing | + rewrite | 56% | 80% | 56% | 0.672 | 0.853 | 6.0 | h04, h07, h09, h23, h24 |
| hand-washing | + rewrite, best score over rewrites | 52% | 76% | 44% | 0.622 | 0.893 | 5.0 | h03, h04, h07, h10, h23, h24 |
| hand-washing | small-to-big (s2b) | 52% | 88% | 72% | 0.661 | 0.960 | ~1 | h07, h22, h24 |
| hand-washing | s2b + rewrite | 56% | 88% | 72% | 0.703 | 0.853 | 0.9* | h07, h22, h24 |
| hand-washing | s2b + rewrite, best score over rewrites | 48% | 80% | 64% | 0.612 | 0.893 | 3.3* | h03, h07, h10, h23, h24 |
| hand-washing | s2b + rewrite + bge-reranker-v2-m3 | 60% | 88% | 64% | 0.732 | 1.000 | 8.6* | h07, h22, h24 |
| x1c-wiper-mod | baseline (manual+all, step query) | 85% | 95% | 75% | 0.898 | 0.762 | 0.5 | x02 |
| x1c-wiper-mod | + rewrite | 80% | 90% | 65% | 0.848 | 0.725 | 4.4 | x02, x07 |
| x1c-wiper-mod | + rewrite, best score over rewrites | 60% | 90% | 60% | 0.731 | 0.787 | 2.2* | x02, x07 |
| x1c-wiper-mod | bge-reranker-v2-m3 | 80% | 100% | 80% | 0.871 | 0.963 | 5.8 | - |
| x1c-wiper-mod | + rewrite + bge-reranker-v2-m3 | 85% | 95% | 70% | 0.887 | 0.825 | 7.4 | x07 |

\* rewrites already cached from an earlier run, so the time is mostly the re-ranker.

Conclusion: no. Rewriting gains at most one question where small-to-big already gains three, loses
questions on the X1C set, makes "no answer" harder to detect (AUROC 0.93 -> 0.85), and adds 4-6 s
of LLM time per question on an M4. Scoring every rewrite with the cross-encoder is worse still: the
broader rewrites ("food safety procedures") pull general passages to the top. The misses left are
not vocabulary the rewrite fixes: for h07 ("How much soap?") the rewrite does say "amount of
cleaning compound", but the re-ranker still prefers passages about soap. For h24 ("What order do the
steps go in?", no step) the rewrite has no context and drifts to food-service operations. Not wired
into the learner chat.
