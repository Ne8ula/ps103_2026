import { useState } from 'react';
import { Send, Rocket, FastForward } from 'lucide-react';
import { Button, Badge, ProgressStages, Stat, Card } from '../../../ui';
import { cleanSupplied } from '../../lib/format.js';

function QuestionCard({ q, value, onChange }) {
  return (
    <Card className="dm-q">
      <div className="dm-row">
        {q.blocking && <Badge tone="crit">Blocking</Badge>}
        <Badge tone="blue">{q.kind.replace('_', ' ')}</Badge>
        <span className="dm-small muted">{q.step_id ? `Step ${Number(q.step_id.slice(1))}` : 'Whole procedure'}</span>
      </div>
      <label className="dm-field">
        <span className="dm-q__text">{q.text}</span>
        <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder="Leave empty to answer later" rows={2} />
      </label>
    </Card>
  );
}

function ChangeSummary({ D }) {
  const before = D.before, after = D.after;
  const stepsA = after.steps.steps, stepsB = before.steps.steps;
  const qa = Object.fromEntries(after.questions.questions.map((q) => [q.id, q]));
  const qb = before.questions.questions.filter((q) => q.status === 'open');
  const answered = qb.filter((q) => qa[q.id]?.status === 'answered').length;
  const conflicts = (rep) => rep.steps.reduce((a, s) => a + s.notes.filter((n) => n.kind === 'conflict').length, 0);
  const revised = stepsA.filter((s, i) => JSON.stringify(s) !== JSON.stringify(stepsB[i])).length;

  const rows = stepsA.map((a) => {
    const b = stepsB.find((x) => x.id === a.id);
    if (!b) return null;
    const added = a.user_supplied.filter((f) => !b.user_supplied.includes(f));
    const resolved = b.missing_info.filter((m) => !a.missing_info.some((x) => x.description === m.description));
    if (!added.length && !resolved.length && a.instruction === b.instruction) return null;
    return { a, b, added, resolved };
  }).filter(Boolean);

  return (
    <div className="dm-stack-lg">
      <div className="dm-stats">
        <Stat value={`${answered}/${qb.length}`} label="Answered" tone="blue" />
        <Stat value={`${conflicts(before.compliance)}→${conflicts(after.compliance)}`} label="SOP conflicts" />
        <Stat value={revised} label="Steps revised" />
      </div>
      <div className="dm-stack">
        {rows.map(({ a, b, added, resolved }) => (
          <div className="dm-diff" key={a.id}>
            <div className="dm-diff__side">
              <span className="dm-diff__lbl">Before</span>
              <b>{b.title}</b>
              <p>{b.instruction}</p>
              {resolved.map((m) => <span key={m.key} className="dm-chip dm-chip--block">Missing {m.field}</span>)}
            </div>
            <div className="dm-diff__side is-after">
              <span className="dm-diff__lbl">After</span>
              <b>{a.title}</b>
              <p>{a.instruction !== b.instruction ? <ins>{a.instruction}</ins> : a.instruction}</p>
              {added.map((f) => <span key={f} className="dm-chip dm-chip--user">{cleanSupplied(f)}</span>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnswerPanel({ D, sent, stages, onSend, onSkip, onPublish }) {
  const open = D.before.questions.questions.filter((q) => q.status === 'open');
  const recordedAnswers = Object.fromEntries(D.answers.map((a) => [a.question_id, a.text]));
  const [answers, setAnswers] = useState(recordedAnswers);

  return (
    <div className="dm-stack-lg">
      {sent === 'idle' && (
        <>
          <div className="dm-stack">
            {open.map((q) => <QuestionCard key={q.id} q={q} value={answers[q.id] || ''} onChange={(v) => setAnswers({ ...answers, [q.id]: v })} />)}
          </div>
          <div className="dm-row"><Button icon={Send} onClick={onSend}>Send and regenerate</Button></div>
        </>
      )}
      {sent !== 'idle' && (
        <>
          <ProgressStages stages={stages} />
          {sent === 'running' && <div className="dm-row"><Button variant="ghost" icon={FastForward} onClick={onSkip}>Skip</Button></div>}
        </>
      )}
      {sent === 'done' && (
        <>
          <h3>What changed</h3>
          <ChangeSummary D={D} />
          <div className="dm-row"><Button size="lg" icon={Rocket} onClick={onPublish}>Publish tutorial</Button></div>
        </>
      )}
    </div>
  );
}
