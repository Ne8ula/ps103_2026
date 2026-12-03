import { fmt, pct } from '../lib/format.js';

/**
 * Multi-lane timeline over a recording. Click anywhere on a lane to seek.
 * lanes: [{ name, count?, segs?: [{start,end,label,cls}], bars?: [{start,end,h,cls}] , thin? }]
 */
export function Timeline({ lanes, duration, playhead, onSeek, tick = 60 }) {
  const seek = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    onSeek?.(((e.clientX - r.left) / r.width) * duration);
  };
  const ticks = [];
  for (let t = 0; t <= duration; t += tick) ticks.push(t);
  return (
    <div className="dm-timeline-scroll">
      <div className="dm-timeline">
        {lanes.map((l) => (
          <div className="dm-lane" key={l.name}>
            <div className="dm-lane__name"><b>{l.name}</b>{l.count != null && <span className="muted"> · {l.count}</span>}</div>
            <div className={`dm-lane__track ${l.thin ? 'is-thin' : ''}`} onClick={seek} role="presentation">
              {l.segs?.map((s, k) => (
                <div key={k} className={`dm-seg ${s.cls || ''}`} style={{ left: pct(s.start, duration), width: `calc(${pct(s.end - s.start, duration)} - 1px)` }} title={`${fmt(s.start)}–${fmt(s.end)} ${s.label || ''}`}>
                  {s.label && <span>{s.label}</span>}
                </div>
              ))}
              {l.bars?.map((b, k) => (
                <div key={k} className={`dm-bar ${b.cls || ''}`} style={{ left: pct(b.start, duration), width: pct(b.end - b.start, duration), height: `${(b.h ?? 1) * 100}%` }} title={b.title} />
              ))}
              {playhead != null && <div className="dm-playhead" style={{ left: pct(playhead, duration) }} />}
            </div>
          </div>
        ))}
        <div className="dm-lane">
          <div />
          <div className="dm-axis">{ticks.map((t) => <span key={t} style={{ left: pct(t, duration) }}>{fmt(t)}</span>)}</div>
        </div>
      </div>
    </div>
  );
}
