import { useCallback, useEffect, useMemo, useState } from 'react';

// Studio projects, saved on this device so drafts survive reloads.
// Record: { id, name, equipment, status: 'draft' | 'published', step, reached, materials, annotated, decisions, applied,
//           createdAt, updatedAt, publishedAt?, sample? }
const KEY = 'benchmate-demo-projects-v1';
const EVENT = 'benchmate-projects';
export const SAMPLE_PROJECT_ID = 'sample-x1c';

const read = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
};
const write = (all) => {
  localStorage.setItem(KEY, JSON.stringify(all));
  window.dispatchEvent(new Event(EVENT));
};
export const newId = () => `p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** All projects plus save / remove. `seed()` returns the sample project added on first use. */
export function useProjects(seed) {
  const [all, setAll] = useState(() => {
    const cur = read();
    if (!cur[SAMPLE_PROJECT_ID]) { cur[SAMPLE_PROJECT_ID] = seed(); try { write(cur); } catch { /* storage full: show it anyway */ } }
    return cur;
  });
  useEffect(() => {
    const sync = () => setAll(read());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);

  /** Merge fields into a project, reading the latest saved copy first (safe from async callbacks). */
  const save = useCallback((id, fields) => {
    const cur = read();
    cur[id] = { ...cur[id], ...fields, id, updatedAt: Date.now() };
    write(cur);
    return cur[id];
  }, []);
  const remove = useCallback((id) => { const cur = read(); delete cur[id]; write(cur); }, []);
  const get = useCallback((id) => (id ? read()[id] || null : null), []);

  const list = useMemo(() => Object.values(all).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)), [all]);
  return { all, list, published: list.filter((p) => p.status === 'published'), drafts: list.filter((p) => p.status !== 'published'), save, remove, get };
}
