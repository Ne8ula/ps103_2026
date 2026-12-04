"""Rebuild the reviewed X1C outline and motion studies from the captured demonstration."""
import json
from pathlib import Path

from tutorialgen.render.learner import Excerpt, Plan, Task, build_guide
from tutorialgen.schemas.media import Transcript
from tutorialgen.schemas.steps import StepList

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "pipeline/projects/x1c-wiper-mod-livestream-a21371"
OUT = ROOT / "web/src/demo/assets/x1c"
# Reviewed chapter boundaries on the 22-step capture. Each motion is anchored to a recorded action.
CHAPTERS = [
    ("s01", "Open the printer workspace", "s01", 2, "Watch how the glass cover clears the frame."),
    ("s03", "Position the drilling template", "s04", 0, "Watch the template edge relative to the frame."),
    ("s05", "Drill the mounting holes", "s05", 1, "Follow the bit as it enters the guide hole."),
    ("s07", "Clean the holes and rails", "s08", 0, "Follow the vacuum nozzle along the rail."),
    ("s09", "Fit the backing plate", "s10", 1, "Watch the outside holes line up while the center screw is loose."),
    ("s13", "Mount and align the wiper", "s14", 1, "Watch the wiper mount move slightly around the screw."),
    ("s22", "Check the nozzle position", "s22", 2, "Follow the X-axis homing command in the console input."),
]
TIPS = [(17,19,"Technique","Holding the backing plate","tape_grip"),
        (22,26,"Safety","Avoid overtightening the center screw","plate_bow"),
        (39,42,"Technique","Seat the wiper without stressing the screws","wiper_seat"),
        (50,53,"Safety","Check nozzle clearance","nozzle_gap")]

if __name__ == "__main__":
    packet = json.loads((ROOT / "pipeline/demo/capture/after.json").read_text(encoding="utf-8"))
    steps = StepList.model_validate(packet["steps"]).steps
    speech = Transcript.model_validate_json((SOURCE / "transcript/transcript.json").read_bytes()).segments
    movements = {'s01':'lift_cover','s03':'align_holes','s05':'drill_guide','s07':'clear_debris',
                 's09':'seat_plate','s13':'wiper_fit','s22':'console_home_x'}
    plan = Plan(tasks=[Task(first=a,title=b,action_step=c,phase=d,focus=e,movement=movements[a]) for a,b,c,d,e in CHAPTERS],
                tips=[Excerpt(first=a,last=b,kind=c,label=d,detail=e) for a,b,c,d,e in TIPS])
    guide = build_guide(steps,speech,SOURCE / "ingest/video.mp4",OUT,plan=plan,focus_points=dict(zip(
        [c[0] for c in CHAPTERS],[(.51,.37),(.54,.68),(.52,.68),(.49,.63),(.52,.7),(.56,.69),(.47,.62)])))
    # The narrated comparison spans loose engagement, alignment and final seating.
    comparisons = {"s10":[383.64,417.52], "s14":[479.14,491.14], "s22":[707.02,730.55]}
    for task in guide["tasks"]:
        if task["action"] in comparisons:
            task["motion"]["sourceRange"] = comparisons[task["action"]]
    (OUT / "guide.json").write_text(json.dumps(guide,indent=2),encoding="utf-8")
