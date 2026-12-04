import { RotateCcw } from 'lucide-react';
import { Button, Disclosure } from '../../ui';
import { StepNumber } from './StepNumber.jsx';
import { SafetyList } from './SafetyList.jsx';
import { StepOutline } from './StepOutline.jsx';
import { cleanSupplied } from '../lib/format.js';
import { safetyFor, srcToTut } from '../lib/steps.js';

/** Outline items for a step: its on-screen moments, or its written sub-steps when it has none. */
export function outlineFor(D, index, step) {
  if (step.substeps?.length) return step.substeps.map((x,i) => {
    const visible=D.kept[index]?.some(([a,b])=>a<x.end&&b>x.start);
    return {key:i,label:x.caption,t:visible?srcToTut(D,index,x.start):null,end:visible?srcToTut(D,index,x.end):null};
  });
  return (step.details || []).map((d) => ({ key: d, label: d, t: null }));
}

/**
 * A trainee's view of one step: title, safety, an outline of moments, what you need. Everything else is folded.
 * now: current tutorial time (highlights the moment playing).
 */
export function StepDetail({ D, index, step, now, playAt, children }) {
  const o = D.offsets[index];
  const outline = outlineFor(D, index, step);
  const active = outline.findIndex(x=>x.t!=null&&now>=x.t&&now<x.end);
  const added = step.user_supplied.map(cleanSupplied);
  const method=[...new Set([step.instruction,...step.details])].filter(line=>line&&!added.includes(line));
  const directInstruction=!outline.length&&step.instruction;
  const groups=[['Tools',step.tools],['Materials',step.materials],['Instructions',directInstruction?method.filter(line=>line!==directInstruction):method],
    ['Completion check',[step.expected_result].filter(Boolean)],['Expert notes',added]].filter(([,rows])=>rows.length);

  return (
    <article className="dm-detail" aria-labelledby="dm-step-title">
      <header className="dm-detail__head">
        <StepNumber n={index + 1} state="current" size="lg" />
        <h2 id="dm-step-title">{step.title}</h2>
        <Button size="sm" variant="ghost" icon={RotateCcw} disabled={!o} onClick={() => playAt(o.card)} className="dm-detail__replay">Replay</Button>
      </header>

      {directInstruction&&<p>{directInstruction}</p>}
      <SafetyList items={safetyFor(D, step)} />
      <div className="dm-study-sheet">
        {children}
        {outline.length>0&&<section className="dm-task-actions" aria-label="Actions in this task">
        <h3>Actions in this task</h3><StepOutline items={outline} active={active} onPlay={playAt} />
        </section>}
      </div>

      {groups.length>0&&<Disclosure summary="Details">
        <dl className="dm-task-facts">{groups.map(([label,rows])=><div key={label}>
          <dt>{label}</dt><dd>{rows.length===1?rows[0]:<ul>{rows.map((r,i)=><li key={i}>{r}</li>)}</ul>}</dd>
        </div>)}</dl>
      </Disclosure>}
    </article>
  );
}
