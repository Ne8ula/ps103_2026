import { Check } from 'lucide-react';
import './media.css';

/**
 * Horizontal progress stepper: done / current / upcoming.
 * steps: ['Upload', ...]   current: index   onSelect(i): optional, only fired for reached steps
 */
export function Stepper({ steps, current, reached = current, onSelect, label = 'Progress' }) {
  return (
    <ol className="bm-stepper" aria-label={label}>
      {steps.map((name, i) => {
        const state = i === current ? 'current' : i <= reached ? 'done' : 'upcoming';
        const canGo = onSelect && i <= reached && i !== current;
        return (
          <li key={name} className={`bm-stepper__item is-${state}`} aria-current={i === current ? 'step' : undefined}>
            <button type="button" disabled={!canGo} onClick={() => canGo && onSelect(i)}>
              <span className="bm-stepper__dot">{state === 'done' ? <Check aria-hidden="true" /> : i + 1}</span>
              <span className="bm-stepper__name">{name}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
