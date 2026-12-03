import { Badge } from '../../../ui';
import { cleanSupplied } from '../../lib/format.js';

/** Before/after of the regenerated draft: what the review decisions changed. */
export function ChangeSummary({ D }) {
  const before = D.before, after = D.after;
  const stepsA = after.steps.steps, stepsB = before.steps.steps;

  const rows = stepsA.map((a) => {
    const b = stepsB.find((x) => x.id === a.id);
    if (!b) return null;
    const added = a.user_supplied.filter((f) => !b.user_supplied.includes(f));
    const resolved = b.missing_info.filter((m) => !a.missing_info.some((x) => x.description === m.description));
    if (!added.length && !resolved.length && a.instruction === b.instruction) return null;
    return { a, b, added, resolved };
  }).filter(Boolean);

  return (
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
              {added.length > 0 && <Badge tone="neutral">Sample data</Badge>}
            </div>
          </div>
        ))}
    </div>
  );
}
