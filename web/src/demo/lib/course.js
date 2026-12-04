import {projectFromArtifacts,playbackRanges} from '../../../../src/studio/model.js';
import {draftKey,read,saveDraft} from '../../../../src/studio/library.js';

import {applyLearnerPlan} from '../../../../src/studio/learnerPlan.js';
import coverArt from '../assets/glass-cover-render.png';
import samplePlan from '../assets/x1c/guide.json';
const diagrams=import.meta.glob('../assets/x1c/*.jpg',{eager:true,query:'?url',import:'default'});
const sampleSources = [
  {id:'cover',kind:'official',title:'Bambu Lab X1C top cover',url:'https://wiki.bambulab.com/x1/manual/unboxing-x1/unboxing_x1c-combo-11-steps.pdf'},
  {id:'wiper',kind:'official',title:'Factory nozzle wiper replacement',url:'https://wiki.bambulab.com/en/x1/maintenance/replace-nozzle-wiper'},
  {id:'mod',kind:'community',title:'SteinWipe mounting template and backing plate',url:'https://leckiestein.com/pages/project-documentation/manual-steinwipe-hole-template-v-3-rear-backing-plate-v-2'}
];
export function sampleOutline(course){
  const visual=name=>diagrams['../assets/x1c/'+name];
  const grouped=applyLearnerPlan(course,samplePlan,visual);
  // Refresh bundled illustrations in existing drafts while preserving reviewed labels and visibility.
  const tips=(grouped.tips||[]).map(t=>{
    const diagram=samplePlan.tips.find(sample=>sample.id===t.id)?.diagram;
    return diagram?.file?{...t,diagram:{...diagram,url:visual(diagram.file)}}:t;
  });
  return {...grouped,tips,research:{sources:sampleSources},steps:grouped.steps.map(step=>{
    // Persisted sample courses reference the current bundled sheets by file name.
    const current=samplePlan.tasks.find(t=>t.motion?.file===step.motion?.file)?.motion;
    const motion=step.motion&&{...step.motion,...current};
    return {...step,sourceIds:step.members?.includes('s01')?['cover']:step.members?.includes('s13')?['mod','wiper']:step.members?.some(id=>['s03','s05','s09'].includes(id))?['mod']:[],
    ...(motion?{motion:{...motion,url:visual(motion.file),schematicUrl:visual(motion.schematic)}}:{}),
    ...(step.members?.some(id=>['s03','s05','s09'].includes(id))?{mountingReference:true}:{}),
    ...(step.members?.includes('s01')?{referenceArt:coverArt}:{})
  };})};
}
export function recordedCourse(D,rec) {
  const packet = rec.applied==='done' || rec.sample ? D.after : D.before;
  const edl = {steps:packet.steps.steps.map((step,i)=>({step_id:step.id,units:(D.edl.steps[i]||[]).map(([start,end,action,label,reason],j)=>({
    id:step.id+'-u'+j,start,end,action,speed:D.kept[i]?.find(range=>range[0]<=start&&range[1]>start)?.[3]||1,
    reason,text:label==='explain'?D.transcript.find(t=>t.start<=start&&t.end>start)?.text:undefined
  }))}))};
  return sampleOutline(projectFromArtifacts({id:rec.id,title:rec.name,meta:{duration:D.duration},steps:packet.steps,edl,
    compliance:packet.compliance,questions:D.before.questions,transcript:{segments:D.transcript},video:'sample'}));
}
export function currentCourse(D,rec) {
  const id=rec.draftId||rec.id;
  const saved=read(draftKey(id));
  const existing=saved||rec.generated||rec.course;
  const base=existing?(existing.video==='sample'?sampleOutline(existing):existing):recordedCourse(D,rec);
  const answers=Object.fromEntries(Object.entries(rec.decisions||{}).filter(([,v])=>v.label).map(([id,v])=>[id,v.label]));
  return {...base,id,title:rec.name,answers:{...base.answers,...answers,...saved?.answers}};
}
// Applying question answers regenerates instructions after footage review. Carry forward
// untouched generated fields without overwriting the expert's edits, splits or ordering.
export function applyReviewedDraft(rec,before,after) {
  const id=rec.draftId||rec.id;
  const draft=read(draftKey(id));
  if(!draft)return;
  const steps=draft.steps.map(step=>{
    const original=before.steps.find(s=>s.id===step.sourceId);
    const updated=after.steps.find(s=>s.id===step.sourceId);
    if(!original||!updated)return step;
    const merged={...step};
    for(const field of Object.keys(updated)){
      if(field!=='id'&&field!=='sourceId'&&JSON.stringify(step[field])===JSON.stringify(original[field])) merged[field]=updated[field];
    }
    return merged;
  });
  const answers=Object.fromEntries(Object.entries(rec.decisions||{}).map(([id,v])=>[id,v.label]));
  saveDraft({...draft,steps,research:after.research,questions:after.questions,globalNotes:after.globalNotes,answers:{...draft.answers,...answers}},draft.revision);
}

// Represent the expert's edits in Eva's learner timeline, measured in edited seconds.
export function benchData(course) {
  let clock=0;
  const kept=[], offsets=[];
  const steps=course.steps.map(step=>{
    const start=clock;
    kept.push(playbackRanges(step).map(r=>{
      const offset=clock-start;clock+=(r.end-r.start)/r.speed;
      return [r.start,r.end,offset,r.speed];
    }));
    offsets.push({card:start,clip:start,end:clock});
    const reviewed=(course.questions||[]).filter(q=>(q.step_id===step.sourceId||step.members?.includes(q.step_id)||(!q.step_id&&start===0))&&course.answers?.[q.id]);
    return {...step,tools:step.tools||[],materials:step.materials||[],user_supplied:[...new Set([...(step.user_supplied||[]),...reviewed.map(q=>course.answers[q.id])])],
      substeps:(step.captions||[]).filter(c=>c.end>step.start&&c.start<step.end),
      details:step.details||[]};
  });
  const compliance={steps:course.steps.map((s,i)=>({step_id:s.id,notes:[...s.notes,...(i===0?course.globalNotes||[]:[])]}))};
  return {after:{steps:{steps},compliance},kept,offsets,tutorial_duration:clock};
}
