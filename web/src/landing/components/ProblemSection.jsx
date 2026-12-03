import { Section } from '../../ui';
import { FeatureCard } from './FeatureCard.jsx';

/** Who feels the training bottleneck: one card per audience. */
export function ProblemSection({ id, eyebrow, title, lead, items }) {
  return (
    <Section id={id} eyebrow={eyebrow} title={title} lead={lead}>
      <ul className="lp-cards lp-cards--3" role="list">
        {items.map((it, i) => <FeatureCard key={it.label} index={i + 1} {...it} />)}
      </ul>
    </Section>
  );
}
