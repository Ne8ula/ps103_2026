# Compliance stage with a local LLM

Written by `python eval/score_llm_runs.py` from the re-runs in `eval/.cache/llm-runs/` (`eval/rerun_compliance.py`, Ollama on an M4 MacBook, 24 GB). `before` runs the code at the last commit, `after*` this checkout at four points of 3 Dec 2026. Gold checks only (see the script's docstring).

- `before`: the code at the last commit (no scope check, no review).
- `after`: scope check, expert answers, review rules; procedure prompt decoupled from applicability.
- `after2`: + step-prompt rules (expert answers are not documents; no "nothing applies" findings), home-step rule for references, empty-finding rule.
- `after3`: + coverage judged by the action, not the audience (audience is `binding`); a caution must name a hazard, otherwise it is a requirement.
- `after4`: + the entailment check (`rag/support.py`, one call per note that survives the review); the other calls are replayed from `after3` (`rerun_compliance.py --reuse after3`). Off by default (see SUPPORT.md).
- `gemini-after`: the current code (as `after3`) with Gemini (gemini-3-flash-preview, the model that served the recorded runs) in place of Qwen.
- `gemini-after2`: + when the documents do not bind the video, the step prompt names what they cover and rules out findings that exist only in their own setting; a requirement naming a hazard on an uncovered step becomes a caution instead of being dropped. Gemini as `gemini-after`; the step prompt change is not yet re-run with Qwen.

| Set | Run | Notes | Conflicts (false) | Critical (false) | On other-case steps | On silent steps | Inapplicable values | Expected notes | Desired notes | Procedure steps | Scope: relation / binding (gold) | Coverage calls agree (covered or not) | Review changes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hand-washing | gemini-after | 14 | 0 (0) | 0 (0) | 0 | 0 | 3 | 3/3 | 0/2 | 10 | partly / False (False) | 2/4 (3/4) | 5 |
| hand-washing | gemini-after2 | 13 | 0 (0) | 0 (0) | 0 | 0 | 0 | 3/3 | 0/2 | 10 | partly / False (False) | 2/4 (3/4) | 3 |
| hand-washing | gemini (recorded, no review) | 18 | 2 (2) | 5 (4) | 0 | 0 | 7 | 3/3 | 1/2 | not run | - | - | 0 |
| hand-washing | qwen14b-after | 6 | 0 (0) | 0 (0) | 0 | 0 | 1 | 1/3 | 1/2 | 6 | different / False (False) | 0/4 (0/4) | 1 |
| hand-washing | qwen14b-after3 | 5 | 0 (0) | 0 (0) | 0 | 0 | 0 | 2/3 | 0/2 | 3 | partly / False (False) | 1/4 (3/4) | 3 |
| hand-washing | qwen14b-before | 9 | 0 (0) | 1 (0) | 0 | 0 | 0 | 2/3 | 1/2 | 2 | - | - | 0 |
| hand-washing | qwen7b-after | 3 | 0 (0) | 0 (0) | 0 | 0 | 0 | 0/3 | 0/2 | 4 | different / False (False) | 0/4 (3/4) | 5 |
| hand-washing | qwen7b-after2 | 1 | 0 (0) | 0 (0) | 0 | 0 | 0 | 0/3 | 0/2 | 4 | same / False (False) | 0/4 (0/4) | 6 |
| hand-washing | qwen7b-after3 | 1 | 0 (0) | 0 (0) | 0 | 0 | 0 | 0/3 | 0/2 | 4 | partly / False (False) | 1/4 (3/4) | 1 |
| hand-washing | qwen7b-before | 4 | 0 (0) | 0 (0) | 0 | 0 | 0 | 0/3 | 1/2 | 3 | - | - | 0 |
| x1c-wiper-mod | gemini-after | 7 | 0 (0) | 0 (0) | 0 | 1 | 0 | 0/2 | 1/1 | 8 | partly / False (True) | 17/22 (21/22) | 10 |
| x1c-wiper-mod | gemini-after2 | 8 | 0 (0) | 0 (0) | 0 | 1 | 0 | 2/2 | 1/1 | 8 | partly / False (True) | 17/22 (21/22) | 17 |
| x1c-wiper-mod | gemini (recorded, no review) | 13 | 6 (6) | 2 (2) | 5 | 4 | 4 | 2/2 | 0/1 | 6 | - | - | 0 |
| x1c-wiper-mod | qwen14b-after | 13 | 0 (0) | 0 (0) | 2 | 3 | 0 | 1/2 | 1/1 | 4 | different / False (True) | 13/22 (14/22) | 7 |
| x1c-wiper-mod | qwen14b-after3 | 8 | 0 (0) | 0 (0) | 0 | 3 | 0 | 2/2 | 1/1 | 5 | partly / False (True) | 12/22 (16/22) | 12 |
| x1c-wiper-mod | qwen14b-before | 15 | 0 (0) | 6 (4) | 1 | 7 | 0 | 2/2 | 0/1 | 1 | - | - | 0 |
| x1c-wiper-mod | qwen7b-after | 10 | 0 (0) | 0 (0) | 0 | 2 | 0 | 1/2 | 1/1 | 0 | different / False (True) | 3/22 (13/22) | 2 |
| x1c-wiper-mod | qwen7b-after2 | 10 | 0 (0) | 0 (0) | 1 | 3 | 0 | 1/2 | 1/1 | 0 | different / False (True) | 5/22 (10/22) | 2 |
| x1c-wiper-mod | qwen7b-after3 | 9 | 0 (0) | 0 (0) | 1 | 2 | 1 | 1/2 | 1/1 | 0 | partly / False (True) | 1/22 (12/22) | 9 |
| x1c-wiper-mod | qwen7b-before | 5 | 0 (0) | 0 (0) | 1 | 0 | 1 | 1/2 | 0/1 | 0 | - | - | 0 |

- **hand-washing / gemini-after**: values from another case: establishment handwashing-sink rules (c-s01-3), towel provision at establishment sinks (c-s03-2), washing exposed portions of the arms (c-s02-4) — coverage calls that differ from gold: s01:full≠partial, s04:silent≠partial
- **hand-washing / gemini-after2**: coverage calls that differ from gold: s01:full≠partial, s04:silent≠partial
- **hand-washing / gemini (recorded, no review)**: values from another case: establishment handwashing-sink rules (c-s01-3), establishment handwashing-sink rules (c-s02-4), establishment handwashing-sink rules (c-s04-1), establishment handwashing-sink rules (c-global-1), towel provision at establishment sinks (c-s03-1), antiseptic drug approval rules (c-s04-2), washing exposed portions of the arms (c-global-2)
- **hand-washing / qwen14b-after**: expected but missing: rinse under clean running warm water; remove soil from under the fingernails — values from another case: establishment handwashing-sink rules (c-s01-3) — coverage calls that differ from gold: s01:other_case≠partial, s02:other_case≠partial, s03:other_case≠partial, s04:other_case≠partial
- **hand-washing / qwen14b-after3**: expected but missing: remove soil from under the fingernails — coverage calls that differ from gold: s01:full≠partial, s03:full≠partial, s04:silent≠partial
- **hand-washing / qwen14b-before**: expected but missing: remove soil from under the fingernails
- **hand-washing / qwen7b-after**: expected but missing: rinse under clean running warm water; remove soil from under the fingernails; use a paper towel on the faucet or door to avoid recontaminating hands — coverage calls that differ from gold: s01:full≠partial, s02:full≠partial, s03:full≠partial, s04:other_case≠partial
- **hand-washing / qwen7b-after2**: expected but missing: rinse under clean running warm water; remove soil from under the fingernails; use a paper towel on the faucet or door to avoid recontaminating hands — coverage calls that differ from gold: s01:other_case≠partial, s02:other_case≠partial, s03:other_case≠partial, s04:other_case≠partial
- **hand-washing / qwen7b-after3**: expected but missing: rinse under clean running warm water; remove soil from under the fingernails; use a paper towel on the faucet or door to avoid recontaminating hands — coverage calls that differ from gold: s01:full≠partial, s03:other_case≠partial, s04:full≠partial
- **hand-washing / qwen7b-before**: expected but missing: rinse under clean running warm water; remove soil from under the fingernails; use a paper towel on the faucet or door to avoid recontaminating hands
- **x1c-wiper-mod / gemini-after**: expected but missing: power off before working inside the printer; check the wiper and screws are properly seated — coverage calls that differ from gold: s09:other_case≠silent, s10:other_case≠silent, s11:other_case≠silent, s13:partial≠silent, s17:silent≠other_case
- **x1c-wiper-mod / gemini-after2**: coverage calls that differ from gold: s09:other_case≠silent, s10:other_case≠silent, s11:other_case≠silent, s13:partial≠silent, s17:silent≠other_case
- **x1c-wiper-mod / gemini (recorded, no review)**: values from another case: the stock one-screw count (c-s16-2), the stock one-screw count (c-s17-2), the stock H2.0 Allen key (c-s16-1), the stock H2.0 Allen key (c-s17-1)
- **x1c-wiper-mod / qwen14b-after**: expected but missing: check the wiper and screws are properly seated — coverage calls that differ from gold: s09:partial≠silent, s10:partial≠silent, s11:partial≠silent, s12:silent≠partial, s14:silent≠partial, s15:partial≠silent, s16:partial≠other_case, s17:silent≠other_case, s20:silent≠partial
- **x1c-wiper-mod / qwen14b-after3**: coverage calls that differ from gold: s05:other_case≠silent, s06:other_case≠silent, s09:partial≠silent, s10:partial≠silent, s11:partial≠silent, s13:partial≠silent, s15:partial≠silent, s16:silent≠other_case, s17:silent≠other_case, s20:silent≠partial
- **x1c-wiper-mod / qwen7b-after**: expected but missing: check the wiper and screws are properly seated — coverage calls that differ from gold: s03:other_case≠silent, s04:other_case≠silent, s05:partial≠silent, s06:full≠silent, s07:other_case≠silent, s08:full≠silent, s09:full≠silent, s10:other_case≠silent, s11:other_case≠silent, s12:other_case≠partial, s13:other_case≠silent, s14:other_case≠partial, s15:full≠silent, s16:full≠other_case, s18:other_case≠silent, s19:other_case≠silent, s20:other_case≠partial, s21:other_case≠silent, s22:other_case≠silent
- **x1c-wiper-mod / qwen7b-after2**: expected but missing: check the wiper and screws are properly seated — coverage calls that differ from gold: s03:other_case≠silent, s04:full≠silent, s05:partial≠silent, s06:full≠silent, s08:full≠silent, s09:full≠silent, s10:full≠silent, s11:full≠silent, s12:full≠partial, s13:other_case≠silent, s14:full≠partial, s15:full≠silent, s16:full≠other_case, s17:full≠other_case, s19:full≠silent, s20:full≠partial, s22:full≠silent
- **x1c-wiper-mod / qwen7b-after3**: expected but missing: check the wiper and screws are properly seated — values from another case: the stock one-screw count (c-s17-1) — coverage calls that differ from gold: s02:partial≠full, s03:other_case≠silent, s04:other_case≠silent, s05:other_case≠silent, s06:other_case≠silent, s07:other_case≠silent, s08:full≠silent, s09:full≠silent, s10:full≠silent, s11:full≠silent, s12:full≠partial, s13:full≠silent, s14:full≠partial, s15:full≠silent, s16:full≠other_case, s17:full≠other_case, s18:other_case≠silent, s19:other_case≠silent, s20:other_case≠partial, s21:other_case≠silent, s22:full≠silent
- **x1c-wiper-mod / qwen7b-before**: expected but missing: check the wiper and screws are properly seated — values from another case: the stock one-screw count (c-s17-1)
