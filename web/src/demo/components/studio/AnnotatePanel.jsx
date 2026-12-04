import { ArrowRight, FastForward } from 'lucide-react';
import { Button, Badge, ProgressStages, Stat } from '../../../ui';
import {MotionDiagram} from '../LearnerAids.jsx';
import {RepairSources} from '../RepairSources.jsx';
import { dur } from '../../lib/format.js';

/** AI analysis in progress, then what it produced and what it needs from a person. */
export function AnnotatePanel({ D, stages, done, items, onSkip, onNext, onApprove, course, live=false }) {
  const total = D.stages.reduce((a, s) => a + s.seconds, 0);
  const steps = D.before.steps.steps;
  const safety = D.before.compliance.steps.reduce((a, s) => a + s.notes.length, 0) + steps.reduce((a, s) => a + s.cautions.length, 0);
  return (
    <div className="dm-stack-lg">
      <div className="dm-row dm-row--between">
        <Badge tone={done ? 'ok' : 'blue'}>{done ? 'Annotated' : 'Analyzing'}</Badge>
        <span className="dm-small muted">{live?'Local Python pipeline':('Real run took '+dur(total)+'. Sped up here.')}</span>
      </div>
      {done && (
        <div className="dm-stats">
          <Stat value={course?.steps.length||steps.length} label="Main tasks" />
          <Stat value={safety} label="Safety notes" />
          <Stat value={items.all.length} label="Questions for you" tone="blue" />
        </div>
      )}
      {done&&course&&<details className="bm-outline" open><summary>Suggested outline</summary><ol>{course.steps.map(s=><li key={s.id}>{s.motion?<details><summary>{s.title}</summary><MotionDiagram step={s} course={course}/></details>:s.title}</li>)}</ol></details>}
      <ProgressStages stages={stages} />
      {done&&<RepairSources research={course?.research}/>}
      <div className="dm-row">
        {done&&<Button onClick={onApprove}>Approve outline</Button>}
        <Button variant="secondary" iconEnd={ArrowRight} disabled={!done} onClick={onNext}>Review footage</Button>
        {!done && !live && <Button variant="ghost" icon={FastForward} onClick={onSkip}>Skip</Button>}
      </div>
    </div>
  );
}
