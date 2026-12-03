import { createRoot } from 'react-dom/client';
import '../styles/base.css';
import { SiteHeader, SiteFooter } from '../ui';
import './components/landing.css';
import {
  Hero, ProblemSection, SolutionSection, HowItWorksSection, AudienceSection, PilotSection, VisionSection, CtaSection,
} from './components';
import { nav, hero, problem, solution, steps, audiences, pilot, vision, finalCta } from './data.js';

function LandingPage() {
  return (
    <div className="lp">
      <a className="lp-skip" href="#main">Skip to content</a>
      <SiteHeader homeHref="./" links={nav.links} cta={nav.cta} />
      <main id="main">
        <Hero {...hero} />
        <ProblemSection id="problem" {...problem} />
        <SolutionSection id="solution" {...solution} />
        <HowItWorksSection id="how" eyebrow="How it works" title="From one demonstration to a reusable course." steps={steps} />
        <AudienceSection id="who" {...audiences} />
        <PilotSection id="pilot" {...pilot} />
        <VisionSection id="vision" {...vision} />
        <CtaSection {...finalCta} />
      </main>
      <SiteFooter />
    </div>
  );
}

createRoot(document.getElementById('root')).render(<LandingPage />);
