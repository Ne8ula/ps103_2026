import './media.css';

/**
 * List of pipeline stages with a fill meter each.
 * stages: [{ name, meta?, progress: 0..1 }]
 */
export function ProgressStages({ stages }) {
  return (
    <ol className="bm-stages">
      {stages.map((s) => {
        const state = s.progress >= 1 ? 'done' : s.progress > 0 ? 'running' : 'waiting';
        return (
          <li key={s.name} className={`bm-stages__row is-${state}`}>
            <span className="bm-stages__dot" aria-hidden="true" />
            <span className="bm-stages__name">{s.name}</span>
            <span className="bm-stages__meter" role="progressbar" aria-label={s.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.progress * 100)}>
              <i style={{ width: `${s.progress * 100}%` }} />
            </span>
            <span className="bm-stages__meta">{s.meta}</span>
          </li>
        );
      })}
    </ol>
  );
}
