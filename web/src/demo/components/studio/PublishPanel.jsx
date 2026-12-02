import { GraduationCap } from 'lucide-react';
import { Button, Stat, VideoPlayer } from '../../../ui';
import { MEDIA } from '../../lib/useDemoData.js';
import { fmt } from '../../lib/format.js';

export function PublishPanel({ D }) {
  const ea = D.eval.after, eb = D.eval.before;
  return (
    <div className="dm-stack-lg">
      <div className="dm-publish">
        <VideoPlayer src={MEDIA.tutorial} cues={D.subs.tutorial} cuesTop />
        <div className="dm-stats dm-stats--2">
          <Stat value={D.after.steps.steps.length} label="Steps" tone="blue" />
          <Stat value={fmt(D.tutorial_duration)} label="Length" />
          <Stat value={ea.facts_stated} label="Key facts stated" />
          <Stat value={eb.questions.expected_raised} label="Expected questions raised" />
          <Stat value={ea.compliance.expected_notes_found} label="Expected SOP notes" />
          <Stat value={ea.boundaries.f1} label="Boundary F1 (±5 s)" />
        </div>
      </div>
      <p className="dm-small muted">Scored against hand labels: {D.after.steps.steps.length} steps vs {D.labels.length} labelled, so the draft still over-splits.</p>
      <div className="dm-row"><Button icon={GraduationCap} href="#learn">Open as a learner</Button></div>
    </div>
  );
}
