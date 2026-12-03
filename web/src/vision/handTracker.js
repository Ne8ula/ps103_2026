// Talks to the hand-tracking worker. One frame is in flight at a time, so a slow device simply
// samples less often instead of falling behind or freezing the page.

/** onHands(hands, capturedAt) for every processed frame. Resolves once the model is loaded. */
export function createHandTracker({ onHands, onError }) {
  const worker = new Worker(new URL('./handWorker.js', import.meta.url), { type: 'module' });
  const assets = new URL('../mediapipe/', window.location.href).href;   // web/public/mediapipe, seen from /demo/
  let busy = false;
  let closed = false;

  return new Promise((resolve, reject) => {
    let ready = false;
    const fail = (message) => { busy = false; if (ready) onError(message); else { worker.terminate(); reject(new Error(`Hand tracker did not start: ${message}`)); } };
    worker.onerror = (e) => fail(e.message || 'worker error');
    worker.onmessage = ({ data }) => {
      if (data.type === 'ready') {
        ready = true;
        resolve({
          delegate: data.delegate,
          get busy() { return busy; },
          /** Hand over the current video frame; ignored while the previous one is still being processed. */
          async send(video, capturedAt) {
            if (busy || closed) return;
            busy = true;
            try {
              const bitmap = await createImageBitmap(video);
              if (closed) { bitmap.close(); return; }
              worker.postMessage({ type: 'frame', bitmap, time: capturedAt }, [bitmap]);
            } catch (e) { busy = false; onError(String(e)); }
          },
          close() { closed = true; worker.terminate(); },
        });
      } else if (data.type === 'hands') {
        busy = false;
        if (!closed) onHands(data.hands, data.time);
      } else if (data.type === 'error') fail(data.message);
    };
    worker.postMessage({ type: 'init', assets });
  });
}
