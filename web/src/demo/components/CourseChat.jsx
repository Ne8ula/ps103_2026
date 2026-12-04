import {useEffect,useRef,useState} from 'react';
import {AtSign,Send,X} from 'lucide-react';
import {publicDemo,request,projectPath,post} from '../../../../src/studio/api.js';
import {anchorAt,chatProject,jumpForStep,mentionChoices,readMentions,sampleProject} from '../lib/chat.js';
import {questionsForTask,recordedSteps} from '../lib/recordedChat.js';
import {fmt} from '../lib/format.js';
import {sourceKind} from './RepairSources';
import {learnerHands} from '../../vision';
import './course-chat.css';

const words=text=>text.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const commonWords=new Set('a an the i do does did how what why can should is are my this in on of to for it and need use with here'.split(' '));
function questionTerms(text){
  return words(text).filter(word=>!commonWords.has(word));
}
function Evidence({response,onJump,data,sourceSteps,chapterIndex}){
  const citations=response.citations||[];
  const refs=[...new Set([...(response.step_refs||[]),...citations.map(c=>c.step_id).filter(Boolean)])];
  return <>
    {response.from_hands&&<small className="dm-chat-hands">From your camera{response.hand_data==='poor'||response.hand_data==='no_data'?' · your hands were rarely in view':response.hand_data==='partial'?' · hand tracking was patchy':''}</small>}
    <p>{response.answer}</p>
    {!response.from_hands&&response.hand_data&&<small>{response.hand_data==='unavailable'?'Your hand data could not be read; answered without it':'Your hand data was included'}</small>}
    {!response.answerable&&!response.from_hands&&<small>Outside the tutorial’s coverage</small>}
    {citations.length>0&&<details><summary>Sources ({citations.length})</summary>
      {citations.map(c=><blockquote key={c.chunk_id}>
        {c.url && ['official','community'].includes(c.source)
          ? <><small>{sourceKind[c.source_type||c.source]}</small> <a href={c.url} target="_blank" rel="noreferrer">{c.doc_name}</a></>
          : <strong>{c.doc_name}{c.page!=null?' · p. '+c.page:''}</strong>}
        {c.quote&&<p>{c.quote}</p>}
      </blockquote>)}
    </details>}
    {onJump&&refs.map(id=>{
      const time=jumpForStep(id,data,sourceSteps,citations.find(c=>c.step_id===id)?.source_time,chapterIndex);
      return time!=null&&<button key={id} type="button" onClick={()=>onJump(time)}>Watch at {fmt(time)}</button>;
    })}
  </>;
}

export function CourseChat({open,onClose,course,data,time=0,taskIndex=0,onJump,onSave,includePractice=false}){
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
  const index=Math.min(onSave?chapter:taskIndex,course.steps.length-1);
  const task=course.steps[index];
  const position=onSave?data.offsets[index].clip:time;
  const sourceSteps=status?.steps||(id===sampleProject?recordedSteps:[]);
  const terms=questionTerms(search);
  const library=questionsForTask(course,id,index,data.kept[index],sourceSteps);
  const matching=library.filter(row=>terms.every(term=>words(row.question).includes(term)));
  const exact=matching.find(row=>words(row.question).join(' ')===words(search).join(' '));
  const answerForQuery=exact||(terms.length&&matching.length===1?matching[0]:null);
  const visibleQuestions=search.trim()||showAll?matching:matching.slice(0,4);
  const sharing=includePractice&&learnerHands.has(id);
  const context=anchorAt(course,data,sourceSteps,position,sharing);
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
    try{refs=readMentions(text,course,data,sourceSteps,sharing);}catch(e){setError(e.message);return;}
    const controller=new AbortController();
    pending.current=controller;setBusy(true);
    try{
      const handSession=includePractice?await learnerHands.sessionId(id).catch(()=>null):null;
      const history=messages.filter(m=>!m.handSession||m.handSession===handSession)
        .flatMap(m=>[{role:'user',text:m.question},{role:'assistant',text:m.response.answer}])
        .slice(-40).map(h=>({...h,text:h.text.slice(0,4000)}));
      const body={...refs,step_id:refs.mentions[0]?.step_id||context.step_id,playback:context,history,
        guidance_version:course.chatGuidance?.version||null};
      if(handSession)body.hand_session=handSession;
      const response=await request(path,{...post(body),signal:controller.signal});
      setMessages(old=>[...old,{question:text,response,chapter:context.chapter,time:position,handSession}]);
      setDraft('');setCaret(0);
    }catch(e){
      if(controller.signal.aborted)return;
      setDraft(text);setCaret(text.length);setError(e.message);
      if(!e.status||e.status>=500||e.status===404){setStatus({offline:true});setExample(library.find(x=>x.question===text)||null);}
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
  const suggestions=reviewedOnly?[]:library.map(row=>row.question);
  const prompts=[...new Set([...(sharing?['What are my hands doing?']:[]),...(onSave?originalEntries.map(e=>e.question):[]),...suggestions])].slice(0,4);
  function changeChapter(next){
    setChapter(next);setExample(null);setSearch('');setShowAll(false);setMessages([]);setDraft('');setError('');
  }
  return <dialog ref={dialog} className="dm-chat" aria-label={onSave?'Studio chat workbench':'Ask about this task'}
    onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===dialog.current)onClose();}}>
    <section className="dm-chat-inner">
      <header className="dm-chat-head"><div><small>{onSave?'Expert Studio':course.title}</small>
        <h2>{onSave?'Chat workbench':task.title}</h2></div>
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
      <div className="dm-chat-mode"><span>{offline?'Answers from this guide':status?(reviewedOnly?'Live · reviewed answers':status.provider==='fake'?'Local test model':'Live · project evidence'):'Connecting…'}</span>
        {offline?(!publicDemo&&<button onClick={reconnect}>{demo&&!status?.offline?'Back to live chat':'Retry live chat'}</button>):<button disabled={busy} onClick={()=>{setDemo(true);setError('');}}>Offline examples</button>}</div>
      <div className="dm-chat-scroll">
        {onSave&&<label>Test chapter<select value={index} disabled={busy} onChange={e=>changeChapter(Number(e.target.value))}>
          {course.steps.map((s,i)=><option key={s.id} value={i}>{i+1}. {s.title}</option>)}</select></label>}
        {offline?<><h3>Questions about this task</h3>
          <form className="dm-chat-task-query" onSubmit={e=>{e.preventDefault();if(answerForQuery)setExample(answerForQuery);}}>
            <input type="search" aria-label="Question about this task" placeholder="Ask about this task" value={search} onChange={e=>{setSearch(e.target.value);setExample(null);}}/>
            <button disabled={!answerForQuery}>Show answer</button>
          </form>
          {visibleQuestions.map(x=><button className="dm-chat-prompt" key={x.question} onClick={()=>{setExample(x);setError('');}}>{x.question}</button>)}
          {!matching.length&&<p>This task has no matching answer in the guide.</p>}
          {!terms.length&&library.length>4&&<button onClick={()=>setShowAll(!showAll)}>{showAll?'Show fewer questions':'Show all '+library.length+' task questions'}</button>}
          {example&&<article ref={offlineAnswer} className="dm-chat-answer"><h3>{example.question}</h3>
            <Evidence response={example.response} data={data} sourceSteps={sourceSteps} onJump={watch} chapterIndex={index}/></article>}</>:
        <>
        {reviewedOnly&&<p>Saved expert answers are available. Free-form answers need a connected model.</p>}
        <h3>Suggested questions</h3>{prompts.map(q=><button className="dm-chat-prompt" disabled={busy||!status} key={q} onClick={()=>send(q)}>{q}</button>)}
        {messages.map((m,i)=><article className="dm-chat-answer" key={i}><small>{m.chapter} · {fmt(m.time)}</small><h3>{m.question}</h3>
          <Evidence response={m.response} data={data} sourceSteps={sourceSteps} onJump={watch}/></article>)}
        <div ref={lastMessage}/>{busy&&<p role="status">Checking project sources…</p>}</>}
      </div>
      {!offline&&<form className="dm-chat-compose" onSubmit={e=>{e.preventDefault();send(draft);}}>
        <small>{context.chapter} · {fmt(position)}{sharing?' · includes your hand data':''}</small>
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
