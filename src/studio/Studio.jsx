import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowLeft,ArrowUp,BookOpen,Check,CheckCheck,Clapperboard,Crosshair,Eye,Film,FolderOpen,GripVertical,Layers,LogOut,Pause,Play,Plus,Scissors,Send,SlidersHorizontal,Trash2,Undo2} from 'lucide-react';
import sample from 'virtual:studio-sample';
import {canPreview,newStep,reorder,SAMPLE,splitStep,timecode} from './model.js';
import {captionsUrl,mediaUrl,thumb} from './media.js';
import {draftKey,publicationKey,read,saveDraft,publish} from './library.js';
import {post,projectPath,request} from './api.js';
import {GuidePlayer} from './GuidePlayer.jsx';
import {Inspector} from './Inspector.jsx';
import {VideoExport} from './VideoExport.jsx';
import {TrimRange} from './TrimRange.jsx';
import {PipelinePanel} from './PipelinePanel.jsx';
import {EditorTour,tourStops,needsEditorTour,dismissEditorTour} from './EditorTour.jsx';

const embeddedStart={target:'projects',title:'Review the project footage',text:'Edit the generated steps here. Back to project returns to your course workflow with your changes saved.'};
const initialKey='benchmate.studio.current';
function restore(project) {
  if(project)return {draft:project};
  try {
    const id=sessionStorage.getItem(initialKey)||SAMPLE;
    return {draft:read(draftKey(id))||sample};
  } catch {return {draft:sample,error:'Browser storage is unavailable. Enable it to save edits and publish.'};}
}
function Tool({icon:Icon,children,...props}) {return <button className="st-btn" {...props}><Icon size={16}/>{children}</button>;}
export default function Studio({onExit, project, renderPreview, onReviewed, onContinue}) {
  const [boot]=useState(()=>restore(project)),[draft,setDraft]=useState(boot.draft),[error,setError]=useState(boot.error||'');
  const [selected,setSelected]=useState(draft.steps[0]?.id),[clock,setClock]=useState(draft.steps[0]?.start||0);
  const [playing,setPlaying]=useState(false),[preview,setPreview]=useState(false),[reviewed,setReviewed]=useState(null);
  const [projects,setProjects]=useState(false),[undo,setUndo]=useState(null),[notice,setNotice]=useState('');
  const [mobileTab,setMobileTab]=useState('sequence'),[dragging,setDragging]=useState(null);
  const [tourIndex,setTourIndex]=useState(()=>needsEditorTour()?0:null);
  const tourButton=useRef(null);
  const latest=useRef(draft),video=useRef(),pendingSeek=useRef(clock),list=useRef(),positions=useRef(null);
  const [publishedRev,setPublishedRev]=useState(()=>{try{return read(publicationKey(draft.id))?.revision;}catch{return null;}});
  const index=draft.steps.findIndex(s=>s.id===selected), step=draft.steps[index];
  const stops=tourStops.filter(stop=>(!stop.needsStep||step)&&(!project||stop.target!=='publish')&&(!onContinue||stop.target!=='preview'));
  const tourStop=tourIndex===null?null:stops[tourIndex];
  const visibleTab=tourStop?.panel||mobileTab;
  function closeTour(){
    dismissEditorTour();setTourIndex(null);
    requestAnimationFrame(()=>tourButton.current?.focus({preventScroll:true}));
  }
  const valid=canPreview(draft), approved=reviewed===draft.revision, published=publishedRev===draft.revision;
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),3200);return()=>clearTimeout(timer);},[notice]);
  function commit(change,withUndo=false) {
    try {
      const prev=latest.current;
      const next=saveDraft({...prev,...change},prev.revision);
      latest.current=next;setDraft(next);setReviewed(null);setError('');setUndo(withUndo?{steps:prev.steps,selected}:null);
      return true;
    }catch(e){setError(e.message);return false;}
  }
  function patchStep(change) {return commit({steps:draft.steps.map(s=>s.id===selected?{...s,...change}:s)},'units' in change||'start' in change||'end' in change);}
  function seek(t) {
    const value=Math.min(draft.duration,Math.max(0,t));
    pendingSeek.current=value;setClock(value);
    if(video.current?.readyState>=1)video.current.currentTime=value;
  }
  function select(s) {
    if(!s)return;
    setSelected(s.id);video.current?.pause();seek(s.start);
  }
  function mark(field,value) {
    if(!step||value<0||value>draft.duration||(field==='start'?value>=step.end:value<=step.start)){
      setError('Start time must come before end time, within the source footage.');return false;
    }
    if(step[field]===value)return true;
    return patchStep({[field]:value});
  }
  function add() {
    const s=newStep(clock,draft.duration,crypto.randomUUID());
    const steps=[...draft.steps];steps.splice(index+1,0,s);
    if(commit({steps},true)){select(s);setMobileTab('details');setNotice('Step added');}
  }
  function split() {
    const parts=splitStep(step,Number(clock.toFixed(3)),crypto.randomUUID());
    if(parts.length<2)return;
    const steps=[...draft.steps];steps.splice(index,1,...parts);
    if(commit({steps},true)){select(parts[1]);setNotice('Segment split at '+timecode(clock));}
  }
  function remove() {
    const steps=draft.steps.filter(s=>s.id!==selected);
    if(commit({steps},true)){select(steps[Math.min(index,steps.length-1)]);setNotice('Step removed');}
  }
  function move(from,to) {
    if(from===to)return;
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      positions.current=new Map([...list.current.querySelectorAll('[data-step-id]')].map(row=>[row.dataset.stepId,row.getBoundingClientRect().top]));
    }
    if(commit({steps:reorder(draft.steps,from,to)},true))setNotice('Step moved to '+(to+1));
  }
  useLayoutEffect(()=>{
    if(!positions.current)return;
    for(const row of list.current?.querySelectorAll('[data-step-id]')||[]){
      const delta=positions.current.get(row.dataset.stepId)-row.getBoundingClientRect().top;
      if(delta)row.animate([{transform:'translateY('+delta+'px)'},{transform:'translateY(0)'}],{duration:200,easing:'cubic-bezier(.2,.78,.2,1)'});
    }
    positions.current=null;
  },[draft.steps]);
  function undoEdit(){
    if(!undo)return;
    const past=undo;
    if(commit({steps:past.steps})){select(past.steps.find(s=>s.id===past.selected)||past.steps[0]);setNotice('Edit undone');}
  }
  function openProject(generated,replace) {
    try {
      const incoming=generated||sample, saved=read(draftKey(incoming.id));
      let next=saved||incoming;
      if((replace||!saved)&&generated) next=saveDraft(incoming,saved?.revision||0);
      latest.current=next;setDraft(next);setSelected(next.steps[0]?.id);pendingSeek.current=next.steps[0]?.start||0;
      setClock(pendingSeek.current);setReviewed(null);setPreview(false);setUndo(null);setNotice('');
      setPublishedRev(read(publicationKey(next.id))?.revision);setError('');setProjects(false);setMobileTab('sequence');
      sessionStorage.setItem(initialKey,next.id);
      if(video.current){video.current.pause();if(next.id===draft.id)seek(pendingSeek.current);}
    }catch(e){setError(e.message);}
  }
  async function answer(id,text) {
    const projectId=draft.id;
    try {
      if(draft.video!=='sample')await request(projectPath(draft.pipelineId||projectId)+'/answers',post({question_id:id,text}));
      if(latest.current.id===projectId&&commit({answers:{...latest.current.answers,[id]:text}}))setNotice(projectId===SAMPLE?'Answer saved to demo draft':'Answer saved. Run the pipeline to regenerate steps.');
    }catch(e){setError(e.message);}
  }
  function openPreview() {if(!valid)return;video.current?.pause();setPreview(true);setReviewed(draft.revision);onReviewed?.(draft);setError('');window.scrollTo(0,0);}
  function publishDraft() {
    try{publish(draft,reviewed);setPublishedRev(draft.revision);setNotice('Published to the learner workspace on this browser');setError('');}
    catch(e){setError(e.message);}
  }
  function togglePlay(){if(!video.current)return;if(playing)video.current.pause();else video.current.play().catch(()=>setError('Could not play this footage. Check the source and try again.'));}
  function updateClock(){
    const v=video.current;
    if(!v)return;
    setClock(v.currentTime);pendingSeek.current=v.currentTime;
    if(!v.paused&&(!step||v.currentTime<step.start||v.currentTime>=step.end)){
      const active=draft.steps.find(s=>s.start<=v.currentTime&&v.currentTime<s.end);
      if(active)setSelected(active.id);
    }
  }
  const filmstrip=draft.steps.filter(s=>thumb(draft,s)).slice().sort((a,b)=>a.start-b.start);
  return <div className="st-shell st-grid">
    <header className="st-header"><div className="st-header-inner"><div className="st-brand">{project?<Clapperboard size={19} aria-hidden="true"/>:<><img src="/brand/benchmate-wordmark.svg" alt="BenchMate"/><i/></>}<span>Expert Studio</span></div>
      <nav aria-label="Studio">{!preview&&<button ref={tourButton} className="st-btn quiet st-tour-launch" aria-label="Editor tour" title="Editor tour" onClick={()=>{video.current?.pause();setTourIndex(0);}}><BookOpen size={17}/><span>Editor tour</span></button>}
      <button data-tour="projects" className="st-btn quiet" onClick={()=>{video.current?.pause();if(project)onExit();else setProjects(true);}}><FolderOpen size={17}/>{project?'Back to project':'Projects'}</button>
      {!project&&<button className="st-icon" aria-label="Switch account" title="Switch account" onClick={onExit}><LogOut size={18}/></button>}</nav></div></header>
    <main className="st-main"><div className="st-titlebar"><div><span className="st-kicker"><i className="st-pip"/>{preview?'Private learner preview':'Footage editor'}</span>
      <h1>{draft.title}<span>.</span></h1></div><span className="st-save"><CheckCheck size={15}/>{published?'Published locally':draft.revision?'Draft saved':draft.video==='sample'?'Sample draft':'Draft'}</span></div>
    {error&&<div className="st-error" role="alert">{error}</div>}
    {preview?<div className={project?'dm-course-preview':'st-preview-wrap'}>{renderPreview?renderPreview(draft):<GuidePlayer key={draft.id} project={draft}/>}</div>:<div className="st-workspace">
      <section className="st-monitor">
        <div className="st-monitor-bar"><span><Crosshair size={15}/>Source monitor</span><span className="st-source-id">{draft.id===SAMPLE?'X1C / CAM 01':'CAM 01'}</span></div>
        <div className="st-screen"><video key={draft.id} playsInline ref={video} src={mediaUrl(draft)} preload="auto" poster={thumb(draft,draft.steps[0]||{})}
          onLoadedMetadata={()=>{video.current.currentTime=pendingSeek.current;}} onTimeUpdate={updateClock} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}
          onError={()=>setError('Source footage could not load. Check the media files or reconnect the Python service.')}>
          {captionsUrl(draft)&&<track kind="captions" label="English" srcLang="en" src={captionsUrl(draft)}/>}
        </video><i className="st-corner tl"/><i className="st-corner br"/><div className="st-time-label">{timecode(clock)}</div></div>
        <div className="st-controls"><button className="st-icon play" aria-label={playing?'Pause source':'Play source'} onClick={togglePlay}>{playing?<Pause size={17}/>:<Play size={17}/>}</button>
          <strong>{timecode(clock)}</strong><span>/ {timecode(draft.duration)}</span><span className="st-monitor-name"><Film size={14}/>Source footage</span></div>
        <div className="st-timeline" data-tour="timeline"><div className="st-scale">{[0,.25,.5,.75,1].map(n=><span key={n}>{timecode(draft.duration*n)}</span>)}</div>
          <div className="st-track" data-tour="markers"><div className="st-frames" aria-hidden="true">{Array.from({length:12},(_,i)=>{const s=filmstrip[Math.floor(i*filmstrip.length/12)];return s?<img key={i} src={thumb(draft,s)} alt=""/>:<i key={i}/>;})}</div>
          <div className="st-playhead" style={{left:(clock/draft.duration*100)+'%'}}/>
          <input aria-label="Scrub source footage" aria-valuetext={timecode(clock)} type="range" min="0" max={draft.duration} step="0.05" value={clock} onChange={e=>seek(Number(e.target.value))}/>
          {step&&<TrimRange key={step.id} step={step} duration={draft.duration} onSeek={t=>{video.current?.pause();seek(t);}} onTrim={mark}/>}</div></div>
        <div className="st-tools st-markers">
          <Tool icon={Scissors} disabled={!step||clock<=step.start||clock>=step.end} onClick={split}>Split</Tool>
          <Tool icon={Plus} onClick={add}>Add step</Tool></div>
      </section>
      <div className="st-mobile-tabs" role="group" aria-label="Editing panels"><button aria-pressed={visibleTab==='sequence'} onClick={()=>setMobileTab('sequence')}><Layers size={16}/>Sequence</button>
      <button aria-pressed={visibleTab==='details'} onClick={()=>setMobileTab('details')}><SlidersHorizontal size={16}/>Step details</button></div>
      <section ref={list} className={'st-sequence st-card '+(visibleTab==='sequence'?'mobile-visible':'')}>
        <div className="st-panel-heading"><h2><Layers size={19}/>Tutorial sequence</h2><span className="st-count">{draft.steps.length} steps</span></div>
        <div className="st-step-list">{draft.steps.map((s,i)=><button draggable onDragStart={e=>{e.dataTransfer.setData('text/plain',s.id);setDragging(s.id);}} onDragEnd={()=>setDragging(null)}
          onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=draft.steps.findIndex(item=>item.id===dragging);if(from!==-1)move(from,i);setDragging(null);}}
          key={s.id} data-tour={selected===s.id?'selected':undefined} data-step-id={s.id} className={'st-step '+(selected===s.id?'active':'')} aria-pressed={selected===s.id} onClick={()=>select(s)}>
          <span className="st-index">{String(i+1).padStart(2,'0')}</span><span className="st-step-thumb">{thumb(draft,s)?<img alt="" src={thumb(draft,s)} loading="lazy"/>:<Film size={20}/>}</span>
          <span className="st-step-label"><strong>{s.title||'Untitled step'}</strong><small>{timecode(s.start)} – {timecode(s.end)}</small></span><GripVertical size={15}/></button>)}</div>
        <div className="st-sequence-actions" data-tour="order"><button className="st-icon" disabled={index<=0} aria-label="Move step up" title="Move step up" onClick={()=>move(index,index-1)}><ArrowUp size={16}/></button>
        <button className="st-icon" disabled={index<0||index>=draft.steps.length-1} aria-label="Move step down" title="Move step down" onClick={()=>move(index,index+1)}><ArrowDown size={16}/></button>
        <Tool icon={Trash2} disabled={!step} onClick={remove}>Delete</Tool><Tool icon={Undo2} disabled={!undo} onClick={undoEdit}>Undo</Tool></div>
        <div className="st-sequence-output">{onContinue&&<Tool icon={Eye} disabled={!valid} onClick={openPreview}>Private preview</Tool>}
          <VideoExport key={draft.id+'-'+draft.revision} project={draft}/></div>
      </section>
      <section className={'st-edit-card st-card '+(visibleTab==='details'?'mobile-visible':'')}>{step?
        <Inspector onTipChange={(id,change)=>commit({tips:(draft.tips||[]).map(t=>t.id===id?{...t,...change}:t)})} key={step.id} {...{step,index,project:draft,onChange:patchStep,onTrim:mark,onAnswer:answer,onSeek:seek}}/>:<p>Add a step to begin editing.</p>}</section>
    </div>}
    </main>
    <footer className="st-dock"><div className="st-dock-inner"><div className="st-dock-state">
      {published?<Check size={20}/>:<Clapperboard size={21}/>}<div><strong>{published?'Published tutorial':preview?'Private preview':'Expert draft'}</strong>
      <small>{onContinue?'Review the clips, then answer the project questions.':published?'Available on learner Home':!valid?'Each step needs a title, instruction and footage.':approved?(project?'Ready to publish':'Ready to publish to this browser'):'Preview the guide to unlock publishing'}</small></div></div>
      <div className="st-tools">{preview?<Tool icon={ArrowLeft} onClick={()=>{setPreview(false);setPlaying(false);}}>Back to edit</Tool>:onContinue?<button className="st-btn filled" onClick={onContinue}>Continue to questions</button>:<Tool data-tour="preview" icon={Eye} disabled={!valid} onClick={openPreview}>Private preview</Tool>}
      {project?(preview&&<Tool icon={ArrowLeft} onClick={onExit}>Return to workflow</Tool>):<button data-tour="publish" className="st-btn publish" disabled={!approved||!valid||published} onClick={publishDraft}>{published?<Check size={16}/>:<Send size={15}/>} {published?'Published':'Publish'}</button>}</div></div></footer>
    {notice&&<div className="st-toast" role="status"><Check size={15}/>{notice}</div>}
    {projects&&<PipelinePanel onOpen={openProject} onClose={()=>setProjects(false)}/>}
    {tourStop&&<EditorTour stop={project&&tourStop.target==='projects'?embeddedStart:tourStop} index={tourIndex} count={stops.length} onBack={()=>setTourIndex(tourIndex-1)}
      onNext={()=>tourIndex===stops.length-1?closeTour():setTourIndex(tourIndex+1)} onDismiss={closeTour}/>}
  </div>;
}
