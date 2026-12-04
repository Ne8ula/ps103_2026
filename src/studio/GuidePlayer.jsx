import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ChevronLeft, ChevronRight, Play, Pause, RotateCcw} from 'lucide-react';
import {captionsUrl,mediaUrl,thumb} from './media.js';
import {ActionCaptions} from './ActionCaptions.jsx';
import {playbackRanges,SAMPLE,timecode} from './model.js';

export function GuidePlayer({project}) {
  const [index,setIndex] = useState(0), [playing,setPlaying] = useState(false), [error,setError] = useState('');
  const [finished,setFinished] = useState(false), [elapsed,setElapsed] = useState(0), [captions,setCaptions]=useState(true);
  const video = useRef(), part = useRef(0), auto = useRef(false);
  const step = project.steps[index], clips = useMemo(()=>playbackRanges(step),[step]);
  const duration = clips.reduce((n,c)=>n+(c.end-c.start)/c.speed,0);
  function position(i,time) {
    part.current=i;
    video.current.playbackRate=clips[i].speed;
    video.current.muted=clips[i].speed>1;
    video.current.currentTime=time ?? clips[i].start;
  }
  function play() {video.current.play().catch(()=>{setPlaying(false);setError('Playback could not start. Try playing the clip again.');});}
  function nextPart() {
    if(part.current + 1 < clips.length) {position(part.current + 1);return;}
    if(index + 1 < project.steps.length) {
      auto.current=true;setIndex(index + 1);
    } else {video.current.pause();setFinished(true);setElapsed(duration);}
  }
  useEffect(()=>{
    const v=video.current;
    const ready=()=>{position(0);setElapsed(0);setFinished(false);if(auto.current)play();auto.current=false;};
    v.pause();
    if(v.readyState >= 1) ready(); else v.addEventListener('loadedmetadata',ready,{once:true});
    return ()=>v.removeEventListener('loadedmetadata',ready);
  },[index,project.id]);
  useEffect(()=>{
    if(!playing) return;
    let frame;
    function tick() {
      const v=video.current,c=clips[part.current];
      if(v.currentTime >= c.end - 0.025 && !v.seeking) nextPart();
      else setElapsed(clips.slice(0,part.current).reduce((n,r)=>n+(r.end-r.start)/r.speed,0)+Math.max(0,(v.currentTime-c.start)/c.speed));
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing,index,clips]);
  function select(i) {auto.current=false;setIndex(i);setFinished(false);}
  function toggle() {
    setError('');
    if(playing) {video.current.pause();return;}
    if(finished){if(index!==0){auto.current=true;setIndex(0);return;}position(0);setFinished(false);}
    play();
  }
  return <article className="st-reader st-rise">
    <span className="st-kicker">Step-by-step guide</span><h2>{project.title}</h2>
    <div className="st-reader-media guide-cue-frame"><video ref={video} src={mediaUrl(project)} poster={thumb(project,step)} playsInline preload="metadata"
      onError={()=>setError('Footage is unavailable. For a pipeline project, check the tutorial service.')}
      onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>{if(!finished)nextPart();}}>
      {captionsUrl(project)&&<track kind="captions" label="Original speech" srcLang="en" src={captionsUrl(project)}/>}
    </video><ActionCaptions video={video} step={step} enabled={captions} taskNumber={index+1} taskCount={project.steps.length}/></div>
    <div className="st-reader-transport">
      <button className="st-btn dark" onClick={toggle}>{playing?<Pause size={16}/>:finished?<RotateCcw size={16}/>:<Play size={16}/>} {playing?'Pause':finished?'Replay guide':'Play guide'}</button>
      <button className="st-btn" aria-label="Action captions" aria-pressed={captions} onClick={()=>setCaptions(!captions)}>CC</button>
      <span className="st-mono">{timecode(Math.min(duration,elapsed))} / {timecode(duration)}</span>
    </div>
    {error&&<p role="alert">{error}</p>}
    <div className="st-reader-step" key={step.id}><span className="st-kicker">Step {index+1} / {project.steps.length}</span><h3>{step.title}</h3><p>{step.instruction}</p>
    {step.details.length>0&&<ul>{step.details.map((s,i)=><li key={i}>{s}</li>)}</ul>}
    {step.cautions.map((s,i)=><p className="st-caution" key={i}>{s}</p>)}
    {step.notes.length>0&&<details><summary>Source notes ({step.notes.length})</summary>{step.notes.map(n=><p key={n.id}>{n.text} <small>{n.citations?.map(c=>c.doc_name).filter((v,i,a)=>a.indexOf(v)===i).join(', ')}</small></p>)}</details>}
    {index===0&&project.globalNotes?.map(n=><p key={n.id} className="st-caution">{n.text}</p>)}
    {project.questions.filter(q=>(q.step_id===step.sourceId||(!q.step_id&&index===0))&&project.answers[q.id]).map(q=><p key={q.id}><strong>{q.text}</strong><br/>{project.answers[q.id]}</p>)}</div>
    <div className="st-reader-nav"><button className="st-btn" disabled={!index} onClick={()=>select(index-1)}><ChevronLeft size={16}/>Previous</button>
      <button className="st-btn" disabled={index===project.steps.length-1} onClick={()=>select(index+1)}>Next step<ChevronRight size={16}/></button></div>
    {project.id===SAMPLE&&<small className="st-credit">Footage by Leckiestein · CC BY · <a href="https://www.youtube.com/watch?v=7787-1g8l4Y" target="_blank" rel="noreferrer">Original livestream</a></small>}
  </article>;
}
