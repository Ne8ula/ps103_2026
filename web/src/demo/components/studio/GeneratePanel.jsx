import { ArrowRight, FastForward } from 'lucide-react';
import { Button, Badge, ProgressStages } from '../../../ui';
import { dur } from '../../lib/format.js';

export function GeneratePanel({ D, stages, done, onSkip, onNext }) {
  const total = D.stages.reduce((a, s) => a + s.seconds, 0);
  return (
    <div className="dm-stack-lg">
      <div className="dm-row dm-row--between">
        <Badge tone={done ? 'ok' : 'blue'}>{done ? 'Done' : 'Running'}</Badge>
        <span className="dm-small muted">Real run: {dur(total)} on a laptop CPU, sped up here</span>
      </div>
      <ProgressStages stages={stages} />
      <div className="dm-row">
        <Button iconEnd={ArrowRight} disabled={!done} onClick={onNext}>Review steps</Button>
        {!done && <Button variant="ghost" icon={FastForward} onClick={onSkip}>Skip</Button>}
      </div>
    </div>
  );
}
