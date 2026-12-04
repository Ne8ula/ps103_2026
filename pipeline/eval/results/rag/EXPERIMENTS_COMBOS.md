# Retrieval experiments

Written by `python eval/rag_eval.py experiments`. The first row per question set is the baseline (the compliance stage's retriever with the current step in the query); each other row changes one thing.

| Questions | Corpus | Query | Headers | Chunks | Embedding | Re-ranker | Mix | Answerable | hit@1 | hit@3 | hit@5 | all@5 | MRR | Refuse AUROC | Words in top 5 | s/query (CPU) | Missed at 5 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| x1c-wiper-mod | manual+all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 20 | 85% | 95% | 95% | 75% | 0.898 | 0.762 | 376 | 0.46 | x02 |
| x1c-wiper-mod | manual+all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | yes | 20 | 85% | 95% | 95% | 75% | 0.898 | 0.762 | 364 | 0.444 | x02 |
| x1c-wiper-mod | manual+all | step | section | base | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 20 | 80% | 95% | 100% | 80% | 0.871 | 0.963 | 387 | 5.762 | - |
| x1c-wiper-mod | manual+all | step | section | s2b | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 20 | 80% | 95% | 100% | 80% | 0.871 | 0.963 | 392 | 6.468 | - |
| x1c-wiper-mod | manual+all | step | path | s2b | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 20 | 80% | 100% | 100% | 85% | 0.883 | 0.9 | 368 | 7.291 | - |
| x1c-wiper-mod | manual+all | step | section | s2b | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | yes | 20 | 80% | 95% | 100% | 85% | 0.871 | 0.963 | 392 | 6.431 | - |
| x1c-wiper-mod | manual+all | step | path | base | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 20 | 80% | 100% | 100% | 85% | 0.9 | 0.912 | 359 | 6.483 | - |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | - | 25 | 52% | 72% | 76% | 52% | 0.645 | 0.933 | 756 | 1.154 | h04, h07, h09, h14, h23, h24 |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | ms-marco-MiniLM-L-6-v2 | yes | 25 | 52% | 72% | 76% | 52% | 0.645 | 0.933 | 735 | 1.153 | h04, h07, h09, h14, h23, h24 |
| hand-washing | all | step | section | base | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 25 | 56% | 84% | 88% | 68% | 0.701 | 1.0 | 876 | 11.406 | h07, h22, h24 |
| hand-washing | all | step | section | s2b | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 25 | 56% | 84% | 88% | 68% | 0.717 | 1.0 | 912 | 7.949 | h07, h22, h24 |
| hand-washing | all | step | path | s2b | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 25 | 56% | 80% | 92% | 68% | 0.708 | 1.0 | 917 | 8.723 | h07, h24 |
| hand-washing | all | step | section | s2b | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | yes | 25 | 56% | 84% | 88% | 68% | 0.716 | 1.0 | 882 | 7.232 | h07, h22, h24 |
| hand-washing | all | step | path | base | bge-small-en-v1.5 | bge-reranker-v2-m3-int8 | - | 25 | 56% | 84% | 84% | 72% | 0.697 | 1.0 | 874 | 12.622 | h07, h14, h22, h24 |
