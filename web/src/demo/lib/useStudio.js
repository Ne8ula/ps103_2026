import { useCallback, useMemo, useRef, useState } from 'react';
import { useProjects, newId, SAMPLE_PROJECT_ID } from './useProjects.js';
import { dur } from './format.js';

const GEN_ORDER = ['ingest', 'perception', 'transcribe', 'gestures', 'candidates', 'segment', 'draft', 'refine', 'compliance', 'questions', 'edit', 'render'];
const STAGE_CALLS = { segment: 'segment_steps', draft: 'draft_step', refine: 'refine_step', questions: 'questions', edit: 'edit_units' };
/** Friendlier names for what each pipeline stage does to the materials. */
export const STAGE_LABELS = {
  ingest: 'Read materials', perception: 'Track hands', transcribe: 'Transcribe speech', gestures: 'Describe actions', candidates: 'Find step breaks',
  segment: 'Split into steps', draft: 'Write instructions', refine: 'Refine steps', compliance: 'Check against SOP', questions: 'Find gaps',
  edit: 'Trim idle footage', render: 'Render annotated video',
};
export const STUDIO_STEPS = ['Project', 'Materials', 'Annotate', 'Questions', 'Publish'];

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Sample materials: the real recording and SOP this demo was generated from. */
export const SAMPLE_MATERIALS = (D) => [
  { id: 'sample-video', kind: 'video', name: 'x1c-steinwipe-livestream.mp4', meta: `${D.raw.channel} · ${D.raw.license} · excerpt ${D.raw.excerpt}`, sample: true },
  { id: 'sample-sop', kind: 'sop', name: 'bambu-x1-replace-nozzle-wiper.md', meta: 'Bambu Lab wiki · SOP', sample: true },
];

export function kindOf(file) {
  if (file.type.startsWith('video/')) return 'video';
  if (/sop|procedure|checklist/i.test(file.name)) return 'sop';
  return 'manual';
}

function stageMeta(D, s) {
  let calls = D.llm_by_task[STAGE_CALLS[s.stage]] || 0;
  if (s.stage === 'compliance') calls = Object.entries(D.llm_by_task).filter(([k]) => k.startsWith('compliance')).reduce((a, [, v]) => a + v, 0);
  return `${dur(s.seconds)}${calls ? ` · ${calls} AI calls` : ''}`;
}

function useStageRun(D) {
  const [stages, setStages] = useState([]);
  const skipRef = useRef(false);
  const run = useCallback(async (timings, onStage) => {
    skipRef.current = false;
    setStages(timings.map((s) => ({ name: STAGE_LABELS[s.stage] || s.stage, meta: stageMeta(D, s), progress: 0 })));
    const sleep = (ms) => new Promise((r) => setTimeout(r, skipRef.current || reduced() ? 0 : ms));
    for (let i = 0; i < timings.length; i++) {
      onStage?.(timings[i].stage);
      const ms = Math.min(1500, Math.max(300, timings[i].seconds * 5));
      for (let k = 1; k <= 8; k++) {
        await sleep(ms / 8);
        setStages((cur) => cur.map((r, j) => (j === i ? { ...r, progress: k / 8 } : r)));
      }
    }
  }, [D]);
  const show = useCallback((timings, progress) => setStages(timings.map((s) => ({ name: STAGE_LABELS[s.stage] || s.stage, meta: stageMeta(D, s), progress }))), [D]);
  return [stages, run, () => { skipRef.current = true; }, show];
}

/** Questions the course can't go live without: open, blocking questions from the AI draft. */
export function useReviewItems(D) {
  return useMemo(() => {
    const steps = D.before.steps.steps;
    const no = (id) => steps.findIndex((s) => s.id === id) + 1 || null;
    const answers = Object.fromEntries(D.answers.map((a) => [a.question_id, a.text]));
    const questions = D.before.questions.questions.filter((q) => q.status === 'open' && q.blocking).map((q) => ({
      id: q.id, stepId: q.step_id, stepNo: q.step_id ? no(q.step_id) : null, title: q.text, why: q.why,
      answerType: q.answer_type, choices: q.choices, suggested: answers[q.id] || '',
    }));
    return { questions, all: questions };
  }, [D]);
}

const genTimings = (D) => GEN_ORDER.map((n) => D.stages.find((s) => s.stage === n)).filter(Boolean);
function rerunTimings(D) {
  const runRec = D.api_log.find((x) => x.path.includes('/runs/'));
  const ran = Object.entries(runRec?.response?.results || {}).filter(([, v]) => v === 'ran').map(([k]) => k);
  return D.rerun_stages.filter((s) => ran.includes(s.stage));
}

/** The already-published demo project: the real X1C run, with the livestream answers filled in as sample data. */
export function sampleProject(D, items) {
  const at = Date.parse('2026-11-12T23:07:41Z');
  return {
    id: SAMPLE_PROJECT_ID, name: 'X1C nozzle wiper install', equipment: 'Bambu Lab X1 Carbon', status: 'published', sample: true,
    step: 4, reached: 4, materials: SAMPLE_MATERIALS(D), annotated: true, applied: 'done',
    decisions: Object.fromEntries(items.questions.filter((q) => q.suggested).map((q) => [q.id, { label: q.suggested, sample: true }])),
    createdAt: at, updatedAt: at, publishedAt: at,
  };
}

/** A saved project reopened after a reload can't be mid-animation: settle half-finished work. */
function settle(rec) {
  if (!rec) return rec;
  if (rec.step === 2 && !rec.annotated) return { ...rec, step: 1 };
  if (rec.applied === 'running') return { ...rec, applied: 'idle', step: 3 };
  return rec;
}

/** Studio: the projects list plus the creation flow for whichever project is open, replayed from the recorded API session. */
export function useStudio(D, items) {
  const PID = D.project_id;
  const M = D.manifest;
  const recorded = (pred) => D.api_log.filter(pred);
  const projects = useProjects(() => sampleProject(D, items));

  const [activeId, setActiveId] = useState(null);
  const [calls, setCalls] = useState([]);
  const [genStages, runGen, skipGen, showGen] = useStageRun(D);
  const [rerunStages, runRerun, skipRerun, showRerun] = useStageRun(D);

  const rec = activeId ? projects.all[activeId] || null : null;
  const step = rec?.step ?? 0;
  const reached = rec?.reached ?? 0;
  const patch = (fields) => activeId && projects.save(activeId, fields);
  const log = useCallback((entry, source) => setCalls((c) => [{ ...entry, source, n: c.length + 1 }, ...c]), []);
  const go = (i) => patch({ step: i, reached: Math.max(reached, i) });

  /** Open a saved project where it stopped. */
  const open = (id) => {
    const saved = projects.get(id);
    const fixed = settle(saved);
    if (fixed !== saved) projects.save(id, fixed);
    if (fixed?.annotated) showGen(genTimings(D), 1); else showGen([], 0);
    if (fixed?.applied === 'done') showRerun(rerunTimings(D), 1); else showRerun([], 0);
    setActiveId(id);
  };
  const startNew = () => { setActiveId(null); showGen([], 0); showRerun([], 0); };

  const createProject = (p) => {
    const id = newId();
    projects.save(id, { ...p, status: 'draft', step: 1, reached: 1, materials: [], annotated: false, decisions: {}, applied: 'idle', createdAt: Date.now() });
    setActiveId(id);
    log({ method: 'GET', path: '/health', status: 200, ...recorded((e) => e.path === '/health')[0] }, 'recorded');
    log({ method: 'POST', path: '/projects', status: 201, request: { name: p.name }, response: { ...M, name: p.name, video: null, documents: [], stages: {} } }, 'emulated');
  };

  const materials = rec?.materials || [];
  const setMaterials = (fn) => patch({ materials: fn(projects.get(activeId)?.materials || []) });
  const addSamples = () => setMaterials((m) => [...SAMPLE_MATERIALS(D).filter((s) => !m.some((x) => x.id === s.id)), ...m]);
  const addFiles = (files) => {
    // Copy now: a FileList is live and empties when the input is reset.
    const added = [...files].map((f, i) => ({ id: `${Date.now()}-${i}`, kind: kindOf(f), name: f.name, meta: `${(f.size / 1e6).toFixed(1)} MB`, sample: false }));
    setMaterials((m) => [...m, ...added]);
  };
  const removeMaterial = (id) => setMaterials((m) => m.filter((x) => x.id !== id));
  const setKind = (id, kind) => setMaterials((m) => m.map((x) => (x.id === id ? { ...x, kind } : x)));

  const annotate = async () => {
    const id = activeId;
    log({ method: 'PUT', path: `/projects/${PID}/video`, status: 200, request: { file: 'x1c-steinwipe-livestream.mp4 (multipart)' }, response: { video: M.video } }, 'emulated');
    log({ method: 'POST', path: `/projects/${PID}/documents`, status: 201, request: { file: 'bambu-x1-replace-nozzle-wiper.md (multipart)' }, response: M.documents[0] }, 'emulated');
    projects.save(id, { step: 2, reached: Math.max(reached, 2) });
    const runId = 'r-demo-generate';
    log({ method: 'POST', path: `/projects/${PID}/runs`, status: 202, request: {}, response: { id: runId, status: 'queued' } }, 'emulated');
    await runGen(genTimings(D), (stage) => log({ method: 'GET', path: `/projects/${PID}/runs/${runId}`, status: 200, response: { id: runId, status: 'running', current_stage: stage } }, 'emulated'));
    log({ method: 'GET', path: `/projects/${PID}/runs/${runId}`, status: 200, response: { id: runId, status: 'done' } }, 'emulated');
    for (const n of ['steps', 'compliance', 'questions']) {
      const e = recorded((x) => x.method === 'GET' && x.path === `/projects/${PID}/${n}`)[0];
      if (e) log(e, 'recorded');
    }
    projects.save(id, { annotated: true });
  };

  const decide = (qid, value) => patch({ decisions: { ...(projects.get(activeId)?.decisions || {}), [qid]: value } });

  const apply = async () => {
    const id = activeId;
    projects.save(id, { applied: 'running' });
    for (const p of recorded((x) => x.method === 'POST' && x.path.includes('/answers'))) log(p, 'recorded');
    const runRec = recorded((x) => x.path.includes('/runs/'))[0];
    await runRerun(rerunTimings(D));
    if (runRec) log(runRec, 'recorded');
    for (const n of ['steps', 'questions', 'compliance']) {
      const e = recorded((x) => x.method === 'GET' && x.path === `/projects/${PID}/${n}`).slice(-1)[0];
      if (e) log(e, 'recorded');
    }
    projects.save(id, { applied: 'done', step: 4, reached: 4 });
  };

  /** Publish the open project; returns its id. */
  const publish = () => {
    log({ method: 'GET', path: `/projects/${PID}/tutorial.mp4`, status: 206, headers: { 'content-type': 'video/mp4' }, response: '(video stream)' }, 'emulated');
    projects.save(activeId, { status: 'published', publishedAt: Date.now() });
    return activeId;
  };

  return {
    projects, rec, step, reached, go, open, startNew, materials, calls, genStages, skipGen, rerunStages, skipRerun,
    annotated: !!rec?.annotated, decisions: rec?.decisions || {}, applied: rec?.applied || 'idle', published: rec?.status === 'published',
    createProject, addSamples, addFiles, removeMaterial, setKind, annotate, decide, apply, publish,
  };
}
