import { useEffect, useState } from 'react';

export const MEDIA = {
  raw: '../demo-data/media/raw.mp4',
  tutorial: '../demo-data/media/tutorial.mp4',
};

/** Loads data.json written by pipeline/demo/build_demo.py. */
export function useDemoData() {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  useEffect(() => {
    let live = true;
    fetch('../demo-data/data.json')
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data) => live && setState({ status: 'ready', data, error: null }))
      .catch((error) => live && setState({ status: 'error', data: null, error }));
    return () => { live = false; };
  }, []);
  return state;
}
