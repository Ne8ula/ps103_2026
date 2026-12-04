import { useEffect, useRef } from 'react';
import { StepNumber } from './StepNumber.jsx';
import { Camera, MessageSquare } from 'lucide-react';
import { fmt } from '../lib/format.js';

/**
 * Vertical list of steps with done / current / upcoming states.
 * items: [{ id, title, time?, status? ('ok'|'warn'|'crit'), photos?, notes? }]
 */
export function StepRail({ items, current, onSelect, label = 'Steps', showProgress = true }) {
  const box = useRef(null);
  useEffect(() => {
    const el = box.current?.querySelector('[aria-selected="true"]');
    if (el && box.current) {
      const top = el.offsetTop - box.current.offsetTop - box.current.clientHeight / 3;
      box.current.scrollTo({ top, behavior: 'smooth' });
    }
  }, [current]);
  return (
    <div className="dm-rail" ref={box} role="listbox" aria-label={label}>
      {items.map((s, i) => (
        <button key={s.id} type="button" role="option" aria-selected={i === current} className="dm-rail__item" onClick={() => onSelect(i)}>
          <StepNumber n={i + 1} state={i === current ? 'current' : s.receipt || (showProgress && i < current) ? 'done' : 'upcoming'} />
          <span className="dm-rail__title">{s.title}{s.receipt&&<small className="vx-rail-receipt">{s.receipt}</small>}</span>
          {(s.photos > 0 || s.notes > 0) && (
            <span className="dm-rail__badges" aria-label={`${s.photos || 0} photos, ${s.notes || 0} feedback`}>
              {s.photos > 0 && <span><Camera aria-hidden="true" />{s.photos}</span>}
              {s.notes > 0 && <span><MessageSquare aria-hidden="true" />{s.notes}</span>}
            </span>
          )}
          {s.status && <span className={`dm-pip dm-pip--${s.status}`} aria-label={s.status === 'ok' ? 'ready' : 'needs review'} />}
          {s.time != null && <span className="dm-rail__time mono">{fmt(s.time)}</span>}
        </button>
      ))}
    </div>
  );
}
