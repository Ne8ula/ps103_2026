import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button } from '../../ui';

import { StepRail } from '../components/StepRail.jsx';
import { StepStrip } from '../components/StepStrip.jsx';
import { StepDetail } from '../components/StepDetail.jsx';
import { StepPager } from '../components/StepPager.jsx';
import { WorkPanel } from '../components/bench/StepInput.jsx';
import { useStepInput } from '../lib/useStepInput.js';

import { useBenchActivity } from '../lib/useBenchActivity.js';

import { fmt } from '../lib/format.js';

import {EditedVideo} from '../components/EditedVideo.jsx';
import {CourseChat} from '../components/CourseChat.jsx';
import {LearnerNote} from '../components/Handoff.jsx';
import {PracticeCamera} from '../../vision';
import {chatProject} from '../lib/chat.js';
import {mediaUrl} from '../../../../src/studio/media.js';
import {RepairSources} from '../components/RepairSources.jsx';
import {benchData,recordedCourse,sampleOutline} from '../lib/course.js';
import {MotionDiagram,TipGlossary} from '../components/LearnerAids.jsx';

/** Bench: the trainee watches the course, jumps between steps, and adds feedback and work photos per step. */
export function BenchView({ D: original, active, course:provided, preview=false, courseId, publication }) {
  const course=useMemo(()=>provided?(provided.video==='sample'?sampleOutline(provided):provided):recordedCourse(original,{id:'sample-x1c',name:'X1C nozzle wiper install',sample:true}),[original,provided]);
  const [sourceTime,setSourceTime]=useState(null);
  const D=useMemo(()=>benchData(course),[course]);
  const [command,setCommand]=useState(null);
  const [chatOpen,setChatOpen]=useState(false);
  const [practice,setPractice]=useState(false);
  const [waiting,setWaiting]=useState(null);
  const [override,setOverride]=useState(null);
  const [outcomes,setOutcomes]=useState({});
  const [receipt,setReceipt]=useState(null);
  const [finished,setFinished]=useState(false);
  const confirmDialog=useRef(null);
  const [chatPosition,setChatPosition]=useState({index:0,time:0});
  const steps = D.after.steps.steps;

  const [idx, setIdx] = useState(0);
  const [now, setNow] = useState(0);
  const activity = useBenchActivity(courseId||course?.id);

  const step = steps[idx];
  const indexAt=useCallback(time=>{
    const found=D.offsets.findIndex(o=>time<o.end);
    return found===-1?steps.length-1:found;
  },[D,steps.length]);
  const move = useCallback((time,play) => {
    setWaiting(null);
    setOverride(null);
    setIdx(indexAt(time));
    setNow(time);
    setCommand({time,play});
  }, [indexAt]);
  function navigate(time,play) {
    const target=indexAt(time);
    if(practice && target>idx) {
      setCommand({time:now,play:false});
      setOverride({time,play,target});
    } else {
      if(!preview&&target===idx+1&&!outcomes[step.id])record('manual','Advanced without a camera check.');
      move(time,play);
    }
  }
  const playAt=t=>navigate(t,true);
  const select=i=>navigate(D.offsets[i].card,false);
  const record=useCallback((kind,message,elapsed)=>{
    const item={kind,message,elapsed,title:'Step '+(idx+1)+(kind==='matched'?' approved':' advanced manually')};
    setOutcomes(previous=>({...previous,[steps[idx].id]:item}));setReceipt(item);
  },[idx,steps]);
  const onMatch=useCallback((id,observation,elapsed)=>{
    if(!active||!practice||override||chatOpen||waiting!==id||steps[idx].id!==id)return;
    record('matched',observation,elapsed);
    if(D.offsets[idx+1])move(D.offsets[idx+1].card,true);
    else setWaiting(null);
  },[active,practice,override,chatOpen,waiting,steps,idx,D,move,record]);
  function finish(){
    if(!outcomes[step.id]||(practice&&waiting===step.id)){setCommand({time:now,play:false});setOverride({finish:true});}
    else setFinished(true);
  }
  function confirmMove(){
    record('manual','Camera check skipped.');
    if(override.finish){setOverride(null);setFinished(true);}
    else move(override.time,override.play);
  }
  const cameraState=useCallback(on=>{
    setPractice(on);
    if(!on){setWaiting(null);setOverride(null);}
  },[]);
  useEffect(()=>{
    const dialog=confirmDialog.current;
    if(!dialog)return;
    if(override && !dialog.open) dialog.showModal();
    else if(!override && dialog.open) dialog.close();
  },[override]);
  function openTaskChat(){
    setChatPosition({index:idx,time:now});
    setCommand({time:now,play:false});
    setChatOpen(true);
  }
  const input = useStepInput(step, idx + 1, activity);
  const marked = steps.map((s) => { const a = activity.forStep(s.id); return a.photos.length + a.feedback.length > 0; });
  if(finished)return <section className="handoff-summary"><h2>Session finished</h2><p>{Object.values(outcomes).filter(o=>o.kind==='matched').length} camera-approved · {Object.values(outcomes).filter(o=>o.kind==='manual').length} manual · {steps.length-Object.keys(outcomes).length} unchecked</p>
    <ol>{steps.map(s=><li key={s.id}><b>{s.title}</b><small>{outcomes[s.id]?.kind==='matched'?'Approved · '+outcomes[s.id].message:outcomes[s.id]?'Advanced manually':'Unchecked'}</small></li>)}</ol>
    <Button onClick={()=>{setFinished(false);setIdx(0);setNow(0);setSourceTime(null);setPractice(false);setReceipt(null);setOutcomes({});setWaiting(null);setCommand({time:0,play:false});}}>Start again</Button></section>;
  return (
    <div className={preview ? 'dm-learn dm-learner-grid' : 'dm-learn'}>
      <div className="dm-learn__main">
        <div className={'dm-practice'+(practice?' is-live':'')}>
        <div className="dm-learn__player" role="region" aria-label="Guide video">
          <EditedVideo practice={practice} waiting={waiting===step.id} onBoundary={setWaiting} onSeek={navigate}
            course={course} data={D} active={active} command={command} onChat={openTaskChat} onClock={(t,i,source)=>{setNow(t);setIdx(i);setSourceTime(source);}}/>
          <StepStrip weights={D.offsets.map((o) => (o ? o.end - o.card : 1))} titles={steps.map((s) => s.title)} current={idx} onSelect={select} marked={marked} />
        </div>
        {!preview&&<PracticeCamera projectId={chatProject(course)} step={step} clips={D.kept[idx]} source={mediaUrl(course)}
          active={active} paused={chatOpen||Boolean(override)} waiting={waiting===step.id} receipt={receipt} canOverride={idx+1<steps.length||!outcomes[step.id]||waiting===step.id}
          onStateChange={cameraState} onMatch={onMatch} onOverride={()=>idx+1<steps.length?navigate(D.offsets[idx+1].card,true):finish()}/>}
        </div>
        {sourceTime!=null&&(course.tips||[]).filter(t=>t.start<=sourceTime&&t.end>sourceTime&&!t.hidden).map(t=><div className="bm-spoken" key={t.id}><strong>{t.kind} tip</strong> {t.label}<p>{t.quote}</p></div>)}
        <StepDetail key={step.id} D={D} index={idx} step={step} now={now} playAt={playAt}>{step.motion&&!step.hideDiagram&&<MotionDiagram step={step} course={course} onCompare={()=>setCommand({time:now,play:false})}/>}</StepDetail>
        <TipGlossary course={course} data={D} playAt={playAt}/>
        <RepairSources research={course.research} ids={step.sourceIds||[]}/>
        {publication?<LearnerNote key={'note-'+step.id} token={publication} step={step.id}/>:!preview&&<WorkPanel ui={input} />}
      </div>
      <aside className="dm-learn__side" aria-label="All steps">
        <div className="dm-side__head">
          <h2 className="dm-side__title">Main tasks</h2>
          <span className="dm-small muted mono">{steps.length} · {fmt(D.tutorial_duration)}</span>
        </div>
        <StepRail showProgress={!practice&&!publication} current={idx} onSelect={select}
          items={steps.map((s, i) => {
            const a = activity.forStep(s.id);
            return { id: s.id, title: s.title, receipt:outcomes[s.id]&&(outcomes[s.id].kind==='matched'?'Approved · '+outcomes[s.id].message:'Advanced manually'), time: D.offsets[i]?.card, photos: a.photos.length, notes: a.feedback.length };
          })} />
        <div className="dm-side__chat">
          <Button icon={MessageSquare} onClick={openTaskChat}>Ask about this task</Button>
        </div>
      </aside>
      <StepPager current={idx} total={steps.length} onFinish={preview?undefined:finish} onSelect={select} />
      <dialog ref={confirmDialog} className="vx-confirm" aria-label="Confirm step override"
        onCancel={e=>{e.preventDefault();setOverride(null);}}>
        {override && <><h3>Skip the camera check?</h3><p>{override.finish?'Finish this session without camera approval for the final step.':'Step '+(override.target+1)+' · '+steps[override.target].title}</p>
          <div className="vx__row"><Button autoFocus variant="secondary" onClick={()=>setOverride(null)}>Stay on this step</Button>
            <Button onClick={confirmMove}>{override.finish?'Finish session':override.target===idx+1?'Move to next step':'Move to step '+(override.target+1)}</Button></div></>}
      </dialog>
      <CourseChat key={JSON.stringify([course.id,course.steps[chatPosition.index]?.id])} includePractice={!preview} open={chatOpen} onClose={()=>setChatOpen(false)} course={course} data={D} taskIndex={chatPosition.index} time={chatPosition.time} onJump={playAt}/>
    </div>
  );
}
