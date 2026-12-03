import { useRef, useState } from 'react';
import { CheckCircle2, HardHat, Play, GitCompareArrows } from 'lucide-react';
import { Button, Badge, VideoPlayer, playVideo, Disclosure } from '../../../ui';
import { CourseTimeline, TraineeMark, ReviewMark } from './CourseTimeline.jsx';
import { MEDIA } from '../../lib/useDemoData.js';
import { useBenchActivity, FEEDBACK_KINDS } from '../../lib/useBenchActivity.js';
import { stepAtTutorialTime } from '../../lib/steps.js';
import { fmt } from '../../lib/format.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const kindLabel = Object.fromEntries(FEEDBACK_KINDS.map((k) => [k.id, k.label]));

/** A live project: the course, with trainee input and review items marked on its timeline. */
export function ProjectOverview({ D, project, items, decisions, openRaw }) {
  const steps = D.after.steps.steps;
  const bench = useBenchActivity();
  // Bench plays the sample course, so trainee input belongs to the sample project only.
  const empty = { feedback: [], photos: [] };
  const activity = project?.sample ? bench : { ...bench, forStep: () => empty, totals: { photos: 0, feedback: 0 } };
  const video = useRef(null);
  const [cur, setCur] = useState(() => Math.max(0, steps.findIndex((s) => { const a = activity.forStep(s.id); return a.photos.length || a.feedback.length; })));

  const select = (i) => { setCur(i); if (D.offsets[i]) playVideo(video.current, D.offsets[i].card, { play: false }); };
  const onTime = () => { const v = video.current; if (v && !v.paused) { const i = stepAtTutorialTime(D, v.currentTime); if (i >= 0) setCur(i); } };

  const itemsFor = (id) => items.all.filter((x) => x.stepId === id);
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
        <Button size="sm" variant="secondary" icon={HardHat} href="#bench">Open in Bench</Button>
      </div>

      <div className="dm-overview">
        <VideoPlayer ref={video} src={MEDIA.tutorial} cues={D.subs.tutorial} cuesTop onTimeUpdate={onTime} />
        <section className="dm-stepinfo" aria-labelledby="dm-stepinfo-title">
        <div className="dm-row dm-row--between">
          <h3 id="dm-stepinfo-title">Step {cur + 1} · {step.title}</h3>
          <Button size="sm" variant="ghost" icon={Play} disabled={!D.offsets[cur]} onClick={() => playVideo(video.current, D.offsets[cur].card)}>Play</Button>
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


      <Disclosure summary="Scores against hand labels">
        <p className="dm-small">{steps.length} steps vs {D.labels.length} labelled, so the draft still over-splits. Boundary F1 (±5 s): {D.eval.after.boundaries.f1}.</p>
        <div className="dm-row" style={{ marginTop: 12 }}>
          <Button size="sm" variant="secondary" icon={GitCompareArrows} onClick={() => openRaw(0, 'studio')}>Before / after</Button>
        </div>
      </Disclosure>
    </div>
  );
}
