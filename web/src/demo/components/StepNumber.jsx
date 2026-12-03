import { Check } from 'lucide-react';
import { pad2 } from '../lib/format.js';

/** The one step-number token used everywhere (rail, strip, detail). state: 'current' | 'done' | 'upcoming' */
export function StepNumber({ n, state = 'upcoming', size = 'md' }) {
  return (
    <span className={`dm-num dm-num--${state} dm-num--${size}`} aria-hidden="true">
      {state === 'done' ? <Check /> : pad2(n)}
    </span>
  );
}
