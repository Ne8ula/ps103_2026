import {useRef, useState} from 'react';
import {timecode} from './model.js';

const preciseTime = value => {
  const hundredths = Math.round(value * 100);
  return timecode(hundredths / 100) + '.' + String(hundredths % 100).padStart(2, '0');
};

export function TrimRange({step, duration, onSeek, onTrim}) {
  const drag = useRef(null);
  const [preview, setPreview] = useState(null);
  const range = preview ? {...step, [preview.edge]: preview.value} : step;

  function limits(edge) {
    const gap = Math.min(.05, step.end - step.start);
    return edge === 'start' ? [0, step.end - gap] : [step.start + gap, duration];
  }
  function constrained(edge, value) {
    const [min, max] = limits(edge);
    return Math.max(min, Math.min(max, Number(value.toFixed(3))));
  }
  function begin(event, edge) {
    if (drag.current || event.button !== 0) return;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    drag.current = {edge, pointer: event.pointerId, x: event.clientX, value: step[edge],
      width: handle.parentElement.getBoundingClientRect().width};
    setPreview({edge, value: step[edge]});
    onSeek(step[edge]);
  }
  function move(event, finish = false) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    const value = constrained(d.edge, step[d.edge] + (event.clientX - d.x) / d.width * duration);
    onSeek(value);
    if (finish) {
      drag.current = null;
      setPreview(null);
      onTrim(d.edge, value);
    } else setPreview({edge: d.edge, value});
  }
  function cancel() {
    if (!drag.current) return;
    onSeek(drag.current.value);
    drag.current = null;
    setPreview(null);
  }
  function key(event, edge) {
    const delta = event.shiftKey ? 1 : .05;
    const [min, max] = limits(edge);
    const values = {ArrowLeft: step[edge] - delta, ArrowRight: step[edge] + delta,
      ArrowDown: step[edge] - delta, ArrowUp: step[edge] + delta, Home: min, End: max};
    if (!(event.key in values)) return;
    event.preventDefault();
    const value = constrained(edge, values[event.key]);
    if (onTrim(edge, value)) onSeek(value);
  }
  return <>
    <div className="st-selection" style={{left: range.start / duration * 100 + '%', width: (range.end - range.start) / duration * 100 + '%'}}/>
    {['start','end'].map(edge => {
      const label = edge === 'start' ? 'Trim start' : 'Trim end';
      const [min, max] = limits(edge);
      return <div key={edge} role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max}
        aria-valuenow={range[edge]} aria-valuetext={preciseTime(range[edge])} title={label}
        className={'st-trim-handle st-trim-' + edge} style={{left: range[edge] / duration * 100 + '%'}}
        onPointerDown={e => begin(e, edge)} onPointerMove={move} onPointerUp={e => move(e, true)}
        onLostPointerCapture={cancel} onPointerCancel={cancel} onKeyDown={e => key(e, edge)}>
        <i aria-hidden="true"/>
      </div>;
    })}
    {preview && <output className="st-trim-time">{preview.edge === 'start' ? 'Start' : 'End'} {preciseTime(preview.value)}</output>}
  </>;
}
