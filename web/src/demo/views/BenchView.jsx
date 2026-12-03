import { useCallback, useEffect, useRef, useState } from 'react';
import { VideoPlayer, playVideo } from '../../ui';
import { StepRail } from '../components/StepRail.jsx';
import { StepStrip } from '../components/StepStrip.jsx';
import { StepDetail } from '../components/StepDetail.jsx';
import { StepPager } from '../components/StepPager.jsx';
import { WorkPanel } from '../components/bench/StepInput.jsx';
import { useStepInput } from '../lib/useStepInput.js';
import { MEDIA } from '../lib/useDemoData.js';
import { useBenchActivity } from '../lib/useBenchActivity.js';
import { PracticeCamera } from '../../vision';
import { stepAtTutorialTime } from '../lib/steps.js';
import { fmt } from '../lib/format.js';

/** Bench: the trainee watches the course, jumps between steps, and adds feedback and work photos per step. */
export function BenchView({ D, active }) {
  const steps = D.after.steps.steps;
  const video = useRef(null);
  const hold = useRef(0);
  const [idx, setIdx] = useState(0);
  const [now, setNow] = useState(0);
  const activity = useBenchActivity();
  const [practice, setPractice] = useState({ on: false, holdAtStepEnd: false });
  const last = useRef(0);
  const held = useRef(-1);                     // the step whose end we already paused at

  const playAt = useCallback((t) => { hold.current = Date.now() + 800; playVideo(video.current, t); }, []);
  const select = useCallback((i, seek = true) => {
    const n = Math.max(0, Math.min(steps.length - 1, i));
    setIdx(n);
    held.current = -1;
    if (seek && D.offsets[n]) { hold.current = Date.now() + 800; playVideo(video.current, D.offsets[n].card, { play: !video.current?.paused }); }
  }, [D, steps.length]);

  const onTime = () => {
    const v = video.current;
    if (!v) return;
    const before = last.current;
    last.current = v.currentTime;
    setNow(v.currentTime);
    if (v.paused || Date.now() < hold.current) return;
    // While practising, stop where this step ends, so the camera keeps recording against this step.
    // It pauses once: pressing play again carries on into the next step.
    const end = D.offsets[idx]?.end;
    if (end != null && v.currentTime < end - 1) held.current = -1;
    if (practice.holdAtStepEnd && end != null && held.current !== idx && before < end && v.currentTime >= end - 0.05 && v.currentTime - before < 1) {
      held.current = idx;
      v.pause();
      v.currentTime = end - 0.05;
      return;
    }
    const i = stepAtTutorialTime(D, v.currentTime);
    if (i >= 0) setIdx((cur) => (cur === i ? cur : i));
  };
  useEffect(() => { if (!active) video.current?.pause(); }, [active]);

  const step = steps[idx];
  const input = useStepInput(step, idx + 1, activity);
  const marked = steps.map((s) => { const a = activity.forStep(s.id); return a.photos.length + a.feedback.length > 0; });
  return (
    <div className="dm-learn">
      <div className="dm-learn__main">
        <div className={`dm-practice ${practice.on ? 'is-live' : ''}`}>
          <div className="dm-learn__player">
            <VideoPlayer ref={video} src={MEDIA.tutorial} cues={D.subs.tutorial} cuesTop cueLabel="Narration and step titles" onTimeUpdate={onTime} />
            <StepStrip weights={D.offsets.map((o) => (o ? o.end - o.card : 1))} titles={steps.map((s) => s.title)} current={idx} onSelect={select} marked={marked} />
          </div>
          <PracticeCamera projectId={D.project_id} step={step} number={idx + 1} total={steps.length} active={active} onStateChange={setPractice} />
        </div>
        <StepDetail key={step.id} D={D} index={idx} step={step} now={now} playAt={playAt} />
        <WorkPanel ui={input} />
      </div>
      <aside className="dm-learn__side" aria-label="All steps">
        <div className="dm-side__head">
          <h2 className="dm-side__title">Steps</h2>
          <span className="dm-small muted mono">{steps.length} · {fmt(D.tutorial_duration)}</span>
        </div>
        <StepRail current={idx} onSelect={select}
          items={steps.map((s, i) => {
            const a = activity.forStep(s.id);
            return { id: s.id, title: s.title, time: D.offsets[i]?.card, photos: a.photos.length, notes: a.feedback.length };
          })} />
      </aside>
      <StepPager current={idx} total={steps.length} onSelect={select} />
    </div>
  );
}
