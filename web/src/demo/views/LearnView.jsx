import { useCallback, useEffect, useRef, useState } from 'react';
import { VideoPlayer, playVideo } from '../../ui';
import { StepRail } from '../components/StepRail.jsx';
import { StepStrip } from '../components/StepStrip.jsx';
import { StepDetail } from '../components/StepDetail.jsx';
import { StepPager } from '../components/StepPager.jsx';
import { MEDIA } from '../lib/useDemoData.js';
import { stepAtTutorialTime } from '../lib/steps.js';
import { fmt } from '../lib/format.js';

/** Learner view: the generated tutorial, followed step by step. */
export function LearnView({ D, openRaw, active }) {
  const steps = D.after.steps.steps;
  const video = useRef(null);
  const hold = useRef(0);
  const [idx, setIdx] = useState(0);

  const playAt = useCallback((t) => { hold.current = Date.now() + 800; playVideo(video.current, t); }, []);
  const select = useCallback((i, seek = true) => {
    const n = Math.max(0, Math.min(steps.length - 1, i));
    setIdx(n);
    if (seek && D.offsets[n]) { hold.current = Date.now() + 800; playVideo(video.current, D.offsets[n].card, { play: !video.current?.paused }); }
  }, [D, steps.length]);

  // Follow the video: highlight whichever step is playing.
  const onTime = () => {
    const v = video.current;
    if (!v || v.paused || Date.now() < hold.current) return;
    const i = stepAtTutorialTime(D, v.currentTime);
    if (i >= 0) setIdx((cur) => (cur === i ? cur : i));
  };

  useEffect(() => { if (!active) video.current?.pause(); }, [active]);

  const titles = steps.map((s) => s.title);
  const weights = D.offsets.map((o) => (o ? o.end - o.card : 1));

  return (
    <div className="dm-learn">
      <div className="dm-learn__main">
        <div className="dm-learn__player">
          <VideoPlayer ref={video} src={MEDIA.tutorial} cues={D.subs.tutorial} cuesTop cueLabel="Narration and step titles" onTimeUpdate={onTime} />
          <StepStrip weights={weights} titles={titles} current={idx} onSelect={select} />
        </div>
        <StepDetail D={D} index={idx} step={steps[idx]} total={steps.length} playAt={playAt} openRaw={openRaw} />
      </div>
      <aside className="dm-learn__side" aria-label="All steps">
        <div className="dm-side__head">
          <h2 className="dm-side__title">Steps</h2>
          <span className="dm-small muted mono">{steps.length} · {fmt(D.tutorial_duration)}</span>
        </div>
        <StepRail items={steps.map((s, i) => ({ id: s.id, title: s.title, time: D.offsets[i]?.card }))} current={idx} onSelect={select} />
      </aside>
      <StepPager current={idx} total={steps.length} onSelect={select} />
    </div>
  );
}
