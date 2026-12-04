import {fmt} from './format.js';

export const sampleProject='x1c-wiper-mod-livestream-a21371';
export const chatProject=course=>course.pipelineId||(course.video==='sample'?sampleProject:course.id);

// Learners see edited time. The service indexes original step IDs and recording time.
export function anchorAt(course,data,sourceSteps,time,includeTaskId=false){
  const i=data.offsets.findIndex(o=>time<o.end);
  const index=i<0?course.steps.length-1:i;
  const chapter=course.steps[index], kept=data.kept[index];
  const relative=Math.max(0,time-data.offsets[index].clip);
  const [a,b,offset,speed]=kept.find(([a,b,out,rate])=>relative<out+(b-a)/rate)||kept.at(-1);
  const source=Math.min(b-.0001,a+Math.max(0,relative-offset)*speed);
  const member_ids=sourceSteps.filter(s=>kept.some(([lo,hi])=>lo<s.end&&hi>s.start)).map(s=>s.id);
  return {chapter:chapter.title,...(includeTaskId?{task_id:chapter.id}:{}),source_time:Math.max(0,source),recording_time:(course.excerptStart||0)+Math.max(0,source),member_ids,
    step_id:sourceSteps.find(s=>s.start<=source&&s.end>source)?.id||null};
}

export function jumpForStep(id,data,sourceSteps,sourceTime=null,chapterIndex=null){
  const st=sourceSteps.find(s=>s.id===id);
  if(!st)return null;
  for(const [i,clips] of data.kept.entries()){
    if(chapterIndex!=null&&i!==chapterIndex)continue;
    for(const [a,b,out,speed] of clips){
      const start=Math.max(st.start,sourceTime??st.start);
      if(a<st.end&&b>start)return data.offsets[i].clip+out+(Math.max(a,start)-a)/speed;
    }
  }
  return null;
}

export function readMentions(text,course,data,sourceSteps,includeTaskId=false){
  const mentions=[];
  const pattern=/@(?:chapter\s+(\d+)\b|(\d+):([0-5]\d)\b)/gi;
  const question=text.replace(pattern,(token,chapter,min,sec)=>{
    const time=chapter?data.offsets[Number(chapter)-1]?.clip:Number(min)*60+Number(sec);
    if(time==null||time>data.tutorial_duration)throw Error(token+' is outside this guide.');
    mentions.push(anchorAt(course,data,sourceSteps,time,includeTaskId));
    return '';
  }).trim();
  if(mentions.length>12)throw Error('Use up to 12 references per question.');
  if(/@(?:chapter\b|\d+:|\s|$)/i.test(question))throw Error('Use @Chapter 2 or a time such as @1:30.');
  return {mentions,question:question||'What is happening at the referenced moment?'};
}

export function mentionChoices(token,course,data,time){
  if(token==null)return [];
  const match=token.toLowerCase();
  const chapters=course.steps.map((s,i)=>({token:'@Chapter '+(i+1),label:'Chapter '+(i+1)+' · '+s.title}));
  const exact=/^(\d+):([0-5]\d)$/.exec(token);
  const choices=chapters.filter(c=>c.label.toLowerCase().includes(match));
  if(!token||exact){
    const stamp=exact?Number(exact[1])*60+Number(exact[2]):Math.floor(time);
    if(stamp<=data.tutorial_duration)choices.unshift({token:'@'+fmt(stamp),label:(exact?'Timestamp · ':'Current time · ')+fmt(stamp)});
  }
  return choices;
}
