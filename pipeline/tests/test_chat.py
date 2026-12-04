"""Learner chat (tutorialgen.chat, POST /projects/{id}/chat) on a toy project: fake LLM, hash embeddings."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from test_compliance import hand_steps, make_project

from tutorialgen.api import ApiSettings, create_app
from tutorialgen.chat import ChatOutput, ChatRequest, ChatTurn, UnknownStep, answer_question
from tutorialgen.project import Project
from tutorialgen.rag.notes import SentenceRef
from tutorialgen.schemas import Answer, AnswerSet


class _Scripted:
    """Answers learner_chat calls with a fixed output built from the request."""

    def __init__(self, make):
        self.make, self.requests = make, []

    def call(self, request):
        self.requests.append(request)
        return self.make(request), "k"


def _shown_ids(request) -> list[str]:
    return [line.split('"')[1] for line in request.user.splitlines() if line.startswith("<chunk id=")]


def _project(tmp_path) -> Project:
    p = make_project(tmp_path, hand_steps())
    p.write("inputs/answers.json", AnswerSet(answers=[Answer(
        id="a-q001-x", question_id="q001", created_at="2026-12-03T00:00:00+00:00",
        text="At home any clean towel is fine for drying.")]))
    return p


def test_the_endpoint_answers_with_citations_and_step_refs(tmp_path):
    p = _project(tmp_path)
    with TestClient(create_app(ApiSettings())) as client:
        r = client.post(f"/projects/{p.id}/chat", json={
            "question": "How long should I scrub my hands?", "step_id": "s03",
            "history": [{"role": "user", "text": "hi"}, {"role": "assistant", "text": "Hello!"}]})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["answerable"] is True and body["answer"].startswith("[fake LLM]")
        assert body["citations"] and {"source", "doc_name", "page", "quote", "chunk_id", "step_id"} <= set(body["citations"][0])
        assert body["step_refs"][0] == "s03"

        assert client.post(f"/projects/{p.id}/chat", json={"question": "x", "step_id": "s99"}).status_code == 422
        assert client.post(f"/projects/{p.id}/chat", json={"question": ""}).status_code == 422
        assert client.post("/projects/nope/chat", json={"question": "x"}).status_code == 404
        empty = Project.create("empty")
        assert client.post(f"/projects/{empty.id}/chat", json={"question": "x"}).status_code == 409


def test_the_corpus_holds_documents_steps_and_expert_answers(tmp_path):
    p = _project(tmp_path)
    llm = _Scripted(lambda req: ChatOutput(answerable=False, citations=[], answer="", step_refs=[]))
    answer_question(p, ChatRequest(question="Can I dry my hands with a towel at home?", step_id="s05"), llm=llm)
    req = llm.requests[0]
    assert "Learner is on: s05 Dry hands" in req.user and "Question: Can I dry my hands" in req.user
    # the shown evidence comes from the parents (small-to-big): no child ids reach the model
    ids = _shown_ids(req)
    assert ids and not any("~" in i for i in ids)
    from tutorialgen.chat import prepare

    kinds = {c.id.split(":")[0] for c in prepare(p, p.config()).retriever.index.chunks}
    assert {"step", "expert"} <= kinds and any(k.startswith("d") for k in kinds)


def test_uncited_or_ungrounded_answers_are_withheld(tmp_path):
    p = _project(tmp_path)
    q = ChatRequest(question="How long should I scrub?", step_id="s03", history=[ChatTurn(role="user", text="hi")])

    def cite_first(answer, sentence_ids=(1,)):
        return lambda req: ChatOutput(answerable=True, answer=answer, step_refs=["s03", "s42"],
                                      citations=[SentenceRef(chunk_id=next(i for i in _shown_ids(req) if i.startswith("d")),
                                                                sentence_ids=list(sentence_ids))])

    ok = answer_question(p, q, llm=_Scripted(cite_first("Rub your hands together, as the SOP describes.", (1, 3))))
    assert ok.answerable and ok.step_refs[0] == "s03" and "s42" not in ok.step_refs
    assert len(ok.citations) == 1 and " … " in ok.citations[0].quote      # two sentence runs, one chip

    made_up = answer_question(p, q, llm=_Scripted(cite_first("Scrub for 45 seconds.")))      # 45 is in no evidence
    assert not made_up.answerable and not made_up.citations

    bad_ref = answer_question(p, q, llm=_Scripted(lambda req: ChatOutput(
        answerable=True, answer="Scrub well.", step_refs=[], citations=[SentenceRef(chunk_id="d77:1", sentence_ids=[1])])))
    assert not bad_ref.answerable

    no = answer_question(p, q, llm=_Scripted(lambda req: ChatOutput(
        answerable=False, answer="The tutorial does not cover that.", step_refs=["s03"], citations=[])))
    assert not no.answerable and no.answer == "The tutorial and its documents do not cover this." and no.step_refs == ["s03"]


def test_a_tutorial_citation_points_to_its_step(tmp_path):
    p = _project(tmp_path)

    def cite_step(req):
        step_chunk = next(i for i in _shown_ids(req) if i.startswith("step:"))
        return ChatOutput(answerable=True, answer="The video shows it.", step_refs=[],
                          citations=[SentenceRef(chunk_id=step_chunk, sentence_ids=[1])])

    res = answer_question(p, ChatRequest(question="Turn off the faucet using the paper towel?"), llm=_Scripted(cite_step))
    c = res.citations[0]
    assert c.source == "tutorial" and c.step_id == c.chunk_id.removeprefix("step:") and c.step_id in res.step_refs

    with pytest.raises(UnknownStep):
        answer_question(p, ChatRequest(question="x", step_id="s99"), llm=_Scripted(cite_step))


@pytest.mark.parametrize("kind", ["community", "official"])
def test_repair_citation_preserves_source_and_task_scope(tmp_path, kind):
    from tutorialgen.repair_sources import REPORT

    project = _project(tmp_path)
    question = ChatRequest(question="What does the template guide say?", step_id="s03")
    excerpt = "The template guide shows the locating holes."
    url = "https://example.org/repair/template"
    ref = dict(id="r1", kind=kind, title="Template guide", excerpt=excerpt, url=url)
    def cite_repair(req):
        assert "repair:r1" in _shown_ids(req)
        return ChatOutput(answerable=True, answer=excerpt, step_refs=[],
                          citations=[SentenceRef(chunk_id="repair:r1", sentence_ids=[1])])

    project.write_json(REPORT, {"sources": [ref], "by_step": {"s03": ["r1"]}})
    result = answer_question(project, question, llm=_Scripted(cite_repair))
    citation, = result.citations
    assert (citation.source, citation.doc_name, citation.url, citation.quote) == (kind, ref["title"], url, excerpt)
    other = _Scripted(lambda req: ChatOutput(answerable=False, answer="", step_refs=[], citations=[]))
    answer_question(project, question.model_copy(update={"step_id": "s01"}), llm=other)
    assert "repair:r1" not in _shown_ids(other.requests[0])


def test_reviewed_chat_versions_and_video_mentions(tmp_path):
    p = _project(tmp_path)
    path = f"/projects/{p.id}/chat"
    with TestClient(create_app(ApiSettings())) as client:
        original, other = client.get(path+"/status").json()["steps"][:2]
        question = "Which towel should I use?"
        def save(answer):
            response = client.post(path+"/guidance", json={"entries":[{"question":question,"answer":answer}]})
            assert response.status_code == 200
            return response.json()["version"]
        before, after = save("Use a clean towel."), save("Use a clean dry towel.")
        for version, expected in [(before,"Use a clean towel."),(after,"Use a clean dry towel.")]:
            response = client.post(path,json={"question":question,"guidance_version":version}).json()
            assert response["answer"] == expected == response["citations"][0]["quote"]
            assert response["citations"][0]["source"] == "expert"
        assert client.post(path,json={"question":"test","guidance_version":"a"*64}).status_code == 409
        assert client.post(path,json={"question":"test","mentions":[{"chapter":"Invalid","step_id":"s99","source_time":1}]}).status_code == 422
    llm = _Scripted(lambda req: ChatOutput(answerable=False, citations=[], answer="", step_refs=[]))
    req = ChatRequest(question="How do I dry my hands?",guidance_version=after,
                      playback={"step_id":original["id"],"chapter":"First","source_time":original["start"]},
                      mentions=[{"step_id":other["id"],"chapter":"Second","source_time":other["start"]}])
    answer_question(p, req, llm=llm)
    assert "Watching: First" in llm.requests[0].user and "Mention: Second" in llm.requests[0].user
    assert "step:"+other["id"] in _shown_ids(llm.requests[0])
    from tutorialgen.chat import prepare
    chunks = prepare(p,p.config(),after).retriever.index.chunks
    assert any(c.id=="expert:studio-0" and "clean dry towel" in c.text for c in chunks)
