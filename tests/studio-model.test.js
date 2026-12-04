import test from 'node:test';
import assert from 'node:assert/strict';
import {newStep,playbackRanges,splitStep,canPreview,reorder} from '../src/studio/model.js';
import {publish,saveDraft,publicationKey,read} from '../src/studio/library.js';

const step={...newStep(1,20,'a'),start:1,end:10,instruction:'Inspect the footage.',
  units:[{start:2,end:4,action:'cut'},{start:5,end:8,action:'speed',speed:3}]};
test('playback preserves coverage around cuts and retimes trimmed speed units',()=>{
  assert.deepEqual(playbackRanges({...step,start:3,end:7}),[{start:4,end:5,speed:1},{start:5,end:7,speed:3}]);
  const [a,b]=splitStep(step,6,'b');
  assert.deepEqual(reorder([a,b],1,0).map(s=>s.id),['b','a']);
  assert.equal(a.end,b.start);
  assert.equal(splitStep(step,10,'unused').length,1);
});
test('empty, fully cut, inverted, and incomplete steps cannot be previewed',()=>{
  const valid=s=>canPreview({duration:20,steps:s});
  assert.ok(valid([step]));
  for(const s of [[],[{...step,instruction:' '}],[{...step,start:3,end:2}],[{...step,start:2,end:4}]])assert.equal(valid(s),false);
});
test('publishing requires the matching review and preserves the previously published copy through edits',()=>{
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const project={id:'p',title:'Original',steps:[step],revision:0};
  assert.throws(()=>publish(project,null));
  publish(project,0);
  const edited=saveDraft({...project,title:'Edited'},0);
  assert.equal(read(publicationKey('p')).title,'Original');
  assert.throws(()=>publish(edited,0));
  assert.throws(()=>publish(project,0));
  assert.throws(()=>saveDraft(project,0));
  publish(edited,1);
  assert.equal(read(publicationKey('p')).title,'Edited');
});
