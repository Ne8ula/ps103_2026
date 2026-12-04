// Sends recorded hand poses to the tutorialgen API, one "attempt" each time the learner starts a step.
// Attempts queue here while the server is unreachable and are sent in order once it is back.
// Chat UIs and other front ends use `learnerHands` below.
import { publicDemo } from '../../../src/studio/api.js';

const API = '/api/tutorialgen';           // proxied to `python -m tutorialgen serve` (vite.config.js)
const CHUNK = 150;
const MAX_QUEUED = 15 * 60 * 10;          // keep at most ~10 minutes of unsent frames
const MIN_ATTEMPT_S = 1.5;                // a step merely passed through is not an attempt

async function call(path, options) {
  const res = await fetch(API + path, { headers: { 'content-type': 'application/json' }, ...options });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  return res.status === 204 ? null : res.json();
}

const storageKey = (projectId) => `benchmate-hand-session-${projectId}`;
const read = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch { /* private mode */ } };

export class PoseLog {
  constructor(projectId, onStatus = () => {}) {
    this.projectId = projectId;
    this.base = `/projects/${projectId}/learner/sessions`;
    this.sessionId = publicDemo ? null : read(storageKey(projectId));
    this.verified = false;
    this.queue = [];                       // [{ stepId, aspect, segment, frames, startedAt }]
    this.sent = 0;
    this.onStatus = onStatus;
    this.busy = null;
    this.listeners = new Set();            // live subscribers (learnerHands.subscribe)
    this.stream = null;                    // the camera's MediaStream while it is on
  }

  publish(event) {
    this.listeners.forEach((listener) => { try { listener(event); } catch (error) { console.error(error); } });
  }

  /** The learner started a step (or restarted it): frames from now on belong to a new attempt. */
  startAttempt(step, aspect) {
    this.queue.push({ step, aspect, segment: null, frames: [], startedAt: performance.now() });
    return this.flush();
  }

  /** A processed camera frame; capturedAt is when it was taken (performance.now()). */
  add(hands, capturedAt = performance.now()) {
    if (publicDemo) return;
    const current = this.queue[this.queue.length - 1];
    if (!current || capturedAt < current.startedAt) return;     // taken before this attempt began
    current.frames.push({ t: Math.round(capturedAt - current.startedAt) / 1000, hands });
    let queued = this.queue.reduce((n, a) => n + a.frames.length, 0);
    while (queued > MAX_QUEUED) { this.queue.find((a) => a.frames.length).frames.shift(); queued -= 1; }
  }

  current() {
    return this.queue[this.queue.length - 1] || null;
  }

  /** Send everything queued. Safe to call at any time; calls share one send. */
  flush() {
    this.busy ||= this.send().finally(() => { this.busy = null; });
    return this.busy;
  }

  async ensureSession(aspect) {
    if (this.sessionId && !this.verified) {
      try { await call(`${this.base}/${this.sessionId}`); this.verified = true; }
      catch (error) { if (error.status !== 404) throw error; this.sessionId = null; }
    }
    if (!this.sessionId) {
      const s = await call(this.base, { method: 'POST', body: JSON.stringify({ aspect }) });
      this.sessionId = s.id;
      this.verified = true;
      write(storageKey(this.projectId), s.id);
    }
  }

  async send() {
    if (publicDemo) { this.queue.splice(0, this.queue.length - 1); if (this.queue[0]) this.queue[0].frames = []; return; }   // no server: keep nothing
    try {
      let i = 0;
      while (i < this.queue.length) {
        const attempt = this.queue[i];
        const isCurrent = () => this.queue.indexOf(attempt) === this.queue.length - 1;
        const long = (attempt.frames[attempt.frames.length - 1]?.t ?? 0) >= MIN_ATTEMPT_S;
        if (!attempt.segment && !long) {            // too short so far: wait if current, drop if passed through
          if (isCurrent()) i += 1; else this.queue.splice(i, 1);
          continue;
        }
        await this.ensureSession(attempt.aspect);
        attempt.segment ||= await call(`${this.base}/${this.sessionId}/steps`, { method: 'POST', body: JSON.stringify(attempt.step) });
        do {
          const frames = attempt.frames.slice(0, CHUNK);
          if (!frames.length) break;
          const segment = await call(`${this.base}/${this.sessionId}/frames`, { method: 'POST', body: JSON.stringify({ segment_id: attempt.segment.id, frames }) });
          attempt.frames.splice(0, frames.length);
          this.sent += frames.length;
          attempt.segment = segment;
        } while (attempt.frames.length >= CHUNK || (!isCurrent() && attempt.frames.length));
        if (isCurrent()) { i += 1; } else { this.queue.splice(i, 1); }
      }
      this.onStatus({ online: true, sent: this.sent, attempt: this.current()?.segment?.attempt });
    } catch (error) {
      if (error.status === 404) { this.sessionId = null; this.verified = false; write(storageKey(this.projectId), null); this.queue.forEach((a) => { a.segment = null; }); }
      this.onStatus({ online: false, sent: this.sent, error: error.message });
    }
  }

  async context(stepId, taskId) {
    await this.flush();
    if (!this.sessionId) throw new Error('No hand data has reached the server yet.');
    const params = new URLSearchParams();
    if (stepId) params.set('step_id', stepId);
    if (taskId) params.set('task_id', taskId);
    return call(`${this.base}/${this.sessionId}/hand-context?${params}`);
  }

  /** Delete the learner's recorded hand data, here and on the server. */
  async erase() {
    await this.busy;
    this.queue = [];
    this.sent = 0;
    if (this.sessionId) {
      try { await call(`${this.base}/${this.sessionId}`, { method: 'DELETE' }); }
      catch (error) { if (error.status !== 404) throw error; }
    }
    this.sessionId = null;
    write(storageKey(this.projectId), null);
    this.onStatus({ online: true, sent: 0 });
  }
}

const logs = new Map();
export function poseLog(projectId) {
  if (!logs.has(projectId)) logs.set(projectId, new PoseLog(projectId));
  return logs.get(projectId);
}

/** For the learner chat: send the latest poses, then get the session id to put in the question. */
export const learnerHands = {
  /** null when the learner has not used the camera. */
  async sessionId(projectId) {
    const log = poseLog(projectId);
    await log.flush();
    return log.sessionId;
  },
  context: (projectId, stepId) => poseLog(projectId).context(stepId),
  /** Whether a question would carry hand data. */
  has: (projectId) => Boolean(poseLog(projectId).sessionId),
  /** Every tracked camera frame as it happens: { time, stepId, recording, hands }. Returns unsubscribe. */
  subscribe(projectId, listener) {
    const log = poseLog(projectId);
    log.listeners.add(listener);
    return () => log.listeners.delete(listener);
  },
  /** The camera's MediaStream while it is on, else null. Video stays in the browser. */
  stream: (projectId) => poseLog(projectId).stream,
};
