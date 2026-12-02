import { ShieldAlert } from 'lucide-react';

/** The single visual for a caution / SOP requirement. Same colour and icon in every view. */
export function SafetyNote({ text, source, quote, tone = 'warn' }) {
  return (
    <div className={`dm-safety dm-safety--${tone}`}>
      <ShieldAlert aria-hidden="true" className="dm-safety__icon" />
      <div className="dm-safety__body">
        <p>{text}</p>
        {(source || quote) && <span className="dm-safety__src">{source}{quote ? ` · “${quote}”` : ''}</span>}
      </div>
    </div>
  );
}
