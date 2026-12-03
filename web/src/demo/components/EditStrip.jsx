import { pct } from '../lib/format.js';

/** Bar showing which parts of a step's raw footage were kept, sped up or cut. units: [[start, end, action, label, reason]] */
export function EditStrip({ units, start, end }) {
  const span = end - start;
  return (
    <div className="dm-editstrip" role="img" aria-label="Kept, sped-up and cut parts of the raw footage">
      {units.map(([a, b, action, , reason], k) => (
        <i key={k} className={`is-${action}`} style={{ left: pct(a - start, span), width: pct(b - a, span) }} title={`${action}: ${reason}`} />
      ))}
    </div>
  );
}

export function EditLegend() {
  return (
    <div className="dm-legend">
      <span><i className="is-keep" />Kept</span>
      <span><i className="is-speed" />Sped up 3×</span>
      <span><i className="is-cut" />Cut</span>
    </div>
  );
}
