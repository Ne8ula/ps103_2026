import { useState } from 'react';
import { Check, Play, Pencil } from 'lucide-react';
import { Button, Badge } from '../../../ui';


function QuestionInput({ item, onSave }) {
  const [text, setText] = useState('');
  const [pick, setPick] = useState(null);
  const options = item.answerType === 'yes_no' ? ['Yes', 'No'] : item.choices;
  const value = [pick, text.trim()].filter(Boolean).join('. ');
  return (
    <div className="dm-stack">
      {options?.length > 0 && (
        <div className="dm-row" role="radiogroup" aria-label="Answer">
          {options.map((o) => (
            <Button key={o} size="sm" variant={pick === o ? 'primary' : 'secondary'} role="radio" aria-checked={pick === o} onClick={() => setPick(o)}>{o}</Button>
          ))}
        </div>
      )}
      <label className="dm-field">
        <span className="sr-only">Answer</span>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={options?.length ? 'Add detail (optional)' : 'Your answer'} />
      </label>
      <div className="dm-row">
        <Button size="sm" icon={Check} disabled={!value} onClick={() => onSave({ label: value })}>Save answer</Button>
        {item.suggested && <Button size="sm" variant="ghost" onClick={() => setText(item.suggested)}>Demo fill-in</Button>}
      </div>
    </div>
  );
}

/** One question the AI couldn't answer from the materials. Collapses to the answer once given. */
export function ReviewItem({ item, decision, focused, onFocus, onDecide }) {
  const [editing, setEditing] = useState(false);
  const done = decision && !editing;
  const save = (d) => { onDecide(item.id, d); setEditing(false); };

  return (
    <li className={`dm-item ${done ? 'is-done' : ''} ${focused ? 'is-focused' : ''}`}>
      <div className="dm-item__head">
        <span className="dm-item__type">{item.stepNo ? `Step ${item.stepNo}` : 'Whole procedure'}</span>
        {done && <Badge tone="ok" icon={Check}>Answered</Badge>}
        <span className="dm-row__spacer" />
        {item.stepNo && (
          <Button size="sm" variant="ghost" icon={Play} onClick={() => onFocus(item)} aria-label={`Watch step ${item.stepNo}`}>Watch</Button>
        )}
      </div>
      <p className="dm-item__title">{item.title}</p>
      {done ? (
        <div className="dm-item__decision">
          <span>{decision.label}</span>
          <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(true)}>Change</Button>
        </div>
      ) : (
        <>
          {item.why && <p className="dm-small muted">{item.why}</p>}
          <QuestionInput item={item} onSave={save} />
        </>
      )}
    </li>
  );
}
