# BenchMate X1C repair study

The timed-frame experiment located the start of drilling at 137.26 seconds. The label is 137 seconds. It missed the other five required transitions and still combined jobs that a learner needs to perform separately. The label-corrected guide gives template placement, drilling and cleanup their own starts at 110, 137 and 291 seconds. It is an editorial correction on the evaluation recording.

| Measurement | Before | After |
|---|---|---|
| Fine actions versus human chapter cuts | 22 actions, 19 countable cuts, 0/6 hits | All 22 actions remain available in the editor. They are scored separately. |
| Learner chapter transitions within ±5 s | Reviewed grouping of the recorded still-frame output, 0/6 | Qwen timed frames 1/6, F1 .167. Qwen single still 1/6, F1 .200. |
| Draft facts | Recorded mixed-Gemini run 7/7 | Corrected editorial guide 7/7. Both new controlled Gemini arms blocked before their first call. |
| Expected source cited on covered questions | Recorded Gemini 3 Flash Preview 20/20 | Llama 3.2 free text 9/20, quoted local answers 9/20 |
| Appropriate refusals on uncovered questions | Recorded Gemini 4/4 | Llama free text 4/4, quoted local answers 3/4 |
| Median response time across all 24 questions | Recorded Gemini 4.10 s | Llama free text 4.13 s, quoted local answers 3.21 s |
| Source questions in the product | Published render discarded excerpts. Recorded chat lacked the two repair questions. | Both questions passed in both live and recorded modes, including expansion of Sources, excerpt, label and destination URL. |

### Guides and entry points

- The reviewed seven-task guide remains the default sample. Its [outline](../../../web/src/demo/assets/x1c/guide.json) and the [archived first draft](../../../pipeline/demo/capture/before.json) remain available.
- Studio’s **Review experimental X1C chapters** opens the blind model output as a separate draft. **Review corrected X1C guide** opens the editorial version. Each supports fine-action inspection, trimming and private preview. [Experimental guide](experimental-guide.json) · [Corrected instructions and supporting evidence IDs](corrected-guide.json)
- This session verified model-backed questions at [local Bench](http://127.0.0.1:5187/demo/#bench). The standard local launcher uses [port 5186](http://127.0.0.1:5186/demo/#bench). The [public Pages demo](https://ne8ula.github.io/ps103_2026/demo/#bench) returned HTTP 200 and displayed **Answers from this guide** in Edge. Its role picker exposed no invited-workspace URL. The working-tree changes have not been deployed there.

### Chapter detection

All experimental arms use the same 810-second excerpt, the same 22 automatic action descriptions and the same chapter task. Nineteen contiguous decision windows cover the action interval, with extra footage on each side. Inputs contain the local transcript and hand observations. Qwen receives either one still or a timestamped 12-frame sheet. Gemini’s video arm sends a short silent MP4 plus the same transcript. The native Gemini and still-frame Gemini comparisons were blocked by the missing server credential. The historical still-frame run used the earlier pipeline and supplies a baseline, not a controlled modality comparison.

The organizer groups the actions and locates their starts using local predictions and timestamp options. The seven-task budget is a design choice shared by the two Qwen arms on this case. The detector does not receive the reviewed outline, human timestamps or corrected guide. These are development-set measurements on one recording. The existing scorer ignores optional cuts near 192 and 543 seconds. That accounts for the single-still arm’s higher precision despite matching the same transition.

| Arm | Counted cuts | Hits | Missed | Extra | Suggested timing edits |
|---|---:|---:|---:|---:|---|
| Reviewed grouping of recorded actions | 6 | 0 | 6 | 6 | Move six cuts |
| Qwen single still | 4 | 1 | 5 | 3 | Move three cuts and add two |
| Qwen timed frames | 6 | 1 | 5 | 5 | Move four cuts, add one and remove one |

For timed frames, add 110 s, move 228.72 → 291, 383.933 → 349, 468.84 → 436 and 701.82 → 670, and remove 581.8. These are order-preserving timing suggestions. The chapter titles also need review. For example, the predicted 137.26-second chapter combines marking and drilling. The original stream starts 2,940 seconds before the excerpt clock. The editor and chat retain both clocks. [Baseline and fine-action scoring](baseline.json) · [Single-still calls](qwen-still.json) · [Timed-frame calls](qwen-sequence.json) · [Gemini video status](gemini-video.json)

### Drafting

The recorded first draft used Gemini 3.1 Flash Lite on 19 actions and Gemini 3 Flash Preview on three. The controlled comparison fixes the original images and transcript, the six expert answers, applicable source excerpts, fine-action order and reviewed chapter membership. Both arms have identical evidence hashes for all 22 requests. One arm requests the historical per-action model mixture. The other pins Gemini 3.6 Flash. Both disable fallback, keep separate caches and check the model reported by the endpoint.

| Review item | Recorded first draft | Correction in the separate guide |
|---|---|---|
| Factual coverage and dimensions | Contains all seven checked facts somewhere, yet s05 displays a partially redacted pilot-bit size. | The drilling chapter gives 1/16 inch first and 1/8 inch second. New drafts redact an unresolved fraction as one value. |
| Tools and hardware | Tool choice and the single-screw factory procedure required expert clarification. | Identifies a hex driver fitting the mod screws, the M3x6 center screw and two M3x8 outer screws. |
| Action order and unsupported instructions | s18 turns an explanation of the old wipe cycle into a demonstration task. | The explanation stays within the mount chapter. Console testing comes last. |
| Completion and error cues | 19/22 actions have a completion field. Some give only a direction, such as “positioned correctly.” | Seven chapters have completion checks. A bowed backing plate, holes that bind and side play *after* tightening are distinguishable from correct fit. |
| Expert corrections and uncertainty | Six accepted answers covered power, bit sequence, fasteners, driver choice, play and conditional enlargement. | Incorporates power state, tool order and before/after tightening checks. Leaves torque and universal XY offsets unresolved. The binding remedy remains available in the expert answer. |

No new Gemini prose was produced. The editorial corrections cannot establish a writing-quality gain for 3.6 Flash. [Recorded expert answers](../../../pipeline/demo/capture/home/x1c-wiper-mod-livestream-a21371/inputs/answers.json) · [Mixed arm](draft-mixed.json) · [Pinned arm](draft-pinned.json)

### Learner chat and defaults

All three local runs used Ollama Llama 3.2 3B, BGE-small-en-v1.5 and the MS MARCO MiniLM-L-6-v2 reranker. Setup time is separate. The expected passage or chunk was present in the top five for 19/20 covered questions. In the free-text run seven of 11 answers had citations sufficient to answer the question. Three made unsupported or contradictory claims and one missed the question’s purpose. The local quoted mode removed generated paraphrases, but only four of 11 displayed answers fully answered the question. Merely selecting sentences performed poorly too, despite 15 expected-chunk hits. The reviewed source shortcuts bypass generation and are identified separately in the context cases. [Question-by-question citation audit](chat-audit.md) · [Free-text results](chat.x1c-wiper-mod.ollama_llama3.2_latest.json) · [Quoted results](quoted/chat.x1c-wiper-mod.ollama_llama3.2_latest.json)

In five additional context cases, the final scoped implementation passed three. It returned both requested repair excerpts and declined an unrelated printing question during cleanup. It also declined two answerable questions, one with an explicit chapter and one with a timestamped follow-up, even though retrieval found relevant evidence. [Five final context cases](scoped/chat.x1c-context.ollama_llama3.2_latest.json)

- **Chapter detection.** Keep fine actions and require expert chapter review for this repair. Use the corrected starts for teaching and Qwen as an editable proposal. The temporal arm produced no recall advantage over one still.
- **Tutorial drafting.** Retain the existing expert-reviewed drafting workflow. Keep fallback provenance visible. A switch to pinned 3.6 Flash needs a completed controlled run.
- **Learner chat.** Prefer scoped, reviewed passages for known questions. Retain Gemini 3 Flash Preview as the free-form comparison target where a backend serves it. Its recorded coverage and refusal scores were stronger. Keep local Llama opt-in and its citations visible. The recorded Gemini data cannot verify passage-level correctness for every answer.

### Reproduction

From the repository root in Windows PowerShell, use the project virtual environment, Git LFS media, FFmpeg, Edge and Ollama. The X1C SOP must exist under the captured or original project’s manifest path. Keep Gemini credentials in the server environment or the gitignored project environment file. The Gemini commands record a blocked arm when the credential is absent.

```powershell
$env:PYTHONUTF8='1'
$py='.\.venv\Scripts\python.exe'
ollama pull llama3.2
ollama pull qwen3-vl:8b-instruct
foreach ($arm in 'baseline','qwen-still','qwen-sequence','gemini-still','gemini-video') {
  & $py pipeline/eval/x1c_chapters.py $arm
}
& $py pipeline/eval/x1c_drafts.py
$study='docs/evidence/x1c-study'
$set='pipeline/eval/rag/x1c-wiper-mod.questions.yaml'
& $py pipeline/eval/chat_eval.py --llm ollama:llama3.2:latest --mode free --isolated-output $study $set
& $py pipeline/eval/chat_eval.py --llm ollama:llama3.2:latest --mode selection --isolated-output "$study/passages" $set
& $py pipeline/eval/chat_eval.py --llm ollama:llama3.2:latest --mode quoted --isolated-output "$study/quoted" $set
& $py pipeline/eval/chat_eval.py --llm ollama:llama3.2:latest --mode quoted --isolated-output "$study/scoped" pipeline/eval/rag/x1c-context.yaml
& $py -m pytest -q pipeline/tests
npm test
npm run build
npm run studio:local
```

In a second PowerShell window run the browser checks. Each browser uses a fresh profile. Model reruns can return different passages and latencies. The judgments above refer to the saved responses.

```powershell
$env:BENCHMATE_URL='http://127.0.0.1:5186'
node scripts/verify-x1c-study.mjs
npm run test:chat
npm run test:browser
npm run test:video-export
```

The production build passed, as did all 23 frontend tests. On Windows, 157 Python tests passed, three slow tests were deselected, and the file download/traversal test stopped at symlink creation with WinError 1314. That same test passed under Ubuntu 24.04 on WSL. The production build was served on port 4187 with its API on 8027. Edge verified desktop and mobile publishing, both citation examples, edited preview chat and a downloaded 4.923-second export against source frames and audio. In the edited preview, a question at 8.4 seconds carried recording time 49:08.4 and the chapter’s underlying action IDs. [Browser evidence](browser.json)
