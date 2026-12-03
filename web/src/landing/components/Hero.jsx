import { ArrowRight, ArrowDown } from 'lucide-react';
import { Button, Container } from '../../ui';
import './hero.css';

/** Opening section: wordmark as the page h1, tagline, two CTAs and a real product frame. */
export function Hero({ name, tagline, primary, secondary, image, tags = [] }) {
  return (
    <section className="lp-hero" aria-labelledby="lp-hero-title">
      <div className="lp-hero__grid" aria-hidden="true" />
      <Container className="lp-hero__inner">
        <div className="lp-frame">
          <span className="lp-cross lp-cross--tl" aria-hidden="true" />
          <span className="lp-cross lp-cross--tr" aria-hidden="true" />
          <h1 id="lp-hero-title" className="lp-hero__title">
            <img src="./benchmate-wordmark.svg" alt={name} width="1440" height="240" />
          </h1>
          <div className="lp-hero__body">
            <div className="lp-hero__copy">
              <p className="lp-hero__tagline">{tagline}</p>
              <div className="lp-hero__ctas">
                <Button href={primary.href} size="lg" iconEnd={ArrowRight}>{primary.label}</Button>
                <Button href={secondary.href} size="lg" variant="secondary" iconEnd={ArrowDown}>{secondary.label}</Button>
              </div>
            </div>
            <figure className="lp-hero__media">
              <div className="lp-dither" aria-hidden="true" />
              <div className="lp-hero__shot">
                <img src={image.src} width={image.width} height={image.height} alt={image.alt} fetchPriority="high" />
              </div>
              {tags.length > 0 && (
                <figcaption className="lp-hero__tags">
                  <span className="sr-only">Every course comes with:</span>
                  {tags.map((t) => <span key={t} className="lp-chip">{t}</span>)}
                </figcaption>
              )}
            </figure>
          </div>
        </div>
      </Container>
    </section>
  );
}
