import { Section } from '../../ui';
import { FeatureCard } from './FeatureCard.jsx';

/** Who benefits: one card per audience and the value they get. */
export function AudienceSection({ id, eyebrow, title, items }) {
  return (
    <Section id={id} tone="surface" eyebrow={eyebrow} title={title}>
      <ul className="lp-cards lp-cards--4" role="list">
        {items.map((it) => <FeatureCard key={it.label} {...it} />)}
      </ul>
    </Section>
  );
}
