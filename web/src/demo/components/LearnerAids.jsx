import {useEffect,useRef,useState} from 'react';
import {BookOpen,Pause,Play,RotateCcw} from 'lucide-react';
import {Button} from '../../ui';
import {mediaUrl} from '../../../../src/studio/media.js';
import {fmt} from '../lib/format.js';
import {sourceKind} from './RepairSources.jsx';

function RecordedMovement({course,motion}) {
  const video=useRef(null);
  const [playing,setPlaying]=useState(false),[elapsed,setElapsed]=useState(0);
  const [start,end]=motion.sourceRange||[motion.start,motion.end];
  const duration=end-start;
  return <>
    <video ref={video} className="bm-study-recording" aria-label="Recorded movement" playsInline preload="metadata"
      src={mediaUrl(course)} onLoadedMetadata={e=>{e.currentTarget.currentTime=start;}}
      onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}
      onTimeUpdate={e=>{
        const v=e.currentTarget;
        if(v.currentTime>=end&& !v.paused){v.pause();v.currentTime=end;}
        setElapsed(Math.min(duration,Math.max(0,v.currentTime-start)));
      }}/>
    <div className="bm-motion-controls">
      <Button size="sm" variant="ghost" icon={playing?Pause:Play} onClick={()=>{
        if(playing){video.current.pause();return;}
        if(elapsed>=duration-.05)video.current.currentTime=start;
        video.current.play().catch(()=>setPlaying(false));
      }}>{playing?'Pause recording':'Play recording'}</Button>
      <input aria-label="Recorded movement position" type="range" min="0" max={duration} step=".05" value={elapsed}
        onChange={e=>{video.current.currentTime=start+Number(e.target.value);}}/>
    </div>
  </>;
}

export function MotionDiagram({step,course,onCompare}) {
  const [frame,setFrame]=useState(0),[running,setRunning]=useState(false);
  const figure=useRef(null);
  useEffect(()=>{
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    let seen=false;
    const stop=()=>{if(preference.matches)setRunning(false);};
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)setRunning(false);
      else if(!seen&&!preference.matches){seen=true;setRunning(true);}
    },{threshold:.55});
    observer.observe(figure.current);preference.addEventListener('change',stop);
    return ()=>{observer.disconnect();preference.removeEventListener('change',stop);};
  },[]);
  const motion=step.motion;
  const [useCad,setUseCad]=useState(Boolean(motion.cadUrl));
  const [showSource,setShowSource]=useState(false);
  const cad=useCad&&Boolean(motion.cadUrl)&&!showSource;
  const schematic=!cad&&Boolean(motion.schematicUrl)&&!showSource;
  const grid=motion.grid||4;
  const last=grid*grid-1;
  const recordedMs=Math.max(250,(motion.end-motion.start)*1000);
  const duration=cad?1600:schematic?Math.min(motion.phases?2000:1450,recordedMs):recordedMs;
  const fromFrame=useRef(0);
  fromFrame.current=frame;
  useEffect(()=>{
    if(!running)return;
    const start=performance.now()-duration*fromFrame.current/last;
    let request;
    function advance(now){
      const next=Math.min(last,Math.floor((now-start)*last/duration));
      setFrame(next);
      if(next===last)setRunning(false);
      else request=requestAnimationFrame(advance);
    }
    request=requestAnimationFrame(advance);
    return ()=>cancelAnimationFrame(request);
  },[running,duration,last]);
  const toggle=()=>{if(frame===last)setFrame(0);setRunning(!running);};
  const phase=schematic&&motion.phases?.filter(([start])=>start<=frame/last).at(-1)?.[1];
  return <figure className="bm-motion" ref={figure}>
    <figcaption><h3>Motion study</h3><p>{step.focus||step.title}</p></figcaption>
    {motion.cadUrl&&<div className="dm-row">
      <Button size="sm" variant={cad?'primary':'secondary'} aria-pressed={cad} onClick={()=>{setUseCad(true);setShowSource(false);setFrame(0);setRunning(false);}}>Part orientation</Button>
      <Button size="sm" variant={!cad&&!showSource?'primary':'secondary'} aria-pressed={!cad&&!showSource} onClick={()=>{setUseCad(false);setShowSource(false);setFrame(0);setRunning(false);}}>Repair movement</Button>
    </div>}
    {cad&&<small>{sourceKind[motion.cad.kind]} · {motion.cad.url?<a href={motion.cad.url} target="_blank" rel="noreferrer">{motion.cad.name}</a>:motion.cad.name}</small>}
    {showSource&&course?<RecordedMovement course={course} motion={motion}/>:<>
    <div role="img" aria-label={cad?'Part orientation · '+motion.cad.name:step.focus||step.title} className="bm-motion-frame" style={{
      aspectRatio:cad?384/224:schematic?(motion.schematicRatio||16/9):motion.ratio,backgroundImage:'url("'+(cad?motion.cadUrl:schematic?motion.schematicUrl:motion.url)+'")',
      backgroundSize:grid*100+'% '+grid*100+'%',
      backgroundPosition:(frame%grid)*100/(grid-1)+'% '+Math.floor(frame/grid)*100/(grid-1)+'%'}}/>
    {phase&&<p className="bm-motion-phase">{phase}</p>}
    <div className="bm-motion-controls"><Button size="sm" variant="ghost" icon={running?Pause:frame===last?RotateCcw:Play} onClick={toggle}>
      {running?'Pause motion':frame===last?'Replay motion':'Play motion'}</Button>
      <input aria-label="Motion diagram frame" aria-valuetext={phase||undefined} type="range" min="0" max={last} value={frame} onChange={e=>{setRunning(false);setFrame(Number(e.target.value));}}/></div></>}
    {(motion.schematicUrl||motion.cadUrl)&&<button type="button" className="bm-diagram-mode" onClick={()=>{
      if(!showSource)onCompare?.();
      setRunning(false);setShowSource(!showSource);setFrame(0);
    }}>{showSource?'View movement diagram':'Compare with recorded movement'}</button>}
    {step.referenceArt&&<details><summary>Cover orientation</summary><img src={step.referenceArt} loading="lazy" alt="Illustration of the glass cover lifted clear of the top frame"/><a href="https://wiki.bambulab.com/x1/manual/unboxing-x1/unboxing_x1c-combo-11-steps.pdf" target="_blank" rel="noreferrer">Bambu Lab top-cover reference</a></details>}
  </figure>;
}

// Use the edited timeline when possible. A trimmed or omitted quote still has its original recording.
function editedTime(data,source){
  for(const [i,ranges] of data.kept.entries()){
    const r=ranges.find(([a,b])=>a<=source&&source<b);
    if(r)return data.offsets[i].clip+r[2]+(source-r[0])/r[3];
  }
  return null;
}

function GlossaryDetail({tip}) {
  const diagram=tip.diagram;
  if(diagram?.url)return <figure className="bm-tip-detail">
    <img loading="lazy" width="768" height="368" src={diagram.url} alt={diagram.alt}/>
  </figure>;
  // Older guides may only have the spoken remark. Keep both sides in the expert's words.
  const [before,after]=tip.quote.split(/\s+(?:so that|because|so you can)\s+/i,2);
  const action=diagram?.action||(after?before:tip.label);
  const effect=diagram?.effect||(after||tip.quote);
  return <figure className="bm-tip-principle" aria-label={tip.label}>
    <span>{action}</span><i aria-hidden="true"/><span>{effect}</span>
  </figure>;
}

export function TipGlossary({course,data,playAt}) {
  const tips=(course.tips||[]).filter(t=>!t.hidden);
  const [excerpt,setExcerpt]=useState(null);
  const original=useRef(null);
  if(!tips.length)return null;
  function hear(t){
    const at=editedTime(data,t.start);
    if(at!=null){setExcerpt(null);playAt(at);return;}
    setExcerpt(t);
    if(original.current){original.current.currentTime=t.start;original.current.play().catch(()=>{});}
  }
  return <details className="bm-glossary"><summary><BookOpen size={18}/> Safety &amp; technique glossary <span>{tips.length}</span></summary>
    <ul>{tips.map(t=><li key={t.id}>
      <header><small>{t.kind}</small><h3>{t.label}</h3></header>
      <GlossaryDetail tip={t}/>
      <div className="bm-tip-speech">{t.diagram?.url?<p>{t.quote}</p>:
        <details><summary>Expert’s words</summary><p>{t.quote}</p></details>}
        <Button variant="ghost" size="sm" icon={Play} onClick={()=>hear(t)}>Hear at {fmt(t.start)}</Button>
      </div>
    </li>)}</ul>
    {excerpt&&<div><p>Original recording</p><video controls playsInline ref={original} src={mediaUrl(course)}
      onLoadedMetadata={e=>{e.target.currentTime=excerpt.start;e.target.play().catch(()=>{});}}
      onTimeUpdate={e=>{if(e.target.currentTime>=excerpt.end)e.target.pause();}}/></div>}
  </details>;
}
