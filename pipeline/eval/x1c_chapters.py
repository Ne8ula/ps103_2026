"""Run blind chapter detection, then open the labels for scoring. Run from the repo root."""
import argparse
import json
from pathlib import Path
from functools import lru_cache

import yaml
import httpx

from tutorialgen.config import load_env_files
from tutorialgen.eval import Labels, boundary_scores
from tutorialgen.project import Project
from tutorialgen.repair_sources import enrich
from tutorialgen.render.chapters import consolidate, detect
from tutorialgen.steps.upstream import load_upstream
from tutorialgen.schemas import StepList

ROOT = Path(__file__).resolve().parents[2]
PROJECT = ROOT / "pipeline/projects/x1c-wiper-mod-livestream-a21371"
OUTPUT = ROOT / "docs/evidence/x1c-study"


def score(starts, labels):
    scores = boundary_scores(starts,labels)
    tol = labels.tolerance_s
    extra, missed, matched = [], list(labels.boundaries), []
    for t in sorted(starts):
        if not labels.content[0]+tol<t<labels.content[1]-tol or any(abs(t-v)<=tol for v in labels.optional_boundaries):
            continue
        near = min(missed, key=lambda v:abs(v-t), default=None)
        if near is not None and abs(near-t)<=tol:
            missed.remove(near)
            matched.append((t,near))
        else:
            extra.append(t)
    # Maximum number of ordered moves with minimum total displacement. Remaining edits are inserts/deletes.
    @lru_cache(None)
    def pair(i,j):
        if i==len(extra) or j==len(missed):
            return ()
        options = [pair(i+1,j),pair(i,j+1)]
        if all((extra[i]-t)*(missed[j]-g)>0 for t,g in matched):
            options.append(((extra[i],missed[j]),)+pair(i+1,j+1))
        return min(options,key=lambda p:(-len(p),sum(abs(a-b) for a,b in p)))
    moves = pair(0,0)
    return dict(**scores, matched=matched, missed=missed, extra=extra, moves=moves,
                insert=sorted(set(missed)-{b for _,b in moves}), delete=sorted(set(extra)-{a for a,_ in moves}))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("mode",choices=["qwen-still","qwen-sequence","gemini-still","gemini-video","baseline"])
    ap.add_argument("--reuse-windows",action="store_true",help="Reorganize saved blind window predictions")
    ap.add_argument("--score-only",action="store_true",help="Score saved predictions without calling any model")
    args = ap.parse_args()
    mode = args.mode
    load_env_files()
    project = Project(PROJECT)
    steps = project.read("draft/steps.json", StepList).steps
    OUTPUT.mkdir(exist_ok=True,parents=True)
    if mode=="baseline":
        plan = json.loads((ROOT/"web/src/demo/assets/x1c/guide.json").read_text())
        index = {s.id:s.start for s in steps}
        starts = [index[t["members"][0]] for t in plan["tasks"][1:]]
        guide = {"detector":"human-reviewed grouping of recorded actions"}
    else:
        try:
            if args.score_only:
                guide = json.loads((OUTPUT/f"{mode}.json").read_text(encoding="utf-8"))
            elif args.reuse_windows:
                calls = json.loads((OUTPUT/f"{mode}.json").read_text())["calls"]
                guide = consolidate(load_upstream(project),steps,[c for c in calls if "interval" in c],mode)
            else:
                guide = detect(project,steps,mode)
            starts = [t["start"] for t in guide["tasks"][1:]]
        except (RuntimeError, httpx.HTTPError) as exc:
            (OUTPUT/f"{mode}.json").write_text(json.dumps({"status":"blocked","reason":str(exc)},indent=2))
            return
    labels = Labels.model_validate(yaml.safe_load((ROOT/"pipeline/eval/x1c-steinwipe-livestream.yaml").read_text(encoding="utf-8")))
    guide["chapter_score"] = score(starts,labels)
    if mode=="baseline":
        guide["fine_action_score"] = score([s.start for s in steps[1:]],labels)
    elif mode=="qwen-sequence":
        report = ROOT/"pipeline/demo/capture/home"/PROJECT.name/"draft/repair-sources.json"
        export = {k:guide[k] for k in ("detector","excerpt_start","tasks")}
        export["research"] = enrich(json.loads(report.read_text(encoding="utf-8")))
        reviewed_steps = json.loads((report.parents[1]/"refine/steps.json").read_text(encoding="utf-8"))["steps"]
        export["fine_actions"] = [{k:s[k] for k in ("id","title","start","end","instruction","tools","expected_result")}
                                  for s in reviewed_steps]
        (OUTPUT/"experimental-guide.json").write_text(json.dumps(export,indent=2),encoding="utf-8")
    (OUTPUT/f"{mode}.json").write_text(json.dumps(guide,indent=2),encoding="utf-8")
    print(mode,guide["chapter_score"])


if __name__=="__main__":
    main()
