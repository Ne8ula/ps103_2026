"""Compare drafting policies with identical recorded inputs and reviewed chapter membership."""
import json
from pathlib import Path
import yaml

from tutorialgen.config import Config, load_env_files
from tutorialgen.llm import CachedLLM, LLMError, LLMRequest, make_provider
from tutorialgen.steps.llm_schemas import DraftStepOutput
from tutorialgen.repair_sources import enrich

ROOT = Path(__file__).resolve().parents[2]
PROJECT = ROOT/"pipeline/demo/capture/home/x1c-wiper-mod-livestream-a21371"
OUT = ROOT/"docs/evidence/x1c-study"
PIN = "gemini-3.6-flash"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def requests():
    chapters = read(ROOT/"web/src/demo/assets/x1c/guide.json")["tasks"]
    references = enrich(read(PROJECT/"draft/repair-sources.json"))
    questions = {q["id"]:q["text"] for q in read(PROJECT/"questions/questions.json")["questions"]}
    answers = [(questions.get(a["question_id"]),a["text"]) for a in read(PROJECT/"inputs/answers.json")["answers"]]
    for st in read(PROJECT/"draft/steps.json")["steps"]:
        sid = st["id"]
        capture = read(PROJECT/"llm_cache"/(st["provenance"]["llm_calls"][-1]+".json"))
        images = [PROJECT/"draft/keyframes"/sid/Path(img).name for img in capture["images"]]
        refs = [r for r in references["sources"] if r["id"] in references["by_step"].get(sid,[]) and r.get("excerpt")]
        chapter = next(t for t in chapters if sid in t["members"])
        user = capture["user"]+"\n"+json.dumps(dict(chapter=chapter["title"],expert_answers=answers,references=refs))
        system = capture["system"]+"\nUse applicable expert clarifications and cited excerpts. Distinguish factory and mod procedures. Describe visible completion and error cues only when supported. Preserve unresolved details as questions."
        req = LLMRequest("draft_step",system,user,DraftStepOutput,images=images,prompt_version="controlled-x1c-1")
        yield st,chapter["title"],capture["served_by"],req


def main():
    load_env_files()
    OUT.mkdir(exist_ok=True,parents=True)
    inputs = list(requests())
    for arm in ("mixed","pinned"):
        run = dict(arm=arm,status="complete",inputs=[],calls=[],steps=[])
        for st,title,prior,req in inputs:
            run["inputs"].append(dict(step=st["id"],chapter=title,start=st["start"],end=st["end"],
                evidence_hash=req.cache_key("controlled","shared"),recorded_served_by=prior))
        try:
            for st,title,prior,req in inputs:
                model = PIN if arm=="pinned" else prior
                config = Config.load(overrides={"llm":{"provider":"gemini","model":model,"fallback_models":[]}})
                # One cache per arm so an earlier fallback cannot masquerade as a pinned call.
                cache = ROOT/"pipeline/eval/.cache/draft-study"/arm
                llm = CachedLLM(make_provider(config),cache)
                draft,key = llm.call(req)
                receipt = read(cache/f"{key}.json")
                served = receipt.get("served_by")
                run["calls"].append(dict(step=st["id"],requested=model,served_by=served,cache_key=key))
                if not served or not (served==model or served.startswith(model+"-")):
                    raise LLMError(f"Requested {model} but endpoint reported {served}")
                run["steps"].append(dict(id=st["id"],chapter=title,start=st["start"],end=st["end"],**draft.model_dump()))
            facts = yaml.safe_load((ROOT/"pipeline/eval/x1c-steinwipe-livestream.yaml").read_text(encoding="utf-8"))["facts"]
            text = " ".join(" ".join([s["instruction"],*s["details"],*s["tools"],s["expected_result"] or ""]) for s in run["steps"]).lower()
            run["assessment"] = dict(facts=[{"fact":alts[0],"present":any(a.lower() in text for a in alts)} for alts in facts],
                completion_checks=sum(bool(s["expected_result"]) for s in run["steps"]),
                manual_review=["tool and dimension attribution","action order","unsupported instructions",
                               "expert corrections","observable mistake cues","unresolved details"])
        except LLMError as exc:
            run.update(status="blocked",reason=str(exc))
        (OUT/f"draft-{arm}.json").write_text(json.dumps(run,indent=2),encoding="utf-8")


if __name__=="__main__":
    main()
