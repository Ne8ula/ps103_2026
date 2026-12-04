"""Section-aware chunking. Sizes are in words (~1.3 tokens each), so 300 words is ~400 tokens.

Rules: a chunk never crosses a document; a new section heading closes the current chunk once it
holds at least ``min_words`` (tiny sections are merged forward instead of becoming crumbs); a chunk
closes before it would exceed ``max_words``, and the next one in the same section starts with the
last ~``overlap_words`` of it. Units are sentences/clauses, so chunks never cut mid-sentence unless a
single sentence is longer than ``max_words``.

Each chunk also records its heading path (``context``): the numbered headings above its section, so
"2-301.12 Cleaning Procedure" carries "2-3 Personal Cleanliness > 2-301 Hands and Arms".
``split_children`` cuts chunks into sentence-aligned children for small-to-big retrieval: match on a
short, focused child, hand the model its whole parent.
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass

from ..schemas.compliance import DocChunk
from .loaders import Block
from .text import sentences, word_count


@dataclass
class _Unit:
    text: str
    page: int | None
    section: str | None
    heading: bool
    words: int


def _units(blocks: list[Block], max_words: int) -> list[_Unit]:
    out = []
    for b in blocks:
        if b.heading:
            out.append(_Unit(b.text, b.page, b.section, True, word_count(b.text)))
            continue
        for s in sentences(b.text):
            words = s.split()
            # A run-on "sentence" longer than a chunk (tables, lists without punctuation) is hard-split.
            for i in range(0, len(words), max_words):
                piece = " ".join(words[i:i + max_words])
                out.append(_Unit(piece, b.page, b.section, False, min(max_words, len(words) - i)))
    return out


_NUM = re.compile(r"^(\d{1,2}-\d{1,3}(?:\.\d{1,3})?|\d{1,2}(?:\.\d{1,2}){0,3})\.?\s")


def heading_number(label: str | None) -> str | None:
    m = _NUM.match(label or "")
    return m.group(1) if m else None


def parent_numbers(num: str) -> list[str]:
    """Numbers of the headings above ``num``, outermost first: "2-301.12" -> ["2-3", "2-301"],
    "3.1.2" -> ["3", "3.1"]."""
    if "-" in num:
        chapter, rest = num.split("-", 1)
        part, _, sub = rest.partition(".")
        out = [f"{chapter}-{part[:1]}"] if len(part) > 1 else []
        if sub:
            out.append(f"{chapter}-{part}")
        return out
    pieces = num.split(".")
    return [".".join(pieces[:i]) for i in range(1, len(pieces))]


def chunk_blocks(doc_id: str, doc_name: str, blocks: list[Block], max_words: int = 300,
                 overlap_words: int = 40, min_words: int = 60) -> list[DocChunk]:
    units = _units(blocks, max_words)
    chunks: list[DocChunk] = []
    buf: list[_Unit] = []
    seen: dict[str, str] = {}  # heading number -> latest heading label with that number

    def context_of(section: str | None) -> str | None:
        num = heading_number(section)
        path = [seen[p] for p in parent_numbers(num) if p in seen] if num else []
        return " > ".join(path) or None

    def size() -> int:
        return sum(u.words for u in buf)

    def emit():
        if not buf or all(u.heading for u in buf):
            return
        text = ""
        for u in buf:
            if u.heading:
                text += ("\n" if text else "") + u.text + "\n"
            else:
                text += ("" if not text or text.endswith("\n") else " ") + u.text
        by_section = Counter()
        for u in buf:
            if u.section:
                by_section[u.section] += u.words
        pages = [u.page for u in buf if u.page is not None]
        chunks.append(DocChunk(
            id=f"{doc_id}:{len(chunks)}", doc_id=doc_id, doc_name=doc_name,
            page=pages[0] if pages else None,
            page_end=pages[-1] if pages and pages[-1] != pages[0] else None,
            section=(section := by_section.most_common(1)[0][0] if by_section else None),
            text=text.strip(),
            context=context_of(section),
        ))

    for u in units:
        if u.heading and size() >= min_words:
            emit()
            buf = []
        elif buf and size() + u.words > max_words:
            emit()
            # Overlap: carry trailing sentences of the same section into the next chunk.
            carry: list[_Unit] = []
            for prev in reversed(buf):
                if prev.heading or prev.section != u.section or sum(c.words for c in carry) + prev.words > overlap_words:
                    break
                carry.insert(0, prev)
            buf = carry
        buf.append(u)
        if u.heading and (num := heading_number(u.section)):
            seen[num] = u.section
    emit()
    return chunks


def split_children(chunks: list[DocChunk], max_words: int = 80, min_words: int = 20) -> list[DocChunk]:
    """Sentence-aligned children of each chunk (ids ``<parent id>~<n>``), for small-to-big retrieval.
    A tail shorter than ``min_words`` joins the child before it."""
    out: list[DocChunk] = []
    for parent in chunks:
        groups: list[list[str]] = []
        for line in parent.text.split("\n"):
            for s in sentences(line):
                if groups and sum(word_count(x) for x in groups[-1]) + word_count(s) <= max_words:
                    groups[-1].append(s)
                else:
                    groups.append([s])
        if len(groups) > 1 and sum(word_count(x) for x in groups[-1]) < min_words:
            tail = groups.pop()
            groups[-1] += tail
        for n, g in enumerate(groups):
            out.append(parent.model_copy(update={"id": f"{parent.id}~{n}", "text": " ".join(g), "parent_id": parent.id}))
    return out
