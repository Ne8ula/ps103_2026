/**
 * Proportional timeline strip: one segment per step, width = step length. Scrolls inside itself on phones.
 * weights: number[]   current: index   marked: boolean[] (a dot for steps with trainee input)
 */
export function StepStrip({ weights, titles, current, onSelect, marked = [] }) {
  return (
    <div className="dm-strip" role="toolbar" aria-label="Step timeline">
      {weights.map((w, i) => (
        <button key={i} type="button" style={{ flexGrow: Math.max(w, 1) }} className={`dm-strip__seg ${i === current ? 'is-on' : i < current ? 'is-done' : ''} ${marked[i] ? 'is-marked' : ''}`}
          aria-label={`Step ${i + 1}: ${titles[i]}${marked[i] ? ' (has your input)' : ''}`} aria-pressed={i === current} title={`${i + 1}. ${titles[i]}`} onClick={() => onSelect(i)}>
          <span>{i + 1}</span>
        </button>
      ))}
    </div>
  );
}
