import { Play, Film, ListChecks, Wrench, Eye, UserCheck } from 'lucide-react';
import { Button, Disclosure } from '../../ui';
import { StepNumber } from './StepNumber.jsx';
import { SafetyNote } from './SafetyNote.jsx';
import { TimeList } from './TimeList.jsx';
import { EditStrip, EditLegend } from './EditStrip.jsx';
import { Chips } from './Chips.jsx';
import { fmt, cleanSupplied } from '../lib/format.js';
import { narrationFor, keptSeconds, safetyFor, srcToTut } from '../lib/steps.js';

function Block({ icon: Icon, title, children }) {
  return (
    <section className="dm-block">
      <h3 className="dm-block__title"><Icon aria-hidden="true" />{title}</h3>
      {children}
    </section>
  );
}

/** Everything a learner needs for one step. playAt(t) seeks the tutorial; openRaw(t) jumps to the raw recording. */
export function StepDetail({ D, index, step, total, playAt, openRaw }) {
  const o = D.offsets[index];
  const safety = safetyFor(D, step);
  const units = D.edl.steps[index] || [];
  const changes = units.filter((u) => u[2] !== 'keep');
  const { kept, span } = keptSeconds(D, index, step);
  const narration = narrationFor(D, index, step);
  const tut = (t) => srcToTut(D, index, t);

  return (
    <article className="dm-detail" aria-labelledby="dm-step-title">
      <header className="dm-detail__head">
        <StepNumber n={index + 1} state="current" size="lg" />
        <div className="dm-detail__heading">
          <span className="dm-detail__pos">Step {index + 1} of {total}{o ? ` · ${fmt(o.card)}` : ''}</span>
          <h2 id="dm-step-title">{step.title}</h2>
        </div>
      </header>

      <p className="dm-detail__instruction">{step.instruction}</p>

      {safety.length > 0 && (
        <div className="dm-stack">{safety.map((s) => <SafetyNote key={s.id} {...s} />)}</div>
      )}

      <div className="dm-detail__grid">
        {step.details?.length > 0 && (
          <Block icon={ListChecks} title="Do this">
            <ol className="dm-checklist">{step.details.map((d) => <li key={d}>{d}</li>)}</ol>
          </Block>
        )}
        {(step.tools.length > 0 || step.materials.length > 0) && (
          <Block icon={Wrench} title="You need">
            <Chips items={[...step.tools, ...step.materials].map((t) => ({ key: t, text: t }))} />
          </Block>
        )}
        {step.expected_result && (
          <Block icon={Eye} title="You should see">
            <p>{step.expected_result}</p>
          </Block>
        )}
        {step.user_supplied.length > 0 && (
          <Block icon={UserCheck} title="From the expert">
            <Chips items={step.user_supplied.map((f) => ({ key: f, text: cleanSupplied(f), tone: 'user' }))} />
          </Block>
        )}
      </div>

      {step.substeps?.length > 0 && (
        <Block icon={Play} title="Moments in this step">
          <TimeList items={step.substeps.map((x) => ({ key: x.start, t: x.start, text: x.caption, onClick: () => playAt(tut(x.start)) }))} />
        </Block>
      )}

      <div className="dm-row">
        <Button icon={Play} disabled={!o} onClick={() => playAt(o.card)}>Replay step</Button>
        <Button variant="secondary" icon={Film} onClick={() => openRaw(step.start)}>Original footage</Button>
      </div>

      <Disclosure summary="Narration and edits" meta={units.length ? `${Math.round(kept)}s of ${Math.round(span)}s kept` : null}>
        <div className="dm-stack">
          {units.length > 0 && (
            <>
              <EditStrip units={units} start={step.start} end={step.end} />
              <EditLegend />
            </>
          )}
          {changes.length > 0 && (
            <TimeList items={changes.map(([a, b, action, , reason]) => ({
              key: `e${a}`, t: a, text: `${action === 'cut' ? 'Cut' : 'Sped up'} ${Math.round(b - a)}s: ${reason}`,
              onClick: () => (action === 'cut' ? openRaw(a) : playAt(tut(a))),
            }))} />
          )}
          <TimeList empty="No narration in this step." items={narration.map((x) => ({
            key: x.id, t: x.start, text: x.text, tag: x.cut ? 'cut' : null,
            onClick: () => (x.cut ? openRaw(x.start) : playAt(tut(Math.max(x.start, step.start)))),
          }))} />
        </div>
      </Disclosure>
    </article>
  );
}
