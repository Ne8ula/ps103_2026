import { useEffect, useRef, useState } from 'react';
import { shrinkImage } from './useBenchActivity.js';

/** UI state for adding a trainee's photo or feedback to one step. */
export function useStepInput(step, stepNo, activity) {
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const fileInput = useRef(null);
  useEffect(() => { setWriting(false); setMsg(null); }, [step.id]);

  const addPhotos = async (files) => {
    const images = [...files].filter((f) => f.type.startsWith('image/'));
    if (!images.length) { setMsg('Choose a photo (JPG, PNG or HEIC).'); return; }
    setBusy(true); setMsg(null);
    try {
      const shrunk = await Promise.all(images.map(async (f) => ({ name: f.name, src: await shrinkImage(f) })));
      setMsg(activity.addPhotos(step.id, shrunk) || `Added to step ${stepNo}.`);
    } catch (e) { setMsg(e.message); }
    setBusy(false);
    if (fileInput.current) fileInput.current.value = '';
  };
  const sendFeedback = (kind, text) => { setMsg(activity.addFeedback(step.id, kind, text) || `Added to step ${stepNo}.`); setWriting(false); };

  return { step, stepNo, activity, writing, setWriting, busy, msg, fileInput, addPhotos, sendFeedback };
}
