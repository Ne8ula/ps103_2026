import {useEffect, useRef, useState} from 'react';
import {comparePractice, practiceFrame} from './actionCheck.js';
import {publicDemo} from '../../../src/studio/api.js';

export function useActionCheck({on, paused, waiting, projectId, step, source, clips, video, onMatch}) {
  const frames = useRef([]);
  const finished = useRef(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    frames.current = [];
    finished.current = false;
    setResult(null);
  }, [on, step.id, retry]);

  useEffect(() => {
    if (publicDemo || !on || paused) return;
    // Keep a short rolling sequence. A retry starts with fresh views of the repair.
    const sample = () => {
      const frame = practiceFrame(video.current);
      if (frame) frames.current = [...frames.current.slice(-11), frame];
    };
    sample();
    const timer = setInterval(sample, 850);
    return () => clearInterval(timer);
  }, [on, paused, step.id, video, retry]);

  useEffect(() => {
    if (!on || !waiting) { finished.current=false; setResult(null); return; }
    if (paused || finished.current) return;
    if (publicDemo) { setResult({message:'Camera checks require the connected Studio.'}); return; }
    const controller = new AbortController();
    let timer, timeout;
    const run = async () => {
      if (frames.current.length < 4) {
        setResult({message:'Keep the repair in view…', busy:true});
        timer = setTimeout(run, 400);
        return;
      }
      setResult({message:'Comparing with the expert…', busy:true});
      timeout = setTimeout(() => { controller.abort(); finished.current=true; setResult({message:'Camera check timed out.'}); }, 105000);
      try {
        const started=performance.now();
        const verdict = await comparePractice({projectId, step, source, clips, frames:frames.current, signal:controller.signal});
        if (controller.signal.aborted) return;
        finished.current=true;
        if (verdict.status === 'matched') onMatch(step.id,verdict.observation,Math.round(performance.now()-started));
        else setResult({kind:'unconfirmed',message:verdict.observation || 'Action unclear. Show the part and retry.'});
      } catch {
        if (!controller.signal.aborted) { finished.current=true; setResult({message:'Camera check unavailable.'}); }
      } finally { clearTimeout(timeout); }
    };
    run();
    return () => { controller.abort(); clearTimeout(timer); clearTimeout(timeout); };
  }, [on, paused, waiting, projectId, step, source, clips, retry, onMatch]);

  return {result, retry:() => setRetry(n=>n+1)};
}
