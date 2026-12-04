import {playbackRanges} from './model.js';

// Backfill older reviewed drafts without replacing edits or attaching a study from a trimmed-out action.
export function addMissingStudies(course, generated) {
  const originals=new Map(generated.steps.map(s=>[s.sourceId,s]));
  let changed=false;
  const steps=course.steps.map(step=>{
    const original=originals.get(step.sourceId);
    const motion=original?.motion;
    if(step.hideDiagram||!motion||motion.start<step.start||motion.end>step.end)return step;
    if(step.motion){
      // Older prepared studies paired a filtered camera sheet with an edge trace.
      // Upgrade that generated pair only when it still represents the same excerpt.
      const legacy=generated.id==='nozzle-cleaning'&&motion.file===motion.schematic&&
        /^task-\d+-[a-f0-9]{16}\.jpg$/.test(step.motion.file)&&
        step.motion.start===motion.start&&step.motion.end===motion.end;
      if(!legacy)return step;
    }
    const kept=playbackRanges(step).reduce((total,clip)=>
      total+Math.max(0,Math.min(clip.end,motion.end)-Math.max(clip.start,motion.start)),0);
    if(kept+.001<motion.end-motion.start)return step;
    changed=true;
    const captions=step.captions||[];
    const defaultCaption=captions.length===1&&captions[0].caption===original.title;
    const timedActions=original.captions?.filter(c=>c.start<step.end&&c.end>step.start);
    return {...step,motion,focus:step.focus||original.focus,
      ...((!captions.length||defaultCaption)&&timedActions?.length?{captions:timedActions}:{})};
  });
  return changed?{...course,steps}:course;
}

// Preserve the generated action clips as timed moments inside each learner task.
export function applyLearnerPlan(course,plan,visualUrl) {
  if(!plan?.tasks?.length||course.learnerOutline)return course;
  const assignments=new Map(plan.tasks.flatMap(t=>(t.members||[]).map(id=>[id,t])));
  const groups=[];
  if(plan.tasks.every(t=>Number.isFinite(t.start)&&Number.isFinite(t.end))){
    for(const task of plan.tasks){
      const members=course.steps.filter(s=>s.end>task.start&&s.start<task.end).map(s=>{
        const start=Math.max(task.start,s.start),end=Math.min(task.end,s.end);
        const clip=items=>(items||[]).filter(r=>r.end>start&&r.start<end)
          .map(r=>({...r,start:Math.max(start,r.start),end:Math.min(end,r.end)}));
        return {...s,start,end,units:clip(s.units),captions:clip(s.captions)};
      });
      if(members.length)groups.push({task,steps:members});
    }
  }else for(const s of course.steps){
    const task=assignments.get(s.sourceId);
    const last=groups.at(-1);
    if(task&&last?.task===task&&s.start>=last.steps.at(-1).end-.001)last.steps.push(s);
    else groups.push({task,steps:[s]});
  }
  const tips=(plan.tips||[]).map(t=>t.diagram?.file
    ? {...t,diagram:{...t.diagram,url:visualUrl(t.diagram.file)}} : t);
  const steps=groups.map(({task,steps:members})=>{
    if(!task)return members[0];
    const first=members[0],last=members.at(-1);
    const units=[];
    for(const [i,m] of members.entries()){
      if(i&&m.start>members[i-1].end)units.push({id:'gap-'+m.id,start:members[i-1].end,end:m.start,action:'cut',speed:1});
      units.push(...m.units);
    }
    // Spoken guidance should play at its original speed, including asides initially marked for removal.
    const audible=units.flatMap(u=>{
      const overlap=tips.filter(t=>t.end>u.start&&t.start<u.end);
      if(!overlap.length||u.action==='keep')return [u];
      const times=[...new Set([u.start,u.end,...overlap.flatMap(t=>[Math.max(t.start,u.start),Math.min(t.end,u.end)])])].sort((a,b)=>a-b);
      return times.slice(1).map((end,i)=>{
        const start=times[i],keep=overlap.some(t=>t.start<end&&t.end>start);
        return {...u,id:u.id+'-'+i,start,end,...(keep?{action:'keep',speed:1}: {})};
      });
    });
    const all=key=>[...new Set(members.flatMap(m=>m[key]||[]))];
    return {...first,id:Number.isFinite(task.start)?'chapter-'+first.sourceId+'-'+task.start:first.id,
      title:task.title,start:task.start??first.start,end:task.end??last.end,units:audible,members:members.map(m=>m.sourceId),
      details:[...new Set(members.flatMap(m=>[m.instruction,...(m.details||[])].filter(Boolean)))],cautions:all('cautions'),notes:all('notes'),tools:all('tools'),materials:all('materials'),
      user_supplied:all('user_supplied'),expected_result:last.expected_result,captions:members.flatMap(m=>m.captions?.length?m.captions:[{start:m.start,end:m.end,caption:m.title}]),
      sourceIds:[...new Set(members.flatMap(m=>plan.research?.by_step?.[m.sourceId]||[]))],
      ...(task.instruction?{instruction:task.instruction,details:[],expected_result:task.expected_result,tools:task.tools,
        materials:task.materials,evidence:task.evidence}:{}),
      focus:task.focus,motion:task.motion?{...task.motion,url:visualUrl(task.motion.file),
        schematicUrl:task.motion.schematic?visualUrl(task.motion.schematic):null,
        cadUrl:task.motion.cad?visualUrl(task.motion.cad.file):null}:null};
  });
  return {...course,steps,tips,research:plan.research,learnerOutline:true,
    fineActions:course.steps.map(({sourceId,start,end,title})=>({id:sourceId,start,end,title}))};
}
