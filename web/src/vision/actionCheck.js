import {post, projectPath, request} from '../../../src/studio/api.js';

const WIDTH = 384, HEIGHT = 240, COUNT = 4;

// Preserve the full field of view, including portrait phone footage.
export function practiceFrame(video) {
  if (!video?.videoWidth || video.readyState < 2) return null;
  const frame = document.createElement('canvas');
  frame.width = WIDTH;
  frame.height = HEIGHT;
  const scale = Math.min(WIDTH / video.videoWidth, HEIGHT / video.videoHeight);
  const w = video.videoWidth * scale, h = video.videoHeight * scale;
  const ctx = frame.getContext('2d');
  ctx.fillStyle = '#181818';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.drawImage(video, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
  return frame;
}

// Sample the actual retained footage, respecting cuts and edited playback speed.
export function referenceTimes(clips) {
  const duration = clips.reduce((sum, [a,b,,speed]) => sum + (b-a)/speed, 0);
  return Array.from({length: COUNT}, (_, i) => {
    const t = duration * (0.05 + 0.9 * i / (COUNT - 1));
    const [a,b,offset,speed] = clips.find(([a,b,offset,speed]) => t < offset + (b-a)/speed) || clips.at(-1);
    return Math.max(a, Math.min(b, a + (t-offset)*speed));
  });
}

function waitForMedia(video, event, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const end = error => {
      video.removeEventListener(event, ready);
      video.removeEventListener('error', failed);
      signal.removeEventListener('abort', aborted);
      error ? reject(error) : resolve();
    };
    const ready = () => end();
    const failed = () => end(new Error('Expert video unavailable.'));
    const aborted = () => end(signal.reason);
    video.addEventListener(event, ready);
    video.addEventListener('error', failed);
    signal.addEventListener('abort', aborted);
  });
}

export async function comparePractice({projectId, step, clips, source, frames, signal}) {
  const expert = document.createElement('video');
  expert.muted = true;
  expert.playsInline = true;
  expert.preload = 'auto';
  const sheet = document.createElement('canvas');
  sheet.width = WIDTH * COUNT;
  sheet.height = HEIGHT * 2;
  const ctx = sheet.getContext('2d');
  try {
    const loaded = waitForMedia(expert, 'loadeddata', signal);
    expert.src = source;
    await loaded;
    for (const [i, time] of referenceTimes(clips).entries()) {
      if (Math.abs(expert.currentTime-time) > 0.001) {
        const moved = waitForMedia(expert, 'seeked', signal);
        expert.currentTime = time;
        await moved;
      }
      ctx.drawImage(practiceFrame(expert), WIDTH*i, 0);
      ctx.drawImage(frames[Math.round(i * (frames.length-1)/(COUNT-1))], WIDTH*i, HEIGHT);
    }
  } finally {
    expert.removeAttribute('src');
    expert.load();
  }
  const body = {task: step.title, instruction: (step.instruction || '').slice(0,4000),
    expected_result: (step.expected_result || '').slice(0,1500), sheet: sheet.toDataURL('image/jpeg',0.8).split(',')[1]};
  return request(projectPath(projectId)+'/learner/sessions/check-action', {...post(body), signal});
}
