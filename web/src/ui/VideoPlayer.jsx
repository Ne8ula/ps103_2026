import { useEffect, useRef } from 'react';
import './media.css';

/**
 * <video> with subtitle cues added through the text-track API (so cues can come from page data).
 * cues: [[start, end, text], ...]   cuesTop: pin cues to the top line
 * ref: receives the <video> element. Any other prop goes to the <video>.
 */
export function VideoPlayer({ ref, src, cues, cuesTop = false, cueLabel = 'Subtitles', className = '', ...rest }) {
  const own = useRef(null);
  useEffect(() => {
    const v = own.current;
    if (!v || !cues?.length) return;
    const track = v.addTextTrack('subtitles', cueLabel, 'en');
    for (const [a, b, text] of cues) {
      try {
        const c = new VTTCue(a, b, text);
        if (cuesTop) { c.line = 1; c.snapToLines = true; }
        track.addCue(c);
      } catch { /* skip a malformed cue */ }
    }
    track.mode = 'showing';
    return () => { track.mode = 'disabled'; };
  }, [cues, cuesTop, cueLabel, src]);

  const setRef = (el) => {
    own.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) ref.current = el;
  };
  return (
    <div className={`bm-video ${className}`.trim()}>
      <video ref={setRef} src={src} controls preload="metadata" playsInline {...rest} />
    </div>
  );
}

/** Seek a video and optionally play it; stops at `until` (seconds) when given. */
export function playVideo(v, t, { play = true, until = null } = {}) {
  if (!v || t == null) return;
  const go = () => {
    v.currentTime = t;
    if (until != null) {
      const stop = () => { if (v.currentTime >= until) { v.pause(); v.removeEventListener('timeupdate', stop); } };
      v.addEventListener('timeupdate', stop);
    }
    if (play) v.play().catch(() => {});
  };
  if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true });
}
