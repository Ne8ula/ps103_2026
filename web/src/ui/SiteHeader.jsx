import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Logo } from './Logo.jsx';
import { Button } from './Button.jsx';
import './ui.css';

/**
 * Sticky top bar shared by every page.
 * links: [{ href, label, current? }]   cta: { href, label } | null   homeHref: logo target
 */
export function SiteHeader({ links = [], cta, homeHref = '/', equipment }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="bm-header">
      <div className="bm-header__inner">
        <div className="bm-header__identity"><Logo href={homeHref} />
          {equipment && <span className="bm-header__equipment">{equipment}</span>}
        </div>
        <nav className={`bm-header__nav ${open ? 'is-open' : ''}`} aria-label="Main">
          {links.map((l) => (
            <a key={l.href} href={l.href} aria-current={l.current ? 'page' : undefined} onClick={() => setOpen(false)}>
              {l.label}
            </a>
          ))}
          {cta && <Button href={cta.href} size="sm" className="bm-header__cta">{cta.label}</Button>}
        </nav>
        <button type="button" className="bm-header__toggle" aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}

/** Minimal footer shared by every page. */
export function SiteFooter({ children }) {
  return (
    <footer className="bm-footer">
      <div className="bm-container bm-footer__inner">
        <Logo size={20} />
        <span className="muted">{children ?? 'Cornell Tech · Product Studio · Team 103'}</span>
      </div>
    </footer>
  );
}
