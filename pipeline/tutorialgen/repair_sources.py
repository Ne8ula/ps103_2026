"""Look up X1C maintenance references for the components mentioned in a recording."""
from __future__ import annotations

import json
import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path
from lxml.etree import ParserError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

from lxml import html

WIKI = "https://wiki.bambulab.com"
FORUM = "https://forum.bambulab.com"
REPORT = "draft/repair-sources.json"

# Search vocabulary, not instructions. More specific assemblies precede their subparts.
PARTS = {
    "wiper": (r"\bwip(?:er|ing pad)s?\b", "nozzle wiper", "/en/x1/maintenance/replace-nozzle-wiper"),
    "build plate": (r"\b(?:pei|build plate|print bed|textured plate|build sheet)\b", "textured PEI plate", "/en/filament-acc/acc/pei-plate-clean-guide"),
    "hotend": (r"\b(?:hot[ -]?end|nozzle|clog(?:ged)?|stuck filament)\b", "hotend nozzle", "/en/x1/troubleshooting/nozzle-clog"),
    "extruder": (r"\bextruder\b", "extruder", None),
    "belt": (r"\bbelts?\b", "belt", None),
    "carbon rod": (r"\bcarbon rods?\b", "carbon rod", None),
    "cutter": (r"\b(?:cutter|cutting blade)\b", "filament cutter", None),
    "ams": (r"\bams\b", "AMS", None),
    "ptfe": (r"\bptfe\b", "PTFE tube", None),
    "fan": (r"\bfans?\b", "fan", None),
}
STOP = set("with from this that then into using shows remove install repair clean replace check printer bambu carbon x1c the and step".split())
NETWORK_ERRORS = (OSError, ValueError, ElementTree.ParseError, ParserError)


def enrich(report, segments=(), context="", previous=None):
    """Keep captured passages usable if a lookup fails. Match cached evidence to current actions anew."""
    catalog = json.loads(Path(__file__).with_name("prompts").joinpath("x1c_references.json").read_text())
    sources = report.setdefault("sources", [])
    mapping = report.setdefault("by_step", {})
    for ref in sources:
        known = next((s for s in catalog if s["url"] == ref["url"] and s["excerpt"] == ref.get("excerpt")), {})
        ref.update({k:known[k] for k in ("source_type","question") if k in known})
    unavailable = {(c["topic"],c["kind"]) for c in report.get("checks",[]) if c["status"]=="unavailable"}
    cached = [r for r in (previous or {}).get("sources",[]) if (r.get("topic"),r["kind"]) in unavailable]
    steinwipe = re.search(r"stein[ -]?wipe", context, re.I)
    for ref in [*cached, *catalog]:
        if not ref.get("excerpt"):
            continue
        if ref in catalog:
            matches = [s.id for s in segments if (
                steinwipe and re.search(r"template|backing plate",s.summary,re.I) if ref["id"]=="mod"
                else "wiper" in parts(s.summary))]
        else:
            matches = [s.id for s in segments if ref.get("topic") in parts(s.summary)]
        if not matches:
            continue
        existing = next((r for r in sources if r["url"]==ref["url"] and r.get("excerpt")==ref["excerpt"]),None)
        if not existing:
            existing = dict(ref)
            used = {r["id"] for r in sources}
            while existing["id"] in used:
                existing["id"] += "-saved"
            sources.append(existing)
        for sid in matches:
            ids = mapping.setdefault(sid,[])
            if existing["id"] not in ids:
                ids.append(existing["id"])
    return report


def words(text):
    return set(re.findall(r"[a-z0-9]{3,}", text.lower())) - STOP


def parts(text):
    text = text.lower().replace("_", " ").replace("-", " ")
    found = []
    for part, (pattern, _, _) in PARTS.items():
        if re.search(pattern, text):
            found.append(part)
            if part == "wiper":
                text = re.sub(r"nozzle\s+wiper", "wiper", text)
    return found


def fetch(url, limit=2_000_000):
    req = Request(url, headers={"User-Agent": "BenchMate/1.0 (X1C repair reference lookup)"})
    with urlopen(req, timeout=7) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Reference exceeds the size limit")
    return data


@lru_cache(maxsize=1)
def wiki_index():
    root = ElementTree.fromstring(fetch(WIKI + "/sitemap.xml", 18_000_000))
    return sorted({
        node.text for node in root.findall(".//{*}loc") if node.text and
        node.text.startswith(tuple(WIKI + "/en/" + area + "/" for area in ("x1", "general", "filament-acc", "ams")))
    })


def official(topic, query, context):
    candidates = []
    failure = None
    try:
        candidates = wiki_index()
    except NETWORK_ERRORS as exc:
        failure = exc
    hints = words(query)
    def score(url):
        slug = words(urlsplit(url).path.split("/")[-1].replace("-", " "))
        return len(hints & slug) * 3 + len(words(context) & slug)
    ranked = sorted((u for u in candidates if words(u.split("/")[-1]) & hints), key=lambda u: -score(u))
    seed = PARTS.get(topic, (None, None, None))[2]
    # The fixed articles cover specific procedures, not every task on the same component.
    if seed and (topic == "wiper" or re.search(r"clean|wash|adhesion", context, re.I) and topic == "build plate"
                 or re.search(r"clog|jam|stuck|block", context, re.I) and topic == "hotend"):
        ranked.insert(0, WIKI + seed)
    for url in dict.fromkeys(ranked[:3]):
        try:
            page = html.fromstring(fetch(url))
            article = page.xpath('//template[@slot="contents"]')
            if not article:
                continue
            lines = [" ".join(e.text_content().split()) for e in article[0].xpath(".//p|.//li")]
            excerpt = relevant_text(lines, query + " " + context)
            if excerpt:
                title = page.xpath("string(//title)").split("|")[0].strip() or url.split("/")[-1]
                return {"kind": "official", "title": title, "url": url, "excerpt": excerpt}
        except NETWORK_ERRORS as exc:
            failure = exc
            continue
    if failure:
        raise failure
    return None


def relevant_text(lines, query):
    ranked = [(len(words(line) & words(query)), i, line) for i, line in enumerate(lines) if len(line) > 24]
    best = sorted((row for row in ranked if row[0]), key=lambda r: (-r[0], r[1]))[:4]
    return "\n".join(line[:500] for _, _, line in sorted(best, key=lambda r: r[1]))


def community(topic, query, context):
    # Read posts, not search snippets. Link directly to the post used.
    result = json.loads(fetch(FORUM + "/search.json?q=" + quote("X1C " + query)))
    titles = {t["id"]: t for t in result.get("topics", [])}
    posts = sorted(result.get("posts", []), key=lambda p: (
        p.get("post_number", 1) == 1, -len(words(p.get("blurb", "")) & words(context))))
    for hit in posts[:5]:
        topic_info = titles.get(hit["topic_id"])
        if not topic_info:
            continue
        thread = json.loads(fetch(FORUM + "/posts/" + str(int(hit["id"])) + ".json"))
        body = html.fromstring(thread.get("cooked") or "<p></p>")
        text = relevant_text([e.text_content() for e in body.xpath("self::p|.//p|.//li")
                              if not e.text_content().strip().endswith("?")], query)
        if text:
            return {"kind": "community", "title": topic_info["title"],
                    "url": f"{FORUM}/t/{topic_info['id']}/{thread['post_number']}", "excerpt": text}
    return None


def research(name, segments):
    summaries = [s.summary for s in segments]
    counts = Counter(parts(name) * 3 + [part for summary in summaries for part in parts(summary)])
    topics = [part for part, _ in counts.most_common(4)]
    if not topics:
        keywords = sorted(words(name)) or [w for w, _ in Counter(w for s in summaries for w in words(s)).most_common(3)]
        topics = [" ".join(keywords[:4]) or "X1C maintenance"]
    refs, checks = [], []
    def consult(item):
        topic, kind, lookup = item
        context = " ".join([name, *(s for s in summaries if topic in parts(s))])[:2000]
        query = PARTS[topic][1] if topic in PARTS else topic
        if topic == "hotend" and re.search("clog|stuck|jam", context, re.I):
            query = "nozzle clog"
        try:
            ref = lookup(topic, query, context)
            return topic, kind, ref, "found" if ref else "no match"
        except NETWORK_ERRORS:
            return topic, kind, None, "unavailable"
    jobs = [(t, k, fn) for t in topics for k, fn in (("official", official), ("community", community))]
    with ThreadPoolExecutor(max_workers=4) as pool:
        for topic, kind, ref, status in pool.map(consult, jobs):
            checks.append({"topic": topic, "kind": kind, "status": status})
            if ref:
                refs.append({**ref, "topic": topic, "id": f"r{len(refs)+1}"})
    return {"checks": checks, "sources": refs, "by_step": {
        s.id: [r["id"] for r in refs if r["topic"] in parts(s.summary) or
               (not parts(s.summary) and words(s.summary) & words(r["topic"]))] for s in segments}}
