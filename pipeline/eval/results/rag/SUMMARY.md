# RAG eval summary

Written by `python eval/rag_eval.py all`. Datasets: eval/rag/.

## Compliance notes (recorded runs, and the code-level review applied to them)

`+ review rules`: rag.judge on the recorded notes. `+ gold scope`: the same with the labelled per-step applicability and binding, i.e. what a perfect `compliance_scope` call would give (an upper bound). Held-out runs are scored on the gold labels only.

| Labels | Report | Notes | Correct (labelled) | Conflicts | False conflicts | Critical | False critical | Notes on other-case steps | Notes on silent steps | Inapplicable values pushed | Expected notes | Desired notes | SOP procedure steps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hand-washing.compliance | recorded run | 18 | 56% | 2 | 2 | 5 | 4 | 0 | 0 | 7 | 3/3 | 1/2 | not run |
| hand-washing.compliance | + review rules | 18 | 56% | 0 | 0 | 2 | 2 | 0 | 0 | 7 | 3/3 | 1/2 | not run |
| hand-washing.compliance | + review rules + gold scope | 18 | 56% | 0 | 0 | 0 | 0 | 0 | 0 | 7 | 3/3 | 1/2 | not run |
| x1c-wiper-mod.compliance | recorded run | 13 | 23% | 6 | 6 | 2 | 2 | 5 | 4 | 4 | 2/2 | 0/1 | 6 (ok) |
| x1c-wiper-mod.compliance | + review rules | 9 | 33% | 2 | 2 | 0 | 0 | 4 | 1 | 3 | 2/2 | 0/1 | 6 (ok) |
| x1c-wiper-mod.compliance | + review rules + gold scope | 4 | 75% | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2/2 | 0/1 | 6 (ok) |
| x1c-wiper-mod.compliance | recorded run (projects/x1c-wiper-mod-livestream-a21371) | 20 | - | 11 | 11 | 5 | 5 | 5 | 9 | 4 | 2/2 | 0/1 | 6 (ok) |
| x1c-wiper-mod.compliance | + review rules (projects/x1c-wiper-mod-livestream-a21371) | 11 | - | 4 | 4 | 0 | 0 | 2 | 4 | 2 | 2/2 | 0/1 | 6 (ok) |
| x1c-wiper-mod.compliance | + review rules + gold scope (projects/x1c-wiper-mod-livestream-a21371) | 5 | - | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 2/2 | 0/1 | 6 (ok) |

Verdicts of the labelled notes:

| Labels | correct | partially_supported | unsupported | not_applicable | wrong_step | redundant | severity wrong |
| --- | --- | --- | --- | --- | --- | --- | --- |
| hand-washing.compliance / recorded run | 10 | 1 | 1 | 6 | 0 | 2 | 3 |
| hand-washing.compliance / + review rules | 10 | 1 | 1 | 6 | 0 | 2 | 3 |
| hand-washing.compliance / + review rules + gold scope | 10 | 1 | 1 | 6 | 0 | 2 | 3 |
| x1c-wiper-mod.compliance / recorded run | 3 | 1 | 2 | 5 | 2 | 2 | 2 |
| x1c-wiper-mod.compliance / + review rules | 3 | 1 | 0 | 3 | 2 | 1 | 1 |
| x1c-wiper-mod.compliance / + review rules + gold scope | 3 | 1 | 0 | 0 | 0 | 1 | 0 |

## Retrieval for learner questions

| Questions | Corpus | Query | Headers | Chunks | Embedding | Re-ranker | Mix | Answerable | hit@1 | hit@3 | hit@5 | all@5 | MRR | Refuse AUROC | Words in top 5 | s/query (CPU) | Missed at 5 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hand-washing | sop | plain | section | base | bge-small-en-v1.5 | none | - | 25 | 44% | 56% | 56% | 36% | 0.512 | 0.807 | 892 | 0.052 | h01, h03, h06, h07, h08, h09, h12, h16, h22, h23, h24 |
| hand-washing | sop | plain | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 25 | 40% | 64% | 68% | 48% | 0.55 | 0.867 | 877 | 1.23 | h03, h04, h06, h07, h09, h12, h23, h24 |
| hand-washing | all | plain | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 25 | 48% | 64% | 72% | 44% | 0.597 | 0.907 | 745 | 1.228 | h03, h04, h07, h09, h14, h23, h24 |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 25 | 52% | 72% | 76% | 52% | 0.645 | 0.933 | 756 | 1.23 | h04, h07, h09, h14, h23, h24 |
| x1c-wiper-mod | sop | plain | section | base | bge-small-en-v1.5 | none | - | 9 | 67% | 100% | 100% | 100% | 0.815 | 0.958 | 192 | 0.007 | - |
| x1c-wiper-mod | sop | plain | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 9 | 78% | 100% | 100% | 100% | 0.889 | 1.0 | 192 | 0.031 | - |
| x1c-wiper-mod | all | plain | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 20 | 75% | 85% | 90% | 70% | 0.82 | 0.938 | 307 | 0.244 | x02, x20 |
| x1c-wiper-mod | all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 20 | 90% | 95% | 95% | 80% | 0.932 | 0.988 | 312 | 0.258 | x02 |

hit@k: a relevant source in the top k. all@5: every listed source in the top 5. Refuse AUROC: how well the top retrieval score separates answerable questions from ones the tutorial does not cover (0.5 = not at all). Words in top 5: what the answering model would read.
