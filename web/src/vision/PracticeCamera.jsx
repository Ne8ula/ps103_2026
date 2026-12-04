import {useEffect, useState} from 'react';
import {Camera, CameraOff, SkipForward, Trash2} from 'lucide-react';
import {Button, Disclosure} from '../ui';
import {useHandCamera} from './useHandCamera.js';
import {Verdict} from './Verdict.jsx';
import {useActionCheck} from './useActionCheck.js';
import {publicDemo} from '../../../src/studio/api.js';
import './vision.css';

export function PracticeCamera({projectId, step, clips, source, active, paused, waiting, canOverride, receipt,
  onStateChange, onMatch, onOverride}) {
  const stepId = step.sourceId || step.id;
  const cam = useHandCamera(projectId, {step_id:stepId, task_id:step.id, members:step.members || [], title:step.title}, paused);
  const on = cam.phase === 'on';
  const check = useActionCheck({on, paused, waiting, projectId, step, source, clips, video:cam.video, onMatch});
  const [seen, setSeen] = useState(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => { onStateChange(on); }, [on, onStateChange]);
  useEffect(() => { if (!active) cam.stop(); }, [active, cam.stop]);
  useEffect(() => { setSeen(null); }, [step.id]);

  async function preview() {
    setAsking(true);
    try { setSeen(await cam.log.context(stepId, step.id)); }
    catch { setSeen({text:'Hand data unavailable.'}); }
    finally { setAsking(false); }
  }
  async function erase() {
    cam.stop();
    try { await cam.log.erase(); setSeen(null); }
    catch { setSeen({text:'Reconnect to delete this session.'}); }
  }
  return <section className={'vx'+(on?' is-on':'')} aria-label="Practice with your camera">
    <div className="vx__stage" hidden={cam.phase==='off'}>
      <video ref={cam.video} className="vx__video" muted playsInline/>
      <canvas ref={cam.canvas} className="vx__overlay"/>
      {on && <span className="vx__tracking">{cam.handCount ? `${cam.handCount} hand${cam.handCount===1?'':'s'} in view` : 'Show your working hand'}</span>}
      {cam.phase==='starting' && <p className="vx__loading">Starting camera…</p>}
    </div>
    <div className="vx__head"><h3 className="vx__title">Your camera</h3>
      {cam.phase==='off' ? <Button size="sm" icon={Camera} onClick={cam.start}>Turn camera on</Button>
        : <Button size="sm" variant="secondary" icon={CameraOff} onClick={cam.stop}>Stop</Button>}
    </div>
    {cam.error && <p className="vx__error" role="alert">{cam.error}</p>}
    {cam.phase==='off' && <p className="vx__privacy">{publicDemo ? 'Camera preview stays on this device.' :
      'Camera checks send practice stills to the Studio host. Chat uses saved hand positions.'}</p>}
    {waiting && check.result ? check.result.kind==='unconfirmed'
      ? <Verdict kind="unconfirmed" title="Action not confirmed" message={check.result.message}/>
      : <p className="vx__status" role="status">{check.result.message}</p>
      : receipt&&<Verdict kind={receipt.kind} title={receipt.title} message={receipt.message}/>}
    {on && canOverride && <div className="vx__row">
      {waiting && check.result && !check.result.busy && !publicDemo &&
        <Button size="sm" onClick={()=>{cam.restartStep();check.retry();}}>Retry check</Button>}
      <Button size="sm" variant="secondary" icon={SkipForward} onClick={onOverride}>Override</Button>
    </div>}
    {!publicDemo && (on || cam.log.sessionId || cam.log.current()) &&
      <Disclosure summary="Hand data"><div className="vx__row">
        <Button size="sm" variant="secondary" disabled={asking} onClick={preview}>{asking?'Loading…':'Show for this step'}</Button>
        <Button size="sm" variant="ghost" icon={Trash2} onClick={erase}>Delete my hand data</Button>
      </div>{seen && <pre className="vx__context">{seen.text}</pre>}</Disclosure>}
  </section>;
}
