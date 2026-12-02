import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../ui';

/** Previous / position / next. Pinned to the bottom of the screen on phones. */
export function StepPager({ current, total, onSelect, nextLabel = 'Next step' }) {
  return (
    <div className="dm-pager">
      <Button variant="secondary" icon={ChevronLeft} disabled={current === 0} onClick={() => onSelect(current - 1)} aria-label="Previous step">
        <span className="dm-pager__lbl">Previous</span>
      </Button>
      <span className="dm-pager__pos mono" aria-live="polite"><b>{current + 1}</b> / {total}</span>
      <Button iconEnd={ChevronRight} disabled={current === total - 1} onClick={() => onSelect(current + 1)}>{nextLabel}</Button>
    </div>
  );
}
