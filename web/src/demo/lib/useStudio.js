import { useCallback, useRef, useState } from 'react';
import { dur } from './format.js';

const GEN_ORDER = ['ingest', 'perception', 'transcribe', 'gestures', 'candidates', 'segment', 'draft', 'refine', 'compliance', 'questions', 'edit', 'render'];
const STAGE_CALLS = { segment: 'segment_steps', draft: 'draft_step', refine: 'refine_step', questions: 'questions', edit: 'edit_units' };
export const STUDIO_STEPS = ['Upload', 'Generate', 'Review', 'Answer', 'Publish'];

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function stageMeta(D, s) {
  let calls = D.llm_by_task[STAGE_CALLS[s.stage]] || 0;
  if (s.stage === 'compliance') calls = Object.entries(D.llm_by_task).filter(([k]) => k.startsWith('compliance')).reduce((a, [, v]) => a + v, 0);
  return `${dur(s.seconds)}${calls ? ` · ${calls} LLM` : ''}`;
}

/** Animated pipeline stages: returns [stages, run(timings, onStage), skip]. */
function useStageRun(D) {
  const [stages, setStages] = useState([]);
  const skipRef = useRef(false);
  const run = useCallback(async (timings, onStage) => {
    skipRef.current = false;
    const rows = timings.map((s) => ({ name: s.stage, meta: stageMeta(D, s), progress: 0 }));
    setStages(rows);
    const sleep = (ms) => new Promise((r) => setTimeout(r, skipRef.current || reduced() ? 0 : ms));
    for (let i = 0; i < timings.length; i++) {
      onStage?.(timings[i].stage);
      const ms = Math.min(1600, Math.max(300, timings[i].seconds * 5));
      for (let k = 1; k <= 8; k++) {
        await sleep(ms / 8);
        setStages((cur) => cur.map((r, j) => (j === i ? { ...r, progress: k / 8 } : r)));
      }
    }
  }, [D]);
  return [stages, run, () => { skipRef.current = true; }];
}

/** All state for the expert studio flow, replayed from the recorded API session. */
export function useStudio(D) {
  const PID = D.project_id;
  const M = D.manifest;
  const recorded = (pred) => D.api_log.filter(pred);

  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [calls, setCalls] = useState([]);
  const [genDone, setGenDone] = useState(false);
  const [sent, setSent] = useState('idle'); // idle | running | done
  const [genStages, runGen, skipGen] = useStageRun(D);
  const [rerunStages, runRerun, skipRerun] = useStageRun(D);

  const log = useCallback((entry, source) => setCalls((c) => [{ ...entry, source, n: c.length + 1 }, ...c]), []);
  const go = useCallback((i) => { setStep(i); setReached((r) => Math.max(r, i)); }, []);

  const create = async (name) => {
    log({ method: 'GET', path: '/health', status: 200, ...recorded((e) => e.path === '/health')[0] }, 'recorded');
    const created = { ...M, name, video: null, documents: [], stages: {}, active_run_id: null };
    log({ method: 'POST', path: '/projects', status: 201, request: { name }, response: created }, 'emulated');
    log({ method: 'PUT', path: `/projects/${PID}/video`, status: 200, request: { file: 'x1c-steinwipe-livestream.mp4 (multipart)' }, response: { ...created, video: M.video } }, 'emulated');
    log({ method: 'POST', path: `/projects/${PID}/documents`, status: 201, request: { file: 'bambu-x1-replace-nozzle-wiper.md (multipart)' }, response: M.documents[0] }, 'emulated');
    go(1);
    const runId = 'r-demo-generate';
    log({ method: 'POST', path: `/projects/${PID}/runs`, status: 202, request: {}, response: { id: runId, project_id: PID, status: 'queued' } }, 'emulated');
    const timings = GEN_ORDER.map((n) => D.stages.find((s) => s.stage === n)).filter(Boolean);
    await runGen(timings, (stage) => log({ method: 'GET', path: `/projects/${PID}/runs/${runId}`, status: 200, response: { id: runId, status: 'running', current_stage: stage } }, 'emulated'));
    log({ method: 'GET', path: `/projects/${PID}/runs/${runId}`, status: 200, response: { id: runId, status: 'done' } }, 'emulated');
    setGenDone(true);
  };

  const review = () => {
    for (const n of ['steps', 'compliance', 'questions']) {
      const e = recorded((x) => x.method === 'GET' && x.path === `/projects/${PID}/${n}`)[0];
      if (e) log(e, 'recorded');
    }
    go(2);
  };

  const answer = () => {
    const e = recorded((x) => x.method === 'GET' && x.path.startsWith(`/projects/${PID}/questions?status=open`))[0];
    if (e) log(e, 'recorded');
    go(3);
  };

  const send = async () => {
    setSent('running');
    for (const p of recorded((x) => x.method === 'POST' && x.path.includes('/answers'))) log(p, 'recorded');
    const runRec = recorded((x) => x.path.includes('/runs/'))[0];
    const ran = Object.entries(runRec?.response?.results || {}).filter(([, v]) => v === 'ran').map(([k]) => k);
    await runRerun(D.rerun_stages.filter((s) => ran.includes(s.stage)));
    if (runRec) log(runRec, 'recorded');
    for (const n of ['steps', 'questions', 'compliance']) {
      const e = recorded((x) => x.method === 'GET' && x.path === `/projects/${PID}/${n}`).slice(-1)[0];
      if (e) log(e, 'recorded');
    }
    setSent('done');
  };

  const publish = () => {
    log({ method: 'GET', path: `/projects/${PID}/tutorial.mp4`, status: 206, headers: { 'content-type': 'video/mp4' }, response: '(video stream)' }, 'emulated');
    go(4);
  };

  return { step, reached, go, calls, genStages, genDone, skipGen, rerunStages, skipRerun, sent, create, review, answer, send, publish };
}
