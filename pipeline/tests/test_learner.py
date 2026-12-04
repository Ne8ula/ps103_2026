"""Learner vision: sessions and step attempts, the learner-view mirror, the hand context, and the API."""

from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient
from test_gestures import hand, open_hand, point, rot_z

from tutorialgen.api import create_app
from tutorialgen.learner import SessionStore, UnknownSession, hand_context
from tutorialgen.learner.context import sample
from tutorialgen.learner.store import SessionFull, UnknownSegment
from tutorialgen.project import Project
from tutorialgen.schemas import HandFrame, Step, StepList, VideoMeta
from tutorialgen.schemas.learner import LearnerFrame

FPS = 15


def make_project() -> Project:
    p = Project.create("learner demo")
    p.write("ingest/meta.json", VideoMeta(source="x", source_kind="file", duration=20, fps=30, width=1280, height=720,
                                          frame_count=600, has_audio=False, video_path="ingest/video.mp4"))
    p.write("refine/steps.json", StepList(revision=0, steps=[
        Step(id="s01", index=0, start=0, end=10, title="Hold the iron", instruction="Hold the iron at an angle.", confidence=0.9),
        Step(id="s02", index=1, start=10, end=20, title="Feed the wire", instruction="Feed solder into the joint.", confidence=0.9)]))
    p.write_jsonl("hands/frames.jsonl", [HandFrame(frame=i * 2, t=i / FPS, hands=[hand(open_hand())]) for i in range(150)])
    return p


def camera(seconds: float, x0: float = 0.2, x1: float = 0.2, hands: bool = True, pose=None, **kw) -> list[LearnerFrame]:
    """A hand whose centre moves from camera x0 to x1 (camera coordinates, unmirrored)."""
    n = int(seconds * FPS)
    pose = open_hand() if pose is None else pose
    return [LearnerFrame(t=round(i / FPS, 4), hands=[hand(pose, centre=(x0 + (x1 - x0) * i / max(n - 1, 1), 0.5), **kw)] if hands else [])
            for i in range(n)]


def test_attempts_are_kept_when_the_learner_goes_back():
    p = make_project()
    s = SessionStore(p)
    sid = s.create(16 / 9).id
    first = s.start_step(sid, "s01")
    s.append(sid, first.id, camera(2))
    second = s.start_step(sid, "s02")
    s.append(sid, second.id, camera(1))
    again = s.start_step(sid, "s01")                      # the learner goes back
    assert (first.attempt, second.attempt, again.attempt) == (1, 1, 2)
    seg = s.append(sid, again.id, camera(1))
    assert seg.frames == 15
    assert s.append(sid, again.id, camera(1)).frames == 15  # a resent batch adds nothing
    assert len(s.frames(sid, first.id)) == 30               # the first attempt is still there
    assert [x.step_id for x in s.get(sid).segments] == ["s01", "s02", "s01"]
    with pytest.raises(UnknownSegment):
        s.append(sid, "seg9999", camera(1))
    with pytest.raises(UnknownSession):
        s.get("ls-000000000000")
    with pytest.raises(UnknownSession):
        s.get("../../etc")
    with pytest.raises(SessionFull):
        SessionStore(p, max_frames=60).append(sid, again.id, [LearnerFrame(t=100, hands=[]), *camera(3)[40:]])
    s.delete(sid)
    assert not (p.root / "learner" / sid).exists()


def test_context_is_mirrored_timed_and_includes_history_and_demo():
    p = make_project()
    s = SessionStore(p)
    sid = s.create(16 / 9).id
    a = s.start_step(sid, "s01")
    s.append(sid, a.id, camera(3))
    b = s.start_step(sid, "s02")
    s.append(sid, b.id, camera(2))
    c = s.start_step(sid, "s01")
    # 30 s: still on camera-left, then moving across to camera-right in the last 4 s.
    still, move = camera(26, 0.2, 0.2), camera(4, 0.2, 0.8)
    s.append(sid, c.id, still[:300])
    s.append(sid, c.id, still[300:] + [LearnerFrame(t=round(26 + f.t, 4), hands=f.hands) for f in move])

    ctx = hand_context(p, sid, "s01")
    assert ctx.attempt == 2 and ctx.duration_s == pytest.approx(29.9, abs=0.2) and ctx.quality == "good"
    assert [x.attempt for x in ctx.earlier_attempts] == [1] and [x.step_id for x in ctx.other_steps] == ["s02"]
    t = ctx.timeline
    assert t[0].t0 == 0 and t[-1].t1 == pytest.approx(ctx.duration_s, abs=0.1)
    assert all(x.t1 == pytest.approx(y.t0) for x, y in zip(t, t[1:]))
    assert t[-1].t1 - t[-1].t0 <= 2.6                      # the end is described finely
    # Camera-left is the learner's right: positions and motion are mirrored.
    assert "at top-right" in t[0].text and "moving left" in t[-1].text
    assert ctx.recent and ctx.now and ctx.demo_summary
    assert not any("No hands visible" in line for line in ctx.demo_lines)
    assert "Attempt 2 at this step" in ctx.text and "Earlier attempts" in ctx.text and "Tutorial demonstrator" in ctx.text
    assert "cannot show what is held" in ctx.text

    assert hand_context(p, sid).step_id == "s01"           # default: the step started last
    empty = hand_context(p, make_session(s, "s02"), "s01")
    assert empty.attempt == 0 and empty.quality == "no_data" and "have not been recorded" in empty.text
    with pytest.raises(LookupError):
        hand_context(p, sid, "s99")


def make_session(s: SessionStore, step: str) -> str:
    sid = s.create(1.5).id
    s.start_step(sid, step)
    return sid


def test_finger_directions_are_mirrored_but_palm_facing_is_not():
    p = make_project()
    s = SessionStore(p)
    sid = s.create(16 / 9).id
    seg = s.start_step(sid, "s01")
    s.append(sid, seg.id, camera(3, 0.5, 0.5, pose=point(), rot=rot_z(-90)))   # index points camera-right
    text = " ".join(hand_context(p, sid).recent)
    assert "pointing left" in text and "pointing right" not in text and "palm facing camera" in text


def test_hands_out_of_view_are_reported_not_guessed():
    p = make_project()
    s = SessionStore(p)
    sid = s.create(16 / 9).id
    seg = s.start_step(sid, "s02")
    s.append(sid, seg.id, camera(5, hands=False))
    ctx = hand_context(p, sid)
    assert ctx.quality == "poor" and ctx.hands_visible == 0
    assert "do not judge technique" in ctx.text and "no hands visible" in ctx.text


def test_slow_devices_still_report_motion_and_say_the_rate():
    p = make_project()
    s = SessionStore(p)
    sid = s.create(16 / 9).id
    seg = s.start_step(sid, "s01")
    # One tracked frame per second while the hand crosses from camera-left to camera-right.
    s.append(sid, seg.id, [LearnerFrame(t=float(i), hands=[hand(open_hand(), centre=(0.1 + 0.08 * i, 0.5))]) for i in range(11)])
    ctx = hand_context(p, sid)
    assert ctx.fps == pytest.approx(1.0) and ctx.quality == "partial"
    assert "only 1 frames per second" in ctx.text
    assert "moving left" in ctx.timeline[-1].text and "active 0%" not in ctx.timeline[-1].text


def test_long_attempts_are_sampled_in_runs_that_keep_motion():
    runs = sample(camera(600), 300, 15)                     # ten minutes of practice
    assert sum(map(len, runs)) <= 300 and runs[0][0].t == 0 and runs[-1][-1].t == pytest.approx(600, abs=0.1)
    assert all(np.allclose(np.diff([f.t for f in r]), 1 / FPS, atol=1e-3) for r in runs)

    p = make_project()
    s = SessionStore(p)
    sid = s.create(16 / 9).id
    seg = s.start_step(sid, "s01")
    # 90 s of scrubbing left and right, once a second; then the learner moves on.
    s.append(sid, seg.id, [LearnerFrame(t=round(i / FPS, 4), hands=[hand(open_hand(), centre=(0.5 + 0.2 * np.sin(2 * np.pi * i / FPS), 0.5))])
                           for i in range(90 * FPS)])
    whole = hand_context(p, sid)
    assert "back-and-forth left-right" in whole.timeline[0].text and "active 0%" not in whole.timeline[0].text
    s.start_step(sid, "s01")
    assert "back-and-forth left-right" in hand_context(p, sid).earlier_attempts[0].text


def test_a_task_made_of_several_steps_is_one_attempt():
    p = make_project()
    s = SessionStore(p)
    sid = s.create(16 / 9).id
    seg = s.start_step(sid, "s01", members=["s01", "s02"], title="Solder the joint")
    s.append(sid, seg.id, camera(3))
    for step in ("s01", "s02", None):                      # asked about either part of the task
        ctx = hand_context(p, sid, step)
        assert ctx.step_id == "s01" and ctx.attempt == 1 and ctx.quality == "good"
    assert "Task: Solder the joint" in ctx.text and "Step 1 of 2" not in ctx.text


def test_edited_chapters_sharing_a_source_step_keep_distinct_attempts():
    p = make_project()
    store = SessionStore(p)
    sid = store.create(1.5).id
    for key in ["position", "check", "position"]:
        segment = store.start_step(sid, "s01", title=key, task_id=key)
        store.append(sid, segment.id, camera(2))
    check = hand_context(p, sid, "s01", task_id="check")
    assert check.step_title == "check" and check.attempt == 1 and not check.earlier_attempts
    assert hand_context(p, sid, "s01", task_id="position").attempt == 2
    assert hand_context(p, sid, "s01", task_id="unvisited").quality == "no_data"


def test_api_serves_the_newest_poses_to_a_front_end():
    p = make_project()
    with TestClient(create_app()) as client:
        base = f"/projects/{p.id}/learner/sessions"
        sid = client.post(base, json={"aspect": 1.5}).json()["id"]
        empty = client.get(f"{base}/{sid}/live").json()
        assert empty["frames"] == [] and empty["step_id"] is None
        assert client.post(f"{base}/{sid}/steps", json={"step_id": "s01", "members": ["s01", "nope"]}).status_code == 422
        seg = client.post(f"{base}/{sid}/steps", json={"step_id": "s01", "members": ["s01", "s02"]}).json()
        client.post(f"{base}/{sid}/frames", json={"segment_id": seg["id"], "frames": [f.model_dump(mode="json") for f in camera(6)]})
        live = client.get(f"{base}/{sid}/live", params={"seconds": 1}).json()
        assert live["step_id"] == "s01" and live["attempt"] == 1 and live["aspect"] == 1.5
        assert 15 <= len(live["frames"]) <= 16 and live["frames"][-1]["t"] == live["last_t"]
        assert len(live["frames"][-1]["hands"][0]["landmarks"]) == 21
        assert client.get(f"{base}/{sid}/live", params={"seconds": 99}).status_code == 422
        assert client.get(f"{base}/ls-000000000000/live").status_code == 404


def test_api_round_trip():
    p = make_project()
    with TestClient(create_app()) as client:
        base = f"/projects/{p.id}/learner/sessions"
        sid = client.post(base, json={"aspect": 1.7778}).json()["id"]
        assert client.post(f"{base}/{sid}/steps", json={"step_id": "nope"}).status_code == 422
        seg = client.post(f"{base}/{sid}/steps", json={"step_id": "s01"}).json()
        body = {"segment_id": seg["id"], "frames": [f.model_dump(mode="json") for f in camera(2)]}
        assert client.post(f"{base}/{sid}/frames", json=body).json()["frames"] == 30
        bad = {"segment_id": seg["id"], "frames": [{"t": 9, "hands": [{"handedness": "Right", "score": 1, "landmarks": [[0, 0, 0]]}]}]}
        assert client.post(f"{base}/{sid}/frames", json=bad).status_code == 422
        r = client.get(f"{base}/{sid}/hand-context", params={"step_id": "s01"})
        assert r.status_code == 200 and r.json()["attempt"] == 1 and "LEARNER HAND DATA" in r.json()["text"]
        assert client.get(f"{base}/{sid}/hand-context", params={"step_id": "s99"}).status_code == 422
        assert client.get(f"{base}/ls-000000000000/hand-context").status_code == 404
        assert client.delete(f"{base}/{sid}").status_code == 204
        assert client.get(f"{base}/{sid}").status_code == 404
