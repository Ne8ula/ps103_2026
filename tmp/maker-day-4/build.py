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

def make_slide(num, title, sub, group, tag, body):
    sub = sub.rstrip(".")
    return f'<article class="slide md3 md4" hidden data-title="{tag}" aria-labelledby="title-{num}"><div class="frame">{header}<section class="md3-intro"><h1 id="title-{num}">{title}</h1><p>{sub}</p></section>{body}<footer class="foot"><span>BENCHMATE / {group.upper()}</span><span>{num:02} / {tag.upper()}</span></footer></div></article>'

def slide(title, sub, group, tag, body):
    slides.append(make_slide(len(slides)+1, title, sub, group, tag, body))

note("0:00–0:12","Opening", "Introduce Team 103. When a lab instructor shows three students the same repair, the fourth student still needs to see exactly what the instructor did. That is the job we took on.", "Final Maker Day, slides 2–3.")
slide("Meet BenchMate","Expert recordings become reviewed, step-by-step guides for hands-on work.","product introduction","Meet BenchMate",f'''<div class="product-overview"><figure>{pic(here/'studio.png', 'BenchMate Expert Studio tutorial editor, showing the X1C repair source video, editable tutorial sequence and private preview')}<figcaption>The expert’s view: review the footage and edit the X1C repair tutorial before sharing.</figcaption></figure>
<div class="product-summary"><section><small>For instructors</small><h2>Show it once.<br>Review each step.</h2><p>Turn a repair recording and the lab’s instructions into a guide.</p></section>
<section><small>For learners</small><h2>Replay the step<br>in front of you.</h2><p>Follow the video and ask questions about the current task.</p></section>
<section class="product-audience"><small>Starting in Cornell Tech MakerLAB</small><p>For people learning to solder or repair a 3D printer. Potential buyers: manufacturing training teams.</p></section></div></div>
''')
slides[-1]=slides[-1].replace('slide md3 md4', 'slide md3 md4 product-intro')
note("0:12–0:43","Customer lead","The person using the lesson and the person buying it are different. Our first learner is a novice maker. The instructor knows how the lab’s machine differs from the factory model. The buyer we want to test later is a manufacturer’s training team. We started in MakerLAB because we could watch real novices try a specific task.","Final Maker Day, slide 3. Maker Day 2 and Maker Day 3 customer slides.")
imgs=root/"tmp/maker-day-3/img"
slide("Experiment 1: Learning Time","Maker Day 3  /  Two beginners tried the same task, one with each guide","experiments","Learning time",f'''
<div class="times"><div class="timeRows">
<div class="timed">{pic(imgs/'learner-youtube.jpg','Learner using YouTube at the soldering bench')}<div><small>YouTube alone</small><div class="barline"><i class="bar grey" style="width:455px"></i><b>19:00</b></div></div></div>
<div class="timed">{pic(imgs/'learner-benchmate.jpg','Learner using the BenchMate guide at the soldering bench')}<div><small>BenchMate</small><div class="barline blue"><i class="bar" style="width:125.32px"></i><b>5:14</b></div></div></div></div>
<div class="bigpanel"><small>In this test</small><strong>72%</strong><h2>less learning time</h2><p>We looked at both boards. The solder joints looked similar.</p></div></div>'''
+take("What the lab pilot still needs to show","At 20 trainees, save ≥30% of instructor time, have ≥80% pass the skills check and miss no critical safety steps."))
note("0:43–1:18","Experiment lead","One first-time learner took 19 minutes with YouTube and another took 5 minutes 14 seconds with BenchMate. The BenchMate learner replayed individual steps. That is 13 minutes 46 seconds less learning time on this pair of boards. It gives us a reason to run the buyer pilot. Its primary measure is instructor minutes per trainee, including recording, review and intervention. We have yet to measure that outcome in the planned lab comparison.","Maker Day 3, Learner Time and Cost & Quality. Team 103 M5 Experiment Card 3. Timings are minutes:seconds. Estimated expert savings are excluded.")
slide("Where does the next step start?","Since Maker Day 3  /  We compared BenchMate’s cuts with an expert’s on one 13½-minute repair video","experiments","Chapter accuracy",f'''
<div class="two"><div class="evidence"><small>Step changes BenchMate found within 5 seconds</small>
<div class="largeunit"><strong>1/6</strong>{units(1,6,'One of six step changes matched')}</div>
<div class="legend">BenchMate missed five cuts and added five others.</div>
{spec("Our original targets","≥80% of steps in order, ≥80% of key hand positions correct, no critical safety steps missed")}
</div><div class="timelinepanel"><small>Three steps in the repair</small>
<div class="lineitem"><b>1:50</b><span>Place the template</span></div>
<div class="lineitem match"><b>2:17</b><span>Start drilling</span></div>
<div class="lineitem"><b>4:51</b><span>Clean the holes and rails</span></div>
<p>BenchMate found the moment drilling began.</p></div></div>'''
+take("What the instructor can change","In Studio, the instructor can edit all 22 actions and group them into seven steps."))
note("1:18–1:54","Experiment lead","On Maker Day 3, BenchMate found all 13 checked facts across two recordings. Facts alone did not establish that the steps or hand poses were right. In the new test, BenchMate marked the start of drilling less than a quarter second from the expert’s mark. It missed the other five required cuts and proposed five extra. The expert-corrected guide is the one we show learners. We still need the four-video test and a check of the hand positions.","M5 Experiment Card 1. Maker Day 3, Experiment 1. docs/evidence/x1c-study/REPORT.md and qwen-sequence.json. Times use the 810-second excerpt clock.")
slide("Did the safety notes match the manuals?","Since Maker Day 3  /  Hand-washing and X1C repair tutorials checked against their manuals","experiments","Safety notes",f'''
<div class="two"><div class="evidence"><small>Notes we checked and found correct</small>
<div class="largeunit"><strong>17/20</strong></div>{units(17,20,'Seventeen correct notes in twenty checked')}
<div class="legend">Three notes needed a correction.</div></div>
<div class="timelinepanel"><small>After checking which rules fit the task</small>
<div class="metricrow"><b>5/5</b><span>expected safety notes appeared in the guides</span></div>
<div class="metricrow"><b>0</b><span>warnings that wrongly flagged a conflict with the manual, down from 8</span></div>
</div></div>'''
+take("What we still need to test","Will at least 3 in 4 learners follow the checked instructions during both setup and troubleshooting?"))
note("1:54–2:29","Safety lead","We checked each tutorial against its own source and whether a rule applied to this setting. Across the two runs the system now finds all five expected safety notes. It previously flagged two false conflicts in hand-washing and six in the printer repair. Both counts fell to zero. The team’s separate review found three incorrect notes out of twenty. That is why experts review notes before publication. We still need the learner test to see whether beginners continue after the routine step and again after troubleshooting.","Final Maker Day, slide 5, for the 17/20 hand check. pipeline/eval/results/rag/LLM_RUNS.md, gemini recorded and gemini-after2 rows, for the expected-note and false-conflict counts. Maker Day 3, Experiment 2, and M5 Experiment Card 2.")
slide("Experiment 4: Learner Chat","Since Maker Day 3  /  We asked 52 questions about two tutorials","experiments","Learner chat",'''
<div class="cols measures">
<div class="unit"><small>Questions the guides covered</small><strong>44/45</strong><h2>received an answer</h2><div class="track"><i class="bar" style="width:97.78%"></i></div></div>
<div class="unit"><small>Of those 44 answers</small><strong>42/44</strong><h2>pointed to the right source</h2><div class="track"><i class="bar" style="width:95.45%"></i></div></div>
<div class="unit"><small>Questions outside the guides</small><strong>7/7</strong><h2>went unanswered</h2><div class="track"><i class="bar" style="width:100%"></i></div></div></div>
<p class="latency">Median wait for an answer was 4.3 seconds for the printer repair and 7.1 seconds for hand-washing.</p>'''
+take("What changed","Experts can now save answers they’ve checked."))
note("2:29–3:04","Safety lead","Our first chat test included 45 answerable questions and seven deliberately outside the lesson. The median answer took 4.3 seconds for the printer and 7.1 seconds for hand-washing. We timed the wait. We still need to see how long a learner at the printer is willing to wait. A source match is also a limited check. When we read each answer from our laptop test and the passage it cited together, only seven of eleven answers were supported. Now an expert can save a reviewed answer for a recurring question, with its source visible at the step.","pipeline/eval/results/rag/CHAT.md for both recorded Gemini runs, as reported in the supplied draft. docs/evidence/x1c-study/chat-audit.md for the separate local free-text audit. README.md, Tune and test chat.")

def demo(title, subtitle, tag, image_name, audience, action, why, alt):
    slide(title,subtitle,"product demo",tag,f'''<div class="demoflow">
    <figure class="poster" data-clip="{image_name}">{pic(here/(image_name+'.png'),alt,'demo-still')}</figure>
    <div class="demotxt"><small>{audience}</small><h2>{action}</h2><p>{why}</p></div></div>''')

demo("How an instructor prepares a guide","A lab instructor opens a draft made from the recording and the written procedure.","Studio","studio","In Studio","Set the start of each task","Trim a step, check its safety note, then watch the learner’s version before sharing it.","Expert Studio showing the X1C source footage and seven learner chapters")
note("3:04–3:49","Studio demo lead","Allow 30 seconds of this slot for the Studio clip. Show the recording and SOP already loaded. Select the drilling task, change the start time, then open Private preview and publish that revision. The part we built is the editor and the handoff from the expert’s correction to what the learner actually sees. If playing live, use a local sample draft. The image on this slide is a still from the working local editor.","Captured from the local BenchMate Studio build. README.md, Expert Studio. docs/evidence/x1c-study/browser.json, edited preview.")
demo("What the learner sees at the printer","A novice opens the X1C repair and jumps straight to positioning the template.","Bench","bench","At the printer","Replay just this step","Watch the instructor’s hands. Send a question about the exact step that’s unclear.","Bench learner view showing the selected template-placement task and playback controls")
note("3:49–4:27","Learner demo lead","Allow 24 seconds for this clip. Open the published repair, select Position the drilling template, replay the footage, and send a note on that step. Show where it appears in Studio. The learner can get back to the exact movement that caused confusion; the instructor knows which step to fix. The still comes from the working learner view.","Captured from the local BenchMate Bench build. README.md, published learner activity. docs/evidence/nozzle-cleaning/README.md, published-revision feedback verification.")
demo("Where did that answer come from?","The learner asks which printed parts this particular modification uses.","Chat","chat","Question at the bench","Open the creator’s instructions","The answer names the hole template and rear backing plate. The learner can open the original instructions.","Working Bench chat with the creator’s instructions expanded beside the current repair task")
note("4:27–5:05","Learner demo lead","Allow 24 seconds for the chat clip. While the template step is open, ask which two printed components the SteinWipe guide includes. Expand Sources. Read the two parts in the cited line and show the link marked Mod creator instructions. The factory manual describes the stock printer, so the source label changes whether a learner should apply the answer here. This reviewed example works in both the recorded and connected modes tested.","Captured from the local recorded Bench mode. docs/evidence/x1c-study/browser.json verifies the excerpt, label and destination URL in recorded and live modes.")
slide("Reflections","We changed who we were building for three times before testing a repair.","reflection","Reflections",'''
<div class="cols reflect">
<div class="unit"><small>September</small><h2>We thought learners needed more feedback</h2><p>We started with HVAC technicians and homeowners.</p></div>
<div class="unit primary"><small>At the soldering bench</small><h2>One learner replayed the same step</h2><p>“I liked how I could repeat specific steps with the timestamps.”</p></div>
<div class="unit"><small>December</small><h2>The instructor chooses the steps</h2><p>They know where each step starts and which instructions fit their machine.</p></div></div>'''
+take("If we started again","Pick one repair in week one. Find learners through the lab and mark the steps in a sample video before building the editor."))
note("5:05–5:43","Reflection lead","In September we pictured a coach that could give feedback on many different jobs. In soldering, a learner showed us a more specific problem: they wanted the few seconds of the demonstration that applied to the step in front of them. Then we saw the editor combine placing the template and drilling the holes, and saw safety notes land on the wrong step. We narrowed to an expert-reviewed lesson for one setup. Changing our starting customer three times cost recruiting time. We would get one lab partner and an agreed test set earlier.","Final Maker Day, slide 10. Maker Day 3, Learner Time, for learner quotation. docs/evidence/x1c-study/REPORT.md and pipeline/eval/results/rag/SUPPORT.md.")
slide("We’d keep going with an eight-person lab trial",'<strong>Verdict: worth pursuing, narrowed:</strong> an expert-reviewed training tool for labs with a written SOP, not a fully automatic tutorial generator.',"verdict","Next experiment",'''
<div class="cols verdict"><div class="unit primary"><small>Next experiment</small><strong>8</strong><h2>MakerLAB trainees</h2><p>Four use the lab’s usual training. Four use the reviewed guide.</p></div>
<div class="unit wide"><small>What we’d need to see</small><div class="targetrow"><b>≥30%</b><span>less instructor time per trainee, projected at 20 trainees</span></div><div class="targetrow"><b>≥80%</b><span>pass the same practical skills check</span></div><div class="targetrow"><b>0</b><span>critical safety steps missed</span></div></div></div>'''
+take("If we meet all three targets","Ask an equipment maker to pay for a trial. We still need to test how well BenchMate finds step changes and checks hand positions."))
slides[-1]=slides[-1].replace('slide md3 md4', 'slide md3 md4 has-verdict',1)
note("5:43–6:25","Verdict lead","Our verdict is to pursue BenchMate for labs with a written procedure and an expert who will review the lesson. Recruit one or two trainers and eight novices. Include recording, editing, review and help time in the instructor comparison. Use the same supervised skills check in both groups. If the pilot clears the time, competency and safety targets, ask an equipment maker for one paid pilot. If it misses, use the recorded minutes and errors to decide what to fix before expanding.","M5 Experiment Card 3 for pilot design and thresholds. Final Maker Day, slide 9, for the proposed paid pilot. The lab and paid pilots are planned.")
slides.append(close.replace("12 / THANK YOU",f"{len(slides)+1:02} / THANK YOU"))
note("6:25–6:30","Closing","Thank the room and invite questions. Planned finish 6:30; the remaining 30 seconds absorb a slow handoff or demo. Assign the functional handoffs to the people who did that work before rehearsal. Demo timings already include the clips.","Team 103 Maker Day 4 speaking plan.")
assert len(slides) == len(notes) == 12
def document(pages):
    prefix=reference[:reference.index('<article')].replace('Maker Day 3</title>','Maker Day 4</title>')
    prefix=prefix.replace('</style>',(here/'slides.css').read_text(encoding='utf-8')+'</style>',1)
    tail=reference[reference.rindex('</article>')+10:].replace('1 of 12',f'1 of {len(pages)}')
    return prefix+'\n'.join(pages)+tail

(here/'print.html').write_text(document(slides),encoding='utf-8')
(here/'notes.json').write_text(json.dumps(notes,ensure_ascii=False),encoding='utf-8')
recording=root/'docs/evidence/nozzle-cleaning/BenchMate-Maker-Day-UI.mp4'
video=base64.b64encode(recording.read_bytes()).decode('ascii')
demo_page=f'''<article class="slide md3 md4 recorded" hidden data-title="Recorded Demo" aria-labelledby="demo-title"><div class="frame">
<h1 id="demo-title">Recorded Demo</h1>
<video id="walkthrough" controls muted playsinline preload="metadata" aria-label="Full BenchMate walkthrough" src="data:video/mp4;base64,{video}"></video>
</div></article>'''
repair_page=make_slide(4,"Experiment 2: Guide Creation",
    "Since Maker Day 3  /  A 13½-minute nozzle-wiper repair on the X1C printer",
    "experiments","Building the guide",'''
<div class="repair-layout">
  <div class="repair-output"><small>In the instructor’s editor</small>
    <div class="repair-counts"><div><strong>22</strong><p>editable actions</p></div><div><strong>7</strong><p>reviewed steps</p></div></div>
    <p>The instructor can adjust each cut. Learners can replay the part they need.</p>
  </div>
  <div class="timelinepanel"><small>Three steps learners can jump to</small>
    <div class="lineitem"><b>1:50</b><span>Place the template</span></div>
    <div class="lineitem match"><b>2:17</b><span>Start drilling</span></div>
    <div class="lineitem"><b>4:51</b><span>Clean the holes and rails</span></div>
  </div>
</div>'''+take("Why the instructor reviews the cuts","BenchMate found 1 of 6 step changes within five seconds on its own. The instructor set the final cuts."))

safety_page=make_slide(5,"Experiment 3: Safety Notes",
    "Since Maker Day 3  /  Each note cites a rule. Only “must” or “shall” can trigger a critical flag.",
    "experiments","Safety notes",f'''
<div class="sop-results">
  <section class="sop-col"><small>What we found in the guides</small>
    <div class="sop-score"><strong>85%</strong><div><b>17 of 20 notes were correct</b>{units(17,20,'17 correct, 3 needed correction')}</div></div>
    <div class="sop-score"><strong>100%</strong><div><b>All 5 expected notes appeared</b>{units(5,5,'All five expected notes appeared')}</div></div>
  </section>
  <section class="sop-col"><small>Questions with the right source in the top five</small>
    <div class="sop-source"><div><b>Hand-washing</b><span>668-page FDA Food Code</span></div><strong>88%</strong><div class="sop-track" aria-hidden="true"><i style="width:88%"></i></div></div>
    <div class="sop-source"><div><b>Printer repair</b><span>20-page Bambu X1C manual</span></div><strong>95%</strong><div class="sop-track" aria-hidden="true"><i style="width:95%"></i></div></div>
  </section>
</div>
<div class="sop-alarms"><div class="sop-zero"><strong>0</strong><b>in the latest test</b></div><div><b>False conflicts</b><span>Previously 8</span></div><div><b>False “critical” flags</b><span>Previously 6</span></div><div><b>Details from the wrong setting</b><span>Previously 11</span></div></div>
'''+take("What we’ll test next","Test faster instructor review on more manuals. Our learner target is still 3 in 4 following the checked guidance at both decisions."))

chat_page=slides[5].replace(' for the printer repair and 7.1 seconds for hand-washing.', ' for the printer repair.')
live_pages=slides[:3]+[repair_page,safety_page,chat_page,demo_page]
for n,page in enumerate(slides[9:],8):
    if n==9:
        page=page.replace("We’d keep going with an eight-person lab trial","What's Next").replace('data-title="Next experiment"', '''data-title="What's Next"''').replace(' / NEXT EXPERIMENT</span>'," / WHAT'S NEXT</span>")
    live_pages.append(re.sub(r'(<span>)\d{2}( / [^<]+</span></footer>)',rf'\g<1>{n:02d}\2',page))
# Reuse the requested workflow slide from Maker Day 2 after the product introduction.
workflow_source=(root/'BenchMate_Maker_Day_2.html').read_text(encoding='utf-8')
workflow=next(a for a in re.findall(r'<article\b.*?</article>',workflow_source,re.S) if 'How BenchMate Works' in a)
workflow=workflow.replace('<section class="workflow-benefits" aria-labelledby="workflow-benefits-title"><h2 id="workflow-benefits-title">Learning Priorities</h2><ul class="workflow-benefits-list"><li>Visual Guidance</li><li>Contextual Feedback</li><li>Equipment Specificity</li><li>Correctness</li></ul></section>','<section class="workflow-benefits customer-wedge" aria-labelledby="workflow-benefits-title"><h2 id="workflow-benefits-title">Customers and Wedge</h2><ul class="workflow-benefits-list"><li><strong>Customers:</strong> Lab instructors and manufacturing training teams that train new equipment operators.</li><li><strong>Wedge:</strong> Start in Cornell Tech MakerLAB with an expert-reviewed guide for one X1C printer repair.</li></ul></section>')
live_pages.insert(2,workflow.replace('Maker Day 2','Maker Day 4'))
for i,page in enumerate(live_pages,1):
    live_pages[i-1]=re.sub(r'(<span>)\d{2}( / [^<]+</span></footer>)',lambda m:m[1]+f'{i:02}'+m[2],page)
live=document(live_pages)
live=live.replace('</style>',(here/'live-evidence.css').read_text(encoding='utf-8')+'</style>',1)
live=live.replace("input,textarea,select,[contenteditable]","input,textarea,select,video,[contenteditable]")
live=live.replace("  history.replaceState(",'''  const player=document.getElementById('walkthrough');
  if (slides[current].contains(player)) {
    if (player.ended) player.currentTime=0;
    player.play().catch(()=>{}); // Native controls remain available if autoplay is restricted.
  } else {
    player.pause();
  }
  history.replaceState(''')
(root/'BenchMate_Maker_Day_4.html').write_text(live,encoding='utf-8')
