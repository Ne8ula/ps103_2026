import { RotateCcw } from 'lucide-react';
import { Button, Badge, Disclosure } from '../../ui';
import { StepNumber } from './StepNumber.jsx';
import { SafetyList } from './SafetyList.jsx';
import { StepOutline } from './StepOutline.jsx';
import { cleanSupplied } from '../lib/format.js';
import { safetyFor, srcToTut } from '../lib/steps.js';

/** Outline items for a step: its on-screen moments, or its written sub-steps when it has none. */
export function outlineFor(D, index, step) {
  if (step.substeps?.length) return step.substeps.map((x) => ({ key: x.start, label: x.caption, t: srcToTut(D, index, x.start) }));
  return (step.details || []).map((d) => ({ key: d, label: d, t: null }));
}

/**
 * A trainee's view of one step: title, safety, an outline of moments, what you need. Everything else is folded.
 * now: current tutorial time (highlights the moment playing).
 */
export function StepDetail({ D, index, step, now, playAt }) {
  const o = D.offsets[index];
  const outline = outlineFor(D, index, step);
  const active = outline.reduce((a, x, i) => (x.t != null && now >= x.t && o && now < o.end ? i : a), -1);
  const need = [...step.tools, ...step.materials];
  const added = step.user_supplied.map(cleanSupplied);

  return (
    <article className="dm-detail" aria-labelledby="dm-step-title">
      <header className="dm-detail__head">
        <StepNumber n={index + 1} state="current" size="lg" />
        <h2 id="dm-step-title">{step.title}</h2>
        <Button size="sm" variant="ghost" icon={RotateCcw} disabled={!o} onClick={() => playAt(o.card)} className="dm-detail__replay">Replay</Button>
      </header>

      <SafetyList items={safetyFor(D, step)} />
      <StepOutline items={outline} active={active} onPlay={playAt} />
      {need.length > 0 && <p className="dm-need"><span>You'll need:</span> {need.join(', ')}</p>}

      <Disclosure summary="Details">
        <div className="dm-stack">
          <p>{step.instruction}</p>
          {step.substeps?.length > 0 && step.details?.length > 0 && <ul className="dm-plainlist">{step.details.map((d) => <li key={d}>{d}</li>)}</ul>}
          {step.expected_result && <p><b>Done when:</b> {step.expected_result}</p>}
          {added.length > 0 && <p><b>Added in review:</b> {added.join(' ')} <Badge tone="neutral">Sample data</Badge></p>}
        </div>
      </Disclosure>
    </article>
  );
}
