# Learner Vision: Hand Data For The Learner Chat

The learner side has two parts. This one is **vision**: the learner practises in front of their camera, sees their hands with a live skeleton overlay, and their hand poses are recorded per step. The **chat** (`tutorialgen/chat.py`, `POST /projects/{id}/chat`) takes those poses as extra evidence. This page is the contract between them.

## What Happens

1. In the web demo's **Bench** view, the learner turns the camera on. MediaPipe Hand Landmarker runs **in the browser** (same model and thresholds as the tutorial video) and draws the hands on a mirrored preview.
2. Each time the learner starts a step, forward or back, a new **attempt** begins. In the sample course a Bench step is a *main task* made of several tutorial steps: the attempt records the task and its member steps, so asking about any of them returns it. Hand landmarks (15 per second) are sent to the API about once a second. Earlier attempts are kept, so going back to a step does not lose anything. Steps merely clicked through (under 1.5 s) are not recorded.
3. When the learner asks a question in the Bench chat panel, the question carries the camera session and the server builds the **hand context** for the step they are on. Recording pauses while the chat is open, so typing is not described as practice. The server turns the landmarks into text with our GestLLM-style features (`tutorialgen/gesture`).

The browser keeps the continuous camera stream on device. The API stores hand landmarks under `<project>/learner/` (gitignored). Learners can delete them in **Hand data**.

### Checking the repair action

At the end of a task, the guide pauses. Connected Studio sends a JPEG with four chronological expert frames and four recent learner frames to `POST /projects/{id}/learner/sessions/check-action`. The expert frames follow the chapter's retained clips, cuts and speeds. The service compares the component, action and visible result with the host's Ollama vision model. A clear match starts the next task. An unclear view leaves the guide paused for **Retry check** or **Override**. One working hand can be enough. The check cannot establish hidden conditions such as screw torque.

Run Ollama on the Studio host with `qwen3-vl:8b-instruct` installed, then run `npm run studio`. Set `BENCHMATE_VISION_MODEL` to use another installed vision model. This model is independent of the chat model. BenchMate processes comparison stills in memory. In the static public demo, **Override → Move to next step** works without the service.

## Asking With Hand Data

The Bench chat panel (`web/src/demo/components/CourseChat.jsx`) already does this: once the camera has been used it adds the session to each question, says so under the question box, and marks answers taken from the camera "From your camera". Any other chat UI adds one field:

```js
import { learnerHands } from '../../vision';

const hand_session = await learnerHands.sessionId(projectId);   // sends the newest poses first; null if the camera was never on
await fetch(`/api/tutorialgen/projects/${projectId}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ question, step_id, history, ...(hand_session && { hand_session }) }) });
```

The response has two extra fields:

| Field | Meaning |
|---|---|
| `hand_data` | Tracking quality of the hand data the model got: `good`, `partial`, `poor`, `no_data`; `null` if no session was sent; `unavailable` if it could not be read (the question is then answered without it) |
| `from_hands` | The answer says something about the learner's own hands. Such statements carry no citation, so a UI should show them as "from your camera", not as documented |

Without `step_id`, the step the learner started last on camera is used.

Bench also sends the edited chapter's `task_id` when starting an attempt and when asking about that chapter. This keeps attempts distinct when an editor splits one source action across two chapters. Clients can supply the same ID together with `step_id` when reading `hand-context`.

## Pulling The Live Hand Data (Front Ends)

The camera panel already draws the learner's hands. To draw or analyse them somewhere else:

**In the same page**, every tracked frame as it happens (up to 15 per second), and the camera itself:

```js
const stop = learnerHands.subscribe(projectId, ({ time, stepId, recording, hands }) => { /* draw */ });
const media = learnerHands.stream(projectId);   // MediaStream while the camera is on, else null; call it after the first frame
```

`recording` is false while frames are only being shown (the chat is open). Call `stop()` to unsubscribe.

**Over HTTP**, from another page or program, poll the newest poses (they arrive on the server about once a second, once an attempt is 1.5 s old):

```
GET /api/tutorialgen/projects/{id}/learner/sessions/{session_id}/live?seconds=2
→ { session_id, aspect, step_id, attempt, last_t, frames: [ { t, hands: [ { handedness, score, landmarks: [21 × [x, y, z]] } ] } ] }
```

`seconds` is 0 to 30. `session_id` comes from `learnerHands.sessionId(projectId)` in the learner's browser. (Without the web app's proxy the path starts at `/projects`.)

In both, `landmarks` are MediaPipe's, normalized to the **unmirrored** camera image: draw at `1 - x` over a mirrored preview. The live endpoint serves landmarks. The API has no accounts of its own, so anyone who has the session id and can reach the server can read the session.

## What Changes In `chat.py` With A Hand Session

Without `hand_session` the request to the model is byte-for-byte what it was, so cached and replayed answers and the chat eval are unaffected. With it:

- The hand context is added after the evidence, with extra rules in `prompts/learner_chat_hands.md`, and the output schema gains `used_hand_data`.
- A low re-ranker score no longer refuses the question without a model call.
- An answer taken from the hand data needs no citation. Instructions, settings and safety still do. This rests on the model setting `used_hand_data` honestly: code cannot check a sentence about hands against the documents.
- The number check also accepts numbers from the hand data, but only for such answers. The model is asked to describe amounts in words; if it states a number found nowhere, the learner is told the answer could not be checked.
- The call is **not** written to `<project>/chat/llm_cache/`, so deleting the camera session leaves no copy on the server. These questions cannot be replayed.

The configured model receives the hand description when the learner asks a live question. To keep inference on your computer, use the local Ollama setup in the [project README](../README.md#learner-prototype).

## Using The Hand Context Elsewhere

```python
from tutorialgen.learner import hand_context

ctx = hand_context(project, session_id, step_id="s04")   # step_id None = the step started last
ctx.text        # plain text for a prompt
ctx.quality     # "good" | "partial" | "poor" | "no_data"
```

Or over HTTP: `GET /projects/{id}/learner/sessions/{session_id}/hand-context?step_id=s04` (prefix `/api/tutorialgen` through the web app) returns the same object (schema `tutorialgen/schemas/learner.py`, also in `/docs`).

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

Long practice stays quick to describe: the last seconds use every frame, and older stretches are sampled in one-second runs spread evenly (`learner.older_frames`, `summary_frames`, `run_frames`). On test footage, shares from 300 sampled frames stayed within about 6 percentage points of analysing every frame, with the same dominant grips. A six-minute session took about 2 s to describe on a laptop CPU (7.8 s before sampling).

## Run It

```bash
npm ci
cd pipeline && TUTORIALGEN_HOME=demo/capture/home ../.venv/bin/python -m tutorialgen serve   # API on :8000
cd .. && npm run web                                                                       # http://127.0.0.1:5180/demo/#bench
```

`npm run studio` starts both, using the API's default project folder. Cameras only work on `localhost` or HTTPS. The `dev`, `web`, `build` and `studio` scripts first copy the MediaPipe runtime and model into `web/public/mediapipe/`.

- **Public demo** (`VITE_PUBLIC_DEMO=true`, GitHub Pages): the camera and overlay work, nothing is sent or stored, and there is no live chat to receive hand data.
- **Invited server** (`deploy/invited.py`): the camera's session endpoints are allowed on the sample project; each invite's sessions are stored in its own folder.

To run the browser check, use a Y4M clip with visible hands, the development server and the fake model (`TUTORIALGEN_LLM_PROVIDER=fake`). Run `node web/scripts/check-camera.mjs <demo url> <camera.y4m> <chromium> <out dir>` with an existing output directory.

## Limits

- Landmarks only: the chat cannot know what the learner holds, whether solder flowed, or temperatures.
- Hands covered by tools or out of frame are missed; `quality` reports it.
- The learner's camera angle differs from the demonstrator's, so compare grips and actions rather than positions.
- Tracking speed depends on the device. In headless Chromium with no GPU it ran at 7-10 frames per second; it has not been measured on a physical laptop or phone camera.
- Single learner per browser session; no accounts. Sessions are not expired automatically.
