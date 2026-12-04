import path from 'node:path';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const runtime='C:/Users/alexx/.cache/codex-runtimes/codex-primary-runtime/dependencies';
const helpers='C:/Users/alexx/.codex/plugins/cache/openai-primary-runtime/presentations/26.1204.10027/skills/presentations/container_tools';
process.env.RUNTIME_NODE_MODULES=runtime+'/node/node_modules';
process.env.PYTHONUTF8='1';
const {Presentation,PresentationFile}=await import(pathToFileURL(process.env.RUNTIME_NODE_MODULES+'/@oai/artifact-tool/dist/artifact_tool.mjs').href);
const dir=path.resolve('tmp/maker-day-4'),root=path.resolve('.');
const notes=JSON.parse(await fs.readFile(path.join(dir,'notes.json'),'utf8'));
const layout=JSON.parse(await fs.readFile(path.join(dir,'layout.json'),'utf8'));
const noLine={style:'solid',fill:'none',width:0};
const color=s=>s==='rgba(0, 0, 0, 0)'?'none':'#'+s.match(/\d+/g).slice(0,3).map(v=>(+v).toString(16).padStart(2,'0')).join('');
const referencePath=path.join(root,'BenchMate_Maker_Day_3.pdf');
const fontPolicy={basis:'user_request',families:['Space Mono','Space Grotesk','Silkscreen'],requestQuote:"reference maker day 2 and maker day 3 slides as well as our brand guide html, and rebuild maker day 4's slides in the same exact format"};
if(process.argv.includes('--finalize')){
 const {finalizePresentation}=await import(pathToFileURL(helpers+'/artifact_tool_utils.mjs').href);
 const r=await finalizePresentation({workspaceDir:root,candidatePath:path.join(dir,'embedded.pptx'),finalPath:path.join(dir,'release','BenchMate_Maker_Day_4_revised.pptx'),requestedContentSlideCount:11,pythonExecutable:runtime+'/python/python.exe',integrityValidatorPath:helpers+'/inspect_presentation_package_integrity.py',layoutValidatorPath:helpers+'/inspect_presentation_layout_geometry.py',layoutArgs:['--expected-slide-size-emu','15240000,8572500','--validate-bullet-geometry'],fontPolicy,requiredNativeChartOwnerSlides:[],requiredNativeTableOwnerSlides:[],verifyArtifactToolImport:true,receiptPath:path.join(dir,'validation-revised.json')});
 console.log(r.finalPath||'Finalized');
}else{
 const deck=Presentation.create({slideSize:{width:1600,height:900}});
 for(const [n,rows] of layout.entries()){
  const slide=deck.slides.add();
  async function image(file,pos,alt){
   const content=await fs.readFile(file);
   slide.images.add({blob:new Uint8Array(content),contentType:'image/png',position:pos,fit:'contain',alt});
  }
  await image(path.join(dir,'bg'+n+'.png'),{left:0,top:0,width:1600,height:900},'BenchMate grid, wordmark and slide furniture');
  for(const r of rows.filter(r=>r.kind!=='text')){
   const pos={left:r.left,top:r.top,width:r.width,height:r.height};
   if(r.kind==='img')await image(r.file,pos,r.alt);
   else slide.shapes.add({name:r.kind==='rect'?'Data mark':'',geometry:'rect',position:pos,fill:color(r.color),line:r.border?{style:'solid',width:r.border,fill:color(r.stroke)}:noLine});
  }
  for(const r of rows.filter(r=>r.kind==='text')){
   const pointSize=Math.round(r.fontSize*.75*2)/2;
   const shape=slide.shapes.add({name:r.role,geometry:'textbox',position:{left:r.left,top:r.top,width:Math.min(1599-r.left,r.width+35),height:r.height+1},fill:'none',line:noLine});
   const style={typeface:r.family,fontSize:pointSize+'pt',bold:r.weight>=600,color:color(r.color),characterSpacing:Math.round(r.spacing*75)};
   shape.text=[[{run:r.text,style}]];
   shape.text.style={typeface:r.family,fontSize:pointSize+'pt',color:color(r.color),bold:style.bold,verticalAlignment:'middle',alignment:'left',wrap:'none',insets:0,autoFit:'none'};
  }
  slide.speakerNotes.text=notes[n];
 }
 await(await PresentationFile.exportPptx(deck)).save(path.join(dir,'candidate.pptx'));
}
