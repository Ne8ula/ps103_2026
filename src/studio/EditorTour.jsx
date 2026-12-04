import React, {useLayoutEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, Check, Crosshair} from 'lucide-react';
import './tour.css';

const seenKey = 'benchmate.studio.editor-tour.v1';
let seenThisSession = false;
export function needsEditorTour() {
  try {return !seenThisSession && !localStorage.getItem(seenKey);}
  catch {return !seenThisSession;}
}
export function dismissEditorTour() {
  seenThisSession = true;
  try {localStorage.setItem(seenKey, 'seen');} catch { /* Keep dismissal for this session. */ }
}

export const tourStops = [
  {target:'projects', title:'Start with a recording', text:'Open Projects to choose a recording or upload your own. Once the footage is processed, choose Open in editor to review the generated steps.'},
  {target:'timeline', title:'Find the action', text:'Drag along the filmstrip to scrub the original footage. The white line is the playhead. The outlined range shows the selected step.'},
  {target:'markers', title:'Set the boundaries', text:'Move the playhead to the beginning or end of an action, then choose Mark in or Mark out. Split divides a step at the playhead. Add step starts a new one there.'},
  {target:'selected', panel:'sequence', needsStep:true, title:'Select a step', text:'Choose a row to jump to its footage. The highlighted row is the step you’re editing. Its timestamps refer to the original recording.'},
  {target:'order', panel:'sequence', needsStep:true, title:'Arrange the sequence', text:'Use the arrows to move the selected step earlier or later in the learner guide. Delete removes it from the sequence. Undo brings it back.'},
  {target:'title', panel:'details', needsStep:true, title:'Name the action', text:'Give the step a short title learners can scan, such as “Remove the top cover.” This title also appears in the sequence.'},
  {target:'instruction', panel:'details', needsStep:true, title:'Write the instruction', text:'Describe what the learner should do while this clip plays. Changes save to your draft as you type.'},
  {target:'decisions', panel:'details', needsStep:true, title:'Clean up the clip', text:'Open Clip decisions to keep, cut, or speed up parts of this step. Use Transcript to check what was said and Expert review to answer open questions.'},
  {target:'preview', title:'Watch as a learner', text:'Open Private preview to play the edited guide in sequence. Choose Back to edit if a cut or instruction needs work.'},
  {target:'publish', title:'Publish the reviewed draft', text:'Previewing the current draft unlocks Publish. Publishing adds it to learner Home in this browser. If you make another edit, preview that revision first.'},
];

function clamp(value, low, high) {return Math.max(low, Math.min(value, high));}

// Keep the coachmark on screen and clear of the control it describes.
function positionCard(target, card, width, height) {
  const margin=12, gap=16;
  const x=clamp(target.left, margin, width-card.width-margin);
  const y=clamp(target.top, margin, height-card.height-margin);
  if (target.bottom+gap+card.height<=height-margin) return {left:x,top:target.bottom+gap};
  if (target.top-gap-card.height>=margin) return {left:x,top:target.top-gap-card.height};
  if (target.right+gap+card.width<=width-margin) return {left:target.right+gap,top:y};
  if (target.left-gap-card.width>=margin) return {left:target.left-gap-card.width,top:y};
  return {left:x,top:target.top>height-target.bottom?margin:Math.max(margin,height-card.height-margin)};
}

export function EditorTour({stop,index,count,onBack,onNext,onDismiss}) {
  const dialog=useRef(null), card=useRef(null), heading=useRef(null);
  const [layout,setLayout]=useState(null);
  useLayoutEffect(()=>{
    const node=dialog.current;
    const originalScroll=window.scrollY;
    const list=node.parentElement.querySelector('.st-step-list');
    const listScroll=list?.scrollTop;
    node.showModal();
    return ()=>{
      node.close();
      if(list)list.scrollTop=listScroll;
      window.scrollTo({top:originalScroll,behavior:'instant'});
    };
  },[]);

  useLayoutEffect(()=>{
    const node=dialog.current;
    const target=node.parentElement.querySelector('[data-tour="'+stop.target+'"]');
    if(!target)return;
    const place=()=>{
      const rect=target.getBoundingClientRect();
      const width=node.clientWidth, height=node.clientHeight;
      const left=Math.max(2,rect.left-4), top=Math.max(2,rect.top-4);
      const ring={left,top,width:Math.max(0,Math.min(width-2,rect.right+4)-left),height:Math.max(0,Math.min(height-2,rect.bottom+4)-top)};
      setLayout({ring,card:positionCard(rect,card.current.getBoundingClientRect(),width,height)});
    };
    function reveal(){
      target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      place();
    }
    reveal();
    heading.current.focus({preventScroll:true});
    const observer=new ResizeObserver(place);
    observer.observe(target);
    observer.observe(card.current);
    window.addEventListener('resize',reveal);
    window.addEventListener('scroll',place,true);
    return ()=>{
      observer.disconnect();
      window.removeEventListener('resize',reveal);
      window.removeEventListener('scroll',place,true);
    };
  },[stop]);

  return <dialog ref={dialog} className="st-tour" aria-label="Editor tour" aria-describedby="st-tour-copy"
    onCancel={event=>{event.preventDefault();onDismiss();}}>
    <div className="st-tour-ring" style={layout?.ring} aria-hidden="true"/>
    <section className="st-tour-card" ref={card} style={layout?.card}>
      <div className="st-tour-meta"><span><Crosshair size={15}/>Editor tour</span><span>{index+1} / {count}</span></div>
      <div className="st-tour-progress" aria-hidden="true"><i style={{width:((index+1)/count*100)+'%'}}/></div>
      <h2 ref={heading} tabIndex={-1} aria-describedby="st-tour-copy">{stop.title}</h2>
      <p id="st-tour-copy">{stop.text}</p>
      <div className="st-tour-actions">
        <button className="st-btn quiet" onClick={onDismiss}>Skip tour</button>
        {index>0&&<button className="st-icon" aria-label="Previous tour step" title="Previous step" onClick={onBack}><ArrowLeft size={16}/></button>}
        <button className="st-btn filled" onClick={onNext}>{index===count-1?<>Finish<Check size={16}/></>:<>Next<ArrowRight size={16}/></>}</button>
      </div>
    </section>
  </dialog>;
}
