import React, {lazy, Suspense, useState} from 'react';
import {ArrowRight, BookOpen, Check, Clapperboard, Crosshair, ScanLine} from 'lucide-react';
import MobileApp from '../MobileApp.jsx';
import {sampleCover} from './media.js';
import './studio.css';

const Studio = lazy(()=>import('./Studio.jsx'));
const accounts = [
  {id:'jules', name:'Jules', role:'Learner', icon:BookOpen, destination:'Learner workspace'},
  {id:'alex', name:'Alex', role:'Expert', icon:Clapperboard, destination:'Expert Studio'}
];
const sessionKey = 'benchmate.demo.account';
export default function SessionApp() {
  const [account, setAccount] = useState(()=>{try {return accounts.find(a=>a.id === sessionStorage.getItem(sessionKey));} catch {return null;}});
  const [choice,setChoice] = useState(accounts[0]);
  function login(user) {
    try {if(user) sessionStorage.setItem(sessionKey,user.id); else sessionStorage.removeItem(sessionKey);} catch { /* Session remains in memory. */ }
    setAccount(user);
  }
  if(account?.role === 'Expert') return <Suspense fallback={<div className="st-loading" role="status">Opening Expert Studio…</div>}><Studio onExit={()=>login(null)}/></Suspense>;
  if(account) return <MobileApp onSignOut={()=>login(null)}/>;
  return <main className="st-login st-grid">
    <div className="st-login-wrap">
      <div className="st-login-art">
        <img className="st-white-logo" src="/brand/benchmate-wordmark.svg" alt="BenchMate"/>
        <div className="st-blueprint" aria-hidden="true"><div className="st-film layered back"/><div className="st-film layered middle"/><div className="st-film front"><img src={sampleCover} alt=""/><ScanLine/></div></div>
        <div className="st-art-foot"><Crosshair size={17}/> X1 CARBON <span>FOOTAGE / 01</span></div>
      </div>
      <section className="st-login-form">
        <span className="st-kicker">Demo sign-in</span><h1>Welcome to<br/>BenchMate<span>.</span></h1>
        <p>Choose a demo account to open its workspace.</p>
        <div className="st-accounts" role="group" aria-label="Demo accounts">{accounts.map(a=><button key={a.id} className={'st-account ' + (choice===a?'chosen':'')} aria-pressed={choice===a} onClick={()=>setChoice(a)}>
          <span className="st-avatar"><a.icon size={21}/></span><span><strong>{a.name}</strong><small>{a.destination}</small></span><span className="st-radio">{choice===a&&<Check size={13}/>}</span>
        </button>)}</div>
        <button className="st-btn filled st-enter" onClick={()=>login(choice)}>Sign in as {choice.name}<ArrowRight size={18}/></button>
      </section>
    </div>
  </main>;
}
