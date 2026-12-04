"""Learner sessions on disk: one folder per session, one JSON-lines file of frames per step attempt.

    <project>/learner/<session_id>/session.json
    <project>/learner/<session_id>/<segment_id>.jsonl
"""

from __future__ import annotations

import re
import shutil
import threading
import uuid
from pathlib import Path

from ..project import Project, now_iso
from ..schemas.learner import LearnerFrame, Segment, Session

SESSION_ID = re.compile(r"^ls-[a-f0-9]{12}$")
ROOT = "learner"


class UnknownSession(KeyError):
    pass


class UnknownSegment(KeyError):
    pass


class SessionFull(RuntimeError):
    pass


_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()


class SessionStore:
    def __init__(self, project: Project, max_frames: int = 108_000):
        self.project = project
        self.root = project.root / ROOT
        self.max_frames = max_frames          # per session (108k = two hours at 15 fps)

    def _dir(self, session_id: str) -> Path:
        if not SESSION_ID.match(session_id) or not (self.root / session_id / "session.json").is_file():
            raise UnknownSession(session_id)
        return self.root / session_id

    def _lock(self, session_id: str) -> threading.Lock:
        with _locks_guard:
            return _locks.setdefault(str(self.root / session_id), threading.Lock())

    def _save(self, session: Session) -> None:
        d = self.root / session.id
        tmp = d / f"session.json.{uuid.uuid4().hex[:8]}.tmp"
        tmp.write_text(session.model_dump_json(indent=1))
        tmp.replace(d / "session.json")

    # ---- api -------------------------------------------------------------------------------

    def create(self, aspect: float) -> Session:
        session = Session(id=f"ls-{uuid.uuid4().hex[:12]}", created_at=now_iso(), aspect=aspect)
        (self.root / session.id).mkdir(parents=True)
        self._save(session)
        return session

    def get(self, session_id: str) -> Session:
        return Session.model_validate_json((self._dir(session_id) / "session.json").read_text())

    def start_step(self, session_id: str, step_id: str, members: list[str] | None = None,
                   title: str | None = None, task_id: str | None = None) -> Segment:
        """A new attempt at ``step_id``. Earlier attempts and other steps stay on disk."""
        with self._lock(session_id):
            session = self.get(session_id)
            attempt = 1 + sum((s.task_id or s.step_id) == (task_id or step_id) for s in session.segments)
            segment = Segment(id=f"seg{len(session.segments) + 1:04d}", step_id=step_id, attempt=attempt, started_at=now_iso(),
                              members=members or [], title=title, task_id=task_id)
            session.segments.append(segment)
            self._save(session)
            return segment

    def append(self, session_id: str, segment_id: str, frames: list[LearnerFrame]) -> Segment:
        """Add frames to an attempt. Frames not newer than the last stored one are ignored (resent batches)."""
        with self._lock(session_id):
            session = self.get(session_id)
            segment = next((s for s in session.segments if s.id == segment_id), None)
            if segment is None:
                raise UnknownSegment(segment_id)
            fresh = []
            last = segment.last_t if segment.frames else -1.0
            for f in sorted(frames, key=lambda f: f.t):
                if f.t > last:
                    fresh.append(f)
                    last = f.t
            if sum(s.frames for s in session.segments) + len(fresh) > self.max_frames:
                raise SessionFull(f"session holds the maximum of {self.max_frames} frames")
            if fresh:
                with open(self._dir(session_id) / f"{segment_id}.jsonl", "a") as out:
                    out.writelines(f.model_dump_json() + "\n" for f in fresh)
                segment.frames += len(fresh)
                segment.frames_with_hands += sum(bool(f.hands) for f in fresh)
                segment.last_t = fresh[-1].t
                self._save(session)
            return segment

    def frames(self, session_id: str, segment_id: str) -> list[LearnerFrame]:
        path = self._dir(session_id) / f"{segment_id}.jsonl"
        if not path.is_file():
            return []
        with open(path) as f:
            return [LearnerFrame.model_validate_json(line) for line in f if line.strip()]

    def recent(self, session_id: str, seconds: float) -> tuple[Session, Segment | None, list[LearnerFrame]]:
        """The newest ``seconds`` of the latest attempt, parsing only the end of its file."""
        session = self.get(session_id)
        segment = session.segments[-1] if session.segments else None
        path = self._dir(session_id) / f"{segment.id}.jsonl" if segment else None
        if path is None or not path.is_file():
            return session, segment, []
        lines = path.read_text().splitlines()[-int(seconds * 60) - 1:]
        frames = [LearnerFrame.model_validate_json(x) for x in lines if x.strip()]
        return session, segment, [f for f in frames if f.t >= segment.last_t - seconds]

    def delete(self, session_id: str) -> None:
        shutil.rmtree(self._dir(session_id))


def store_for(project: Project) -> SessionStore:
    return SessionStore(project)
