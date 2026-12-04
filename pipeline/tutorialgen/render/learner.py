"""Build a learner outline, source-timed tips and a motion diagram for each main task."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Literal

import cv2
import numpy as np
from pydantic import BaseModel

from .schematics import GRID, render_schematic
from .glossary import TipSketch, render_line_study, render_tip_detail
from ..llm import LLMRequest
from ..llm.fake import fake_handler


class Task(BaseModel):
    first: str
    title: str
    action_step: str
    phase: int
    focus: str
    movement: Literal["lift_cover","align_holes","drill_guide","clear_debris","seat_plate",
                      "wiper_fit","console_home_x","filament_feed","filament_pull","observed"] = "observed"


class Excerpt(BaseModel):
    first: int
    last: int
    kind: Literal["Safety", "Technique"]
    label: str
    detail: Literal["tape_grip","plate_bow","wiper_seat","nozzle_gap","principle"] = "principle"
    action: str = ""
    effect: str = ""
    sketch: TipSketch | None = None


class Plan(BaseModel):
    tasks: list[Task]
    tips: list[Excerpt]


def fallback(context):
    """Merge adjacent actions sharing vocabulary, stopping at seven or fewer."""
    steps = context["steps"]
    groups = [[s] for s in steps]
    def tokens(group):
        return set(re.findall(r"[a-z]{4,}", " ".join(s["title"].lower() for s in group))) - {"with", "into", "from", "step"}
    while len(groups) > 7:
        def score(i):
            a, b = tokens(groups[i]), tokens(groups[i+1])
            return len(a & b) / max(1, len(a | b)) - .05 * (len(groups[i]) + len(groups[i+1]))
        i = max(range(len(groups)-1), key=score)
        groups[i:i+2] = [groups[i] + groups[i+1]]
    def movement(title):
        for pattern,kind in [(r"(lift|remove).*cover","lift_cover"),(r"drill.*pilot","drill_guide"),
                             (r"(vacuum|clear).*debris","clear_debris"),(r"align.*hole","align_holes")]:
            if re.search(pattern,title,re.I):
                return kind
        return "observed"
    tasks = [Task(first=g[0]["id"], title=g[0]["title"], action_step=g[0]["id"], phase=0, movement=movement(g[0]["title"]),
                  focus=next(iter(g[0]["phases"]), g[0]["title"])) for g in groups]
    tips = []
    for line in context["speech"]:
        if re.search(r"\b(be careful|warning|unplug|avoid|never|do not overtighten|don't over.?tighten)\b", line["text"], re.I):
            tips.append(Excerpt(first=line["id"], last=line["id"], kind="Safety", label="Spoken caution"))
        elif re.search(r"\b(a (?:useful |handy )?(?:tip|trick)|the trick is|what helps|works best|I recommend)\b", line["text"], re.I):
            tips.append(Excerpt(first=line["id"], last=line["id"], kind="Technique", label="Expert tip"))
    return Plan(tasks=tasks, tips=tips)


@fake_handler("learner_guide")
def offline(request):
    return fallback(request.context)


def outline(steps, lines, llm=None):
    context = {"steps": [{"id": s.id, "title": s.title, "phases": [p.caption for p in s.substeps]} for s in steps],
               "speech": [{"id": t.id, "text": t.text} for t in lines]}
    if not llm or not steps:
        return fallback(context)
    prompt = ("Organize this demonstration into outcome-based main tasks. Aim for seven if warranted; use fewer "
              "for a simple job. Preserve order. Supply each task's first step ID, a short action title, and one "
              "member action_step and zero-based phase whose visible movement best explains how a part changes. "
              "movement selects a qualitative schematic only for a matching part adjustment; choose observed for "
              "all other actions, gestures, or unknown geometry. Use seat_plate only when a loose threaded center screw "
              "holds a plate while two outside holes are aligned before the screw is snugged. "
              "Use wiper_fit only for a loose wiper mount being checked for vertical and sideways play. "
              "Use console_home_x only when the expert explicitly enters G28 X on a touchscreen console. "
              "Use filament_feed for filament fed into a printer toolhead and extruded below the nozzle, "
              "or filament_pull for filament withdrawn through the top of a printer toolhead. "
              "focus is one short concrete instruction about what to watch. Extract spoken safety warnings and "
              "practical tips anywhere in the speech, including asides. Use exact first/last transcript IDs for "
              "a complete remark, a grounded brief label, and Safety or Technique. Never turn a document warning "
              "or an inferred precaution into a spoken tip. For its static diagram, select tape_grip only for tape "
              "on a finger holding a backing plate, plate_bow for a center screw bowing a plate, wiper_seat for "
              "a wiper seated against both top and side, nozzle_gap for a nozzle passing between wiper nubs. "
              "Otherwise select principle. For a clearly described physical relationship, supply a simple static "
              "schematic in sketch: draw outlines as connected points on a 0-100 plane (y increases down), "
              "highlight only the relevant contact or path, give at most two outlines short part labels at their "
              "first point, and describe the pictured relationship in alt. Omit sketch for a non-spatial tip, "
              "uncertain part geometry or a named detail. Never invent measurements or a procedure. "
              "Copy short action and effect phrases verbatim from the remark; "
              "leave an unstated effect empty. No speech means no tips.")
    result, _ = llm.call(LLMRequest(task="learner_guide", system=prompt, user=json.dumps(context),
                                    schema=Plan, context=context, prompt_version="learner-4"))
    ids = [s.id for s in steps]
    starts = [ids.index(t.first) if t.first in ids else -1 for t in result.tasks]
    if not starts or starts[0] != 0 or starts != sorted(set(starts)) or -1 in starts or len(starts)>9:
        result.tasks = fallback(context).tasks
    return result


def diagram(cap, action, phase_index, dest, focus_point=None, trace_dest=None):
    """Sample one continuous movement, keeping the same crop throughout the study."""
    if not cap.isOpened():
        return None
    phase = action.substeps[min(max(phase_index, 0), len(action.substeps)-1)] if action.substeps else action
    start, end = phase.start, phase.end
    if end <= start:
        return None
    # Keep a single continuous excerpt. Never join separate camera views for a motion cue.
    mid = (start + end) / 2
    start, end = max(start, mid-2.5), min(end, mid+2.5)
    frames = []
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    for time in np.linspace(start, max(start, end-1/fps), GRID*GRID):
        cap.set(cv2.CAP_PROP_POS_FRAMES, round(time*fps))
        ok, frame = cap.read()
        if not ok:
            return None
        h, w = frame.shape[:2]
        small = cv2.resize(frame, (480, max(2,round(480*h/w))), interpolation=cv2.INTER_AREA)
        # Retain the photographed geometry and material colors; simplify texture and trace part edges.
        smooth = cv2.bilateralFilter(small, 5, 38, 38)
        edges = cv2.Canny(smooth, 55, 125)
        smooth[edges>0] = (.55*smooth[edges>0] + .45*np.array([104,65,45])).astype(np.uint8)
        frames.append(smooth)
    height,width = frames[0].shape[:2]
    if focus_point is None:
        # Locate persistent local motion. Remove uniform changes caused by camera exposure.
        gray=[cv2.cvtColor(f,cv2.COLOR_BGR2GRAY).astype(float) for f in frames]
        changes=np.mean([abs(b-a-np.median(b-a)) for a,b in zip(gray,gray[1:])],axis=0)
        weights=np.maximum(changes-np.percentile(changes,80),0)
        ys,xs=np.indices(weights.shape)
        focus_point=((xs*weights).sum()/weights.sum()/width,(ys*weights).sum()/weights.sum()/height) if weights.sum() else (.5,.5)
    fx,fy=int(focus_point[0]*width),int(focus_point[1]*height)
    # A stable magnified view isolates the adjustment. The surrounding image fades into the brand's paper color.
    cw,ch=int(width*.68),int(height*.68)
    x=max(0,min(width-cw,fx-cw//2));y=max(0,min(height-ch,fy-ch//2))
    yy,xx=np.indices((ch,cw))
    dist=((xx-(fx-x))/(cw*.42))**2+((yy-(fy-y))/(ch*.42))**2
    fade=(np.clip((dist-.4)/1.8,0,1)*.84)[...,None]
    for i,frame in enumerate(frames):
        crop=frame[y:y+ch,x:x+cw]
        frames[i]=cv2.resize((crop*(1-fade)+np.array([248,246,244])*fade).astype(np.uint8),(width,height))
    dest.parent.mkdir(parents=True, exist_ok=True)
    def save_sheet(tiles, path):
        sheet = np.vstack([np.hstack(tiles[i:i+GRID]) for i in range(0, len(tiles), GRID)])
        if not cv2.imwrite(str(path), sheet, [cv2.IMWRITE_JPEG_QUALITY, 90]):
            raise OSError(f"Could not save motion diagram: {path}")
    save_sheet(frames, dest)
    motion = {"file": dest.name, "start": start, "end": end, "ratio": width/height, "grid": GRID}
    if trace_dest:
        # Keep the measured silhouettes and screen markings for unsupported mechanisms.
        traces = []
        for frame in frames:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            edges = cv2.Canny(cv2.GaussianBlur(gray, (3,3), 0), 35, 90)
            traces.append(cv2.addWeighted(gray, .19, 255-edges, .77, 9))
        save_sheet(traces, trace_dest)
        motion["schematic"] = trace_dest.name
        motion["schematicRatio"] = width/height
    return motion


def build_guide(steps, lines, video: Path, out: Path, llm=None, plan=None, focus_points=None):
    out.mkdir(parents=True, exist_ok=True)
    plan = plan or outline(steps, lines, llm)
    ids = [s.id for s in steps]
    tasks = []
    cap = cv2.VideoCapture(str(video))
    try:
        for i, task in enumerate(plan.tasks):
            group = steps[ids.index(task.first):ids.index(plan.tasks[i+1].first) if i+1<len(plan.tasks) else len(ids)]
            action = next((s for s in group if s.id==task.action_step),group[0])
            drawing = out / f"diagram-{i+1}.jpg"
            motion = diagram(cap, action, task.phase, out / f"task-{i+1}.jpg", (focus_points or {}).get(task.first),
                             trace_dest=drawing if task.movement=="observed" else None)
            if motion and task.movement!="observed":
                motion["schematic"]=render_schematic(task.movement,drawing)
                if task.movement=="seat_plate":
                    motion["phases"] = [[0,"Center screw loosely threaded"],[.12,"Align the two outside holes"],
                                        [.75,"Snug the center screw"]]
                elif task.movement=="wiper_fit":
                    motion["phases"] = [[0,"Check upward and downward play"],[.50,"Check side-to-side play"],
                                        [.97,"The mount should move freely"]]
                elif task.movement=="console_home_x":
                    motion["phases"] = [[0,"Locate the console input"],[.12,"Enter G28"],
                                        [.76,"X selects the axis to home"]]
            tasks.append({"title": task.title, "members": [s.id for s in group], "focus": task.focus,
                          "motion": motion, "action": action.id})
    finally:
        cap.release()
    by_id = {t.id:i for i,t in enumerate(lines)}
    tips = []
    seen = set()
    for item in plan.tips:
        a, b = by_id.get(item.first), by_id.get(item.last)
        if a is None or b is None or b<a or (a,b) in seen:
            continue
        seen.add((a,b))
        tip_id = f"speech-{item.first}-{item.last}"
        quote = " ".join(t.text.strip() for t in lines[a:b+1])
        dest = out / f"{tip_id}.jpg"
        if item.detail != "principle":
            sketch = render_tip_detail(item.detail, dest)
        elif item.sketch:
            sketch = render_line_study(item.sketch, dest)
        else:
            sketch = {k:v.strip() for k,v in (("action",item.action),("effect",item.effect))
                      if v.strip() and v.strip().casefold() in quote.casefold()}
        tips.append({"id":tip_id, "kind":item.kind, "label":item.label, "start":lines[a].start,
                     "end":lines[b].end, "quote":quote, "diagram":sketch})
    return {"tasks": tasks, "tips":sorted(tips,key=lambda t:t["start"])}
