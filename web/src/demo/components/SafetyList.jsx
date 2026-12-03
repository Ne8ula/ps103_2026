import { ShieldAlert } from 'lucide-react';

/** All of a step's safety points in one compact box. items: [{ id, text }] */
export function SafetyList({ items }) {
  if (!items.length) return null;
  return (
    <div className="dm-safetylist" role="note" aria-label="Safety">
      <ShieldAlert aria-hidden="true" />
      <ul>{items.map((s) => <li key={s.id}>{s.text}</li>)}</ul>
    </div>
  );
}
