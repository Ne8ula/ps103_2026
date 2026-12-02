// Pure helpers over the demo data. No React here.

export const notesFor = (report, stepId) => (report.steps.find((s) => s.step_id === stepId) || { notes: [] }).notes;

/** Review status of a draft step: 'crit' (conflict or blocking gap), 'warn' (gap or low confidence), 'ok'. */
export function stepState(step, notes) {
  if (notes.some((n) => n.kind === 'conflict') || step.missing_info.some((m) => m.blocking)) return 'crit';
  if (step.missing_info.length || step.confidence < 0.7) return 'warn';
  return 'ok';
}

/** Map a raw-recording time inside step i to the matching time in the edited tutorial video. */
export function srcToTut(D, i, t) {
  const o = D.offsets[i], segs = D.kept[i];
  if (!o || !segs?.length) return null;
  for (const [a, b, out, sp] of segs) {
    if (t < a) return o.clip + out;
    if (t < b) return o.clip + out + (t - a) / sp;
  }
  const [a, b, out, sp] = segs[segs.length - 1];
  return o.clip + out + (b - a) / sp;
}

/** Index of the step whose tutorial span contains time t, or -1. */
export const stepAtTutorialTime = (D, t) => D.offsets.findIndex((o) => t >= o.card && t < o.end);

/** Narration lines that overlap a step, each flagged when the edit cut it. */
export function narrationFor(D, i, step) {
  const units = D.edl.steps[i] || [];
  const cutAt = (t) => units.some(([a, b, action]) => action === 'cut' && t >= a && t < b);
  return D.transcript
    .filter((x) => x.end > step.start && x.start < step.end)
    .map((x) => ({ ...x, cut: cutAt((x.start + x.end) / 2) }));
}

/** Seconds of raw footage a step keeps (after speed-ups) vs its raw span. */
export function keptSeconds(D, i, step) {
  const kept = (D.kept[i] || []).reduce((a, [x0, x1, , sp]) => a + (x1 - x0) / sp, 0);
  return { kept, span: step.end - step.start };
}

/** Safety items for a learner: step cautions + SOP requirement/conflict notes. */
export function safetyFor(D, step) {
  const notes = notesFor(D.after.compliance, step.id).filter((n) => n.kind !== 'reference');
  return [
    ...step.cautions.map((c) => ({ id: `c-${c}`, text: typeof c === 'string' ? c : c.text, source: 'From the video' })),
    ...notes.map((n) => ({ id: n.id, text: n.text, source: n.citations?.[0]?.doc_name ? 'Bambu Lab SOP' : 'SOP', quote: n.citations?.[0]?.quote })),
  ];
}

export function editTotals(D) {
  const t = { cut: 0, speed: 0, idle: 0, aside: 0 };
  for (const [a, b, action, label] of D.edl.steps.flat()) {
    if (action === 'cut') { t.cut += b - a; if (label === 'idle') t.idle += b - a; else if (label === 'aside') t.aside += b - a; }
    if (action === 'speed') t.speed += b - a;
  }
  return t;
}
