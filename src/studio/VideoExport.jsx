import {useEffect, useRef, useState} from 'react';
import {Download} from 'lucide-react';
import {mediaUrl} from './media.js';
import {playbackRanges} from './model.js';

export function VideoExport({project}) {
  const worker = useRef(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [file, setFile] = useState(null);
  useEffect(() => () => worker.current?.terminate(), []);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  function stop() {
    worker.current?.terminate();
    worker.current = null;
    setProgress(null);
  }
  function start() {
    if (worker.current) return;
    setError('');
    try {
      const task = new Worker(new URL('./exportVideo.worker.js', import.meta.url), {type: 'module'});
      worker.current = task;
      setProgress(0);
      task.onmessage = ({data}) => {
        if (data.progress != null) { setProgress(data.progress); return; }
        stop();
        if (data.error) { setError(data.error); return; }
        const blob = new Blob([data.buffer], {type: 'video/' + data.extension});
        const name = project.title.replace(/[<>:"/\\|?*]/g, '-').trim() || 'Edited footage';
        setFile({url: URL.createObjectURL(blob), name: name + '.' + data.extension});
      };
      task.onerror = () => { stop(); setError('Video export stopped. Try again or use a current desktop browser.'); };
      const clips = project.steps.flatMap(playbackRanges);
      task.postMessage({url: new URL(mediaUrl(project), document.baseURI).href, clips});
    } catch (e) { stop(); setError(e.message); }
  }
  const hasFootage = project.steps.some(step => playbackRanges(step).length);
  return <div className="st-export">
    {file ? <a className="st-btn" href={file.url} download={file.name}><Download size={16}/>Download {file.name.split('.').at(-1).toUpperCase()}</a>
      : progress == null ? <button className="st-btn" disabled={!hasFootage} onClick={start}><Download size={16}/>Export video</button>
      : <><span role="status">Exporting {progress}%</span><button className="st-btn" onClick={stop}>Cancel export</button></>}
    {error && <span role="alert">{error}</span>}
  </div>;
}
