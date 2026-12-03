"""Learner vision: store the learner's hand poses per step attempt and describe them (GestLLM) for a chatbot.

    from tutorialgen.learner import hand_context
    ctx = hand_context(project, session_id, step_id="s04")
    ctx.text      # plain text for a prompt;  ctx itself is the structured form

Only hand landmarks are stored (under <project>/learner/, gitignored), never video.
"""

from .context import LearnerConfig, hand_context
from .store import SessionStore, UnknownSession, store_for

__all__ = ["LearnerConfig", "SessionStore", "UnknownSession", "hand_context", "store_for"]
