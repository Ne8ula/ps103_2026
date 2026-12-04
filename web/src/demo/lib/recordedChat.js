import examples from '../assets/chat-examples.json';
import run from '../../../../pipeline/eval/results/rag/runs/chat.x1c-wiper-mod.gemini_gemini-3-flash-preview.json';
import capture from '../../../../pipeline/demo/capture/after.json';
import {sampleProject} from './chat.js';

export const recordedSteps = capture.steps.steps;
const titles = new Map(recordedSteps.map(step => [step.id, step.title]));
const originals = new Map(examples.filter(row => row.project === sampleProject).map(row => [row.request.question, row]));

// Assign the question to the action where the learner needs it. An answer
// can cite other actions as evidence without becoming a prompt on those tasks.
const questionSteps = {
  x01:'s01', x03:'s20', x06:'s02', x08:'s05', x09:'s06', x10:'s12', x11:'s11',
  x12:'s16', x13:'s16', x14:'s15', x15:'s14', x16:'s08', x17:'s22', x18:'s22',
  x19:'s17', x21:'s05', x22:'s11',
};

function citation(chunk_id) {
  const [kind, id] = chunk_id.split(':');
  if (kind === 'step') return {chunk_id, step_id: id, doc_name: 'Tutorial · ' + (titles.get(id) || id)};
  if (kind === 'expert') return {chunk_id, doc_name: 'Expert answer · ' + id};
  return {chunk_id, doc_name: 'Source document · ' + chunk_id};
}

const x1c = run.rows.filter(row => questionSteps[row.id]).map(row => ({
  step:questionSteps[row.id], question:row.q,
  response: originals.get(row.q)?.response || {answer: row.answer, answerable: row.answerable, step_refs: row.step_refs,
    citations: [...new Set(row.cited)].map(citation)},
}));

export function questionsForTask(course, projectId, index, clips, sourceSteps) {
  const task=course.steps[index];
  const members=new Set(task.members || [task.sourceId || task.id]);
  function retained(id) {
    if (!members.has(id)) return false;
    const source=sourceSteps.find(s=>s.id===id);
    return !source || clips.some(([a,b])=>a<source.end && b>source.start);
  }
  const rows=projectId===sampleProject ? x1c.filter(row=>retained(row.step)) :
    examples.filter(row=>row.project===projectId && !row.request.history.length && retained(row.request.step_id))
      .map(row=>({question:row.request.question,response:row.response}));
  function fromGuide(question, answer, label, step) {
    if (!answer?.trim() || rows.some(row=>row.question===question)) return;
    rows.push({question,response:{answer,answerable:true,step_refs:step?[step]:[],
      citations:[{chunk_id:step||task.id,doc_name:label}]}});
  }
  for (const q of course.questions||[]) {
    if (retained(q.step_id)) fromGuide(q.text,course.answers?.[q.id],'Expert answer · '+task.title,q.step_id);
  }
  fromGuide('What should I do in this task?',task.instruction,'Task instructions · '+task.title);
  fromGuide('What tools do I need?',task.tools?.join(', '),'Tools · '+task.title);
  fromGuide('What precautions should I take?',task.cautions?.join(' '),'Precautions · '+task.title);
  fromGuide('How can I tell when this task is complete?',task.expected_result,'Completion check · '+task.title);
  return rows;
}
