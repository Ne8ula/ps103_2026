import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const base='tmp/maker-day-4';
const browser=await chromium.launch({channel:'msedge'});
try{
 const p=await browser.newPage({viewport:{width:1636,height:982},deviceScaleFactor:1});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(pathToFileURL('BenchMate_Maker_Day_4.html').href);
 await p.evaluate(()=>document.fonts.ready);
 const all=[];
 for(let i=0;i<12;i++){
  const slide=p.locator('.slide:visible');
  await slide.screenshot({path:base+'/screen'+i+'.png'});
  const rows=await slide.evaluate(sl=>{
   const frame=sl.getBoundingClientRect();
   const box=r=>({left:r.x-frame.x,top:r.y-frame.y,width:r.width,height:r.height});
   const props=(el)=>getComputedStyle(el);
   const outline=[];
   const inside=el=>!el.closest('svg, .cover-art, .cover-wordmark');
   const walker=document.createTreeWalker(sl,NodeFilter.SHOW_TEXT);
   while(walker.nextNode()){
    const node=walker.currentNode,el=node.parentElement;
    if(!inside(el)||!node.textContent.trim())continue;
    const style=props(el),range=new Range(),words=[...node.textContent.matchAll(/\S+/g)];
    let line;
    for(const word of words){
     range.setStart(node,word.index);range.setEnd(node,word.index+word[0].length);
     const r=range.getBoundingClientRect();if(!r.width)continue;
     if(!line || Math.abs(r.y-frame.y-line.top)>1){
      line={kind:'text',...box(r),end:r.right-frame.x,text:word[0],family:style.fontFamily.split(',')[0].replace(/["']/g,''),fontSize:parseFloat(style.fontSize),weight:parseInt(style.fontWeight)||400,color:style.color,spacing:parseFloat(style.letterSpacing)||0,role:el.matches('h1')?'Title':el.matches('.md3-intro p')?'Subtitle':el.matches('h2')?'Panel heading':el.tagName.toLowerCase()};
      outline.push(line);
     }else {line.text+=' '+word[0];line.width=r.right-frame.x-line.left;}
    }
   }
   for(const el of sl.querySelectorAll('.mark,.bar,.demo-still,.timed img')){
    const s=props(el);outline.push({kind:el.tagName==='IMG'?'img':'rect',...box(el.getBoundingClientRect()),color:s.backgroundColor,stroke:s.borderTopColor,border:parseFloat(s.borderTopWidth)||0,alt:el.alt||''});
   }
   return outline;
  });
  for(const [idx,r] of rows.entries()){
   assert.ok(r.left>=0&&r.top>=0&&r.left+r.width<1602&&r.top+r.height<=902,JSON.stringify(r));
   if(r.kind==='img'){
    r.file=base+'/image'+i+'-'+idx+'.png';
    await slide.getByAltText(r.alt,{exact:true}).screenshot({path:r.file});
   }
  }
  const css=await p.addStyleTag({content:'.slide *{-webkit-text-fill-color:transparent!important;text-shadow:none!important}.slide .mark,.slide .bar,.slide .demo-still,.slide .timed img{visibility:hidden!important}.frame::before,.frame::after,.cover-baseline::before,.cover-baseline::after{-webkit-text-fill-color:var(--blue)!important}'});
  await slide.screenshot({path:base+'/bg'+i+'.png'});
  await css.evaluate(n=>n.remove());
  all.push(rows);
  if(i<11)await p.getByRole('button',{name:'Next slide'}).click();
 }
 await writeFile(base+'/layout.json',JSON.stringify(all));
 await p.pdf({path:'BenchMate_Maker_Day_4.pdf',preferCSSPageSize:true,printBackground:true});
 await p.evaluate(()=>show(6));
 assert.ok(await p.locator('#clipbutton').isVisible());
 await p.locator('input[type=file]').setInputFiles('docs/evidence/web-split/walkthrough-desktop.mp4');
 await p.waitForFunction(()=>document.querySelector('.slide:not([hidden]) video')?.readyState>=1);
 await p.evaluate(()=>show(7));
 assert.equal(await p.locator('.slide:visible video').count(),0);
 await p.evaluate(()=>show(0));
 assert.equal(await p.locator('#clipbutton').isVisible(),false);
 assert.deepEqual(errors,[]);
} finally {await browser.close();}
