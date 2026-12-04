import examples from '../assets/chat-examples.json';
import run from '../../../../pipeline/eval/results/rag/runs/chat.x1c-wiper-mod.gemini_gemini-3-flash-preview.json';
import capture from '../../../../pipeline/demo/capture/after.json';
import {sampleProject} from './chat.js';

export const recordedSteps = capture.steps.steps;
const titles = new Map(recordedSteps.map(step => [step.id, step.title]));
const originalQuestions = new Set(examples.filter(row => row.project === sampleProject).map(row => row.request.question));

function citation(chunk_id) {
  const [kind, id] = chunk_id.split(':');
  if (kind === 'step') return {chunk_id, step_id: id, doc_name: 'Tutorial · ' + (titles.get(id) || id)};
  if (kind === 'expert') return {chunk_id, doc_name: 'Expert answer · ' + id};
  return {chunk_id, doc_name: 'Source document · ' + chunk_id};
}

// The evaluation logged source IDs, answer text and step references. The four
// original exchanges also include source quotations, so keep those in full.
const x1c = run.rows.filter(row => !originalQuestions.has(row.q)).map(row => ({
  project: sampleProject, course: 'X1C wiper',
  request: {question: row.q, history: row.id === 'x20' ? [{role:'user', text:run.rows.find(r => r.id === 'x08').q}] : []},
  response: {answer: row.answer, answerable: row.answerable, step_refs: row.step_refs,
    citations: [...new Set(row.cited)].map(citation)},
}));

export const recordedQuestions = [...examples, ...x1c];
