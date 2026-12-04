"""The learner's hands, described with the same GestLLM features as the tutorial's demonstrator.

For the current step attempt (everything since the learner started the step):

- ``timeline``: interval summaries from the start of the attempt, coarse for the older part and fine
  for the last ``recent_s`` seconds, so a long attempt stays short but recent actions keep detail;
- ``recent``: keyframe lines (hand state changes) from those last seconds, and ``now``;
- earlier attempts at this step and the latest attempt at other steps, one line each;
- the tutorial demonstrator's hands during the same step, summarized the same way.

Learner directions are mirrored into the learner's own left/right (the view they see on screen).
Finger states, grips and palm facing are computed on the unmirrored camera frames first.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import replace

import numpy as np
from pydantic import BaseModel, ConfigDict

from ..gesture import GestureConfig, build_keyframes, build_timeline
from ..gesture.geometry import direction8
from ..gesture.summary import summarize
from ..gesture.text import keyframe_text
from ..gesture.timeline import FrameObs
from ..media.hands import DetectedHand, HandSmoother, fix_handedness
from ..project import Project
from ..schemas.gestures import GestureTrack
from ..schemas.learner import AttemptSummary, HandContext, LearnerFrame, Segment, TimedLine
from ..schemas.media import Hand, HandFrame, VideoMeta
from ..schemas.steps import Step, StepList
from .store import SessionStore

VERSION = "hand-context/1"


class LearnerConfig(BaseModel):
    """``learner`` config section."""

    model_config = ConfigDict(extra="forbid")

    recent_s: float = 10.0               # the end of an attempt described in fine intervals and keyframes
    recent_interval_s: float = 2.5
    older_intervals: int = 6             # at most this many summaries for everything before that
    now_s: float = 3.0
    max_recent_keyframes: int = 8
    max_demo_lines: int = 5
    earlier_attempts: int = 3
    other_steps: int = 3
    smoothing: bool = True               # One Euro filter, as perception applies to the tutorial video
    mirror_handedness: bool = False      # the browser model labels unmirrored camera frames correctly
    good_visibility: float = 0.6
    partial_visibility: float = 0.25
    expected_fps: float = 15.0           # the rate the gesture thresholds assume (the tutorial's sample rate)
    low_rate_fps: float = 5.0            # slower capture than this: motion is rough and quality at most partial
    older_frames: int = 450              # most frames analysed before the recent window (see ``sample``)
    summary_frames: int = 300            # the same for the one-line summary of an earlier attempt or another step
    run_frames: int = 15                 # length of the unbroken runs a longer stretch is sampled in


# ---- frames -> observations ----------------------------------------------------------------------


def frame_rate(frames: list[LearnerFrame]) -> float:
    gaps = np.diff([f.t for f in frames])
    return float(1.0 / np.median(gaps)) if len(gaps) and np.median(gaps) > 0 else 0.0


def for_rate(gcfg: GestureConfig, fps: float, cfg: LearnerConfig) -> GestureConfig:
    """Gesture settings for a learner device that samples slower than the tutorial video was: motion is
    differenced over wider windows (or no speed would ever be computed) and debounce spans fewer samples."""
    if fps <= 0 or fps >= 0.7 * cfg.expected_fps:
        return gcfg
    step, scale = 1.0 / fps, fps / cfg.expected_fps
    return gcfg.model_copy(update={
        "max_gap_s": max(gcfg.max_gap_s, 2.5 * step),
        "speed_window_s": max(gcfg.speed_window_s, 1.5 * step),
        "debounce_frames": max(1, round(gcfg.debounce_frames * scale)),
        "motion_debounce_frames": max(1, round(gcfg.motion_debounce_frames * scale))})


def prepare_frames(frames: list[LearnerFrame], cfg: LearnerConfig) -> list[HandFrame]:
    """Handedness clean-up and smoothing, the same treatment the tutorial video gets in perception."""
    smoother = HandSmoother() if cfg.smoothing else None
    out = []
    for i, f in enumerate(frames):
        hands = [DetectedHand(h.handedness, h.score, np.array(h.landmarks, float),
                              np.array(h.world_landmarks, float) if h.world_landmarks else None) for h in f.hands]
        hands = fix_handedness(hands, cfg.mirror_handedness)
        if smoother is not None:
            hands = smoother(hands, f.t)
        out.append(HandFrame(frame=i, t=f.t, hands=[Hand(handedness=h.handedness, score=h.score,
                                                         landmarks=h.landmarks.tolist()) for h in hands]))
    return out


def to_learner_view(timeline: list[FrameObs]) -> list[FrameObs]:
    """Mirror positions and directions in place, into the learner's own left and right."""
    for fo in timeline:
        for o in fo.hands.values():
            o.centre = np.array([-o.centre[0], *o.centre[1:]])
            o.position = [round(1.0 - o.position[0], 4), o.position[1]]
            mirrored = []
            for f in o.fingers:
                if f.direction_deg is not None:
                    deg = (180.0 - f.direction_deg) % 360.0
                    f = f.model_copy(update={"direction_deg": deg, "direction": direction8(deg)})
                mirrored.append(f)
            o.fingers = mirrored
    return timeline


def _span(timeline: list[FrameObs], a: float, b: float) -> list[FrameObs]:
    return [fo for fo in timeline if a <= fo.t < b]


def interval_lines(timeline: list[FrameObs], duration: float, cfg: LearnerConfig) -> list[TimedLine]:
    """Summaries from 0 to ``duration``: at most ``older_intervals`` before the recent window, then
    ``recent_interval_s`` pieces. Neighbours with the same description are merged."""
    if not timeline:
        return []
    start_recent = max(duration - cfg.recent_s, 0.0)
    edges = [0.0]
    if start_recent >= cfg.recent_interval_s:
        n = min(cfg.older_intervals, max(int(round(start_recent / cfg.recent_interval_s)), 1))
        edges += list(np.linspace(0.0, start_recent, n + 1)[1:])
    else:
        start_recent = 0.0
    m = max(int(np.ceil((duration - start_recent) / cfg.recent_interval_s - 1e-9)), 1)
    edges += list(np.linspace(start_recent, duration, m + 1)[1:])
    lines: list[TimedLine] = []
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        chunk = _span(timeline, a, b if i < len(edges) - 2 else b + 1e-6)
        if not chunk:
            continue
        text = describe(chunk)
        if lines and lines[-1].text == text and a < start_recent:
            lines[-1] = TimedLine(t0=lines[-1].t0, t1=round(float(b), 1), text=text)
        else:
            lines.append(TimedLine(t0=round(float(a), 1), t1=round(float(b), 1), text=text))
    return lines


def windows_for_rate(cfg: LearnerConfig, fps: float) -> LearnerConfig:
    """A motion direction needs a handful of samples, so slow capture gets longer intervals."""
    if fps <= 0 or fps >= cfg.low_rate_fps:
        return cfg
    interval = max(cfg.recent_interval_s, 5.0 / fps)
    return cfg.model_copy(update={"recent_interval_s": interval, "now_s": max(cfg.now_s, interval),
                                  "recent_s": max(cfg.recent_s, 2 * interval)})


def _observe(frames: list[LearnerFrame], aspect: float, cfg: LearnerConfig, gcfg: GestureConfig) -> list[FrameObs]:
    if not frames:
        return []
    return to_learner_view(build_timeline(prepare_frames(frames, cfg), aspect, for_rate(gcfg, frame_rate(frames), cfg)))


def sample(frames: list[LearnerFrame], budget: int, run: int) -> list[list[LearnerFrame]]:
    """At most about ``budget`` frames, as evenly spaced runs of consecutive frames. Describing a frame costs
    milliseconds and a learner can stay on a step for many minutes. Runs keep the camera's rate, so motion
    is still measured; on test footage, shares from 300 frames in 15-frame runs stayed within about 6
    percentage points of analysing every frame, with the same dominant grips."""
    if len(frames) <= budget:
        return [frames]
    n = max(budget // run, 1)
    return [frames[i:i + run] for i in np.linspace(0, len(frames) - run, n).astype(int)]


def _observe_sampled(frames: list[LearnerFrame], budget: int, aspect: float, cfg: LearnerConfig,
                     gcfg: GestureConfig) -> list[FrameObs]:
    return [fo for run in sample(frames, budget, cfg.run_frames) for fo in _observe(run, aspect, cfg, gcfg)]


def describe(obs: list[FrameObs]) -> str:
    """The interval summary as text. A sampled stretch has gaps, and a hand's jump across a gap is not
    motion: the motion is then the commonest one among the unbroken runs."""
    s = summarize(obs)
    if len(obs) > 2:
        dt = np.diff([fo.t for fo in obs])
        cuts = (np.flatnonzero(dt > max(1.0, 4 * np.median(dt))) + 1).tolist()
        if cuts:
            moves = Counter(m for a, b in zip([0, *cuts], [*cuts, len(obs)]) if (m := summarize(obs[a:b]).motion))
            s = replace(s, motion=moves.most_common(1)[0][0] if moves else None)
    return s.text()


def _quality(frames: int, share: float, cfg: LearnerConfig) -> str:
    if not frames or share == 0:
        return "no_data" if not frames else "poor"
    return "good" if share >= cfg.good_visibility else "partial" if share >= cfg.partial_visibility else "poor"


# ---- the tutorial's demonstrator ---------------------------------------------------------------

_demos: dict[tuple, tuple[str | None, list[str]]] = {}


def _cached_demonstrator(project: Project, step: Step, cfg: LearnerConfig, gcfg: GestureConfig):
    """The demonstrator is the same for every question about a step (tutorial data only, nothing of the learner's)."""
    frames = project.path("hands/frames.jsonl")
    key = (str(project.root), frames.stat().st_mtime if frames.exists() else 0.0, step.id, step.start, step.end,
           cfg.model_dump_json(), gcfg.model_dump_json())
    if key not in _demos:
        _demos[key] = demonstrator(project, step, cfg, gcfg)
    return _demos[key]


def load_steps(project: Project) -> list[Step]:
    for rel in ("refine/steps.json", "draft/steps.json"):
        if project.exists(rel):
            return project.read(rel, StepList).steps
    return []


def demonstrator(project: Project, step: Step, cfg: LearnerConfig, gcfg: GestureConfig) -> tuple[str | None, list[str]]:
    """The same summary and keyframe lines for the tutorial's own hands during ``step`` (not mirrored:
    the learner watches that video as it is)."""
    if not project.exists("hands/frames.jsonl"):
        return None, []
    frames = [f for f in project.read_jsonl("hands/frames.jsonl", HandFrame) if step.start <= f.t < step.end]
    if not frames:
        return None, []
    aspect = gcfg.default_aspect
    if project.exists("ingest/meta.json"):
        meta = project.read("ingest/meta.json", VideoMeta)
        aspect = meta.width / meta.height
    summary = summarize(build_timeline(frames, aspect, gcfg)).text()
    lines: list[str] = []
    if project.exists("gestures/gestures.json"):
        kfs = [k for k in project.read("gestures/gestures.json", GestureTrack).keyframes
               if step.start <= k.t < step.end and any(h.visibility != "not_visible" for h in k.hands)]
        if len(kfs) > cfg.max_demo_lines:
            kfs = [kfs[i] for i in np.linspace(0, len(kfs) - 1, cfg.max_demo_lines).round().astype(int)]
        lines = [keyframe_text(round(k.t - step.start, 1), k.hands, k.interaction, k.activity) for k in kfs]
    return summary, lines


# ---- the context -------------------------------------------------------------------------------


def hand_context(project: Project, session_id: str, step_id: str | None = None,
                 config=None, *, task_id: str | None = None) -> HandContext:
    """Describe the learner's hands for ``step_id`` (default: the step they started last).

    Raises UnknownSession for an unknown session and LookupError for an unknown step.
    """
    config = config or project.config()
    cfg = config.section("learner", LearnerConfig)
    gcfg = config.section("gestures", GestureConfig)
    store = SessionStore(project)
    session = store.get(session_id)
    steps = load_steps(project)
    by_id = {s.id: s for s in steps}
    if step_id is None:
        if not session.segments:
            raise LookupError("no step has been started in this session")
        step_id = session.segments[-1].step_id
    # a step inside a task the learner practised is described by that task's attempts
    matching = [s for s in session.segments if step_id == s.step_id or step_id in s.members]
    if task_id:
        matching = [s for s in matching if s.task_id == task_id] or [s for s in matching if s.task_id is None]
    current = matching[-1] if matching else None
    if current:
        step_id = current.step_id
    if step_id not in by_id:
        raise LookupError(f"unknown step {step_id}")
    step = by_id[step_id]

    task_key = (current.task_id or current.step_id) if current else (task_id or step_id)
    mine = [s for s in session.segments if (s.task_id or s.step_id) == task_key]
    recorded = store.frames(session_id, current.id) if current else []
    number: int | None = steps.index(step) + 1
    if current and (len(current.members) > 1 or current.title):
        parts = [by_id[m] for m in current.members if m in by_id] or [step]
        step = step.model_copy(update={
            "title": current.title or step.title, "instruction": " ".join(p.instruction for p in parts),
            "start": min(p.start for p in parts), "end": max(p.end for p in parts)})
        number = None if len(parts) > 1 else number
    fps = frame_rate(recorded)
    cfg = windows_for_rate(cfg, fps)
    duration = current.last_t if current else 0.0
    # full rate for the recent window (and a little before it, so its first movements have a history)
    tail = duration - cfg.recent_s - cfg.recent_interval_s
    older = [f for f in recorded if f.t < tail]
    timeline = (_observe_sampled(older, cfg.older_frames, session.aspect, cfg, gcfg)
                + _observe(recorded[len(older):], session.aspect, cfg, gcfg))
    share = current.frames_with_hands / current.frames if current and current.frames else 0.0

    recent_from = max(duration - cfg.recent_s, 0.0)
    keyframes = [k for k in build_keyframes(timeline, for_rate(gcfg, fps, cfg)) if k.t >= recent_from - 1e-9] if timeline else []
    recent = [k.text for k in keyframes[-cfg.max_recent_keyframes:]]
    last = _span(timeline, max(duration - cfg.now_s, 0.0), duration + 1e-6)

    def attempt_summary(seg: Segment) -> AttemptSummary:
        obs = _observe_sampled(store.frames(session_id, seg.id), cfg.summary_frames, session.aspect, cfg, gcfg)
        title = seg.title or (by_id[seg.step_id].title if seg.step_id in by_id else seg.step_id)
        return AttemptSummary(step_id=seg.step_id, step_title=title, attempt=seg.attempt, duration_s=round(seg.last_t, 1),
                              text=describe(obs) if obs else "no hand data")

    earlier = [attempt_summary(s) for s in [s for s in mine[:-1] if s.frames][-cfg.earlier_attempts:]]
    latest: dict[str, Segment] = {}
    for s in session.segments:
        key = s.task_id or s.step_id
        if key != task_key and s.frames:
            latest.pop(key, None)
            latest[key] = s                 # re-inserted: ordered by most recent visit
    others = [attempt_summary(s) for s in list(latest.values())[-cfg.other_steps:]]
    demo_summary, demo_lines = _cached_demonstrator(project, step, cfg, gcfg)

    quality = _quality(current.frames if current else 0, share, cfg)
    if quality == "good" and 0 < fps < cfg.low_rate_fps:
        quality = "partial"

    ctx = HandContext(
        version=VERSION, project_id=project.id, session_id=session_id, step_id=step_id, step_title=step.title,
        attempt=current.attempt if current else 0, duration_s=round(duration, 1), frames=current.frames if current else 0,
        hands_visible=round(share, 3), quality=quality, fps=round(fps, 1),
        timeline=interval_lines(timeline, duration, cfg), recent=recent,
        now=summarize(last).text() if last else None, earlier_attempts=earlier, other_steps=others,
        demo_summary=demo_summary, demo_lines=demo_lines, text="")
    return ctx.model_copy(update={"text": render_text(ctx, step, number, len(steps), cfg)})


def render_text(c: HandContext, step: Step, number: int | None, total: int, cfg: LearnerConfig) -> str:
    out = ["LEARNER HAND DATA (hand landmarks from the learner's camera; no video, objects or tools)",
           f"Step {number} of {total}: {step.title}" if number else f"Task: {step.title}", f"Step instruction: {step.instruction}"]
    if c.attempt == 0:
        out.append("The learner's hands have not been recorded on this step.")
    else:
        out.append(f"Attempt {c.attempt} at this step, {c.duration_s:g} s since the learner started it. A hand is visible in "
                   f"{c.hands_visible:.0%} of {c.frames} camera frames (tracking quality: {c.quality}).")
        if 0 < c.fps < cfg.low_rate_fps:
            out.append(f"The learner's device tracked only {c.fps:g} frames per second: grips and positions are usable, "
                       "movement and speed are rough.")
        if c.quality in ("poor", "no_data"):
            out.append("Hands are rarely visible, so do not judge technique from this; ask the learner to keep their hands in view.")
        out.append("Left and right are the learner's own; directions are as in their mirrored preview.")
        if c.timeline:
            out.append("\nSince the step started (seconds from the start):")
            out += [f"- {x.t0:g}-{x.t1:g} s: {x.text}" for x in c.timeline]
        if c.recent:
            out.append(f"\nHand changes in the last {cfg.recent_s:g} s:")
            out += [f"- {line}" for line in c.recent]
        if c.now:
            out.append(f"\nRight now (last {cfg.now_s:g} s): {c.now}")
    if c.earlier_attempts:
        out.append("\nEarlier attempts at this step:")
        out += [f"- attempt {a.attempt} ({a.duration_s:g} s): {a.text}" for a in c.earlier_attempts]
    if c.other_steps:
        out.append("\nOther steps this session (latest attempt):")
        out += [f"- {a.step_id} \"{a.step_title}\" ({a.duration_s:g} s): {a.text}" for a in c.other_steps]
    if c.demo_summary:
        out.append("\nTutorial demonstrator during this step, for comparison (a different camera and viewpoint: "
                   "compare grips and actions, not screen positions or left/right of the image):")
        out.append(f"- whole step: {c.demo_summary}")
        out += [f"- {line}" for line in c.demo_lines]
    out.append("\nThis data cannot show what is held, temperatures, forces, or whether the result is correct.")
    return "\n".join(out)
