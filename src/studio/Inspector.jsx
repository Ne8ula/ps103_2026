import React,{useState} from 'react';
import {BookOpen, ListChecks,Captions} from 'lucide-react';
import {timecode} from './model.js';
function Answer({question,answer,onSave}) {
  const [text,setText]=useState(answer||''),[busy,setBusy]=useState(false);
  async function save(){setBusy(true);try{await onSave(question.id,text.trim());}finally{setBusy(false);}}
  return <div className="st-question"><label className="st-field">{question.text}<textarea rows={2} value={text} onChange={e=>setText(e.target.value)}/></label>
    <button className="st-btn" disabled={busy||!text.trim()||text.trim()===answer} onClick={save}>{busy?'Saving…':answer===text?'Answer saved':'Save answer'}</button></div>;
}
function TrimField({value,label,onApply}) {
  const [text,setText]=useState(String(value));
  function apply(input){const next=Number(text);if(text.trim()&&Number.isFinite(next)&&onApply(next))return;setText(String(value));input.value=String(value);}
  return <label className="st-field">{label}<input type="number" min="0" step="0.01" value={text} onChange={e=>setText(e.target.value)}
    onBlur={e=>apply(e.target)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label>;
}
export function Inspector({step,index,project,onChange,onTrim,onAnswer,onSeek,onTipChange}) {
  const qs=project.questions.filter(q=>step.members?.includes(q.step_id)||q.step_id===step.sourceId||!q.step_id);
  const notes=[...step.notes,...(project.globalNotes||[])];
  const lines=(project.transcript||[]).filter(line=>line.end>step.start&&line.start<step.end);
  return <div className="st-inspector st-rise">
    <div className="st-panel-heading"><h3>Step details</h3><span className="st-kicker">{String(index+1).padStart(2,'0')}</span></div>
    <label className="st-field" data-tour="title">Step title<input value={step.title} onChange={e=>onChange({title:e.target.value})}/></label>
    <label className="st-field" data-tour="instruction">Instruction<textarea rows={3} aria-label="Instruction" value={step.instruction} onChange={e=>onChange({instruction:e.target.value})}/></label>
    {step.motion&&<details><summary>Motion diagram</summary><label className="st-field">Focal detail<input value={step.focus||''} onChange={e=>onChange({focus:e.target.value})}/></label>
      <label><input type="checkbox" checked={!step.hideDiagram} onChange={e=>onChange({hideDiagram:!e.target.checked})}/> Include diagram in learner guide</label></details>}
    <div className="st-times"><TrimField key={'in'+step.start} label="Start time (seconds)" value={step.start} onApply={v=>onTrim('start',v)}/>
    <TrimField key={'out'+step.end} label="End time (seconds)" value={step.end} onApply={v=>onTrim('end',v)}/></div>
    {project.fineActions?.length>0&&<details><summary>Fine actions</summary>
      {project.fineActions.filter(a=>step.members?.includes(a.id)&&a.end>step.start&&a.start<step.end)
        .map(a=><button key={a.id} className="st-transcript-line" onClick={()=>onSeek(Math.max(step.start,a.start))}>
          <time>{timecode(Math.max(step.start,a.start)+(project.excerptStart||0))}</time>{a.title}</button>)}</details>}
    <details><summary data-tour="decisions"><ListChecks size={16}/>Clip decisions <b>{step.units.filter(u=>u.end>step.start&&u.start<step.end).length}</b></summary>
      <div>{step.units.map((u,i)=>u.end>step.start&&u.start<step.end&&<label className="st-unit" key={u.id}><span><strong>{timecode(Math.max(u.start,step.start))} – {timecode(Math.min(u.end,step.end))}</strong><small>{u.text||u.reason}</small></span>
      <select aria-label={'Clip decision '+(i+1)} value={u.action} onChange={e=>onChange({units:step.units.map((item,j)=>j===i?{...item,action:e.target.value,speed:e.target.value==='speed'?Math.max(2,item.speed||2):1}:item)})}><option value="keep">Keep</option><option value="cut">Cut</option><option value="speed">Speed up</option></select></label>)}{!step.units.length&&<p>Original footage.</p>}</div></details>
    <details><summary><Captions size={16}/>Transcript <b>{lines.length}</b></summary>
    {lines.map(line=><button className="st-transcript-line" key={line.start} onClick={()=>onSeek(Math.max(step.start,line.start))}><time>{timecode(line.start)}</time>{line.text}</button>)}
    {!lines.length&&<p>No speech transcribed in this segment.</p>}</details>
    {project.tips?.length>0&&<details><summary>Spoken tips &amp; glossary</summary>{project.tips.map(t=><div key={t.id} className="st-question"><button className="st-btn" onClick={()=>onSeek(t.start)}>{timecode(t.start)} &middot; {t.kind}</button><p>{t.quote}</p><label className="st-field">Glossary label<input value={t.label} onChange={e=>onTipChange(t.id,{label:e.target.value})}/></label><label><input type="checkbox" checked={!t.hidden} onChange={e=>onTipChange(t.id,{hidden:!e.target.checked})}/> Show to learners</label></div>)}</details>}
    <details><summary><BookOpen size={16}/>Expert review <b>{qs.length+notes.length}</b></summary>
    {qs.map(q=><Answer key={q.id} question={q} answer={project.answers[q.id]} onSave={onAnswer}/>)}
    {notes.map(n=><div className="st-source" key={n.id}><strong>{n.kind}</strong><p>{n.text}</p>{n.citations?.map((c,i)=><small key={i}>{c.doc_name}{c.page?' · p. '+c.page:''}</small>)}</div>)}
    {!qs.length&&!notes.length&&<p>No questions or source notes for this step.</p>}</details>
  </div>;
}
