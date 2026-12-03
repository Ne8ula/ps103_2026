# Learner Vision: Hand Data For The Learner Chat

The learner side has two parts. This one is **vision**: the learner practises in front of their camera, sees their hands with a live skeleton overlay, and their hand poses are recorded per step. The **chat** is built separately (`tutorialgen/chat.py`). This page is the contract between them.

## What Happens

1. In the web demo's **Bench** view, the learner turns the camera on. MediaPipe Hand Landmarker runs **in the browser** (same model and thresholds as the tutorial video) and draws the hands on a mirrored preview.
2. Each time the learner starts a step, forward or back, a new **attempt** begins. Hand landmarks (15 per second) are sent to the API about once a second. Earlier attempts are kept, so going back to a step does not lose anything. Steps merely clicked through (under 1.5 s) are not recorded.
3. When the learner asks a question, the chat requests the **hand context** for the step they are on. The server turns the landmarks into text with our GestLLM-style features (`tutorialgen/gesture`).

**Video never leaves the browser.** Only landmarks are stored, under `<project>/learner/` (gitignored), and the learner can delete them from the panel.

## Using It From The Chat

Python, in the same process as the API:

```python
from tutorialgen.learner import hand_context, UnknownSession

ctx = hand_context(project, session_id, step_id="s04")   # step_id None = the step started last
ctx.text        # ready to put in the prompt
ctx.quality     # "good" | "partial" | "poor" | "no_data"
```

Or over HTTP: `GET /projects/{id}/learner/sessions/{session_id}/hand-context?step_id=s04` returns the same object (schema `tutorialgen/schemas/learner.py`, also in `/docs`).

In the web app, get the session id after flushing the newest poses:

```js
import { learnerHands } from '../../vision';

const handSession = await learnerHands.sessionId(D.project_id);   // null if the camera was never on
// send it with the question, e.g. { question, step_id, history, hand_session: handSession }
```

## Suggested Change In `chat.py`

`chat.py` lives on `rag/scope-review-local-llm`, so nothing there has been edited. To use the hands:

1. Add `hand_session: str | None = None` to `ChatRequest`.
2. When set, call `hand_context(project, req.hand_session, req.step_id)` and put `ctx.text` in the prompt as its own section (not as a citable document).
3. Adjust the two guards, or they will block the questions this is for:
   - **Retrieval refusal.** "Am I holding it right?" matches no document well, so a re-ranker score below `refuse_below` would refuse it before the LLM sees the hand data. Skip that refusal when hand data exists.
   - **Citation requirement.** An answer about the learner's own hands has no document sentence to cite. Either allow `answerable` with hand data as the evidence, or add a citation type for it.
   - **Number check.** Add `ctx.text` to the evidence string, so times and percentages in it are allowed.
4. In the prompt, tell the model what the data can and cannot show (the text ends with that line), and to say so when `quality` is `poor` or `no_data`.

## What The Context Contains

| Field | Contents |
|---|---|
| `timeline` | Summaries covering the current attempt from its start: up to 6 coarse intervals, then 2.5 s intervals over the last 10 s |
| `recent`, `now` | GestLLM keyframe lines (grip, finger states and directions, movement) from the last 10 s; summary of the last 3 s |
| `earlier_attempts` | Previous tries at this step |
| `other_steps` | Latest attempt at the other recently visited steps |
| `demo_summary`, `demo_lines` | The tutorial demonstrator's hands during the same step, described the same way |
| `quality`, `hands_visible` | How often a hand was tracked |
| `text` | All of the above as plain text |

Directions and left/right are the **learner's own** (their mirrored preview). The demonstrator's are those of the tutorial video, which has a different viewpoint.

Example, shortened, from the browser test (soldering footage standing in for a learner on the X1C tutorial's step 1, so the hands do not match the instruction):

```
LEARNER HAND DATA (hand landmarks from the learner's camera; no video, objects or tools)
Step 1 of 22: Clear and remove the glass top cover
Attempt 3 at this step, 4.9 s since the learner started it. A hand is visible in 100% of 42 camera frames (tracking quality: good).
Left and right are the learner's own; directions are as in their mirrored preview.

Since the step started (seconds from the start):
- 0-2.5 s: both hands 100%; grip R: power grip 76%, L: fist 81%; hands close 100%; active 29%, moving up-left; at centre
- 2.5-4.9 s: both hands 100%; grip R: power grip 86%, L: power grip 52%; hands close 100%; active 0%; at centre

Hand changes in the last 10 s:
- t=2.1s | Right hand: fist, palm facing away, thumb out pointing up-left, ...; moving up-left, slow. Left hand: fist, palm facing camera, all fingers curled, at top; holding position. Hands close together. Active.
...
Earlier attempts at this step:
- attempt 1 (7.5 s): both hands 6%, one hand 94%; grip R: power grip 76%; active 15%, moving left; at centre
Other steps this session (latest attempt):
- s03 "Examine the 3D-printed drill template" (4.9 s): ...
Tutorial demonstrator during this step, for comparison (a different camera and viewpoint ...):
- whole step: both hands 7%, one hand 21%, no hands 71%; ...
This data cannot show what is held, temperatures, forces, or whether the result is correct.
```

A slow device is handled: motion windows widen to the actual frame rate, and under 5 frames per second `quality` is at most `partial` and the text says movement is rough.

## Run It

```bash
cd pipeline
../.venv/bin/python demo/build_demo.py x1c-wiper-mod-livestream-a21371 demo/capture demo/out   # demo data, once
TUTORIALGEN_HOME=demo/capture/home ../.venv/bin/python -m tutorialgen serve                    # API on :8000
cd .. && npm run web                                                                           # http://127.0.0.1:5180/demo/#bench
```

Cameras only work on `localhost` or HTTPS. `npm run web` first copies the MediaPipe runtime and model into `web/public/mediapipe/`.

Check without a physical camera (a video file stands in for it): `node web/scripts/check-camera.mjs <demo url> <camera.y4m> <chromium> <out dir>`.

## Limits

- Landmarks only: the chat cannot know what the learner holds, whether solder flowed, or temperatures.
- Hands covered by tools or out of frame are missed; `quality` reports it.
- The learner's camera angle differs from the demonstrator's, so compare grips and actions rather than positions.
- Tracking speed depends on the device. In headless Chromium with no GPU it ran at 7-10 frames per second; it has not been measured on a physical laptop or phone camera.
- Single learner per browser session; no accounts. Sessions are not expired automatically.
