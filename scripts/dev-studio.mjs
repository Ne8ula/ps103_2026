import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const local=name=>fileURLToPath(new URL('../'+name,import.meta.url));
const python=process.env.TUTORIALGEN_PYTHON || local(process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python');
if(!existsSync(python)) {
  console.error('Install the pipeline in .venv first (see README), or use npm run dev for the included recording.');
  process.exit(1);
}
const children=[];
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
launch(python,['-X','utf8','-m','tutorialgen','serve','--port','8000'],local('pipeline'));
launch(process.execPath,[local('node_modules/vite/bin/vite.js'),'--config',local('web/vite.config.js'),'--host','127.0.0.1','--port','5174',...process.argv.slice(2)],root);
process.on('SIGINT',()=>stop(0));
process.on('SIGTERM',()=>stop(0));
