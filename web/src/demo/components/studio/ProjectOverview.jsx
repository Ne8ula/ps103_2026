import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, HardHat, Play, GitCompareArrows } from 'lucide-react';
import { Button, Badge, VideoPlayer, playVideo, Disclosure } from '../../../ui';
import { CourseTimeline, TraineeMark, ReviewMark } from './CourseTimeline.jsx';
import { MEDIA } from '../../lib/useDemoData.js';
import { useBenchActivity, FEEDBACK_KINDS } from '../../lib/useBenchActivity.js';
import { stepAtTutorialTime } from '../../lib/steps.js';
import { fmt } from '../../lib/format.js';

import {benchData,recordedCourse} from '../../lib/course.js';
import {EditedVideo} from '../EditedVideo.jsx';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const kindLabel = Object.fromEntries(FEEDBACK_KINDS.map((k) => [k.id, k.label]));

/** A live project: the course, with trainee input and review items marked on its timeline. */
export function ProjectOverview({ D:sampleData, project, items, decisions, openRaw }) {
  const course=useMemo(()=>project.course||recordedCourse(sampleData,project),[project,sampleData]);
  const D=useMemo(()=>course?benchData(course):sampleData,[course,sampleData]);
  const [command,setCommand]=useState(null);
  const steps = D.after.steps.steps;
  const activity=useBenchActivity(project.id);
  const video = useRef(null);
  const [cur, setCur] = useState(() => Math.max(0, steps.findIndex((s) => { const a = activity.forStep(s.id); return a.photos.length || a.feedback.length; })));

  const select = (i) => { setCur(i); if(course)setCommand({time:D.offsets[i].card,play:false});else if (D.offsets[i]) playVideo(video.current, D.offsets[i].card, { play: false }); };
  const onTime = () => { const v = video.current; if (v && !v.paused) { const i = stepAtTutorialTime(D, v.currentTime); if (i >= 0) setCur(i); } };

  const itemsFor = id => items.all.filter(x=>x.stepId===id||steps.find(s=>s.id===id)?.members?.includes(x.stepId));
  const lanes = [
    { name: 'Trainees', cells: steps.map((s) => { const a = activity.forStep(s.id); return <TraineeMark photos={a.photos.length} feedback={a.feedback.length} />; }) },
    { name: 'Review', cells: steps.map((s) => { const it = itemsFor(s.id); const d = it.filter((x) => decisions[x.id]).length; return <ReviewMark open={it.length - d} decided={d} />; }) },
  ];

  const step = steps[cur];
  const { photos, feedback } = activity.forStep(step.id);
  const review = itemsFor(step.id);

  return (
    <div className="dm-stack-lg">
      <div className="dm-live">
        <CheckCircle2 aria-hidden="true" />
        <div><b>Live on Bench</b><span className="dm-small muted">{steps.length} steps · {fmt(D.tutorial_duration)} · {plural(activity.totals.photos, 'photo')} · {activity.totals.feedback} feedback</span></div>
        <span className="dm-row__spacer" />
        <Button size="sm" variant="secondary" icon={HardHat} href={'#bench/'+encodeURIComponent(project.id)}>Open in Bench</Button>
      </div>

      <div className="dm-overview">
        {course?<EditedVideo data={D} course={course} active command={command} onClock={(_,i)=>setCur(i)}/>:<VideoPlayer ref={video} src={MEDIA.tutorial} cues={D.subs.tutorial} cuesTop onTimeUpdate={onTime} />}
        <section className="dm-stepinfo" aria-labelledby="dm-stepinfo-title">
        <div className="dm-row dm-row--between">
          <h3 id="dm-stepinfo-title">Step {cur + 1} · {step.title}</h3>
          <Button size="sm" variant="ghost" icon={Play} disabled={!D.offsets[cur]} onClick={() => course?setCommand({time:D.offsets[cur].card,play:true}):playVideo(video.current,D.offsets[cur].card)}>Play</Button>
        </div>
        {photos.length + feedback.length === 0 && review.length === 0 && <p className="dm-small muted">No trainee input or review items on this step.</p>}
        {photos.length > 0 && <ul className="dm-photos dm-photos--sm">{photos.map((p) => <li key={p.id}><img src={p.src} alt={`Trainee photo for step ${cur + 1}`} /></li>)}</ul>}
        {feedback.length > 0 && (
          <ul className="dm-fblist">{feedback.map((f) => <li key={f.id}><span className={`dm-kind dm-kind--${f.kind} is-on is-static`}>{kindLabel[f.kind]}</span><p>{f.text}</p></li>)}</ul>
        )}
        {review.length > 0 && (
          <ul className="dm-reviewlist">
            {review.map((x) => (
              <li key={x.id}>
                {decisions[x.id]
                  ? <Badge tone="ok">Decided</Badge>
                  : <Badge tone="crit">Open</Badge>}
                <span>{x.title}</span>
                {decisions[x.id] && <span className="dm-small muted">→ {decisions[x.id].label}{decisions[x.id].sample ? ' (sample data)' : ''}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
        <CourseTimeline steps={steps.map((s, i) => ({ id: s.id, title: s.title, weight: D.offsets[i] ? D.offsets[i].end - D.offsets[i].card : 1 }))} lanes={lanes} current={cur} onSelect={select} />
      </div>


      {project.sample&&!project.course&&<Disclosure summary="Scores against hand labels">
        <p className="dm-small">{sampleData.after.steps.steps.length} generated clips vs {sampleData.labels.length} labelled, so the draft still over-splits. Boundary F1 (±5 s): {sampleData.eval.after.boundaries.f1}.</p>
        <div className="dm-row" style={{ marginTop: 12 }}>
          <Button size="sm" variant="secondary" icon={GitCompareArrows} onClick={() => openRaw(0, 'studio')}>Before / after</Button>
        </div>
      </Disclosure>}
    </div>
  );
}
