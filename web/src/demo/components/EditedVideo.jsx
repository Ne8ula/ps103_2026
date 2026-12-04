import {useEffect,useRef,useState} from 'react';
import {Captions,Maximize2,MessageSquare,Play,Pause,X} from 'lucide-react';
import {ActionCaptions} from '../../../../src/studio/ActionCaptions.jsx';
import {Button} from '../../ui';
import {fmt} from '../lib/format.js';
import {mediaUrl,captionsUrl,thumb} from '../../../../src/studio/media.js';

export function EditedVideo({course,data,command,onClock,active,onChat,practice=false,waiting=false,onBoundary,onSeek}) {
  const hold=useRef(practice);hold.current=practice;
  const video=useRef(null), pos=useRef({i:0,j:0}), pending=useRef(null);
  const anchor=useRef(null), fullPlay=useRef(null);
  const [pastVideo,setPastVideo]=useState(false),[dismissed,setDismissed]=useState(false);
  const floating=active&&pastVideo&&!dismissed&&!practice;
  const [captions,setCaptions]=useState(true);
  const [playing,setPlaying]=useState(false),[time,setTime]=useState(0),[error,setError]=useState('');
  const clock=useRef(onClock);clock.current=onClock;
  function report(t,i){setTime(t);clock.current(t,i,video.current?.currentTime);}
  function finishClip(i,j){
    const next=data.kept[i][j+1];
    if(!next && hold.current){
      seek(data.offsets[i].end-.001,false);
      onBoundary(course.steps[i].id);
      return;
    }
    seek(next?data.offsets[i].clip+next[2]:data.offsets[i].end,true);
  }
  function seek(t,play){
    const v=video.current;
    const i=data.offsets.findIndex(o=>t<o.end);
    if(!v||!v.readyState){
      pending.current={t,play};
      report(t,i<0?data.kept.length-1:i);
      return;
    }
    if(i<0){
      const last=data.kept.length-1, clips=data.kept[last];
      const [start,end]=clips.at(-1);
      v.pause();
      pos.current={i:last,j:clips.length-1};
      v.currentTime=Math.max(start,end-.001);
      report(data.tutorial_duration,last);
      return;
    }
    const rel=t-data.offsets[i].clip, clips=data.kept[i];
    const j=clips.findIndex(([a,b,out,speed])=>rel<out+(b-a)/speed-1e-8);
    const clipIndex=j<0?clips.length-1:j;
    const [a,,out,speed]=clips[clipIndex];
    pos.current={i,j:clipIndex};
    v.currentTime=a+Math.max(0,rel-out)*speed;v.playbackRate=speed;v.muted=speed>1;report(t,i);
    if(play)v.play().catch(e=>{if(e.name!=='AbortError')setError('Could not play this recording.');});
    else v.pause();
  }
  useEffect(()=>{if(command){if(command.play)setDismissed(false);seek(command.time,command.play);}},[command]);
  useEffect(()=>{
    if(!active)return;
    const observer=new IntersectionObserver(([entry])=>{
      const past=!entry.isIntersecting && entry.boundingClientRect.bottom<=(entry.rootBounds?.top??56)+1;
      setPastVideo(past);
      if(!past)setDismissed(false);
    },{rootMargin:'-56px 0px 0px 0px'});
    observer.observe(anchor.current);
    return ()=>observer.disconnect();
  },[active]);
  useEffect(()=>{if(!active)video.current?.pause();},[active]);
  useEffect(()=>{
    if(!playing)return;
    let frame;
    function update(){
      const v=video.current,{i,j}=pos.current,[a,b,out,speed]=data.kept[i][j];
      if(!v.seeking){
        if(v.currentTime>=b-.018) {
          finishClip(i,j);
        }else report(data.offsets[i].clip+out+Math.max(0,v.currentTime-a)/speed,i);
      }
      frame=requestAnimationFrame(update);
    }
    frame=requestAnimationFrame(update);
    return ()=>cancelAnimationFrame(frame);
  },[playing,data]);
  const step=course.steps[pos.current.i];
  function togglePlayback(){
    if(waiting)onSeek(data.offsets[pos.current.i].card,true);
    else if(playing)video.current.pause();
    else seek(time>=data.tutorial_duration?0:time,true);
  }
  function restore(){
    anchor.current.scrollIntoView({block:'start',behavior:'instant'});
    fullPlay.current?.querySelector('button')?.focus({preventScroll:true});
  }
  return <div className="dm-stack"><div className="dm-video-anchor" ref={anchor}>
    <div className={'dm-guide-view'+(floating?' is-floating':'')}>
    <div className="bm-video dm-edited-video guide-cue-frame"><video ref={video} playsInline preload="metadata" src={mediaUrl(course)} poster={thumb(course,course.steps[0])}
    onLoadedMetadata={()=>{const next=pending.current||{t:0};pending.current=null;seek(next.t,next.play);}}
    onPlay={()=>{setPlaying(true);setError('');}} onPause={()=>setPlaying(false)}
    onEnded={()=>{const {i,j}=pos.current;finishClip(i,j);}}
    onError={()=>setError('Footage unavailable. For an uploaded project, check the local Python service.')}>
    {captionsUrl(course)&&<track kind="captions" srcLang="en" label="Original speech" src={captionsUrl(course)}/>}
    </video><ActionCaptions video={video} step={step} enabled={captions} taskNumber={pos.current.i+1} taskCount={course.steps.length}/></div>
    {floating&&<div className="dm-mini-controls" role="group" aria-label="Floating video controls">
      <button type="button" aria-label={playing?'Pause floating video':'Play floating video'} title={playing?'Pause':'Play'} onClick={togglePlayback}>{playing?<Pause/>:<Play/>}</button>
      <button type="button" aria-label="Floating video captions" title="Captions" aria-pressed={captions} onClick={()=>setCaptions(!captions)}><Captions/></button>
      <button type="button" aria-label="Return to full-size video" title="Full-size video" onClick={restore}><Maximize2/></button>
      <button type="button" aria-label="Open floating video chat" title="Ask about this task" onClick={onChat}><MessageSquare/></button>
      <button type="button" aria-label="Dismiss floating video" title="Dismiss" onClick={()=>{video.current.pause();setDismissed(true);}}><X/></button>
    </div>}</div></div>
    <div className="dm-row dm-guide-transport" ref={fullPlay}><Button size="sm" icon={playing?Pause:Play} onClick={togglePlayback}>{waiting?'Replay step':playing?'Pause':'Play guide'}</Button>
    <Button size="sm" variant={captions?'secondary':'ghost'} icon={Captions} aria-label="Action captions" aria-pressed={captions} title="Action captions" onClick={()=>setCaptions(!captions)}>CC</Button>
    <input className="dm-edited-seek" type="range" aria-label="Guide playback position" min="0" max={data.tutorial_duration} step=".05" value={time} onChange={e=>(onSeek||seek)(Number(e.target.value),playing)}/>
    <span className="mono dm-small">{fmt(time)} / {fmt(data.tutorial_duration)}</span></div>
    {error&&<p role="alert">{error}</p>}</div>;
}
