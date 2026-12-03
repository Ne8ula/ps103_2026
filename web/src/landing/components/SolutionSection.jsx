import { Section } from '../../ui';
import { IconTile } from './IconTile.jsx';
import './solution.css';

/** The product in one line, with the motto set large: one row per verb. */
export function SolutionSection({ id, eyebrow, title, lead, motto }) {
  return (
    <Section id={id} tone="surface" eyebrow={eyebrow} title={title} lead={lead}>
      <p className="lp-motto">
        {motto.map((m, i) => (
          <span key={m.verb} className="lp-motto__row">
            <span className="lp-motto__index mono" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
            <span className="lp-motto__text">
              <mark className="lp-motto__verb">{m.verb}</mark> {m.rest}
            </span>
            <IconTile icon={m.icon} size="lg" />
          </span>
        ))}
      </p>
    </Section>
  );
}
