import { ShieldAlert } from 'lucide-react';

const groups=[
  ['critical','Critical warnings'],['conflict','Conflicting guidance'],['requirement','Required precautions'],
  ['caution','Handling cautions'],['other','Procedure notes'],
];
export function SafetyList({ items }) {
  const seen=new Set();
  const sections=groups.map(([key,title])=>{
    const points=items.filter(item=>{
      const type=item.severity==='critical'?'critical':item.kind;
      if(type!==key && !(key==='other'&&!groups.some(([k])=>k===type)))return false;
      const value=item.text?.trim().toLowerCase();
      if(!value||seen.has(value))return false;
      seen.add(value);return true;
    });
    return {key,title,points};
  }).filter(group=>group.points.length);
  if (!sections.length) return null;
  return (
    <section className="dm-precautions" aria-label="Before this task">
      <h3><ShieldAlert size={17} aria-hidden="true"/>Before this task</h3>
      {sections.map(({key,title,points})=><div key={key} className={'dm-precaution dm-precaution--'+key}>
        <h4>{title}</h4><ul>{points.map(p=><li key={p.text}>{p.text}</li>)}</ul>
      </div>)}
    </section>
  );
}
