import { Play } from 'lucide-react';
import { fmt } from '../lib/format.js';

/**
 * The step as a short outline of moments; each line plays that moment. The one playing now is highlighted.
 * items: [{ key, label, t (tutorial seconds) }]   active: index or -1
 */
export function StepOutline({ items, active, onPlay }) {
  return (
    <ol className="dm-outline2">
      {items.map((x, i) => (
        <li key={x.key}>
          <button type="button" className={i === active ? 'is-active' : ''} aria-current={i === active ? 'true' : undefined} onClick={() => onPlay(x.t)} disabled={x.t == null}>
            <span className="dm-outline2__n" aria-hidden="true">{String(i + 1).padStart(2,'0')}</span>
            <span className="dm-outline2__label">{x.label}</span>
            {x.t != null && <span className="dm-outline2__t mono">{fmt(x.t)}</span>}
            <Play aria-hidden="true" className="dm-outline2__play" />
          </button>
        </li>
      ))}
    </ol>
  );
}
