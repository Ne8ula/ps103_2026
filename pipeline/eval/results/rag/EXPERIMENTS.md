# Retrieval experiments

Written by `python eval/rag_eval.py experiments`. The first row per question set is the baseline (the compliance stage's retriever with the current step in the query); each other row changes one thing.

| Questions | Corpus | Query | Headers | Chunks | Embedding | Re-ranker | Mix | Answerable | hit@1 | hit@3 | hit@5 | all@5 | MRR | Refuse AUROC | Words in top 5 | Missed at 5 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| x1c-wiper-mod | manual+all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 20 | 85% | 95% | 95% | 75% | 0.898 | 0.762 | 376 | x02 |
| x1c-wiper-mod | manual+all | step | section | base | bge-small-en-v1.5 | none | - | 20 | 80% | 90% | 90% | 65% | 0.865 | 0.606 | 360 | x02, x07 |
| x1c-wiper-mod | manual+all | hist | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 20 | 85% | 95% | 95% | 75% | 0.898 | 0.762 | 376 | x02 |
| x1c-wiper-mod | manual+all | step | path | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 20 | 90% | 95% | 100% | 85% | 0.929 | 0.75 | 366 | - |
| x1c-wiper-mod | manual+all | step | section | s2b | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 20 | 85% | 95% | 95% | 75% | 0.89 | 0.775 | 379 | x02 |
| x1c-wiper-mod | manual+all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-12-v2 | - | 20 | 75% | 95% | 95% | 75% | 0.839 | 0.838 | 381 | x02 |
| x1c-wiper-mod | manual+all | step | section | base | bge-small-en-v1.5 | jina-reranker-v1-turbo-en | - | 20 | 75% | 85% | 90% | 65% | 0.827 | 0.912 | 360 | x02, x07 |
| x1c-wiper-mod | manual+all | step | section | base | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 20 | 80% | 95% | 100% | 80% | 0.871 | 0.963 | 387 | - |
| x1c-wiper-mod | manual+all | step | section | base | bge-base-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 20 | 85% | 95% | 95% | 75% | 0.898 | 0.762 | 376 | x02 |
| x1c-wiper-mod | manual+all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | yes | 20 | 85% | 95% | 95% | 75% | 0.898 | 0.762 | 367 | x02 |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 25 | 52% | 72% | 76% | 52% | 0.645 | 0.933 | 756 | h04, h07, h09, h14, h23, h24 |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | none | - | 25 | 60% | 76% | 80% | 56% | 0.7 | 0.88 | 819 | h07, h09, h22, h23, h24 |
| hand-washing | all | hist | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 25 | 52% | 72% | 76% | 52% | 0.645 | 0.933 | 756 | h04, h07, h09, h14, h23, h24 |
| hand-washing | all | step | path | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 25 | 52% | 72% | 72% | 52% | 0.64 | 0.92 | 810 | h04, h07, h09, h14, h22, h23, h24 |
| hand-washing | all | step | section | s2b | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 25 | 52% | 72% | 88% | 72% | 0.661 | 0.96 | 937 | h07, h22, h24 |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-12-v2 | - | 25 | 52% | 76% | 80% | 64% | 0.658 | 0.907 | 845 | h04, h07, h22, h23, h24 |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | jina-reranker-v1-turbo-en | - | 25 | 48% | 68% | 72% | 56% | 0.603 | 0.987 | 677 | h04, h07, h09, h14, h22, h23, h24 |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 25 | 56% | 84% | 88% | 68% | 0.701 | 1.0 | 876 | h07, h22, h24 |
| hand-washing | all | step | section | base | bge-base-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 25 | 52% | 72% | 76% | 52% | 0.645 | 0.933 | 772 | h04, h07, h09, h14, h23, h24 |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | yes | 25 | 52% | 72% | 76% | 52% | 0.645 | 0.933 | 735 | h04, h07, h09, h14, h23, h24 |
