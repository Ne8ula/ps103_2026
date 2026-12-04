"""Learner vision endpoints: camera hand poses per step attempt, and the hand context for a chatbot."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field

from ..learner import SessionStore, UnknownSession, hand_context
from ..learner.action_check import ActionCheck, ActionResult, check_action
from ..learner.context import load_steps
from ..learner.store import SessionFull, UnknownSegment
from ..project import Project
from ..schemas.learner import HandContext, LearnerFrame, LiveFrames, Segment, Session

MAX_BATCH = 300


class SessionCreate(BaseModel):
    aspect: float = Field(gt=0.2, lt=5, description="camera width / height")


class StepStart(BaseModel):
    step_id: str
    task_id: str | None = Field(default=None, max_length=300)
    members: list[str] = Field(default=[], max_length=200, description="steps of the task being practised")
    title: str | None = Field(default=None, max_length=300)


class FrameBatch(BaseModel):
    segment_id: str
    frames: list[LearnerFrame] = Field(max_length=MAX_BATCH)


def learner_router(get_project) -> APIRouter:
    router = APIRouter(prefix="/projects/{project_id}/learner/sessions", tags=["learner vision"])

    def store(project: Project = Depends(get_project)) -> SessionStore:
        return SessionStore(project)

    def check(frames: list[LearnerFrame]) -> None:
        for f in frames:
            if len(f.hands) > 4 or any(len(h.landmarks) != 21 or any(len(p) != 3 for p in h.landmarks) for h in f.hands):
                raise HTTPException(422, "each hand needs 21 [x, y, z] landmarks (at most 4 hands per frame)")

    @router.post("", response_model=Session, status_code=201, summary="Start a camera session")
    def create(body: SessionCreate, s: SessionStore = Depends(store)):
        return s.create(body.aspect)

    @router.post("/check-action", response_model=ActionResult, summary="Compare practice with the expert demonstration")
    def compare(body: ActionCheck, project: Project = Depends(get_project)):
        try:
            return check_action(body)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        except RuntimeError as exc:
            raise HTTPException(503, str(exc)) from exc

    @router.get("/{session_id}", response_model=Session)
    def get(session_id: str, s: SessionStore = Depends(store)):
        try:
            return s.get(session_id)
        except UnknownSession:
            raise HTTPException(404, "no such session")

    @router.post("/{session_id}/steps", response_model=Segment, status_code=201,
                 summary="The learner started a step (again): opens a new attempt")
    def start_step(session_id: str, body: StepStart, s: SessionStore = Depends(store)):
        unknown = {body.step_id, *body.members} - {x.id for x in load_steps(s.project)}
        if unknown:
            raise HTTPException(422, f"unknown step_id {', '.join(sorted(unknown))}")
        try:
            return s.start_step(session_id, body.step_id, body.members, body.title, body.task_id)
        except UnknownSession:
            raise HTTPException(404, "no such session")

    @router.post("/{session_id}/frames", response_model=Segment, summary="Append hand landmarks to an attempt")
    def frames(session_id: str, body: FrameBatch, s: SessionStore = Depends(store)):
        check(body.frames)
        try:
            return s.append(session_id, body.segment_id, body.frames)
        except UnknownSession:
            raise HTTPException(404, "no such session")
        except UnknownSegment:
            raise HTTPException(404, "no such attempt")
        except SessionFull as exc:
            raise HTTPException(413, str(exc))

    @router.get("/{session_id}/hand-context", response_model=HandContext,
                summary="What the learner's hands did on a step, for a chatbot (default: the latest step)")
    def context(session_id: str, step_id: str | None = None, task_id: str | None = None, s: SessionStore = Depends(store)):
        try:
            return hand_context(s.project, session_id, step_id, task_id=task_id)
        except UnknownSession:
            raise HTTPException(404, "no such session")
        except LookupError as exc:
            raise HTTPException(422, str(exc))

    @router.get("/{session_id}/live", response_model=LiveFrames, summary="The newest hand poses (poll while the camera is on)")
    def live(session_id: str, seconds: float = Query(2.0, gt=0, le=30), s: SessionStore = Depends(store)):
        try:
            session, segment, recent = s.recent(session_id, seconds)
        except UnknownSession:
            raise HTTPException(404, "no such session")
        return LiveFrames(session_id=session.id, aspect=session.aspect, frames=recent,
                          **({"step_id": segment.step_id, "attempt": segment.attempt, "last_t": segment.last_t} if segment else {}))

    @router.delete("/{session_id}", status_code=204, summary="Delete the session's hand data")
    def delete(session_id: str, s: SessionStore = Depends(store)):
        try:
            s.delete(session_id)
        except UnknownSession:
            raise HTTPException(404, "no such session")
        return Response(status_code=204)

    return router
