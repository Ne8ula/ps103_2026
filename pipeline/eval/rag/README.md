# RAG Eval Sets

Hand-labelled data for measuring the compliance stage and, later, the learner chatbox. Scored by
[`../rag_eval.py`](../rag_eval.py); results go to `../results/rag/` (`SUMMARY.md` is the overview).

| File | What it labels | Size |
|---|---|---|
| `x1c-wiper-mod.compliance.yaml` | Gold per step + verdicts on the 13 notes of the reviewed X1C run; a second run held out | 22 steps, 13 notes |
| `hand-washing.compliance.yaml` | Gold per step + verdicts on the 18 notes of the Gemini hand-washing run | 4 steps, 18 notes |
| `x1c-wiper-mod.questions.yaml` | Learner questions with expected sources; 4 the tutorial does not cover | 24 questions |
| `hand-washing.questions.yaml` | Learner questions against the 668-page Food Code; 3 not covered | 28 questions |

All four are drafts written on 2 Dec 2026 and need a second reviewer. Add the examples the RAG's
author found weak, and keep each label's `reason`, so a disagreement can be settled from the file.

## Run

```bash
cd pipeline
python samples/fetch.py            # the Bambu wiki page (not committed: copyright)
python eval/fetch_corpora.py       # 20 Bambu X1 maintenance pages for --corpus manual (eval/.cache, not committed)
python eval/rag_eval.py check      # every id and quote in the datasets resolves
python eval/rag_eval.py review     # the code-level review (tutorialgen/rag/judge.py) on the recorded runs, no LLM
python eval/rag_eval.py experiments  # retrieval grid, one change at a time -> results/rag/EXPERIMENTS.md
python eval/rag_eval.py all        # compliance + review + baseline retrieval -> results/rag/SUMMARY.md
# with a local LLM (ollama serve; ollama pull qwen2.5:7b-instruct):
python eval/rag_eval.py retrieval eval/rag/hand-washing.questions.yaml --query rewrite  # -> results/rag/REWRITE.md
python eval/rerun_compliance.py projects/hand-washing-gemini-7c839f --tag qwen7b   # compliance stage on a copy
```

The retrieval runs need `fastembed` (models download once into `pipeline/models/`). Embedding the
Food Code takes about 5 minutes on CPU per embedding setting, once: vectors are cached in
`eval/.cache/` (gitignored). With the LFS file missing, put the PDF and the committed index vectors there:
`curl -L -o eval/.cache/fda-food-code-2022.pdf https://www.fda.gov/media/164194/download` (the URL in samples/samples.json)
and
`curl -L -o eval/.cache/hand-washing-index-embeddings.npy https://media.githubusercontent.com/media/Ne8ula/ps103_2026/main/pipeline/projects/hand-washing-sfdph-a3c265/compliance/index/embeddings.npy`
(or `git lfs pull`).

To score a new compliance run against the same gold labels:
`python eval/rag_eval.py compliance eval/rag/x1c-wiper-mod.compliance.yaml --report <project>/compliance/compliance.json`.
Other recorded runs on the same steps go under `held_out_runs:` in the labels file; `review` and `all`
score them on the gold labels only.

## Compliance labels

**Gold** labels do not depend on note ids, so any run can be scored:

| Field | Meaning | Metric |
|---|---|---|
| `steps.<id>.applies` | `full`, `partial`, `other_case` (the SOP describes this action for another case: other hardware, another audience), `silent` | notes and critical notes on `other_case` / `silent` steps |
| `valid_conflicts` | the only conflicts that are real (keyword + steps) | false conflicts = every other conflict |
| `expected_notes` | findings that must appear on those steps (keywords) | expected notes found |
| `desired_notes` | good to have, e.g. "the SOP covers the stock part, not this mod" | reported apart |
| `inapplicable_values` | SOP values that must not be pushed onto this video (keywords) | inapplicable values pushed |
| `expected_procedure_steps` | how many steps the SOP's own procedure has | procedure extracted ok |

Keyword matching is crude on purpose: it is cheap, transparent and stable across runs. When a new
run's wording slips past it, add the keyword and say so in the commit.

**Note verdicts** apply to the recorded run only (ids change when the stage re-runs):
`correct`, `partially_supported` (part of the claim is not in the cited text), `unsupported` (the
cited text does not say it), `not_applicable` (true for the SOP's case, not this video's),
`wrong_step` (true for the job, not this step). Flags: `conflict_valid`, `severity_ok`, `kind_ok`,
`redundant`, `scope_dependent` (the verdict flips if the audience changes).

## Question sets

Each question names the step the learner is on, the sources a good answer draws on and keywords a
correct answer contains. Sources follow the learner-assistant design's evidence index: `step:s05`
(tutorial step), `expert:q002` (the expert's answer to that pipeline question), and for the SOP a
quote, `{sop: "Rinse under clean, running warm water"}`: any SOP chunk containing the quote counts.
Quotes, not chunk ids, so the labels survive re-chunking (small-to-big, other chunk sizes, another
corpus). Keep a quote inside one sentence and specific enough to point at the passage that answers.
`refuse: true` marks questions nothing in the tutorial answers; the chatbox should say so and route
them to the tutorial maker. `history` holds earlier turns for follow-ups ("And the scrubbing part?").

Today they measure retrieval (`retrieval`, `experiments`): the corpus (`sop`, `all` = SOP + steps +
expert answers, `manual` = the 20-page Bambu manual in place of the one page), the query (`plain`,
`step` = + current step title, `hist` = + the previous turn), the header embedded with each chunk
(`section`, `path` = document > heading path > section), the chunking (`base` 300 words, `s2b` =
80-word children retrieved, parents returned), the embedding model, the re-ranker, and `mix` (every
evidence source keeps a place in the top 5). Once the chatbox exists, the same files score its answers
(sources cited, `answer_any`, refusals).

The X1C SOP alone is 3 chunks, so use `--corpus manual+all` for it: inside the 20-page manual the
wiper page competes with near neighbours (cleaning the wipe area, hotend, cutter). The Food Code set
is the hard retrieval test.
