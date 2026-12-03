import { ChevronDown } from 'lucide-react';
import './media.css';

/** Collapsible section built on <details>. */
export function Disclosure({ summary, meta, defaultOpen = false, className = '', children }) {
  return (
    <details className={`bm-disclosure ${className}`.trim()} open={defaultOpen || undefined}>
      <summary>
        <span className="bm-disclosure__summary">{summary}</span>
        {meta && <span className="bm-disclosure__meta">{meta}</span>}
        <ChevronDown aria-hidden="true" className="bm-disclosure__chev" />
      </summary>
      <div className="bm-disclosure__body">{children}</div>
    </details>
  );
}
