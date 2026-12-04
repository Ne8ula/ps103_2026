"""Locate learner task starts independently of the editor's fine action boundaries."""
from __future__ import annotations

import base64
import json
import os
import subprocess
import tempfile
from pathlib import Path

import cv2
import httpx
import numpy as np
from pydantic import BaseModel, Field, create_model

from ..steps.upstream import gesture_line, gestures_in, load_upstream, speech_line


class Cut(BaseModel):
    start: float = Field(ge=0, allow_inf_nan=False)
    title: str = Field(min_length=1)


class Decisions(BaseModel):
    cuts: list[Cut]


class Group(BaseModel):
    title: str
    first_action: str


class Onset(BaseModel):
    reason: str
    timestamp_id: int


QWEN = "qwen3-vl:8b-instruct"
GEMINI = "gemini-3.6-flash"
TASK = """Identify transitions between distinct learner tasks in this continuous repair recording.
Group adjacent fine actions that accomplish one outcome. A new tool, camera angle, explanation or
repeated gesture alone is insufficient. Use the first visible or narrated action toward the new
outcome. Return cuts only for new tasks starting in the decision interval, otherwise an empty list.
Give an imperative chapter title and the start in EXCERPT seconds. The first task is already open.
The automatic fine action list is approximate. Use the footage and synchronized observations to
locate actual starts, including starts between fine actions."""


def windows(steps, duration):
    """Tile the excerpt, centering a window on a nearby automatic cut when possible."""
    start = steps[0].start
    while start < duration:
        candidates = [s.start for s in steps if start + 16 <= s.start <= start + 28]
        center = min(candidates, key=lambda t: abs(t-start-22), default=start+22)
        end = min(duration, center+22)
        yield start, end, max(0, start-4), min(duration, end+4)
        start = end


def frame_sheet(cap, times):
    fps = cap.get(cv2.CAP_PROP_FPS)
    tiles = []
    for t in times:
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(t*fps))
        ok, frame = cap.read()
        if not ok:
            raise ValueError(f"Missing video frame at {t:.2f}s")
        frame = cv2.resize(frame, (320, 180))
        cv2.rectangle(frame, (0, 0), (84, 22), (0, 0, 0), -1)
        cv2.putText(frame, f"{t:.1f}s", (4, 16), cv2.FONT_HERSHEY_SIMPLEX, .52, (255,255,255), 1)
        tiles.append(frame)
    image = np.vstack([np.hstack(tiles[i:i+4]) for i in range(0,len(tiles),4)]) if len(tiles)>1 else tiles[0]
    ok, encoded = cv2.imencode(".jpg", image)
    if not ok:
        raise ValueError("Could not encode timed frames")
    return encoded.tobytes()


def video_clip(path, start, end):
    with tempfile.TemporaryDirectory() as directory:
        clip = Path(directory) / "window.mp4"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", str(start), "-i", str(path),
                        "-t", str(end-start), "-an", "-vf", "fps=2,scale=480:-2", "-c:v", "libx264",
                        "-threads", "2", str(clip)], check=True)
        return clip.read_bytes()


def decide(mode, prompt, media=None, schema=Decisions):
    encoded = base64.b64encode(media).decode() if media else None
    if mode.startswith("gemini"):
        mime = "video/mp4" if mode=="gemini-video" else "image/jpeg"
        response = httpx.post(f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI}:generateContent",
            headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"]},
            json={"contents":[{"parts":[{"text":prompt}]+([{"inline_data":{"mime_type":mime,"data":encoded}}] if media else [])}],
                  "generationConfig":{"temperature":0,"responseMimeType":"application/json",
                                      "responseJsonSchema":schema.model_json_schema()}}, timeout=180)
        data = response.raise_for_status().json()
        return schema.model_validate_json(data["candidates"][0]["content"]["parts"][-1]["text"]), data["modelVersion"]
    response = httpx.post("http://127.0.0.1:11434/api/chat", json={"model":QWEN,"stream":False,
        "messages":[{"role":"user","content":prompt,**({"images":[encoded]} if media else {})}], "format":schema.model_json_schema(),
        "options":{"temperature":0,"seed":42,"num_ctx":8192}}, timeout=240)
    data = response.raise_for_status().json()
    return schema.model_validate_json(data["message"]["content"]), data["model"]


def detect(project, steps, mode):
    if mode not in {"gemini-video","gemini-still","qwen-sequence","qwen-still"}:
        raise ValueError("Unknown chapter detector")
    if mode.startswith("gemini") and not os.getenv("GEMINI_API_KEY"):
        raise RuntimeError("GEMINI_API_KEY unavailable")
    up = load_upstream(project)
    if not steps:
        return dict(tasks=[],calls=[],detector=mode,excerpt_start=up.meta.excerpt_start or 0)
    path = project.path(up.meta.video_path)
    actions = [(s.id, s.start, s.end, s.title) for s in steps]
    last = steps[-1].end
    calls = []
    cap = cv2.VideoCapture(str(path))
    try:
        for a,b,lo,hi in windows(steps,last):
            times = [round(float(t),2) for t in np.linspace(lo,hi-.05,12)] if mode=="qwen-sequence" else [round((a+b)/2,2)]
            speech = [speech_line(s) for s in up.transcript.segments if s.end>lo and s.start<hi]
            hands = [gesture_line(g) for g in gestures_in(up.gestures,lo,hi,6)]
            context = dict(actions=actions, decision_interval=[a,b], media_interval=[lo,hi],
                           clip_zero_in_excerpt=lo, transcript=speech,hands=hands)
            prompt = TASK + "\n" + json.dumps(context,ensure_ascii=False)
            media = video_clip(path,lo,hi) if mode=="gemini-video" else frame_sheet(cap,times)
            result, model = decide(mode,prompt,media)
            calls.append(dict(interval=[a,b], media_interval=[lo,hi], frames=[] if mode=="gemini-video" else times,
                              served_by=model, output=result.model_dump()))
    finally:
        cap.release()
    return consolidate(up, steps, calls, mode)


def consolidate(up, steps, calls, mode):
    """Read local transition observations in context so adjacent windows do not duplicate tasks."""
    first,last = steps[0].start, steps[-1].end
    target = min(7,(len(steps)+1)//2)
    schema = create_model("ChapterGroups",chapters=(list[Group],Field(min_length=target,max_length=target)))
    prompt = f"""Group ALL editor actions below into {target} consecutive learner tasks. The last
chapter must teach the final outcome. Work backwards from the final distinct outcome when deciding
the groups, then return them in chronological order. One independently checkable physical outcome
per group. Do not combine preparation with irreversible work, or finishing one part with attaching
another. Combine repeated work and spoken asides within the corresponding task. Give each chapter
an imperative title and the ID of the first action belonging to it."""
    actions = {s.id:s for s in steps}
    outline,model = decide(mode,prompt+"\n"+json.dumps([(s.id,s.title) for s in steps]),schema=schema)
    observations = list(calls)
    calls = [*calls,dict(stage="group",served_by=model,output=outline.model_dump())]
    groups = sorted((g for g in outline.chapters if g.first_action in actions),
                    key=lambda g:actions[g.first_action].start)
    if not groups or groups[0].first_action!=steps[0].id:
        groups.insert(0,Group(title=steps[0].title,first_action=steps[0].id))
    cuts = [Cut(start=first,title=groups[0].title)]
    for i,group in enumerate(groups[1:],1):
        center = actions[group.first_action].start
        lo = max(cuts[-1].start+.1, center-75)
        hi = min(actions[groups[i+1].first_action].start if i+1<len(groups) else last, center+90)
        if hi<=lo:
            continue
        utterances = [s for s in up.transcript.segments if lo<=s.start<hi]
        marks = sorted({round(center,3),*(s.start for s in utterances),
                        *(round(float(t),2) for t in np.arange(lo,hi,4))})
        context = dict(previous=groups[i-1].title,new_task=group.title,range=[lo,hi],
            speech=[speech_line(s) for s in utterances],timestamp_options=list(enumerate(marks)),
            window_observations=[c["output"] for c in observations if c["interval"][0]<hi and c["interval"][1]>lo])
        prompt = """At what excerpt second does the expert BEGIN the new task? Look for the first physical
action toward this goal or the narration immediately accompanying it. A description of what will
happen later or what is already complete is not its start. Use the surrounding narration and visual
observations. Pick the timestamp option closest to the onset of the physical action. Return its
integer ID. An automatic cut alone is weaker evidence than a specific narrated or visible action."""
        onset,model = decide(mode,prompt+"\n"+json.dumps(context),schema=Onset)
        start = marks[onset.timestamp_id] if 0<=onset.timestamp_id<len(marks) else center
        calls.append(dict(stage="locate",task=group.title,range=[lo,hi],timestamps=marks,served_by=model,output=onset.model_dump()))
        if cuts[-1].start<start<last:
            cuts.append(Cut(title=group.title,start=start))
    offset = up.meta.excerpt_start or 0
    tasks = []
    for i,cut in enumerate(cuts):
        end = cuts[i+1].start if i+1<len(cuts) else last
        tasks.append(dict(title=cut.title,start=cut.start,end=end,motion=None,focus="",recording_start=offset+cut.start,
                          recording_end=offset+end,members=[s.id for s in steps if s.start<end and s.end>cut.start]))
    return dict(tasks=tasks, calls=calls, detector=mode, excerpt_start=offset)
