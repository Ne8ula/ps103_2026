import { useCallback, useEffect, useState } from 'react';
import { GraduationCap, Clapperboard, GitCompareArrows, Loader2, AlertTriangle } from 'lucide-react';
import { SiteHeader, ViewTabs, Container } from '../ui';
import { useDemoData } from './lib/useDemoData.js';
import { LearnView } from './views/LearnView.jsx';
import { CreateView } from './views/CreateView.jsx';
import { CompareView } from './views/CompareView.jsx';

const VIEWS = [
  { id: 'learn', href: '#learn', label: 'Learn', icon: GraduationCap },
  { id: 'create', href: '#create', label: 'Create', icon: Clapperboard },
  { id: 'compare', href: '#compare', label: 'Compare', icon: GitCompareArrows },
];
// Old demo links (#ours, #studio, #raw, ...) still land somewhere sensible.
const ALIASES = { ours: 'learn', studio: 'create', raw: 'compare', curated: 'compare', comparison: 'compare' };

function useHashView() {
  const read = () => {
    const h = location.hash.slice(1);
    return VIEWS.some((v) => v.id === h) ? h : ALIASES[h] || 'learn';
  };
  const [view, setView] = useState(read);
  useEffect(() => {
    const on = () => { setView(read()); window.scrollTo({ top: 0 }); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return view;
}

function Status({ icon: Icon, children, spin }) {
  return (
    <Container className="dm-status">
      <Icon aria-hidden="true" className={spin ? 'dm-spin' : ''} />
      <div>{children}</div>
    </Container>
  );
}

export function App() {
  const { status, data: D, error } = useDemoData();
  const view = useHashView();
  const [rawSeek, setRawSeek] = useState(null);
  const openRaw = useCallback((t) => { setRawSeek({ t, at: Date.now() }); location.hash = '#compare'; }, []);

  return (
    <>
      <SiteHeader homeHref="../" links={[{ href: '../', label: 'About BenchMate' }]} />
      <ViewTabs items={VIEWS} current={view} label="Demo views" />
      <main className="dm-main" id="main">
        {status === 'loading' && <Status icon={Loader2} spin>Loading the demo…</Status>}
        {status === 'error' && (
          <Status icon={AlertTriangle}>
            <b>Demo data didn't load.</b>
            <p className="muted">Build it with <code>python demo/build_demo.py x1c-wiper-mod-livestream-a21371 demo/capture demo/out</code> in <code>pipeline/</code>. ({String(error?.message || error)})</p>
          </Status>
        )}
        {status === 'ready' && (
          <div className="dm-shell">
            <div hidden={view !== 'learn'}><LearnView D={D} openRaw={openRaw} active={view === 'learn'} /></div>
            <div hidden={view !== 'create'}><CreateView D={D} /></div>
            <div hidden={view !== 'compare'}><CompareView D={D} rawSeek={rawSeek} active={view === 'compare'} /></div>
          </div>
        )}
      </main>
    </>
  );
}
