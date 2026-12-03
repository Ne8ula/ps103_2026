"""Learner query rewriting (task 'learner_query_rewrite') for the chatbox's retrieval.

One cheap LLM call turns a question into a standalone question plus 2-3 queries in the documents'
own vocabulary; retrieval fuses the original question and the rewrites (RRF facets) and re-ranks
against the standalone question. Measured in eval/rag_eval.py (``--query rewrite``).
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from ..llm import LLMRequest, fake_handler
from ..prompts import load_prompt


class RewriteOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    standalone: str = Field(description="the question, understandable without the conversation")
    queries: list[str] = Field(description="2 or 3 search queries in the documents' vocabulary")


def rewrite_request(question: str, step: str | None, history: list[str], documents: list[str]) -> LLMRequest:
    prompt = load_prompt("learner_query_rewrite")
    return LLMRequest(
        task="learner_query_rewrite", system=prompt.system, schema=RewriteOutput, prompt_version=prompt.version,
        user=prompt.render(documents="; ".join(documents) or "none", step=step or "none",
                           history=" | ".join(history) or "none", question=question),
        context={"question": question, "history": history, "step": step},
    )


@fake_handler("learner_query_rewrite")
def _fake_rewrite(req: LLMRequest) -> RewriteOutput:
    """No rewrite: the previous turn joined to the question, as the only query."""
    q = " ".join([*(req.context["history"][-1:]), req.context["question"]])
    return RewriteOutput(standalone=q, queries=[q])
