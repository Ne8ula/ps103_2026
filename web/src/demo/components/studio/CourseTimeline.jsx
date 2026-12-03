import { Camera, MessageSquare, AlertCircle, CheckCircle2 } from 'lucide-react';

/**
 * Course timeline for trainers: one column per step (width = step length), with lanes of human input marked on it.
 * steps: [{ id, title, weight }]   lanes: [{ name, cells: [ReactNode|null] per step ]   current, onSelect(i)
 */
export function CourseTimeline({ steps, lanes, current, onSelect }) {
  return (
    <div className="dm-course-scroll">
      <div className="dm-course" role="group" aria-label="Course timeline">
        <div className="dm-course__row">
          <span className="dm-course__lane" />
          <div className="dm-course__cells">
            {steps.map((s, i) => (
              <button key={s.id} type="button" style={{ flexGrow: s.weight }} className={`dm-course__seg ${i === current ? 'is-on' : ''}`}
                aria-pressed={i === current} aria-label={`Step ${i + 1}: ${s.title}`} title={`${i + 1}. ${s.title}`} onClick={() => onSelect(i)}>
                {i + 1}
              </button>
            ))}
          </div>
        </div>
        {lanes.map((lane) => (
          <div key={lane.name} className="dm-course__row">
            <span className="dm-course__lane">{lane.name}</span>
            <div className="dm-course__cells">
              {steps.map((s, i) => (
                <button key={s.id} type="button" style={{ flexGrow: s.weight }} className={`dm-course__cell ${i === current ? 'is-on' : ''}`} tabIndex={-1} aria-hidden="true" onClick={() => onSelect(i)}>
                  {lane.cells[i]}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Marker for trainee input on a step. */
export function TraineeMark({ photos, feedback }) {
  if (!photos && !feedback) return null;
  return (
    <span className="dm-mark dm-mark--trainee">
      {photos > 0 && <span><Camera />{photos}</span>}
      {feedback > 0 && <span><MessageSquare />{feedback}</span>}
    </span>
  );
}

/** Marker for review items on a step: green when all decided, red with the open count otherwise. */
export function ReviewMark({ open, decided }) {
  if (!open && !decided) return null;
  return open
    ? <span className="dm-mark dm-mark--open"><AlertCircle />{open}</span>
    : <span className="dm-mark dm-mark--ok"><CheckCircle2 />{decided}</span>;
}
