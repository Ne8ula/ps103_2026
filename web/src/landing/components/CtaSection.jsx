import { ArrowRight } from 'lucide-react';
import { Button, Container } from '../../ui';
import './cta.css';

/** Closing call to action. */
export function CtaSection({ title, primary }) {
  return (
    <section className="lp-cta" aria-labelledby="lp-cta-title">
      <Container>
        <div className="lp-cta__box">
          <span className="lp-cross lp-cross--tl" aria-hidden="true" />
          <span className="lp-cross lp-cross--br" aria-hidden="true" />
          <div className="lp-dither lp-dither--cta" aria-hidden="true" />
          <h2 id="lp-cta-title">{title}</h2>
          <Button href={primary.href} size="lg" iconEnd={ArrowRight}>{primary.label}</Button>
        </div>
      </Container>
    </section>
  );
}
