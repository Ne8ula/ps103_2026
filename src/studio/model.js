export const SAMPLE = 'sample-x1-carbon';
export const timecode = seconds => {
  const t = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
};

export function projectFromArtifacts({id, title, meta, steps, edl, compliance, questions, answers, transcript, video}) {
  const edits = new Map((edl?.steps || []).map(s => [s.step_id, s.units]));
  const notes = new Map((compliance?.steps || []).map(s => [s.step_id, s.notes]));
  return {
    id, title, duration: meta.duration, excerptStart:meta.excerpt_start||0, video, revision: 0,
    steps: steps.steps.map(s => ({
      id: s.id, sourceId: s.id, start: s.start, end: s.end,
      title: s.title, instruction: s.instruction, details: s.details || [],
      tools:s.tools || [], materials:s.materials || [], expected_result:s.expected_result, user_supplied:s.user_supplied || [],
      cautions: s.cautions || [], notes: notes.get(s.id) || [],
      captions: (s.substeps || []).map(({start,end,caption})=>({start,end,caption})),
      units: (edits.get(s.id) || []).map(({id,start,end,action,speed,text,reason}) => ({id,start,end,action,speed,text,reason})),
    })),
    questions: questions?.questions || [],
    transcript: (transcript?.segments || []).map(({start,end,text})=>({start,end,text})),
    globalNotes: compliance?.global_notes || [],
    answers: Object.fromEntries((answers?.answers || []).map(a => [a.question_id, a.text])),
  };
}

// Fill gaps with original footage. Intersect the AI decisions with the expert's trim.
export function playbackRanges(step) {
  const ranges = [];
  let cursor = step.start;
  for (const unit of [...(step.units || [])].sort((a,b)=>a.start-b.start)) {
    const start = Math.max(cursor, unit.start), end = Math.min(step.end, unit.end);
    if (end <= start) continue;
    if (start > cursor) ranges.push({start: cursor, end: start, speed: 1});
    if (unit.action !== 'cut') {
      const speed = Number.isFinite(unit.speed) ? Math.max(1, unit.speed) : 2;
      ranges.push({start, end, speed: unit.action === 'speed' ? speed : 1});
    }
    cursor = end;
  }
  if (cursor < step.end) ranges.push({start:cursor, end:step.end, speed:1});
  return ranges;
}
export function canPreview(project) {
  return project.steps.length > 0 && project.steps.every(s =>
    s.title.trim() && s.instruction.trim() && s.start >= 0 && s.end <= project.duration &&
    s.end > s.start && playbackRanges(s).length > 0);
}
export function reorder(steps, from, to) {
  if (from < 0 || to < 0 || from >= steps.length || to >= steps.length) return steps;
  const next = [...steps];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}
export function splitStep(step, time, id) {
  if (time <= step.start || time >= step.end) return [step];
  return [{...step, end:time}, {...step, id, start:time, title:step.title + ' (continued)'}];
}
export function newStep(start, duration, id) {
  const at = Math.min(Math.max(0, start), Math.max(0, duration - 1));
  return {id, sourceId:id, start:at, end:Math.min(duration, at + 5), title:'New step',
    instruction:'', details:[], cautions:[], notes:[], units:[]};
}
