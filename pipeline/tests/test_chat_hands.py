"""The learner's hand data in the learner chat (``ChatRequest.hand_session``): what reaches the model,
the guards, and that nothing about the learner is left on disk."""

from __future__ import annotations

from fastapi.testclient import TestClient
from test_learner import camera, make_project

from tutorialgen.api import ApiSettings, create_app
from tutorialgen.chat import NOT_CHECKED, ChatOutput, ChatRequest, ChatWithHandsOutput, answer_question, prepare
from tutorialgen.learner import SessionStore
from tutorialgen.project import Project


class _Scripted:
    def __init__(self, **output):
        self.output, self.requests = output, []

    def call(self, request):
        self.requests.append(request)
        fields = {"answerable": True, "citations": [], "answer": "ok", "step_refs": [], "used_hand_data": True, **self.output}
        return request.schema(**{k: v for k, v in fields.items() if k in request.schema.model_fields}), "k"


class _NothingMatches:
    """A re-ranker that finds every document passage irrelevant."""

    def rerank(self, query, hits):
        for h in hits:
            h.score = -9.0
        return hits


def _practised(step: str = "s02") -> tuple[Project, str]:
    p = make_project()
    store = SessionStore(p)
    sid = store.create(16 / 9).id
    seg = store.start_step(sid, step)
    store.append(sid, seg.id, camera(4))
    return p, sid


def test_hand_data_reaches_the_model_only_when_asked_for():
    p, sid = _practised()
    llm = _Scripted()
    res = answer_question(p, ChatRequest(question="Which hand am I using?", step_id="s02", hand_session=sid), llm=llm)
    req = llm.requests[0]
    assert req.task == "learner_chat_hands" and req.schema is ChatWithHandsOutput
    assert "LEARNER HAND DATA" in req.user and "Step 2 of 2: Feed the wire" in req.user and "Attempt 1" in req.user
    assert "<chunk id=" in req.user and "used_hand_data" in req.system
    assert res.hand_data == "good" and res.from_hands

    plain = _Scripted()
    res = answer_question(p, ChatRequest(question="Which hand am I using?", step_id="s02"), llm=plain)
    assert plain.requests[0].task == "learner_chat" and plain.requests[0].schema is ChatOutput
    assert "LEARNER HAND DATA" not in plain.requests[0].user and "hand data" not in plain.requests[0].system.lower()
    assert res.hand_data is None and not res.from_hands


def test_the_current_step_comes_from_the_camera_when_not_given():
    p, sid = _practised("s02")
    llm = _Scripted()
    answer_question(p, ChatRequest(question="Am I doing this right?", hand_session=sid), llm=llm)
    assert "Learner is on: s02 Feed the wire" in llm.requests[0].user


def test_camera_chat_preserves_main_recording_anchor_and_numeric_guard():
    p, sid = _practised()
    req = ChatRequest(question="Should I wait 987 seconds?", step_id="s02", hand_session=sid,
                      playback={"step_id": "s02", "chapter": "Feed wire", "source_time": 2, "recording_time": 102})
    llm = _Scripted(used_hand_data=False, answer="Wait 987 seconds.",
                    citations=[{"chunk_id": "step:s02", "sentence_ids": [1]}])
    response = answer_question(p, req, llm=llm)
    assert "original recording 102.00s" in llm.requests[0].user
    assert "LEARNER HAND DATA" in llm.requests[0].user
    assert not response.answerable


def test_a_question_about_the_hands_is_not_refused_on_the_retrieval_score():
    p, sid = _practised()
    prepare(p, p.config()).reranker = _NothingMatches()
    llm = _Scripted()
    res = answer_question(p, ChatRequest(question="Am I holding it right?", step_id="s02"), llm=llm)
    assert not res.answerable and not llm.requests                         # unchanged without the camera
    res = answer_question(p, ChatRequest(question="Am I holding it right?", step_id="s02", hand_session=sid), llm=llm)
    assert res.answerable and llm.requests


def test_guards_with_hand_data():
    p, sid = _practised()
    q = ChatRequest(question="How long have I been on this?", step_id="s02", hand_session=sid)
    # 100% is in the hand data; 45 is in no evidence.
    ok = answer_question(p, q, llm=_Scripted(answer="Your hand was in view 100% of the time."))
    assert ok.answerable and ok.from_hands and not ok.citations
    bad = answer_question(p, q, llm=_Scripted(answer="You have been here 45 minutes."))
    assert not bad.answerable and bad.answer == NOT_CHECKED
    # An uncited claim that is not about the hands is still withheld.
    assert not answer_question(p, q, llm=_Scripted(answer="Feed it slowly.", used_hand_data=False)).answerable
    # The model may say the hands do not settle it.
    no = answer_question(p, q, llm=_Scripted(answerable=False, answer="I can see your hand but not the joint."))
    assert not no.answerable and no.from_hands and no.answer == "I can see your hand but not the joint."


def test_an_unreadable_session_does_not_fail_the_question():
    p, _ = _practised()
    llm = _Scripted(used_hand_data=False)
    res = answer_question(p, ChatRequest(question="Which hand?", step_id="s02", hand_session="ls-000000000000"), llm=llm)
    assert res.hand_data == "unavailable" and llm.requests[0].task == "learner_chat"


def test_the_api_keeps_no_copy_of_the_hand_data():
    p, _ = _practised()
    with TestClient(create_app(ApiSettings())) as client:
        base = f"/projects/{p.id}/learner/sessions"
        sid = client.post(base, json={"aspect": 1.7778}).json()["id"]
        seg = client.post(f"{base}/{sid}/steps", json={"step_id": "s01"}).json()
        body = {"segment_id": seg["id"], "frames": [f.model_dump(mode="json") for f in camera(3)]}
        assert client.post(f"{base}/{sid}/frames", json=body).status_code == 200

        r = client.post(f"/projects/{p.id}/chat", json={"question": "What are my hands doing?", "step_id": "s01",
                                                         "hand_session": sid})
        assert r.status_code == 200, r.text
        assert r.json()["from_hands"] and r.json()["hand_data"] == "good"
        client.delete(f"{base}/{sid}")
    saved = [f for f in p.root.rglob("*") if f.is_file() and f.suffix in (".json", ".jsonl", ".md")]
    assert not [f for f in saved if "LEARNER HAND DATA" in f.read_text()] and not (p.root / "learner" / sid).exists()
