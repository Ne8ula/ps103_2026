import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../ui';

/** Previous / next. Pinned to the bottom of the screen on phones. */
export function StepPager({ current, total, onSelect, onFinish, nextLabel = 'Next step' }) {
  return (
    <div className="dm-pager">
      <Button variant="secondary" icon={ChevronLeft} disabled={current === 0} onClick={() => onSelect(current - 1)} aria-label="Previous step">
        <span className="dm-pager__lbl">Previous</span>
      </Button>
      <Button iconEnd={ChevronRight} disabled={current === total - 1&&!onFinish} onClick={() => current===total-1?onFinish():onSelect(current+1)}>{current===total-1&&onFinish?'Finish session':nextLabel}</Button>
    </div>
  );
}
