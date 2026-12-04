import { useEffect, useState } from 'react';
import { Camera, CameraOff, RotateCcw, Trash2 } from 'lucide-react';
import { Badge, Button, Disclosure } from '../ui';
import { useHandCamera } from './useHandCamera.js';
import { publicDemo } from '../../../src/studio/api.js';
import './vision.css';

/**
 * The learner practises in front of their camera: live hand overlay on a mirrored preview, and the
 * hand poses recorded per step attempt for the assistant. Video stays in the browser.
 *
 * step: the step or task the learner is on   number/total: for the label
 * paused: keep drawing, but do not record (while the learner types a question)
 * active: false when this view is hidden (the camera turns off)
 * onStateChange({ on, holdAtStepEnd })
 */
export function PracticeCamera({ projectId, step, number, total, active = true, paused = false, onStateChange }) {
  const stepId = step.sourceId || step.id;
  const cam = useHandCamera(projectId, { step_id: stepId, task_id: step.id, members: step.members || [], title: step.title }, paused);
  const [hold, setHold] = useState(true);
  const [seen, setSeen] = useState(null);
  const [asking, setAsking] = useState(false);
  const on = cam.phase === 'on';

  useEffect(() => { onStateChange?.({ on, holdAtStepEnd: on && hold }); }, [on, hold, onStateChange]);
  useEffect(() => { if (!active && cam.phase !== 'off') cam.stop(); }, [active, cam]);
  useEffect(() => { setSeen(null); }, [step.id]);

  const preview = async () => {
    setAsking(true);
    try { setSeen(await cam.log.context(stepId, step.id)); }
    catch (e) { setSeen({ text: `Not available: ${e.message}` }); }
    finally { setAsking(false); }
  };

  return (
    <section className={`vx ${on ? 'is-on' : ''}`} aria-label="Practice with your camera">
      <header className="vx__head">
        <div>
          <h3 className="vx__title">Your hands</h3>
          <p className="vx__sub">{on ? `${publicDemo ? 'Tracking' : 'Recording'} step ${number} of ${total}` : 'Practise the step in front of your camera.'}</p>
        </div>
        {cam.phase === 'off'
          ? <Button size="sm" icon={Camera} onClick={cam.start}>Turn camera on</Button>
          : <Button size="sm" variant="secondary" icon={CameraOff} onClick={cam.stop}>Stop</Button>}
      </header>

      {cam.error && <p className="vx__error" role="alert">{cam.error}</p>}

      <div className="vx__stage" hidden={cam.phase === 'off'}>
        <video ref={cam.video} className="vx__video" muted playsInline />
        <canvas ref={cam.canvas} className="vx__overlay" />
        {cam.phase === 'starting' && <p className="vx__loading">Starting the camera and hand tracker…</p>}
      </div>

      {on && (
        <div className="vx__row" aria-live="polite">
          <Badge tone={cam.live.hands ? 'ok' : 'warn'}>{cam.live.hands ? `${cam.live.hands} hand${cam.live.hands > 1 ? 's' : ''} in view` : 'Bring your hands into view'}</Badge>
          <Badge tone="neutral"><span className="mono">{Math.floor(cam.live.seconds)} s</span> on this step{cam.server.attempt > 1 ? ` · attempt ${cam.server.attempt}` : ''}</Badge>
          <Badge tone={cam.server.online || publicDemo ? 'neutral' : 'crit'}>{publicDemo ? 'Preview only: nothing is sent' : cam.server.online ? 'Assistant can see your hand data' : 'Assistant offline: keeping data here'}</Badge>
          {cam.live.fps > 0 && cam.live.fps < 5 && <Badge tone="warn">Tracking is slow on this device ({cam.live.fps.toFixed(1)} per second)</Badge>}
          <span className="vx__spacer" />
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={cam.restartStep}>Start this step again</Button>
        </div>
      )}

      {on && (
        <label className="vx__check">
          <input type="checkbox" checked={hold} onChange={(e) => setHold(e.target.checked)} />
          Pause the tutorial at the end of each step
        </label>
      )}

      <p className="vx__privacy">{publicDemo ? 'Video and hand positions stay in this browser.' : "Video stays in this browser. Only hand positions are sent, and they're kept so the assistant can look back at earlier steps. When you ask a question, a text description of your hands goes to the assistant's AI model."}</p>

      {!publicDemo && (on || cam.log.sessionId || cam.log.current()) && (
        <Disclosure summary="What the assistant sees about your hands">
          <div className="vx__row">
            <Button size="sm" variant="secondary" onClick={preview} disabled={asking}>{asking ? 'Reading…' : 'Show for this step'}</Button>
            <Button size="sm" variant="ghost" icon={Trash2} onClick={async () => {
              cam.stop();
              try { await cam.log.erase(); setSeen(null); }
              catch { setSeen({ text: 'Could not delete the saved session. Reconnect to the server and try again.' }); }
            }}>Delete my hand data</Button>
          </div>
          {seen && <pre className="vx__context">{seen.text}</pre>}
        </Disclosure>
      )}
    </section>
  );
}
