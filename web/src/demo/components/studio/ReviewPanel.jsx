import { useRef, useState } from 'react';
import { RefreshCw, FastForward } from 'lucide-react';
import { Button, ProgressStages, VideoPlayer, playVideo } from '../../../ui';
import { ReviewItem } from './ReviewItem.jsx';
import { MEDIA } from '../../lib/useDemoData.js';
import { fmt } from '../../lib/format.js';

/** The questions the AI couldn't answer from the materials; answer them, then update the course. */
export function ReviewPanel({ D, items, decisions, onDecide, applied, rerunStages, onApply, onSkip, source=MEDIA.raw,live=false }) {
  const [focus, setFocus] = useState(null);
  const video = useRef(null);
  const steps = D.before.steps.steps;

  const answered = items.all.filter((i) => decisions[i.id]).length;
  const total = items.all.length;

  const watch = (item) => {
    const s = steps.find((x) => x.id === item.stepId || x.members?.includes(item.stepId));
    if (!s) return;
    setFocus({ id: item.id, step: s, no: item.stepNo });
    playVideo(video.current, s.start, { until: s.end });
  };

  if (applied !== 'idle') {
    return (
      <div className="dm-stack-lg">
        <p className="dm-small">Adding your {answered} answers and updating the affected steps.</p>
        <ProgressStages stages={rerunStages} />
        {applied === 'running' && !live && <div className="dm-row"><Button variant="ghost" icon={FastForward} onClick={onSkip}>Skip</Button></div>}
      </div>
    );
  }

  return (
    <div className="dm-stack-lg">
      <div className="dm-progress">
        <div className="dm-progress__text"><b>{answered}</b> of {total} answered</div>
        <div className="dm-progress__bar" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}>
          <i style={{ width: `${total ? (answered / total) * 100 : 100}%` }} />
        </div>
      </div>

      <div className="dm-review2">
        <div className="dm-review2__queue">
          <ul className="dm-items">
            {items.all.map((i) => (
              <ReviewItem key={i.id} item={i} decision={decisions[i.id]} focused={focus?.id === i.id} onFocus={watch} onDecide={onDecide} />
            ))}
          </ul>
        </div>
        <aside className="dm-review2__watch" aria-label="Step preview">
          <VideoPlayer ref={video} src={source} cues={D.subs.raw} cueLabel="Narration" />
          {focus
            ? <p className="dm-small"><b>Step {focus.no}: {focus.step.title}</b><span className="muted mono"> · {fmt(focus.step.start)}–{fmt(focus.step.end)}</span></p>
            : <p className="dm-small muted">Press a step button to watch that part of the source video.</p>}
        </aside>
      </div>

      <div className="dm-applybar">
        <span className="dm-small">{answered === total ? 'All answered.' : `Unanswered questions stay open in the course.`}</span>
        <Button icon={RefreshCw}  onClick={onApply}>{answered?'Update the course':'Continue with draft'}</Button>
      </div>
    </div>
  );
}
