import React,{useEffect,useRef,useState} from 'react';
import {Activity, ArrowDownToLine, Film, FolderOpen, RefreshCw, Upload} from 'lucide-react';
import {request,projectPath,post,upload,uploadMaterial,importProject,referenceAccept} from './api.js';
import {Dialog} from '../components/Dialog.jsx';
const stageNames = {ingest:'Preparing footage',perception:'Tracking hand movement',transcribe:'Transcribing speech',
  gestures:'Reading gestures',candidates:'Finding boundaries',segment:'Marking segments',draft:'Drafting instructions',
  refine:'Refining steps',compliance:'Checking source documents',questions:'Preparing expert questions',
  edit:'Editing clips',render:'Rendering tutorial'};
export function PipelinePanel({onOpen, onClose}) {
  const [projects,setProjects]=useState([]),[ready,setReady]=useState(false),[error,setError]=useState('');
  const [id,setId]=useState(''),[name,setName]=useState(''),[file,setFile]=useState(null),[url,setUrl]=useState(''),[doc,setDoc]=useState(null);
  const [run,setRun]=useState(null),[busy,setBusy]=useState(''),[replace,setReplace]=useState(false);
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;refresh();return()=>{alive.current=false;};},[]);
  async function refresh() {
    setError('');
    try {const data=await request('/projects');if(alive.current){setReady(true);setProjects(data);}}
    catch(e){if(alive.current){setReady(false);setError(e.message);}}
  }
  async function act(label, task) {
    setBusy(label);setError('');
    try {await task();} catch(e){if(alive.current)setError(e.message);}
    finally{if(alive.current)setBusy('');}
  }
  const project=projects.find(p=>p.id===id);
  const running=run && ['running','queued'].includes(run.status);
  useEffect(()=>{
    if(!running)return;
    let cancelled=false,timer;
    async function poll(){
      try{
        const current=await request(projectPath(id)+'/runs/'+run.id);
        if(cancelled)return;
        setRun(current);setError('');
        if(['done','failed'].includes(current.status)){
          await refresh();
          if(current.status==='failed'&&alive.current)setError(current.error || 'Processing failed. Check the service and try again.');
        }else timer=setTimeout(poll,1100);
      }catch(e){if(!cancelled){setError(e.message);timer=setTimeout(poll,2500);}}
    }
    timer=setTimeout(poll,500);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[id,run?.id,running]);
  function choose(value) {
    setId(value);setReplace(false);setRun(null);setError('');
    const p=projects.find(p=>p.id===value);
    if(p?.active_run_id)setRun({id:p.active_run_id,status:'running'});
  }
  async function start() {
    let selected=id;
    if(!selected) {
      const p=await request('/projects',post({name:name.trim(),equipment_profile:'x1c',video_url:url.trim()||null}));
      selected=p.id;setId(selected);await refresh();
    }
    const base=projectPath(selected);
    if(file){await upload(base+'/video',file,'PUT');setFile(null);}
    if(doc){for(const reference of doc)await uploadMaterial(selected,reference);setDoc(null);}
    await refresh();
    const job=await request(base+'/runs',post({}));
    setRun(job);
  }
  const generated=project?.stages?.[project.equipment_profile==='x1c'?'render':'draft']==='done';
  const canRun=!!(id||name.trim())&&!!(file||(!id&&url.trim())||project?.video);
  return <Dialog title="Tutorial projects" onClose={onClose} wide><div className="st-pipeline">
    <button className="st-library-sample" onClick={()=>onOpen(null,false)}><Film size={22}/><span><strong>X1 Carbon wiper mod</strong><small>Included recording · 22 steps</small></span><FolderOpen size={18}/></button>
    <div className="st-panel-heading"><h3>Python service</h3><button className="st-icon" aria-label="Refresh service" onClick={refresh}><RefreshCw size={16}/></button></div>
    {!ready&&<p>To process new footage, run <code>npm run studio</code> with the pipeline dependencies installed.</p>}
    {ready&&<>
      <label className="st-field">Project<select aria-label="Project" value={id} disabled={!!busy||running} onChange={e=>{choose(e.target.value);setFile(null);setDoc(null);setUrl('');}}><option value="">New recording</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      {!id&&<label className="st-field">Tutorial name<input value={name} maxLength={200} onChange={e=>setName(e.target.value)}/></label>}
      {!generated&&<><label className="st-field">Source footage<input type="file" accept="video/*" disabled={!!busy||running} onChange={e=>setFile(e.target.files[0])}/></label>
      {!id&&!file&&import.meta.env.VITE_INVITED_HOST!=='true'&&<label className="st-field">Or video URL<input type="url" placeholder="https://" value={url} onChange={e=>setUrl(e.target.value)}/></label>}</>}
      <label className="st-field">Manuals, part photos or CAD (optional)<input type="file" accept={referenceAccept} multiple disabled={!!busy||running} onChange={e=>setDoc([...e.target.files])}/></label>
      <div className="st-tools"><button className="st-btn" disabled={!canRun||running||!!busy} onClick={()=>act('Sending to pipeline',start)}><Upload size={16}/>{generated?'Run pipeline again':'Generate tutorial'}</button>
      {generated&&<button className="st-btn filled" disabled={running||!!busy} onClick={()=>act('Opening draft',async()=>{
        const draft=await importProject(id);
        if(alive.current)onOpen(draft,replace);
      })}><ArrowDownToLine size={16}/>Open in editor</button>}</div>
      {generated&&<label className="st-replace"><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/>Replace my saved edits with this generated version</label>}
      {project?.stages?.render==='done'&&<a className="st-render-link" href={'/api/tutorialgen'+projectPath(id)+'/tutorial.mp4'} target="_blank" rel="noreferrer">View pipeline-rendered MP4</a>}
    </>}
    {(busy||running)&&<div className="st-processing" role="status"><div className="st-scan"><i/><i/><i/><b/></div><span><Activity size={16}/>{busy||stageNames[run.current_stage]||'Waiting for pipeline'}</span></div>}
    {run?.status==='done'&&<p role="status">Processing complete. Open the tutorial in the editor to review it.</p>}
    {error&&<p className="st-error" role="alert">{error}</p>}
  </div></Dialog>;
}
