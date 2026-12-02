import { Check } from 'lucide-react';
import { Section } from '../../ui';
import { IconTile } from './IconTile.jsx';
import './how.css';

/** Numbered steps. A step may carry `outputs` (icon list), `abilities` (checklist) and an `image`. */
export function HowItWorksSection({ id, eyebrow, title, steps }) {
  return (
    <Section id={id} eyebrow={eyebrow} title={title}>
      <ol className="lp-steps" role="list">
        {steps.map((s, i) => (
          <li key={s.title} className={`lp-step ${s.image ? 'lp-step--media' : ''}`}>
            <span className="lp-step__num mono" aria-hidden="true">{i + 1}</span>
            <div className="lp-step__body">
              <div className="lp-step__copy">
                <h3 className="lp-step__title"><span className="sr-only">Step {i + 1}: </span>{s.title}</h3>
                <p className="lp-step__text">{s.text}</p>
                {s.outputs && (
                  <ul className="lp-outputs" role="list">
                    {s.outputs.map((o) => (
                      <li key={o.label} className="lp-output">
                        <IconTile icon={o.icon} size="sm" />
                        <span><strong>{o.label}</strong><span className="lp-output__text">{o.text}</span></span>
                      </li>
                    ))}
                  </ul>
                )}
                {s.abilities && (
                  <ul className="lp-abilities" role="list">
                    {s.abilities.map((a) => (
                      <li key={a} className="lp-ability"><Check aria-hidden="true" />{a}</li>
                    ))}
                  </ul>
                )}
              </div>
              {s.image && (
                <figure className="lp-step__media">
                  <img src={s.image.src} width={s.image.width} height={s.image.height} alt={s.image.alt} loading="lazy" />
                </figure>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}
