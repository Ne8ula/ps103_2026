from pathlib import Path
import base64, io, json, re
from PIL import Image

here = Path(__file__).resolve().parent
root = here.parent.parent
reference = (root / "BenchMate_Maker_Day_3.html").read_text(encoding="utf-8")
articles = re.findall(r'<article\b.*?</article>', reference, re.S)
header = re.search(r'<header class="head">.*?</header>', articles[1], re.S)[0].replace("Maker Day 3", "Maker Day 4")
cover = articles[0].replace("Maker Day 3", "Maker Day 4").replace("NOVEMBER 2026", "DECEMBER 2026")
cover = cover.replace("Scalable, safe training,<br>from expert to novice.", "Hands-on training for the machine<br>in front of you.")
close = articles[-1].replace("Maker Day 3", "Maker Day 4").replace("MAKER DAY 3", "MAKER DAY 4")
slides = [cover]
notes = []

def note(clock, owner, words, source):
    notes.append(f"{clock}  /  {owner}\n\n{words}\n\nEvidence: {source}")

def pic(path, alt, cl=""):
    im = Image.open(path).convert("RGB")
    buf = io.BytesIO()
    im.save(buf,"JPEG",quality=93,subsampling=0)
    uri = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
    return f'<img class="{cl}" src="{uri}" alt="{alt}">'

def units(good, total, name):
    return f'<div class="counted" role="img" aria-label="{name}">' + '<i class="mark"></i>'*good + '<i class="mark open"></i>'*(total-good) + '</div>'

def take(label, words):
    return f'<div class="take"><span>{label}</span><strong>{words}</strong></div>'

def spec(label, text):
    return f'<div class="spec"><span>{label}</span><b>{text}</b></div>'

def slide(title, sub, group, tag, body):
    num = len(slides)+1
    sub = sub.rstrip(".")
    slides.append(f'<article class="slide md3 md4" hidden data-title="{tag}" aria-labelledby="title-{num}"><div class="frame">{header}<section class="md3-intro"><h1 id="title-{num}">{title}</h1><p>{sub}</p></section>{body}<footer class="foot"><span>BENCHMATE / {group.upper()}</span><span>{num:02} / {tag.upper()}</span></footer></div></article>')

note("0:00–0:12","Opening", "Introduce Team 103. When a lab instructor shows three students the same repair, the fourth student still needs to see exactly what the instructor did. That is the job we took on.", "Final Maker Day, slides 2–3.")
slide("One repair, taught many times","A MakerLAB instructor can record a repair once and give each novice a guide for that machine.","vision","Customer &amp; wedge",'''
<div class="cols vision">
<div class="unit primary"><small>First users</small><h2>Cornell Tech<br>MakerLAB</h2><p>Novices learning soldering and 3D printer repairs.</p></div>
<div class="unit"><small>Instructor</small><h2>Show the<br>local setup</h2><p>Review the recorded steps alongside the lab’s written procedure.</p></div>
<div class="unit"><small>Training buyer</small><h2>Manufacturing<br>training teams</h2><p>Reuse a reviewed lesson when the next operator needs onboarding.</p></div></div>'''
+take("Our first use case","An expert shows how to replace a nozzle wiper on a modified X1C printer."))
note("0:12–0:43","Customer lead","The person using the lesson and the person buying it are different. Our first learner is a novice maker. The instructor knows how the lab’s machine differs from the factory model. The buyer we want to test later is a manufacturer’s training team. We started in MakerLAB because we could watch real novices try a specific task.","Final Maker Day, slide 3. Maker Day 2 and Maker Day 3 customer slides.")
imgs=root/"tmp/maker-day-3/img"
slide("Two first-time learners tried soldering","Maker Day 3 pilot  /  One learner per condition","experiments","Learning time",f'''
<div class="times"><div class="timeRows">
<div class="timed">{pic(imgs/'learner-youtube.jpg','Learner using YouTube at the soldering bench')}<div><small>YouTube alone</small><div class="barline"><i class="bar grey" style="width:455px"></i><b>19:00</b></div></div></div>
<div class="timed">{pic(imgs/'learner-benchmate.jpg','Learner using the BenchMate guide at the soldering bench')}<div><small>BenchMate</small><div class="barline blue"><i class="bar" style="width:125.32px"></i><b>5:14</b></div></div></div></div>
<div class="bigpanel"><small>Observed difference</small><strong>72%</strong><h2>less learning time</h2><p>Both boards showed comparable soldering quality by visual inspection.</p></div></div>'''
+take("Original buyer test","At 20 trainees: ≥30% less instructor time, ≥80% pass the skills check, zero critical omissions."))
note("0:43–1:18","Experiment lead","One first-time learner took 19 minutes with YouTube and another took 5 minutes 14 seconds with BenchMate. The BenchMate learner replayed individual steps. That is 13 minutes 46 seconds less learning time on this pair of boards. It gives us a reason to run the buyer pilot. Its primary measure is instructor minutes per trainee, including recording, review and intervention. We have yet to measure that outcome in the planned lab comparison.","Maker Day 3, Learner Time and Cost & Quality. Team 103 M5 Experiment Card 3. Timings are minutes:seconds. Estimated expert savings are excluded.")
slide("An expert still sets the chapter breaks","Since Maker Day 3  /  Blind test on one 13½-minute X1C repair recording","experiments","Chapter accuracy",f'''
<div class="two"><div class="evidence"><small>Required transitions found within 5 seconds</small>
<div class="largeunit"><strong>1/6</strong>{units(1,6,'One of six required transitions matched')}</div>
<div class="legend">Five missed cuts and five extra cuts.</div>
{spec("Original extraction targets","≥80% of steps in order, ≥80% of key poses correct, zero critical omissions")}
</div><div class="timelinepanel"><small>What the reviewer separated</small>
<div class="lineitem"><b>1:50</b><span>Place the template</span></div>
<div class="lineitem match"><b>2:17</b><span>Start drilling</span></div>
<div class="lineitem"><b>4:51</b><span>Clean the holes and rails</span></div>
<p>Only the drilling start matched automatically.</p></div></div>'''
+take("What we built","Studio keeps all 22 fine actions editable so the expert can group them into seven learner tasks."))
note("1:18–1:54","Experiment lead","On Maker Day 3, the extractor found all 13 checked facts across two recordings. Facts alone did not establish that the steps or hand poses were right. In our new blind timed-frame run the model found drilling at 137.26 seconds, within a quarter second of the reference. It missed the other five required cuts and proposed five extra. The expert-corrected guide is the one we show learners. We still need the four-video test and pose scoring.","M5 Experiment Card 1. Maker Day 3, Experiment 1. docs/evidence/x1c-study/REPORT.md and qwen-sequence.json. Times use the 810-second excerpt clock.")
slide("Which safety notes belong on this step?","Since Maker Day 3  /  Hand-washing and X1C repair tutorials checked against their manuals","experiments","Safety notes",f'''
<div class="two"><div class="evidence"><small>Correct notes in the team’s hand check</small>
<div class="largeunit"><strong>17/20</strong></div>{units(17,20,'Seventeen correct notes in twenty checked')}
<div class="legend">Three checked notes still needed correction.</div></div>
<div class="timelinepanel"><small>After adding checks for when rules apply</small>
<div class="metricrow"><b>5/5</b><span>expected safety notes found</span></div>
<div class="metricrow"><b>0</b><span>false conflicts, down from 8 in the earlier run</span></div>
</div></div>'''
+take("Learner trust is still open","The original target was for ≥3 in 4 learners to follow verified guidance at both decisions."))
note("1:54–2:29","Safety lead","We checked each tutorial against its own source and whether a rule applied to this setting. Across the two runs the system now finds all five expected safety notes. It previously flagged two false conflicts in hand-washing and six in the printer repair. Both counts fell to zero. The team’s separate hand check found three incorrect notes out of twenty. That is why experts review notes before publication. We still need the behavioral trust test: observe whether novices continue after the routine step and again after troubleshooting.","Final Maker Day, slide 5, for the 17/20 hand check. pipeline/eval/results/rag/LLM_RUNS.md, gemini recorded and gemini-after2 rows, for the expected-note and false-conflict counts. Maker Day 3, Experiment 2, and M5 Experiment Card 2.")
slide("Could a learner check the answer?","Since Maker Day 3  /  52 test questions across two tutorials, using the recorded Gemini benchmark","experiments","Learner chat",'''
<div class="cols measures">
<div class="unit"><small>Covered by the material</small><strong>44/45</strong><h2>received an answer</h2><div class="track"><i class="bar" style="width:97.78%"></i></div></div>
<div class="unit"><small>Of those 44 answers</small><strong>42/44</strong><h2>cited the expected source</h2><div class="track"><i class="bar" style="width:95.45%"></i></div></div>
<div class="unit"><small>Outside the material</small><strong>7/7</strong><h2>received a refusal</h2><div class="track"><i class="bar" style="width:100%"></i></div></div></div>
<p class="latency">Median response time: 4.3 seconds for X1C repair, 7.1 seconds for hand-washing.</p>'''
+take("What changed","In a separate local-model test, the quoted evidence supported only 7 of 11 answers. We added expert-reviewed replies."))
note("2:29–3:04","Safety lead","The recorded Gemini benchmark included 45 answerable questions and seven deliberately outside the lesson. The median answer took 4.3 seconds for the printer and 7.1 seconds for hand-washing. We measured latency but have no observed learner threshold for a tolerable delay. A source match is also a limited check. When we read the local model’s answer and its quote together, only seven of eleven answers were supported. Now an expert can save a reviewed answer for a recurring question, with its source visible at the step.","pipeline/eval/results/rag/CHAT.md for both recorded Gemini runs, as reported in the supplied draft. docs/evidence/x1c-study/chat-audit.md for the separate local free-text audit. README.md, Tune and test chat.")

def demo(title, subtitle, tag, image_name, audience, action, why, alt):
    slide(title,subtitle,"product demo",tag,f'''<div class="demoflow">
    <figure class="poster" data-clip="{image_name}">{pic(here/(image_name+'.png'),alt,'demo-still')}</figure>
    <div class="demotxt"><small>{audience}</small><h2>{action}</h2><p>{why}</p></div></div>''')

demo("Studio    /    Review the repair","A lab instructor opens a draft made from the recording and the written procedure.","Studio","studio","Expert workflow","Set the start of each task","Trim a step, check its safety note, then preview the exact revision before publishing.","Expert Studio showing the X1C source footage and seven learner chapters")
note("3:04–3:49","Studio demo lead","Allow 30 seconds of this slot for the Studio clip. Show the recording and SOP already loaded. Select the drilling task, change the start time, then open Private preview and publish that revision. The part we built is the editor and the handoff from the expert’s correction to what the learner actually sees. If playing live, use a local sample draft. The image on this slide is a still from the working local editor.","Captured from the local BenchMate Studio build. README.md, Expert Studio. docs/evidence/x1c-study/browser.json, edited preview.")
demo("Bench    /    Follow the published guide","A novice opens the X1C repair and jumps straight to positioning the template.","Bench","bench","Learner workflow","Replay just this step","Watch the expert’s hands. If the step is unclear, send feedback tied to that moment.","Bench learner view showing the selected template-placement task and playback controls")
note("3:49–4:27","Learner demo lead","Allow 24 seconds for this clip. Open the published repair, select Position the drilling template, replay the footage, and send a note on that step. Show where it appears in Studio. The learner can get back to the exact movement that caused confusion; the instructor knows which step to fix. The still comes from the working learner view.","Captured from the local BenchMate Bench build. README.md, published learner activity. docs/evidence/nozzle-cleaning/README.md, published-revision feedback verification.")
demo("Chat    /    Check the source mid-task","The learner asks which printed parts this particular modification uses.","Chat","chat","Question at the bench","Open the creator’s instructions","The answer names the hole template and rear backing plate. Its citation opens the excerpt for this modification.","Working Bench chat with the creator’s instructions expanded beside the current repair task")
note("4:27–5:05","Learner demo lead","Allow 24 seconds for the chat clip. While the template step is open, ask which two printed components the SteinWipe guide includes. Expand Sources. Read the two parts in the cited line and show the link marked Mod creator instructions. The factory manual describes the stock printer, so the source label changes whether a learner should apply the answer here. This reviewed example works in both the recorded and connected modes tested.","Captured from the local recorded Bench mode. docs/evidence/x1c-study/browser.json verifies the excerpt, label and destination URL in recorded and live modes.")
slide("What changed our minds","We changed our starting customer three times before we could test one real job.","reflection","Semester reflection",'''
<div class="cols reflect">
<div class="unit"><small>September</small><h2>We thought learners needed more feedback</h2><p>We started with HVAC technicians and homeowners.</p></div>
<div class="unit primary"><small>At the soldering bench</small><h2>One learner replayed the same step</h2><p>“I liked how I could repeat specific steps with the timestamps.”</p></div>
<div class="unit"><small>December</small><h2>We design around the local expert</h2><p>The expert decides where a step starts and which procedure fits the machine.</p></div></div>'''
+take("What we would redo","Pick one repair in week one. Recruit through the lab and label a test recording before building the editor."))
note("5:05–5:43","Reflection lead","In September we pictured an AI coach giving broadly useful feedback. In soldering, a learner showed us a more specific problem: they wanted the few seconds of the demonstration that applied to the step in front of them. Then we saw the printer model merge template placement with drilling, and saw safety notes land on the wrong step. We narrowed to an expert-reviewed lesson for one setup. Changing our starting customer three times cost recruiting time. We would get one lab partner and an agreed test set earlier.","Final Maker Day, slide 10. Maker Day 3, Learner Time, for learner quotation. docs/evidence/x1c-study/REPORT.md and pipeline/eval/results/rag/SUPPORT.md.")
slide("Our verdict is to pursue the lab pilot","Test the time savings with more learners. Keep an expert responsible for the published guide.","verdict","Next experiment",'''
<div class="cols verdict"><div class="unit primary"><small>Next experiment</small><strong>8</strong><h2>MakerLAB trainees</h2><p>Four use the lab’s usual training. Four use the reviewed guide.</p></div>
<div class="unit wide"><small>What earns a paid pilot</small><div class="targetrow"><b>≥30%</b><span>less instructor time per trainee, projected at 20 trainees</span></div><div class="targetrow"><b>≥80%</b><span>pass the same practical skills check</span></div><div class="targetrow"><b>0</b><span>safety-critical omissions</span></div></div></div>'''
+take("If the pilot clears all three","Seek one paid pilot with an equipment maker. Reliable automatic chaptering and hand-pose scoring are still open."))
note("5:43–6:25","Verdict lead","Our verdict is to pursue BenchMate for labs with a written procedure and an expert who will review the lesson. Recruit one or two trainers and eight novices. Include recording, editing, review and help time in the instructor comparison. Use the same supervised skills check in both groups. If the pilot clears the time, competency and safety targets, ask an equipment maker for one paid pilot. If it misses, use the recorded minutes and errors to decide what to fix before expanding.","M5 Experiment Card 3 for pilot design and thresholds. Final Maker Day, slide 9, for the proposed paid pilot. The lab and paid pilots are planned.")
slides.append(close.replace("12 / THANK YOU",f"{len(slides)+1:02} / THANK YOU"))
note("6:25–6:30","Closing","Thank the room and invite questions. Planned finish 6:30; the remaining 30 seconds absorb a slow handoff or demo. Assign the functional handoffs to the people who did that work before rehearsal. Demo timings already include the clips.","Team 103 Maker Day 4 speaking plan.")
assert len(slides) == len(notes) == 12
html=reference[:reference.index('<article')] + '\n'.join(slides) + reference[reference.rindex('</article>')+10:]
html=html.replace('Maker Day 3</title>','Maker Day 4</title>').replace('</style>',(here/'slides.css').read_text(encoding='utf-8')+'</style>',1)
html=html.replace('</body>',(here/'clip.html').read_text(encoding='utf-8')+'</body>')
(root/'BenchMate_Maker_Day_4.html').write_text(html,encoding='utf-8')
(here/'notes.json').write_text(json.dumps(notes,ensure_ascii=False),encoding='utf-8')
