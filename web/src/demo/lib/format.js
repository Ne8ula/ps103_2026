export const fmt = (t) => {
  t = Math.max(0, Math.round(t));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
export const dur = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${s.toFixed(s < 10 ? 1 : 0)}s`);
export const pct = (t, total) => `${(t / total) * 100}%`;
export const pad2 = (n) => String(n).padStart(2, '0');
/** Expert answers are stored as "fact (answer to: ...)"; show the fact only. */
export const cleanSupplied = (f) => f.replace(/\s*\(answer to:.*$/, '');
