import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Stepper, Disclosure,Button } from '../../ui';
import { ApiConsole } from '../components/ApiConsole.jsx';
import { ProjectsScreen } from '../components/studio/ProjectsScreen.jsx';
import { ProjectPanel } from '../components/studio/ProjectPanel.jsx';
import { MaterialsPanel } from '../components/studio/MaterialsPanel.jsx';
import { AnnotatePanel } from '../components/studio/AnnotatePanel.jsx';
import { ReviewPanel } from '../components/studio/ReviewPanel.jsx';
import { PublishPanel } from '../components/studio/PublishPanel.jsx';
import { useStudio, useReviewItems, STUDIO_STEPS } from '../lib/useStudio.js';

import {importProject,post,publicDemo,request} from '../../../../src/studio/api.js';
import {PublishedHandoff} from '../components/Handoff.jsx';
import Studio from '../../../../src/studio/Studio.jsx';
import {PipelinePanel} from '../../../../src/studio/PipelinePanel.jsx';
import {canPreview} from '../../../../src/studio/model.js';
import {addMissingStudies} from '../../../../src/studio/learnerPlan.js';
import {draftKey,read,saveDraft} from '../../../../src/studio/library.js';
import {benchData,currentCourse} from '../lib/course.js';
import {CourseChat} from '../components/CourseChat.jsx';
import {BenchView} from './BenchView.jsx';
import '../../../../src/studio/studio.css';

const TITLES = ['New project', 'Add materials', 'AI annotation', 'A few questions for you', 'Finalize and publish'];

/** Studio: training leads see all their projects and turn manuals, SOPs and recordings into a reviewed course. */
export function StudioView({ D, openRaw, active }) {
  const sampleItems=useReviewItems(D);
  const st=useStudio(D,sampleItems);
  const [library,setLibrary]=useState(false);
  const [review,setReview]=useState(null);
  const [chatDraft,setChatDraft]=useState(null);
  const [handoff,setHandoff]=useState(null);
  const [publishing,setPublishing]=useState(false);
  useEffect(()=>{if(!publicDemo&&location.protocol==='https:')request('/handoff').then(setHandoff).catch(()=>{});},[]);
  async function openNozzle(){
    try{
      const g=await importProject(handoff.project), id='python-'+g.id;
      let rec=st.projects.get(id);
      if(!rec){
        const {latest}=await request('/handoff');
        if(latest&&!read(draftKey(id)))localStorage.setItem(draftKey(id),JSON.stringify(latest.course));
        rec=st.projects.save(id,{name:g.title,pipelineId:g.id,generated:{...g,id,pipelineId:g.id},
          ...(latest?{...latest,status:'published'}:{status:'draft'}),materials:[],step:4,reached:4,
          applied:'done',annotated:true,decisions:{},createdAt:Date.now()});
      }
      const draft=currentCourse(D,rec);
      let updated=addMissingStudies(draft,g);
      if(updated.video!==g.video){
        const thumbnails=new Map(g.steps.map(step=>[step.sourceId,step.thumbnail]));
        updated={...updated,video:g.video,duration:g.duration,steps:updated.steps.map(step=>
          thumbnails.has(step.sourceId)?{...step,thumbnail:thumbnails.get(step.sourceId)}:step)};
      }
      if(updated!==draft)saveDraft(updated,read(draftKey(id))?.revision||0);
      setReview(null);st.open(id);setScreen(updated!==draft&&rec.status==='published'?'revision':'flow');
    }catch(e){st.setError(e.message);}
  }
  const live=!!st.rec?.pipelineId;
  const packet=useMemo(()=>{
    const g=st.rec?.generated;
    if(!live)return D;
    const steps=g?.steps||[];
    const before={steps:{steps},questions:{questions:g?.questions||[]},compliance:{steps:steps.map(s=>({step_id:s.id,notes:s.notes}))}};
    return {...D,before,answers:[],subs:{raw:(g?.transcript||[]).map(l=>[l.start,l.end,l.text])}};
  },[D,live,st.rec?.generated]);
  const items=useReviewItems(packet);
  const [screen, setScreen] = useState('projects'); // projects | flow
  const [highlight, setHighlight] = useState(null);
  const top = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [st.step, screen]);

  const toProjects = (hl = null) => { setHighlight(hl); setScreen('projects'); };
  const openProject = (id) => {
    if(handoff&&id==='python-'+handoff.project)return openNozzle();
    setReview(null);st.open(id); setScreen('flow');
  };
  const newProject = () => { st.startNew(); setScreen('flow'); };
  const remove = (id) => { if (confirm('Delete this draft?')) st.projects.remove(id); };

  const returnToProject=()=>setScreen(st.published?'revision':'flow');
  function importRecording(generated,replace){
    if(!generated){setLibrary(false);openProject('sample-x1c');return;}
    const id='python-'+generated.id, old=st.projects.get(id);
    if(!old||replace){
      const project={...generated,id,pipelineId:generated.id};
      if(replace)saveDraft(project,read(draftKey(id))?.revision||0);
      st.projects.save(id,{name:generated.title,pipelineId:generated.id,generated:project,status:old?.status||'draft',materials:[],step:old?.status==='published'?4:2,reached:old?.status==='published'?4:2,applied:old?.status==='published'?'done':'idle',annotated:true,decisions:old?.decisions||{},createdAt:old?.createdAt||Date.now()});
    }
    setLibrary(false);openProject(id);setScreen('editor');
  }
  const previewCourse=course=><BenchView D={D} course={course} active preview/>;
  if(!active)return null;
  if(screen==='editor'&&st.rec)return <Studio key={st.rec.id} project={currentCourse(D,st.rec)} onExit={returnToProject}
    onContinue={st.step===2&&!st.published?()=>{st.go(3);setScreen('flow');}:undefined}
    renderPreview={previewCourse} onReviewed={c=>setReview({id:c.id,revision:c.revision})}/>;
  if (screen === 'projects') {
    return (
      <div className="dm-studio" ref={top}>
        <section className="dm-create__panel">
          {handoff&&<div className="handoff-entry"><Button onClick={openNozzle}>Open nozzle-cleaning task</Button></div>}
          {st.error&&<p role="alert">{st.error}</p>}
          <ProjectsScreen projects={st.projects} total={items.all.length} highlight={highlight} onOpen={openProject} onNew={newProject} onDelete={remove} onImport={()=>setLibrary(true)} />
          {[['qwen-sequence','Review experimental X1C chapters'],['corrected','Review corrected X1C guide']].map(([detector,label])=><Button key={detector} variant="secondary" onClick={()=>{
            const id='experimental-x1c-'+detector;
            if(!st.projects.get(id))st.projects.save(id,{name:label.slice(7),detector,
              status:'draft',step:4,reached:4,applied:'done',annotated:true,materials:[],decisions:{},createdAt:Date.now()});
            openProject(id);setScreen('editor');
          }}>{label}</Button>)}
        </section>
        {library&&<PipelinePanel onOpen={importRecording} onClose={()=>setLibrary(false)}/>}
      </div>
    );
  }

  const course=st.rec&&currentCourse(D,st.rec);
  const valid=course&&canPreview(course);
  const isRevision=screen==='revision';
  const showPublished=st.published&&!isRevision;
  const reviewed=review?.id===course?.id&&review?.revision===course?.revision;
  async function publishCourse(){
    if(publishing)return;
    const latest=currentCourse(D,st.projects.get(st.rec.id));
    if(!reviewed||latest.revision!==review.revision||latest.id!==review.id){
      setReview(null);st.setError('The draft has changed. Preview the latest edits to publish.');return;
    }
    setPublishing(true);
    try{
      if(st.rec.pipelineId==='nozzle-cleaning' && location.protocol==='https:'){
        const share=await request('/publications',post(latest));
        st.publish(latest,share);setScreen('flow');
      }else toProjects(st.publish(latest));
    }catch(e){st.setError(e.message);}finally{setPublishing(false);}
  }
  function openPreview(){setReview({id:course.id,revision:course.revision});setScreen('preview');}
  if(screen==='preview'&&course)return <section className="dm-stack-lg"><h2>Private learner preview</h2>
    <div className="dm-row"><Button variant="secondary" onClick={returnToProject}>Back to finalize</Button><Button onClick={()=>setScreen('editor')}>Edit footage</Button></div>
    {previewCourse(course)}</section>;
  const panel = [
    <ProjectPanel key="p" project={st.rec} onCreate={st.createProject} />,
    <MaterialsPanel busy={st.busy} key="m" materials={st.materials} onAddSamples={st.addSamples} onAddFiles={st.addFiles} onRemove={st.removeMaterial} onKind={st.setKind}
      onStart={st.annotated ? () => st.go(2) : st.annotate} />,
    <AnnotatePanel course={course} onApprove={()=>st.go(3)} key="a" live={live} D={packet} stages={st.genStages} done={st.annotated} items={items} onSkip={st.skipGen} onNext={() => setScreen('editor')} />,
    <ReviewPanel key="r" live={live} source={st.rec?.generated?.video} D={packet} items={items} decisions={st.decisions} onDecide={st.decide} applied={st.applied} rerunStages={st.rerunStages}
      onApply={st.apply} onSkip={st.skipRerun} />,
    <PublishPanel key="u" D={D} project={st.rec} items={items} decisions={st.decisions} published={showPublished} course={course} valid={valid} reviewed={reviewed&&!publishing} onEdit={()=>setScreen('editor')} onPreview={openPreview}
      onPublish={publishCourse} openRaw={openRaw} />,
  ][st.published ? 4 : st.step];

  return (
    <div className="dm-studio" ref={top}>
      {st.error&&<p className="st-error" role="alert">{st.error}</p>}
      <button disabled={st.busy} type="button" className="dm-back" onClick={() => toProjects()}><ArrowLeft aria-hidden="true" />All projects</button>
      {!st.published && (
        <div className="dm-create__stepper"><Stepper steps={STUDIO_STEPS} current={st.step} reached={st.reached} onSelect={i=>{if(!st.busy){setReview(null);st.go(i);}}} label="Course creation" /></div>
      )}
      <section className="dm-create__panel" aria-labelledby="dm-panel-title">
        <div className="dm-panel-head">
          <h2 id="dm-panel-title" className="dm-create__title">{showPublished ? st.rec.name : TITLES[st.published?4:st.step]}</h2>
          {st.rec && !st.published && st.step > 0 && st.step < 4 && <span className="dm-small muted">{st.rec.name}</span>}
        </div>
        {showPublished&&st.rec?.share&&<PublishedHandoff key={st.rec.share.token} share={st.rec.share} course={st.rec.course}/>}
        {panel}
        {valid&&(st.step===4||st.published)&&<>
          <Button variant="secondary" onClick={()=>setChatDraft(course)}>Tune and test chat</Button>
          {chatDraft&&<CourseChat open course={chatDraft} data={benchData(chatDraft)} onClose={()=>setChatDraft(null)}
            onSave={chatGuidance=>{
              setChatDraft(saveDraft({...chatDraft,chatGuidance},chatDraft.revision));
              setReview(null);
              if(st.published)setScreen('revision');
            }}/>}
        </>}
      </section>
      {!live&&<Disclosure summary="API calls" meta={String(st.calls.length)} className="dm-apicalls">
        <ApiConsole calls={st.calls} />
      </Disclosure>}
    </div>
  );
}
