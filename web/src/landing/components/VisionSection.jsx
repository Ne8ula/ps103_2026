import { Section } from '../../ui';
import './vision.css';

/** Ink section: expansion path, ending on the goal sentence. */
export function VisionSection({ id, eyebrow, title, path, goal }) {
  return (
    <Section id={id} tone="ink" eyebrow={eyebrow} title={title}>
      <ol className="lp-path" role="list">
        {path.map((p, i) => (
          <li key={p} className={`lp-path__stop ${i === 0 ? 'is-start' : ''}`}>
            <span className="lp-path__dot" aria-hidden="true" />
            <span className="lp-path__label">
              {i === 0 && <span className="lp-path__now mono">Start</span>}
              {p}
            </span>
          </li>
        ))}
      </ol>
      <p className="lp-goal">
        {goal.before}<mark>{goal.highlight}</mark>{goal.after}
      </p>
    </Section>
  );
}
