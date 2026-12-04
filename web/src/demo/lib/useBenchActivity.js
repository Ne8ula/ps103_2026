import { useCallback, useEffect, useState } from 'react';

// Trainee feedback and work-in-progress photos, per tutorial step, saved on this device.
// Shape: { [stepId]: { feedback: [{ id, kind, text, at }], photos: [{ id, src, name, at }] } }
const KEY = 'benchmate-demo-activity-v1';
const EVENT = 'benchmate-activity';

const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};
const write = (key,data) => {
  localStorage.setItem(key, JSON.stringify(data));
  window.dispatchEvent(new Event(EVENT));
};
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Downscale a photo to a JPEG data URL so it fits in local storage. */
export function shrinkImage(file, max = 960, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Couldn't read ${file.name}`)); };
    img.src = url;
  });
}

export const FEEDBACK_KINDS = [
  { id: 'unclear', label: 'Unclear' },
  { id: 'wrong', label: 'Looks wrong' },
  { id: 'safety', label: 'Safety concern' },
  { id: 'idea', label: 'Suggestion' },
];

/** Read + write the activity store; stays in sync across views and tabs. */
export function useBenchActivity(courseId='sample-x1c') {
  const key=courseId==='sample-x1c'?KEY:KEY+'.'+courseId;
  const [data,setData]=useState(()=>read(key));
  useEffect(() => {
    const sync=()=>setData(read(key));
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync); };
  }, [key]);

  const update = useCallback((stepId, fn) => {
    const all=read(key);
    const cur = all[stepId] || { feedback: [], photos: [] };
    all[stepId] = fn(cur);
    try { write(key,all); return null; } catch { return 'This device is out of space for photos. Remove a few and try again.'; }
  }, [key]);

  const addFeedback = (stepId, kind, text) => update(stepId, (c) => ({ ...c, feedback: [...c.feedback, { id: uid(), kind, text, at: Date.now() }] }));
  const addPhotos = (stepId, photos) => update(stepId, (c) => ({ ...c, photos: [...c.photos, ...photos.map((p) => ({ id: uid(), at: Date.now(), ...p }))] }));
  const remove = (stepId, list, id) => update(stepId, (c) => ({ ...c, [list]: c[list].filter((x) => x.id !== id) }));
  const clearAll = () => write(key,{});

  const forStep = (stepId) => data[stepId] || { feedback: [], photos: [] };
  const totals = Object.values(data).reduce((t, s) => ({ feedback: t.feedback + s.feedback.length, photos: t.photos + s.photos.length }), { feedback: 0, photos: 0 });
  return { data, forStep, totals, addFeedback, addPhotos, remove, clearAll };
}
