/** Row of small labels. items: [{ key, text, tone? }] tone: 'neutral' | 'user' | 'gap' | 'block' */
export function Chips({ items }) {
  if (!items.length) return null;
  return (
    <ul className="dm-chips">
      {items.map((c) => <li key={c.key} className={`dm-chip dm-chip--${c.tone || 'neutral'}`}>{c.text}</li>)}
    </ul>
  );
}
