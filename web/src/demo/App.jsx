import { useCallback, useEffect, useState } from 'react';
import { Factory, HardHat, Loader2, AlertTriangle, ArrowLeft } from 'lucide-react';
import { SiteHeader, ViewTabs, Container } from '../ui';
import { useDemoData } from './lib/useDemoData.js';
import { HomeView } from './views/HomeView.jsx';
import { StudioView } from './views/StudioView.jsx';
import { BenchView } from './views/BenchView.jsx';
import { CompareView } from './views/CompareView.jsx';

const TABS = [
  { id: 'studio', href: '#studio', label: 'Studio', icon: Factory },
  { id: 'bench', href: '#bench', label: 'Bench', icon: HardHat },
];
const ROUTES = ['home', 'studio', 'bench', 'compare'];
// Earlier demo links still land somewhere sensible.
const ALIASES = { '': 'home', learn: 'bench', ours: 'bench', create: 'studio', studio: 'studio', raw: 'compare', curated: 'compare', comparison: 'compare' };

function useHashRoute() {
  const read = () => {
    const h = location.hash.slice(1);
    return ROUTES.includes(h) ? h : ALIASES[h] || 'home';
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo({ top: 0 }); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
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
  const route = useHashRoute();
  const [rawSeek, setRawSeek] = useState(null);
  const [from, setFrom] = useState('bench');
  const openRaw = useCallback((t, origin = 'bench') => { setFrom(origin); setRawSeek({ t, at: Date.now() }); location.hash = '#compare'; }, []);

  return (
    <>
      <SiteHeader homeHref="../" links={[{ href: '../', label: 'About BenchMate' }]} />
      {route !== 'home' && <ViewTabs items={TABS} current={route} label="Demo flows" />}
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
            {route === 'home' && <HomeView />}
            <div hidden={route !== 'studio'}><StudioView D={D} openRaw={openRaw} /></div>
            <div hidden={route !== 'bench'}><BenchView D={D} active={route === 'bench'} /></div>
            <div hidden={route !== 'compare'}>
              <a className="dm-back" href={`#${from}`}><ArrowLeft aria-hidden="true" />Back to {from === 'studio' ? 'Studio' : 'Bench'}</a>
              <CompareView D={D} rawSeek={rawSeek} active={route === 'compare'} />
            </div>
          </div>
        )}
      </main>
    </>
  );
}
