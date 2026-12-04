import { useCallback, useMemo, useState } from 'react';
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
import {PracticeCamera} from '../../vision';
import {chatProject} from '../lib/chat.js';
import {RepairSources} from '../components/RepairSources.jsx';
import {benchData,recordedCourse,sampleOutline} from '../lib/course.js';
import {MotionDiagram,TipGlossary} from '../components/LearnerAids.jsx';

/** Bench: the trainee watches the course, jumps between steps, and adds feedback and work photos per step. */
export function BenchView({ D: original, active, course:provided, preview=false, courseId }) {
  const course=useMemo(()=>provided?(provided.video==='sample'?sampleOutline(provided):provided):recordedCourse(original,{id:'sample-x1c',name:'X1C nozzle wiper install',sample:true}),[original,provided]);
  const [sourceTime,setSourceTime]=useState(null);
  const D=useMemo(()=>benchData(course),[course]);
  const [command,setCommand]=useState(null);
  const [chatOpen,setChatOpen]=useState(false);
  const [practice,setPractice]=useState({on:false,holdAtStepEnd:false});
  const [chatPosition,setChatPosition]=useState({index:0,time:0});
  const steps = D.after.steps.steps;

  const [idx, setIdx] = useState(0);
  const [now, setNow] = useState(0);
  const activity = useBenchActivity(courseId||course?.id);

  const playAt = useCallback(t=>{
    setCommand({time:t,play:true});
  },[]);
  const select = useCallback((i, seek = true) => {
    const n = Math.max(0, Math.min(steps.length - 1, i));
    setIdx(n);
    setNow(D.offsets[n].card);
    if(seek)setCommand({time:D.offsets[n].card,play:false});
  }, [D,steps.length]);

  const step = steps[idx];
  function openTaskChat(){
    setChatPosition({index:idx,time:now});
    setCommand({time:now,play:false});
    setChatOpen(true);
  }
  const input = useStepInput(step, idx + 1, activity);
  const marked = steps.map((s) => { const a = activity.forStep(s.id); return a.photos.length + a.feedback.length > 0; });
  return (
    <div className={preview ? 'dm-learn dm-learner-grid' : 'dm-learn'}>
      <div className="dm-learn__main">
        <div className={'dm-practice'+(practice.on?' is-live':'')}>
        <div className="dm-learn__player" role="region" aria-label="Guide video">
          <EditedVideo holdAtEnd={practice.holdAtStepEnd} course={course} data={D} active={active} command={command} onChat={openTaskChat} onClock={(t,i,source)=>{setNow(t);setIdx(i);setSourceTime(source);}}/>
          <StepStrip weights={D.offsets.map((o) => (o ? o.end - o.card : 1))} titles={steps.map((s) => s.title)} current={idx} onSelect={select} marked={marked} />
        </div>
        {!preview&&<PracticeCamera projectId={chatProject(course)} step={step} number={idx+1} total={steps.length} active={active} paused={chatOpen} onStateChange={setPractice}/>}
        </div>
        {sourceTime!=null&&(course.tips||[]).filter(t=>t.start<=sourceTime&&t.end>sourceTime&&!t.hidden).map(t=><div className="bm-spoken" key={t.id}><strong>{t.kind} tip</strong> {t.label}<p>{t.quote}</p></div>)}
        <StepDetail key={step.id} D={D} index={idx} step={step} now={now} playAt={playAt}>{step.motion&&!step.hideDiagram&&<MotionDiagram step={step} course={course} onCompare={()=>setCommand({time:now,play:false})}/>}</StepDetail>
        <TipGlossary course={course} data={D} playAt={playAt}/>
        <RepairSources research={course.research} ids={step.sourceIds||[]}/>
        {!preview&&<WorkPanel ui={input} />}
      </div>
      <aside className="dm-learn__side" aria-label="All steps">
        <div className="dm-side__head">
          <h2 className="dm-side__title">Main tasks</h2>
          <span className="dm-small muted mono">{steps.length} · {fmt(D.tutorial_duration)}</span>
        </div>
        <StepRail current={idx} onSelect={select}
          items={steps.map((s, i) => {
            const a = activity.forStep(s.id);
            return { id: s.id, title: s.title, time: D.offsets[i]?.card, photos: a.photos.length, notes: a.feedback.length };
          })} />
        <div className="dm-side__chat">
          <Button icon={MessageSquare} onClick={openTaskChat}>Ask about this task</Button>
        </div>
      </aside>
      <StepPager current={idx} total={steps.length} onSelect={select} />
      <CourseChat key={JSON.stringify([course.id,course.steps[chatPosition.index]?.id])} includePractice={!preview} open={chatOpen} onClose={()=>setChatOpen(false)} course={course} data={D} taskIndex={chatPosition.index} time={chatPosition.time} onJump={playAt}/>
    </div>
  );
}
