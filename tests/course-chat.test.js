import test from 'node:test';
import assert from 'node:assert/strict';
import {anchorAt,jumpForStep,readMentions} from '../web/src/demo/lib/chat.js';
import {addMissingStudies,applyLearnerPlan} from '../src/studio/learnerPlan.js';
import {playbackRanges} from '../src/studio/model.js';

test('upgrading reviewed chapters preserves edits, hidden diagrams and cuts',()=>{
  const motion={start:3,end:6,file:'study.jpg'};
  const generated={steps:[{sourceId:'s01',motion,focus:'Watch the tip.'}]};
  const edited={sourceId:'s01',start:0,end:8,title:'Reviewed label'};
  const original={steps:[edited,{...edited,hideDiagram:true},{...edited,start:4},
    {...edited,units:[{action:'cut',start:4,end:5}]}]};
  const upgraded=addMissingStudies(original,generated);
  assert.deepEqual(upgraded.steps[0],{...edited,motion,focus:'Watch the tip.'});
  assert.deepEqual(upgraded.steps.slice(1),original.steps.slice(1));
  assert.equal(addMissingStudies(upgraded,generated),upgraded);
});

test('reopening the nozzle guide replaces generated traces and restores its timed action panel',()=>{
  const oldMotion={file:'task-3-0123456789abcdef.jpg',start:33,end:36.7};
  const motion={file:'diagram-3-new.jpg',schematic:'diagram-3-new.jpg',start:33,end:36.7};
  const captions=[{start:30,end:34,caption:'Grip the cover'},{start:34,end:37,caption:'Lift the cover'}];
  const original={sourceId:'s03',title:'Remove cover',focus:'Watch the cover.',start:30,end:37,captions,motion};
  const generated={id:'nozzle-cleaning',steps:[original]};
  const step={...original,title:'Expert title',motion:oldMotion,captions:[]};
  const upgraded=addMissingStudies({steps:[step]},generated);
  assert.deepEqual(upgraded.steps,[{...step,motion,captions}]);
  assert.equal(addMissingStudies(upgraded,generated),upgraded);
  const editedCaptions=[{start:30,end:37,caption:'Expert caption'}];
  assert.equal(addMissingStudies({steps:[{...step,captions:editedCaptions}]},generated).steps[0].captions,editedCaptions);
});

// Two reordered chapters. The first contains a cut and a double-speed segment.
const course={steps:[{title:'Fit the plate'},{title:'Prepare the workspace'}]};
const timeline={offsets:[{clip:0,end:5},{clip:5,end:10}],tutorial_duration:10,
  kept:[[[20,22,0,1],[26,32,2,2]],[[5,10,0,1]]]};
const steps=[{id:'s01',start:5,end:10},{id:'s02',start:20,end:23},
  {id:'s03',start:23,end:25},{id:'s04',start:25,end:32}];

test('chat maps guide time and chapter references through cuts, speed changes and reordering',()=>{
  const result=readMentions('Compare @0:04 with @Chapter 2',course,timeline,steps);
  assert.deepEqual(result.mentions.map(a=>[a.step_id,a.source_time]),[['s04',30],['s01',5]]);
  assert.equal(anchorAt(course,timeline,steps,5).step_id,'s01');
  assert.throws(()=>readMentions('Why @0:11?',course,timeline,steps),/outside/);
  assert.throws(()=>readMentions('Why @Chapter 3?',course,timeline,steps),/outside/);
});

test('chat citations seek to the retained action and omit a wholly removed step',()=>{
  assert.equal(jumpForStep('s04',timeline,steps,30),4);
  assert.equal(jumpForStep('s04',timeline,steps),2);
  assert.equal(jumpForStep('s03',timeline,steps),null);
});

test('a predicted chapter may split a fine action without duplicating playback',()=>{
  const fine={sourceId:'s1',id:'s1',start:10,end:30,title:'Align',instruction:'Align the part.',
    captions:[{start:10,end:30,caption:'Align'}],units:[{id:'edit',start:10,end:30,speed:2,action:'speed'}]};
  const result=applyLearnerPlan({steps:[fine]},{tasks:[
    {title:'Position',start:10,end:21,members:['s1']},{title:'Check',start:21,end:30,members:['s1']}]});
  assert.deepEqual(result.steps.map(s=>playbackRanges(s)),[[{start:10,end:21,speed:2}],[{start:21,end:30,speed:2}]]);
  assert.notEqual(result.steps[0].id,result.steps[1].id);
  assert.equal(result.fineActions[0].end,30);
  const anchor=anchorAt({...course,excerptStart:2940},timeline,steps,4);
  assert.equal(anchor.recording_time,2970);
  assert.deepEqual(anchor.member_ids,['s02','s04']);
});
