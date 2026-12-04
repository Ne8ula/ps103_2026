import examples from '../assets/chat-examples.json';
import run from '../../../../pipeline/eval/results/rag/runs/chat.x1c-wiper-mod.gemini_gemini-3-flash-preview.json';
import capture from '../../../../pipeline/demo/capture/after.json';
import expertAnswers from '../../../../pipeline/demo/capture/home/x1c-wiper-mod-livestream-a21371/inputs/answers.json';
import repairCatalog from '../../../../pipeline/tutorialgen/prompts/x1c_references.json';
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

const factory=repairCatalog.find(r=>r.source_type==='official');
const factoryPassages={
  x01:'Power off the printer and remove the top glass cover.',
  x03:'Check that the Nozzle Wiper and screws are properly seated.',
  x06:'Move the tool head out of the chip chute for better access to the Nozzle Wiper.',
};
function citation(chunk_id,questionId) {
  const [kind, id] = chunk_id.split(':');
  if (kind === 'step') {
    const action=recordedSteps.find(s=>s.id===id);
    return {chunk_id, step_id:id, doc_name:'Tutorial · '+(titles.get(id)||id),
      quote:[action?.instruction,...(action?.details||[])].filter(Boolean).join(' ')};
  }
  if (kind === 'expert') return {chunk_id, doc_name: 'Expert answer · ' + id,
    quote:expertAnswers.answers.find(a=>a.question_id===id)?.text};
  if(kind==='d01'&&factoryPassages[questionId])return {chunk_id,source:'official',doc_name:factory.title,
    url:factory.url,quote:factoryPassages[questionId]};
  return {chunk_id, doc_name: 'Source document · ' + chunk_id};
}

const x1c = run.rows.filter(row => questionSteps[row.id]).map(row => ({
  step:questionSteps[row.id], question:row.q,
  response: originals.get(row.q)?.response || {answer: row.answer, answerable: row.answerable, step_refs: row.step_refs,
    citations: [...new Set(row.cited)].map(id=>citation(id,row.id))},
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
  const ids=new Set([...members].filter(retained).flatMap(id=>course.research?.by_step?.[id]||[]));
  for(const ref of course.research?.sources||[]){
    if(!ids.has(ref.id)||!ref.excerpt||!ref.question)continue;
    rows.push({question:ref.question,response:{answer:ref.excerpt,answerable:true,step_refs:[],
      citations:[{chunk_id:'repair:'+ref.id,doc_name:ref.title,url:ref.url,source:ref.kind,
        source_type:ref.source_type,quote:ref.excerpt}]}});
  }
  function fromGuide(question, answer, label, step) {
    if (!answer?.trim() || rows.some(row=>row.question===question)) return;
    rows.push({question,response:{answer,answerable:true,step_refs:step?[step]:[],
      citations:[{chunk_id:step||task.id,doc_name:label,quote:answer}]}});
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
