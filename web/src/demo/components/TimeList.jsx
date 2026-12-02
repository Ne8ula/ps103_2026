import { fmt } from '../lib/format.js';

/**
 * Clickable list of timestamped lines.
 * items: [{ key, t, text, tag?, onClick }]
 */
export function TimeList({ items, empty = 'Nothing here.' }) {
  if (!items.length) return <p className="muted dm-small">{empty}</p>;
  return (
    <div className="dm-timelist">
      {items.map((x) => (
        <button key={x.key} type="button" onClick={x.onClick} className={x.tag ? 'is-tagged' : ''}>
          <span className="dm-timelist__t mono">{fmt(x.t)}</span>
          <span className="dm-timelist__text">{x.text}{x.tag && <span className="dm-tag">{x.tag}</span>}</span>
        </button>
      ))}
    </div>
  );
}
