import {useEffect,useRef,useState} from 'react';
import {AtSign,Send,X} from 'lucide-react';
import {publicDemo,request,projectPath,post} from '../../../../src/studio/api.js';
import examples from '../assets/chat-examples.json';
import {anchorAt,chatProject,jumpForStep,mentionChoices,readMentions,sampleProject} from '../lib/chat.js';
import {recordedQuestions,recordedSteps} from '../lib/recordedChat.js';
import {fmt} from '../lib/format.js';
import './course-chat.css';

function Evidence({response,onJump,data,sourceSteps}){
  const citations=response.citations||[];
  const refs=[...new Set([...(response.step_refs||[]),...citations.map(c=>c.step_id).filter(Boolean)])];
  return <>
    <p>{response.answer}</p>
    {!response.answerable&&<small>Outside the tutorial’s coverage</small>}
    {citations.length>0&&<details><summary>Sources ({citations.length})</summary>
      {citations.map(c=><blockquote key={c.chunk_id}><strong>{c.doc_name}{c.page!=null?' · p. '+c.page:''}</strong>{c.quote&&<p>{c.quote}</p>}</blockquote>)}
    </details>}
    {onJump&&refs.map(id=>{
      const time=jumpForStep(id,data,sourceSteps,citations.find(c=>c.step_id===id)?.source_time);
      return time!=null&&<button key={id} type="button" onClick={()=>onJump(time)}>Watch at {fmt(time)}</button>;
    })}
  </>;
}

export function CourseChat({open,onClose,course,data,time=0,onJump,onSave}){
  const id=chatProject(course),path=projectPath(id)+'/chat';
  const dialog=useRef(null),input=useRef(null),lastMessage=useRef(null),offlineAnswer=useRef(null),pending=useRef(null);
  const [status,setStatus]=useState(null),[attempt,setAttempt]=useState(0),[demo,setDemo]=useState(false);
  const [messages,setMessages]=useState([]),[example,setExample]=useState(null);
  const [search,setSearch]=useState(''),[showAll,setShowAll]=useState(false);
  const [draft,setDraft]=useState(''),[caret,setCaret]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [tab,setTab]=useState('test'),[chapter,setChapter]=useState(0);
  const [entries,setEntries]=useState(()=>course.chatGuidance?.entries||[]);
  const [saved,setSaved]=useState(false);
  const [saving,setSaving]=useState(false);
  const reviewedOnly=status?.generation_available===false;
  const offline=demo||status?.offline||(reviewedOnly&&!course.chatGuidance?.entries?.length);
  const position=onSave?(data.offsets[chapter]?.clip||0):time;
  const sourceSteps=status?.steps||(id===sampleProject?recordedSteps:[]);
  const terms=search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const library=id===sampleProject?recordedQuestions:examples;
  const matching=library.filter(row=>terms.every(term=>(row.course+' '+row.request.question).toLowerCase().includes(term)));
  const visibleQuestions=terms.length||showAll?matching:matching.slice(0,4);
  const context=anchorAt(course,data,sourceSteps,position);
  const editing=tab==='guidance'&&onSave;
  const mention=/(?:^|\s)@([^@\n]*?)$/i.exec(draft.slice(0,caret));
  const token=mention&&!/\s$/.test(mention[1])?mention[1]:null;
  const choices=mentionChoices(token,course,data,position);
  const originalEntries=course.chatGuidance?.entries||[];
  const watch=onJump?t=>{onJump(t);onClose();}:null;
  const dirty=JSON.stringify(entries)!==JSON.stringify(originalEntries);
  useEffect(()=>{
    const el=dialog.current;
    if(open&&!el.open)el.showModal();
    if(!open&&el.open)el.close();
  },[open]);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    request(path+'/status',{signal:controller.signal}).then(setStatus).catch(()=>{
      if(!controller.signal.aborted)setStatus({offline:true});
    });
    return ()=>controller.abort();
  },[open,path,attempt]);
  useEffect(()=>()=>pending.current?.abort(),[]);
  useEffect(()=>{if(open&&messages.length&&!offline)lastMessage.current?.scrollIntoView({block:'nearest'});},[messages,open,offline]);
  useEffect(()=>{if(open&&offline&&example)offlineAnswer.current?.scrollIntoView({block:'nearest'});},[example,open,offline]);

  function insert(value,start=caret,end=caret){
    const next=draft.slice(0,start)+value+draft.slice(end);
    setDraft(next);setCaret(start+value.length);
    requestAnimationFrame(()=>{input.current?.focus();input.current?.setSelectionRange(start+value.length,start+value.length);});
  }
  function reconnect(){
    setDemo(false);setExample(null);setStatus(null);setError('');setAttempt(n=>n+1);
  }
  async function send(raw){
    const text=raw.trim();
    if(!text||busy||!status||offline)return;
    setError('');
    let refs;
    try{refs=readMentions(text,course,data,sourceSteps);}catch(e){setError(e.message);return;}
    const controller=new AbortController();
    pending.current=controller;setBusy(true);
    const history=messages.flatMap(m=>[{role:'user',text:m.question},{role:'assistant',text:m.response.answer}])
      .slice(-40).map(h=>({...h,text:h.text.slice(0,4000)}));
    try{
      const body={...refs,step_id:refs.mentions[0]?.step_id||context.step_id,playback:context,history,
        guidance_version:course.chatGuidance?.version||null};
      const response=await request(path,{...post(body),signal:controller.signal});
      setMessages(old=>[...old,{question:text,response,chapter:context.chapter,time:position}]);
      setDraft('');setCaret(0);
    }catch(e){
      if(controller.signal.aborted)return;
      setDraft(text);setCaret(text.length);setError(e.message);
      if(!e.status||e.status>=500||e.status===404){setStatus({offline:true});setExample(examples.find(x=>x.project===id&&x.request.question===text)||null);}
    }finally{if(!controller.signal.aborted)setBusy(false);}
  }
  async function save(){
    setSaving(true);setError('');setSaved(false);
    try{
      const clean=entries.map(e=>({question:e.question.trim(),answer:e.answer.trim()}));
      if(clean.some(e=>!e.question||!e.answer))throw Error('Enter both a question and its reviewed answer.');
      if(new Set(clean.map(e=>e.question.toLowerCase())).size!==clean.length)throw Error('Each reviewed question needs a unique wording.');
      const {version}=await request(path+'/guidance',post({entries:clean}));
      onSave({version,entries:clean});setEntries(clean);setSaved(true);setMessages([]);
    }catch(e){setError(e.message);}finally{setSaving(false);}
  }
  const suggestions=reviewedOnly?[]:[...examples.filter(e=>e.project===id&&e.request.history.length===0).map(e=>e.request.question),
    'What should I look for in this task?'];
  const prompts=[...new Set([...originalEntries.map(e=>e.question),...suggestions])].slice(0,4);
  return <dialog ref={dialog} className="dm-chat" aria-label={onSave?'Studio chat workbench':'Ask about this task'}
    onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===dialog.current)onClose();}}>
    <section className="dm-chat-inner">
      <header className="dm-chat-head"><div><small>{onSave?'Expert Studio':course.title}</small>
        <h2>{onSave?'Chat workbench':'Ask about this task'}</h2></div>
        <button type="button" aria-label="Close chat" onClick={onClose}><X size={20}/></button></header>
      {onSave&&<nav aria-label="Chat workbench"><button aria-pressed={!editing} onClick={()=>{setTab('test');setError('');}}>Test chat</button>
        <button disabled={busy} aria-pressed={!!editing} onClick={()=>{setTab('guidance');setError('');}}>Expert guidance</button></nav>}
      {editing?<div className="dm-chat-scroll">
        <h3>Reviewed answers</h3><p>Save answers as evidence for this draft. Test them here, then publish the course to share them with learners.</p>
        {entries.map((e,i)=><fieldset key={i} disabled={saving}><legend>Answer {i+1}</legend>
          {['question','answer'].map(k=><label key={k}>{k==='question'?'Question':'Reviewed answer'}
            <textarea value={e[k]} maxLength={k==='question'?500:2000} onChange={ev=>{setSaved(false);setEntries(entries.map((row,j)=>i===j?{...row,[k]:ev.target.value}:row));}}/></label>)}
          <button onClick={()=>{setSaved(false);setEntries(entries.filter((_,j)=>i!==j));}}>Remove answer</button></fieldset>)}
        <div className="dm-row"><button disabled={saving||entries.length>=24} onClick={()=>{setSaved(false);setEntries([...entries,{question:'',answer:''}]);}}>Add reviewed answer</button>
          <button disabled={saving||!dirty} onClick={save}>{saving?'Saving…':'Save guidance'}</button></div>
        {saved&&<p role="status">Saved to this draft. Open Test chat to try it.</p>}
      </div>:<>
      <div className="dm-chat-mode"><span>{offline?'Offline · recorded examples':status?(reviewedOnly?'Live · reviewed answers':status.provider==='fake'?'Local test model':'Live · project evidence'):'Connecting…'}</span>
        {offline?(!publicDemo&&<button onClick={reconnect}>{demo&&!status?.offline?'Back to live chat':'Retry live chat'}</button>):<button disabled={busy} onClick={()=>{setDemo(true);setError('');}}>Offline examples</button>}</div>
      <div className="dm-chat-scroll">
        {offline?<>{reviewedOnly&&!demo&&<p>Free-form chat needs a connected model. Explore the recorded examples below.</p>}<h3>Recorded questions</h3>
          <input type="search" aria-label="Search recorded questions" placeholder="Search recorded questions" value={search} onChange={e=>{setSearch(e.target.value);setExample(null);}}/>
          {visibleQuestions.map(x=><button className="dm-chat-prompt" key={x.project+x.request.question} onClick={()=>{setExample(x);setError('');}}>
          <small>{x.course}</small>{x.request.question}</button>)}
          {!matching.length&&<p>No recorded questions match your search.</p>}
          {!terms.length&&library.length>4&&<button onClick={()=>setShowAll(!showAll)}>{showAll?'Show fewer questions':'Show all '+library.length+' questions'}</button>}
          {example&&<article ref={offlineAnswer} className="dm-chat-answer"><small>Offline · {example.course}</small>
            {example.request.history.map((h,i)=><p key={i}>Earlier question · {h.text}</p>)}<h3>{example.request.question}</h3>
            <Evidence response={example.response} data={data} sourceSteps={sourceSteps} onJump={example.project===id?watch:null}/></article>}</>:
        <>{onSave&&<label>Test chapter<select value={chapter} onChange={e=>setChapter(Number(e.target.value))}>
          {course.steps.map((s,i)=><option key={s.id} value={i}>{i+1}. {s.title}</option>)}</select></label>}
        {reviewedOnly&&<p>Saved expert answers are available. Free-form answers need a connected model.</p>}
        <h3>Suggested questions</h3>{prompts.map(q=><button className="dm-chat-prompt" disabled={busy||!status} key={q} onClick={()=>send(q)}>{q}</button>)}
        {messages.map((m,i)=><article className="dm-chat-answer" key={i}><small>{m.chapter} · {fmt(m.time)}</small><h3>{m.question}</h3>
          <Evidence response={m.response} data={data} sourceSteps={sourceSteps} onJump={watch}/></article>)}
        <div ref={lastMessage}/>{busy&&<p role="status">Checking project sources…</p>}</>}
      </div>
      {!offline&&<form className="dm-chat-compose" onSubmit={e=>{e.preventDefault();send(draft);}}>
        <small>{context.chapter} · {fmt(position)}</small>
        <label className="dm-chat-input"><textarea aria-label="Chat question" ref={input} value={draft} maxLength={2000} rows={2}
          placeholder="Ask a question, or type @ to reference the guide" onSelect={e=>setCaret(e.target.selectionStart)}
          onChange={e=>{setDraft(e.target.value);setCaret(e.target.selectionStart);}}
          onKeyDown={e=>{
            if(e.key==='ArrowDown'&&choices.length){e.preventDefault();dialog.current.querySelector('.dm-chat-options button')?.focus();}
            if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(draft);}
          }}/></label>
        {token!=null&&choices.length>0&&<div className="dm-chat-options" aria-label="Guide references">{choices.map(c=><button type="button" key={c.token}
          onClick={()=>insert(c.token+' ',caret-token.length-1,caret)}>{c.label}</button>)}</div>}
        <div className="dm-row"><button type="button" aria-label="Mention a timestamp or chapter" onClick={()=>insert((caret&&draft[caret-1]!==' '?' ':'')+'@')}><AtSign size={16}/> Reference</button>
          <button className="dm-chat-send" disabled={busy||!draft.trim()||!status}><Send size={16}/> Send</button></div>
      </form>}</>}
      {error&&<p className="dm-chat-error" role="alert">{error}</p>}
    </section>
  </dialog>;
}
