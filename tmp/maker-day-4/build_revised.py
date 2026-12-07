"""Builds BenchMate_Product_Studio_Final.html from the live Maker Day 4 deck.

Reuses its styles, media and unchanged slides; where an older deck disagrees, Maker Day 4 wins.
The one walkthrough video is moved between slides and played per clip (start/end in seconds,
from docs/evidence/nozzle-cleaning/Maker-Day-speaker-cues.md).
"""
from pathlib import Path
import re

here = Path(__file__).resolve().parent
root = here.parent.parent
src = (root / "BenchMate_Maker_Day_4.html").read_text(encoding="utf-8")
by = {re.search(r'data-title="([^"]*)"', a)[1]: a for a in re.findall(r"<article\b.*?</article>", src, re.S)}
header = re.search(r'<header class="head">.*?</header>', by["Learning time"], re.S)[0]
wordmark = re.search(r'<img src="[^"]+" alt="BenchMate" class="custom-wordmark">', header)[0]
studio = re.search(r'<img src="data:image/png[^"]+" alt="BenchMate Expert Studio[^"]*">', by["Meet BenchMate"])[0]
video = re.search(r'<video id="walkthrough".*?</video>', by["Recorded Demo"], re.S)[0]


def swap(text, old, new):
    assert old in text, old
    return text.replace(old, new, 1)


def icon(paths):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{paths}</svg>')


def take(label, words):
    return f'<div class="take"><span>{label}</span><strong>{words}</strong></div>'


pages = []


def page(title, sub, group, tag, body, cls=""):
    n = len(pages) + 1
    pages.append(f'<article class="slide md3 md4 {cls}" hidden data-title="{tag}" aria-labelledby="title-{n}"><div class="frame">{header}'
                 f'<section class="md3-intro"><h1 id="title-{n}">{title}</h1><p>{sub}</p></section>{body}'
                 f'<footer class="foot"><span>BENCHMATE / {group.upper()}</span><span>00 / {tag.upper()}</span></footer></div></article>')


def columns(items):
    return '<div class="cols reflect">' + "".join(
        f'<div class="unit{" primary" if primary else ""}"><small>{label}</small><h2>{head}</h2><p>{text}</p></div>'
        for label, head, text, primary in items) + "</div>"


def feature(title, sub, tag, start, end, lead, rows, learned):
    body = "".join(f'<div class="metricrow{" match" if key else ""}"><b>{value}</b><span>{text}</span></div>' for value, text, key in rows)
    page(title, sub, "what we built and tested", tag,
         f'<div class="feature-body"><figure class="clip" data-start="{start}" data-end="{end}"></figure>'
         f'<div class="feature-side"><small>What’s new</small><p>{lead}</p>{body}{take("What we learned", learned)}</div></div>', "feature")


pages.append(by["Introduction"])

page("Hands-On Training Doesn’t Scale", "Every new operator needs an expert to show them the task on their machine", "the problem", "The problem",
     columns([
         ("Who has the problem", "Teams that train equipment operators", "Lab instructors and manufacturing training teams.", False),
         ("What they’re trying to do", "Get every newcomer doing the task right", "Safely, on their own machine, without repeating the lesson each time.", False),
         ("Why it’s hard today", "The expert has to show it again", "Training is costly to scale, and know-how leaves with experienced staff.", True),
     ]) + take("At the bench", "An instructor shows three students the same repair. The fourth still needs to see exactly what the instructor did."))

page("Today’s Options Are Frustrating", "What a new operator falls back on when the expert isn’t there", "the problem", "Alternatives",
     '<div class="options">'
     + f'<section class="option">{icon("<path d=\"m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5\"/><rect x=\"2\" y=\"6\" width=\"14\" height=\"12\" rx=\"2\"/>")}<h2>YouTube videos</h2><p>Limited feedback. You rewatch to find one step.</p></section>'
     + f'<section class="option">{icon("<path d=\"M12 7v14\"/><path d=\"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z\"/>")}<h2>Written manuals</h2><p>Text for the factory model, not your setup.</p></section>'
     + f'<section class="option">{icon("<path d=\"M12 8V4H8\"/><rect width=\"16\" height=\"12\" x=\"4\" y=\"8\" rx=\"2\"/><path d=\"M2 14h2\"/><path d=\"M20 14h2\"/><path d=\"M15 13v2\"/><path d=\"M9 13v2\"/>")}<h2>General AI chatbots</h2><p>Accuracy varies from answer to answer.</p></section>'
     + f'<section class="option">{icon("<path d=\"M2 3h20\"/><path d=\"M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3\"/><path d=\"m7 21 5-5 5 5\"/>")}<h2>Human instructors</h2><p>Costly to scale. One demonstration at a time.</p></section>'
     + '</div><div class="heard">'
     '<blockquote><p>“Some details are in the end of the video, so I need to watch the whole video many times.”</p><cite>Learner using YouTube · Soldering test</cite></blockquote>'
     '<blockquote><p>“I do not really need text; I watch the movements.”</p><cite>Heki · Visual learning interview</cite></blockquote>'
     '<blockquote><p>“specific information for my specific setup.”</p><cite>Yura · 3D-printing interview</cite></blockquote></div>'
     + take("The insight", "Learners want the expert’s few seconds for the step in front of them, on their own machine. The instructor knows where each step starts."))

n = len(pages) + 1
pages.append(f'<article class="slide md3 md4" hidden data-title="Introducing BenchMate" aria-labelledby="title-{n}"><div class="frame">'
             f'<div class="introducing"><div><h1 id="title-{n}"><small>Introducing</small>{wordmark.replace(" class=\"custom-wordmark\"", "")}</h1>'
             '<p>BenchMate turns an expert’s recording of a hands-on task into a <strong>checked, step-by-step guide</strong> that new operators follow at the machine.</p></div>'
             f'<figure>{studio}<figcaption>The instructor’s view: reviewing a printer-repair guide before sharing it.</figcaption></figure></div>'
             '<footer class="foot"><span>BENCHMATE / THE SOLUTION</span><span>00 / INTRODUCING BENCHMATE</span></footer></div></article>')

how = by["How It Works"]
for old, new in [
    ('class="slide workflow"', 'class="slide workflow md4"'),
    ("<p>Existing manuals and demos become reviewed, hands-on learning guides.</p>", "<p>Expert footage and written procedures become reviewed, step-by-step guides</p>"),
    ("<h2>Upload Sources</h2>", "<h2>What Goes In</h2>"),
    ("<h2>Expert Review</h2>", "<h2>What BenchMate Does</h2>"),
    ("<h2>Guided Learning</h2>", "<h2>What Comes Back</h2>"),
    ("<p>Manuals + Expert Video</p>", '<ul class="flow-points"><li>Uncut video of an expert’s demo</li><li>Manuals and SOPs for that equipment</li></ul>'),
    ("<p><span>AI Drafts Steps</span><span>Experts Approve</span></p>", '<ul class="flow-points"><li>Segments video by hands and speech</li><li>Drafts steps; retrieval cites the SOP</li><li>Expert edits and approves every step</li></ul>'),
    ("<p><span>Step-By-Step Support</span><span>For Each Learner</span></p>", '<ul class="flow-points"><li>A step-by-step guide, opened by QR</li><li>Step replay, diagrams and cited chat</li><li>Learner questions return to the expert</li></ul>'),
]:
    how = swap(how, old, new)
how, cut = re.subn(r'<section class="workflow-benefits.*?</section>\s*', "", how, flags=re.S)
assert cut == 2
pages.append(swap(how, '<footer class="foot">', take("What the customer gets back", "One recording becomes a reviewed guide for every new operator, plus a record of where learners got stuck.") + '<footer class="foot">'))

page("Who It’s For", "The buyer and the user are different people", "the business", "Who it’s for",
     columns([
         ("Who would buy it", "Manufacturing training teams", "They onboard new equipment operators, and training is costly to scale.", False),
         ("Who would use it", "Instructors and new operators", "The instructor records and reviews once. Operators follow the guide at the machine.", True),
         ("What they’d do better", "Train more people per expert hour", "Keep expert know-how in a checked guide that every trainee can reuse.", False),
     ]) + take("Where we’re starting", "Cornell Tech MakerLAB: lab instructors and novice makers, with one expert-reviewed X1C printer repair."))

feature("Finding The Steps In The Footage", "Expert side  /  Hand-aware video segmentation", "Finding the steps", 47, 67,
        "BenchMate follows the expert’s hands and speech to split a recording into actions the instructor can edit.",
        [("22", "editable actions found in a 13½-minute repair video", False), ("7", "steps after the instructor’s review", False),
         ("1/6", "step changes placed within five seconds on its own", True)],
        "BenchMate drafts the cuts. The instructor sets the final ones.")
feature("Safety Notes From The Manual", "Expert side  /  Each note cites a rule in the written procedure", "Safety notes", 18, 46,
        "BenchMate searches the written procedure and attaches the rule that applies to each step.",
        [("17/20", "safety notes were correct when we checked them", True), ("5/5", "expected notes appeared in the guides", False),
         ("0", "false conflicts with the manual, down from 8", False)],
        "Three notes needed a correction, so an expert reviews every note before publishing.")
feature("Replay Just The Step You Need", "Learner side  /  A step-by-step guide with the expert’s hands and a drawing of each movement", "Learning time", 94, 131,
        "Learners jump to one step, slow it down, and compare a diagram with the expert’s hands.",
        [("19:00", "for one beginner to learn a soldering task with YouTube alone", False), ("5:14", "for another beginner with the BenchMate guide", False),
         ("72%", "less learning time. The solder joints looked similar.", True)],
        "“I liked how I could repeat specific steps with the timestamps.” One learner per guide so far.")
feature("Ask A Question, Check Your Work", "Learner side  /  Answers from the reviewed guide and a camera check on each step", "Chat and camera check", 131, 193,
        "Answers come from the guide and show their source. The camera check pauses the guide when it can’t see the step done.",
        [("44/45", "questions the guides cover received an answer", False), ("42/44", "of those answers pointed to the right source", True),
         ("7/7", "questions outside the guides went unanswered", False)],
        "Experts can now save answers they’ve checked for the questions learners keep asking.")

page("What We’re Still Working On", "Processing takes time in this first version", "what we built and tested", "Still working on",
     '<div class="cols verdict speed"><div class="unit primary"><small>First version</small><strong>33 min</strong><h2>to process a <span class="nb">13½-minute</span> repair video</h2>'
     '<p>It runs on its own, but the instructor waits before reviewing.</p></div>'
     '<div class="unit wide"><small>How more footage helps</small>'
     '<div class="targetrow"><b>01</b><span>We’ve timed one video stage by stage. Checking steps against the manual took 12½ of the 33 minutes</span></div>'
     '<div class="targetrow"><b>02</b><span>More videos, of different lengths and tasks, show whether that stage is always the slowest</span></div>'
     '<div class="targetrow"><b>03</b><span>Then we speed up the stage that keeps instructors waiting longest</span></div></div></div>'
     + take("Also still open", "Finding step changes without help (1 of 6 today), and testing with more than one learner per guide."))

pages.append(swap(by["What's Next"], "a written SOP", "a written procedure"))
pages.append(by["Thank You"])
shown = len(pages)
pages.append('<article class="slide md3 md4 recorded" hidden data-title="Appendix: Full Walkthrough" aria-labelledby="demo-title"><div class="frame">'
             f'<h1 id="demo-title">Appendix: Full Walkthrough</h1><figure class="clip" data-start="0">{video}</figure></div></article>')

for i, p in enumerate(pages, 1):
    pages[i - 1] = re.sub(r"(<span>)\d{2}( / [^<]+</span></footer>)", lambda m: m[1] + f"{i:02}" + m[2], p)

out = src[:src.index("<article")] + "\n".join(pages) + src[src.rindex("</article>") + 10:]
out = swap(out, "</style>", (here / "revised.css").read_text(encoding="utf-8") + "</style>")
out = swap(out, "1 of 11", f"1 of {len(pages)}")
# One video element serves every clip: move it into the current slide's slot and play that slot's range.
out = swap(out, """  if (slides[current].contains(player)) {
    if (player.ended) player.currentTime=0;
    player.play().catch(()=>{}); // Native controls remain available if autoplay is restricted.
  } else {
    player.pause();
  }""", """  const slot=slides[current].querySelector('.clip');
  if (slot) {
    slot.append(player);
    clipEnd=Number(slot.dataset.end)||Infinity;
    player.currentTime=Number(slot.dataset.start);
    player.play().catch(()=>{}); // Native controls remain available if autoplay is restricted.
  } else {
    player.pause();
  }""")
out = swap(out, "let current=0;", """let current=0, clipEnd=Infinity;
document.getElementById('walkthrough').addEventListener('timeupdate',event=>{
  if (event.target.currentTime>=clipEnd) {event.target.pause();clipEnd=Infinity;} // Pressing play again continues past the clip.
});""")

assert shown == 13 and out.count("<article") == 14 and out.count('id="walkthrough"') == 1
assert not re.search(r"<span>00 / ", out)
out = out.replace("Maker Day 4", "Product Studio Final").replace("MAKER DAY 4", "PRODUCT STUDIO FINAL")
(root / "BenchMate_Product_Studio_Final.html").write_text(out, encoding="utf-8")
print(f"{shown} slides + appendix, {len(out) / 1e6:.1f} MB")
