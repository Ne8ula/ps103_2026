import { MapPin } from 'lucide-react';
import { Section, Badge } from '../../ui';
import { IconTile } from './IconTile.jsx';
import './pilot.css';

/** Pilot site, the tasks under test, the edit-vs-edit comparison and what is measured. */
export function PilotSection({ id, eyebrow, title, place, image, tasks, compare, measures }) {
  return (
    <Section id={id} eyebrow={eyebrow} title={title}>
      <div className="lp-pilot">
        <figure className="lp-pilot__photo">
          <img src={image.src} width={image.width} height={image.height} alt={image.alt} loading="lazy" />
          <figcaption><Badge tone="lime" icon={MapPin}>{place}</Badge></figcaption>
        </figure>

        <div className="lp-pilot__detail">
          <div className="lp-block">
            <h3 className="lp-block__title">Two training tasks</h3>
            <ul className="lp-tasks" role="list">
              {tasks.map((t) => (
                <li key={t.label} className="lp-task"><IconTile icon={t.icon} size="sm" />{t.label}</li>
              ))}
            </ul>
          </div>

          <div className="lp-block">
            <h3 className="lp-block__title">{compare.intro}</h3>
            <div className="lp-compare">
              {compare.sides.map((s, i) => (
                <div key={s.label} className={`lp-compare__side ${s.highlight ? 'is-highlight' : ''}`}>
                  <span className="lp-compare__tag mono">{String.fromCharCode(65 + i)}</span>
                  <h4>{s.label}</h4>
                  <p>{s.text}</p>
                </div>
              ))}
              <span className="lp-compare__vs mono" aria-hidden="true">vs</span>
            </div>
          </div>

          <div className="lp-block">
            <h3 className="lp-block__title">What we evaluate</h3>
            <ol className="lp-measures" role="list">
              {measures.map((m, i) => (
                <li key={m}><span className="mono">{String(i + 1).padStart(2, '0')}</span>{m}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </Section>
  );
}
