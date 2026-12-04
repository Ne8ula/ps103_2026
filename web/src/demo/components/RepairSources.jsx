import {Disclosure} from '../../ui';

export const sourceKind = {official:'Official · Bambu Lab',community:'Community repair',expert:'Expert attachment'};

export function RepairSources({research, ids}) {
  if(!research)return null;
  const scoped=Boolean(ids?.length);
  const sources=(research.sources||[]).filter(s=>!scoped||ids.includes(s.id));
  const gaps=scoped?[]:(research.checks||[]).filter(c=>c.status!=='found');
  if(!sources.length&&!gaps.length)return null;
  return <Disclosure summary={scoped?'References for this task':'Course repair references'} meta={String(sources.length)}>
    {['official','community'].map(kind=>{
      const group=sources.filter(s=>s.kind===kind);
      return group.length>0&&<section key={kind} className="dm-repair-sources">
        <h4>{sourceKind[kind]}</h4><ul>{group.map(s=><li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
      </section>;
    })}
    {gaps.map(c=><p key={c.topic+c.kind} className="dm-small muted">{sourceKind[c.kind]} · {c.topic} · {c.status==='unavailable'?'Lookup unavailable':'No matching reference'}</p>)}
  </Disclosure>;
}
