import { ArrowRight, FastForward } from 'lucide-react';
import { Button, Badge, ProgressStages, Stat } from '../../../ui';
import { dur } from '../../lib/format.js';

/** AI analysis in progress, then what it produced and what it needs from a person. */
export function AnnotatePanel({ D, stages, done, items, onSkip, onNext }) {
  const total = D.stages.reduce((a, s) => a + s.seconds, 0);
  const steps = D.before.steps.steps;
  const safety = D.before.compliance.steps.reduce((a, s) => a + s.notes.length, 0) + steps.reduce((a, s) => a + s.cautions.length, 0);
  return (
    <div className="dm-stack-lg">
      <div className="dm-row dm-row--between">
        <Badge tone={done ? 'ok' : 'blue'}>{done ? 'Annotated' : 'Analyzing'}</Badge>
        <span className="dm-small muted">Real run took {dur(total)}. Sped up here.</span>
      </div>
      {done && (
        <div className="dm-stats">
          <Stat value={steps.length} label="Steps drafted" />
          <Stat value={safety} label="Safety notes" />
          <Stat value={items.all.length} label="Questions for you" tone="blue" />
        </div>
      )}
      <ProgressStages stages={stages} />
      <div className="dm-row">
        <Button iconEnd={ArrowRight} disabled={!done} onClick={onNext}>Answer {items.all.length} questions</Button>
        {!done && <Button variant="ghost" icon={FastForward} onClick={onSkip}>Skip</Button>}
      </div>
    </div>
  );
}
