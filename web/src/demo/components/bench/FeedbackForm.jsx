import { useState } from 'react';
import { Send, X } from 'lucide-react';
import { Button } from '../../../ui';
import { FEEDBACK_KINDS } from '../../lib/useBenchActivity.js';

/** Pick a kind, write a line, send. */
export function FeedbackForm({ stepNo, onSend, onCancel }) {
  const [kind, setKind] = useState('unclear');
  const [text, setText] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(kind, text.trim());
    setText('');
  };
  return (
    <form className="dm-fb" onSubmit={submit}>
      <fieldset className="dm-fb__kinds">
        <legend className="sr-only">Kind of feedback</legend>
        {FEEDBACK_KINDS.map((k) => (
          <label key={k.id} className={`dm-kind ${kind === k.id ? 'is-on' : ''} dm-kind--${k.id}`}>
            <input type="radio" name={`kind-${stepNo}`} value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} />
            {k.label}
          </label>
        ))}
      </fieldset>
      <label className="dm-field">
        <span className="sr-only">Feedback on step {stepNo}</span>
        <textarea autoFocus rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={`What happened at step ${stepNo}?`} />
      </label>
      <div className="dm-row">
        <Button type="submit" icon={Send} disabled={!text.trim()}>Send</Button>
        <Button variant="ghost" icon={X} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
