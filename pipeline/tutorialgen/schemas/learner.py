"""Learner vision: the learner's recorded hand poses per step attempt, and the hand context given to the chat."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from .common import Artifact
from .media import Hand


class LearnerFrame(Artifact):
    """One camera frame's detections, as the browser sends them (unmirrored camera coordinates)."""

    t: float = Field(ge=0, description="seconds since the step attempt started")
    hands: list[Hand] = []


class Segment(Artifact):
    """One attempt at one step. Going back to a step starts a new attempt; earlier ones are kept."""

    id: str
    step_id: str
    task_id: str | None = Field(default=None, description="Edited chapter ID. Multiple chapters can share a source step.")
    attempt: int = Field(ge=1)
    started_at: str
    frames: int = 0
    frames_with_hands: int = 0
    last_t: float = 0.0
    members: list[str] = Field(default=[], description="a task made of several tutorial steps: their ids")
    title: str | None = Field(default=None, description="the task's title as the learner sees it")


class Session(Artifact):
    """learner/<session_id>/session.json"""

    id: str
    created_at: str
    aspect: float = Field(gt=0.2, lt=5, description="camera width / height")
    segments: list[Segment] = []


class LiveFrames(Artifact):
    """The newest hand poses of the attempt being recorded, for a front end to draw or analyse."""

    session_id: str
    aspect: float
    step_id: str | None = None
    attempt: int = 0
    last_t: float = 0.0
    frames: list[LearnerFrame] = Field(default=[], description="unmirrored camera coordinates, oldest first")


class TimedLine(Artifact):
    t0: float
    t1: float
    text: str


class AttemptSummary(Artifact):
    step_id: str
    step_title: str
    attempt: int
    duration_s: float
    text: str


class HandContext(Artifact):
    """What the learner's hands did, as text and structure, for a chatbot to answer a question with."""

    version: str
    project_id: str
    session_id: str
    step_id: str
    step_title: str
    attempt: int = Field(description="0 = no hand data recorded for this step yet")
    duration_s: float
    frames: int
    fps: float = Field(default=0.0, description="camera frames tracked per second on this attempt")
    hands_visible: float = Field(description="share of this attempt's frames with at least one hand")
    quality: Literal["good", "partial", "poor", "no_data"]
    timeline: list[TimedLine] = Field(default=[], description="summaries covering the attempt since it started, finer at the end")
    recent: list[str] = Field(default=[], description="GestLLM keyframe lines from the last seconds")
    now: str | None = Field(default=None, description="summary of the last few seconds")
    earlier_attempts: list[AttemptSummary] = Field(default=[], description="previous attempts at this step")
    other_steps: list[AttemptSummary] = Field(default=[], description="latest attempt at other recently visited steps")
    demo_summary: str | None = Field(default=None, description="the tutorial demonstrator's hands during this step")
    demo_lines: list[str] = []
    text: str = Field(description="plain-text rendering of all of the above, ready to put in a prompt")
