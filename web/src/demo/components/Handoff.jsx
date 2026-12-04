import {useEffect, useState} from 'react';
import {Button} from '../../ui';
import {post, request} from '../../../../src/studio/api.js';
import {BenchView} from '../views/BenchView.jsx';

export function SharedBench({token}) {
  const [course,setCourse]=useState(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    request('/publications/'+encodeURIComponent(token),{signal:controller.signal})
      .then(setCourse).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[token]);
  return <main className="dm-main dm-learner-grid"><div className="dm-shell">
    {course?<><header className="handoff-title"><small>Bench · Revision {course.revision}</small><h1>{course.title}</h1></header>
      <BenchView course={course} active publication={token}/></>:<p role="status">{error||'Opening published guide…'}</p>}
  </div></main>;
}

export function LearnerNote({token,step}) {
  const [text,setText]=useState('');
  const [id,setId]=useState(()=>crypto.randomUUID());
  const [status,setStatus]=useState('');
  const [sending,setSending]=useState(false);
  async function send(e){
    e.preventDefault();
    setSending(true);
    try {
      await request('/publications/'+token+'/notes',post({id,step,text}));
      setText('');setId(crypto.randomUUID());setStatus('Sent to Studio');
    } catch(e) {setStatus(e.message);}
    finally {setSending(false);}
  }
  return <form onSubmit={send} className="handoff-note"><label>Note for the expert
    <textarea maxLength={1000} value={text} disabled={sending} onChange={e=>{setText(e.target.value);setStatus('');setId(crypto.randomUUID());}}/></label>
    <div className="vx__row"><Button type="submit" size="sm" disabled={!text.trim()||sending}>{sending?'Sending…':'Send note'}</Button>
    <small role="status">{status}</small></div></form>;
}

export function PublishedHandoff({share,course}) {
  const [notes,setNotes]=useState([]);
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    const update=()=>request('/publications/'+share.token+'/notes',{signal:controller.signal}).then(rows=>{
      if(!controller.signal.aborted){setNotes(rows);setError('');}
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    update();const timer=setInterval(update,4000);
    return ()=>{controller.abort();clearInterval(timer);};
  },[share.token]);
  return <section className="handoff-card"><img width="148" height="148" src={'/api/tutorialgen/publications/'+share.token+'/qr'} alt="Scan to open this revision on a phone"/>
    <div><small>Published · Revision {share.revision}</small><h3>Open on your phone</h3><a href={share.url}>{share.url}</a></div>
    <section><h3>Learner notes</h3>{error?<p role="alert">{error}</p>:notes.length?notes.map(n=><p key={n.id}><b>{course.steps.find(s=>s.id===n.step)?.title}</b><br/>{n.text}</p>):<p>No notes yet.</p>}</section></section>;
}
