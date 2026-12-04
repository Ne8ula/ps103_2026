import test from 'node:test';
import assert from 'node:assert/strict';
import {anchorAt,jumpForStep,readMentions} from '../web/src/demo/lib/chat.js';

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
