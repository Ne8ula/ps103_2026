import {projectFromArtifacts} from './model.js';
import {applyLearnerPlan} from './learnerPlan.js';
const root = '/api/tutorialgen';
export const publicDemo = import.meta.env?.VITE_PUBLIC_DEMO === 'true';
export async function request(path, options = {}) {
  if (publicDemo) throw new Error('Live processing requires an invitation. Use the sample materials in this public demo.');
  const response = await fetch(root + path, options);
  const body = await response.json().catch(()=>null);
  if (!response.ok || !body) {
    const detail = body?.detail;
    const error=new Error(typeof detail === 'string' ? detail : 'The tutorial service is unavailable. Start the Python service, then try again.');
    error.status=response.ok&&!body?503:response.status;
    throw error;
  }
  return body;
}
export const projectPath = id => '/projects/' + encodeURIComponent(id);
export const post = body => ({method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
export const referenceAccept = '.pdf,.docx,.md,.txt,.stl,.obj,.png,.jpg,.jpeg,.webp';
export function materialKind(file) {
  if (/\.(stl|obj)$/i.test(file.name)) return 'cad';
  if (/\.(png|jpe?g|webp)$/i.test(file.name)) return 'photo';
  if (file.type.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(file.name)) return 'video';
  return /sop|procedure|checklist/i.test(file.name) ? 'sop' : 'manual';
}
export function uploadMaterial(id, file, kind=materialKind(file)) {
  const endpoint = kind === 'video' ? 'video' : ['cad','photo'].includes(kind) ? 'references' : 'documents';
  return upload(projectPath(id)+'/'+endpoint, file, kind==='video'?'PUT':'POST');
}
export async function upload(path, file, method) {
  const body = new FormData();
  body.append('file', file);
  return request(path, {method, body});
}
export async function importProject(id) {
  const path = projectPath(id);
  const get = name => request(path + '/' + name);
  const project = await request(path);
  const optional = async (endpoint, stage) => project.stages[stage]?.status === 'done' ? get(endpoint) : null;
  const [meta, steps, edl, compliance, questions, answers, transcript] = await Promise.all([
    get('meta'),get('steps'),optional('edl','edit'),optional('compliance','compliance'),optional('questions','questions'),get('answers'),optional('transcript','transcribe')
  ]);
  const draft = projectFromArtifacts({id, title:project.name, meta, steps, edl, compliance, questions, answers, transcript,
    video:root + path + '/files/' + meta.video_path});
  draft.steps.forEach((s,i)=>{
    const frame = steps.steps[i].keyframe_paths?.[0];
    if (frame) s.thumbnail = root + path + '/files/' + frame;
  });
  const [tutorial,research]=await Promise.all([
    project.has_tutorial && !project.stages.render ? get('tutorial') : optional('tutorial','render'),
    project.stages.draft?.status==='done'?get('files/draft/repair-sources.json').catch(error=>{
      if(error.status===404)return null;
      throw error;
    }):null,
  ]);
  if(research?.sources?.length||research?.checks?.length){
    draft.research=research;
    draft.steps.forEach(s=>{s.sourceIds=research.by_step?.[s.sourceId]||[];});
    if(tutorial?.learner_guide)tutorial.learner_guide.research=research;
  }
  return applyLearnerPlan(draft,tutorial?.learner_guide,name=>root+path+'/files/render/visuals/'+encodeURIComponent(name));
}
