// Camera on -> track hands -> draw them over the preview -> record them against the learner's step.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createHandTracker } from './handTracker.js';
import { drawHands } from './drawHands.js';
import { poseLog } from './poseLog.js';

const SAMPLE_MS = 1000 / 15;              // the rate the tutorial video is sampled at
const SEND_MS = 1000;

export function useHandCamera(projectId, task, paused = false) {
  const taskId = task.task_id;
  const video = useRef(null);
  const canvas = useRef(null);
  const stream = useRef(null);
  const generation = useRef(0);
  const tracker = useRef(null);
  const loop = useRef(0);
  const sender = useRef(0);
  const step = useRef(task);
  const hold = useRef(paused);
  hold.current = paused;
  const [phase, setPhase] = useState('off');           // off | starting | on
  const [error, setError] = useState(null);
  const [live, setLive] = useState({ hands: 0, seconds: 0, fps: 0 });
  const [server, setServer] = useState({ online: true, sent: 0 });
  const log = poseLog(projectId);
  log.onStatus = setServer;
  step.current = task;

  const aspect = () => (video.current?.videoWidth || 16) / (video.current?.videoHeight || 9);

  const stop = useCallback(() => {
    generation.current += 1;
    cancelAnimationFrame(loop.current);
    clearInterval(sender.current);
    tracker.current?.close();
    tracker.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    log.stream = null;
    if (video.current) video.current.srcObject = null;
    canvas.current?.getContext('2d').clearRect(0, 0, canvas.current.width, canvas.current.height);
    setPhase('off');
    log.flush();
  }, [log]);

  const start = useCallback(async () => {
    const attempt = ++generation.current;
    setError(null);
    setPhase('starting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open the camera here. Use localhost or https.');
      const media = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
      if (attempt !== generation.current) { media.getTracks().forEach(t => t.stop()); return; }
      log.stream = stream.current = media;
      const v = video.current;
      v.srcObject = stream.current;
      await v.play();
      if (attempt !== generation.current) return;
      const times = [];                                   // of recent results, for the frame rate shown
      const onHands = (hands, capturedAt) => {
        drawHands(canvas.current, hands);
        if (!hold.current) log.add(hands, capturedAt);
        log.publish({ time: capturedAt, stepId: step.current.step_id, recording: !hold.current, hands });
        times.push(capturedAt);
        while (times.length > 1 && capturedAt - times[0] > 2000) times.shift();
        const attempt = log.current();
        setLive({ hands: hands.length, seconds: attempt ? (performance.now() - attempt.startedAt) / 1000 : 0,
          fps: times.length > 1 ? ((times.length - 1) * 1000) / (capturedAt - times[0]) : 0 });
      };
      const created = await createHandTracker({ onHands, onError: (message) => {
        if (attempt !== generation.current) return;
        stop();
        setError(`Hand tracking stopped: ${message}`);
      } });
      if (attempt !== generation.current) { created.close(); return; }
      tracker.current = created;
      canvas.current.width = v.videoWidth;
      canvas.current.height = v.videoHeight;
      log.startAttempt(step.current, aspect());
      let last = 0;
      const tick = (now) => {
        loop.current = requestAnimationFrame(tick);
        if (now - last < SAMPLE_MS - 4 || v.readyState < 2 || created.busy) return;
        last = now;
        created.send(v, performance.now());
      };
      loop.current = requestAnimationFrame(tick);
      sender.current = setInterval(() => log.flush(), SEND_MS);
      setPhase('on');
    } catch (e) {
      if (attempt !== generation.current) return;
      stop();
      setError(e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in the address bar and try again.'
        : e.name === 'NotFoundError' ? 'No camera was found on this device.' : e.message);
    }
  }, [log, stop]);

  const restartStep = useCallback(() => log.startAttempt(step.current, aspect()), [log]);

  // Moving to another step (forward or back) starts a new attempt; earlier ones are kept.
  const recorded = useRef(taskId);
  useEffect(() => {
    if (phase === 'on' && recorded.current !== taskId) restartStep();
    recorded.current = taskId;
  }, [taskId, phase, restartStep]);

  useEffect(() => stop, [stop]);

  return { video, canvas, phase, error, live, server, start, stop, restartStep, log };
}
