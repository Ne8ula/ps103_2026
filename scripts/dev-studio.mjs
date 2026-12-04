import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const local=name=>fileURLToPath(new URL('../'+name,import.meta.url));
const python=process.env.TUTORIALGEN_PYTHON || local(process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python');
if(!existsSync(python)) {
  console.error('Install the pipeline in .venv first (see README), or use npm run dev for the included recording.');
  process.exit(1);
}
const children=[];
const localChat=process.argv.includes('--local-chat');
const apiPort=localChat?'8016':'8000', uiPort=localChat?'5186':'5174';
if(localChat){
  const model=process.env.TUTORIALGEN_LLM_MODEL || 'llama3.2:latest';
  const tags=await fetch('http://127.0.0.1:11434/api/tags',{signal:AbortSignal.timeout(5000)}).then(r=>r.json()).catch(()=>null);
  if(!tags?.models?.some(m=>m.name===model)){
    console.error('Open Ollama and install the selected model with: ollama pull '+model);
    process.exit(1);
  }
  const id='x1c-wiper-mod-livestream-a21371', home=local('pipeline/.local-demo/projects');
  const src=local('pipeline/demo/capture/home/'+id), dest=join(home,id);
  const sourceFor=name=>existsSync(join(src,name))?join(src,name):local('pipeline/projects/'+id+'/'+name);
  // The learner page supplies the sample video. Seed its evidence separately so
  // local inference and indexing never rewrite the recorded pipeline artifacts.
  const manifest=JSON.parse(await readFile(join(src,'project.json'),'utf8'));
  const documents=manifest.documents.filter(d=>existsSync(sourceFor(d.path)));
  const initialized=existsSync(join(dest,'project.json'));
  const files=['refine/steps.json','questions/questions.json','inputs/answers.json','compliance/compliance.json','draft/repair-sources.json',...documents.map(d=>d.path)];
  for(const name of files){
    const target=join(dest,name);
    if(!initialized || !existsSync(target)){
      await mkdir(dirname(target),{recursive:true});
      await cp(sourceFor(name),target);
    }
  }
  if(!initialized)await writeFile(join(dest,'project.json'),JSON.stringify({...manifest,documents,video:null,stages:{}}));
  Object.assign(process.env,{TUTORIALGEN_HOME:home,TUTORIALGEN_LLM_PROVIDER:'ollama',TUTORIALGEN_LLM_MODEL:model,
    TUTORIALGEN_API_URL:'http://127.0.0.1:'+apiPort,VITE_PUBLIC_DEMO:'false'});
  console.log('Live Bench chat: http://127.0.0.1:'+uiPort+'/demo/#bench ('+model+')');
}
let exiting=false;
function stop(code) {
  if(exiting)return;
  exiting=true;
  for(const child of children)if(child.exitCode===null)child.kill();
  process.exitCode=code;
}
function launch(command,args,cwd) {
  const child=spawn(command,args,{cwd,stdio:'inherit'});
  children.push(child);
  child.on('error',e=>{console.error(e.message);stop(1);});
  child.on('exit',code=>stop(code??0));
}
launch(python,['-X','utf8','-m','tutorialgen','serve','--port',apiPort],local('pipeline'));
launch(process.execPath,[local('node_modules/vite/bin/vite.js'),'--config',local('web/vite.config.js'),'--host','127.0.0.1','--port',uiPort,...(localChat?['--strictPort']:process.argv.slice(2))],root);
process.on('SIGINT',()=>stop(0));
process.on('SIGTERM',()=>stop(0));
