// Puts the MediaPipe hand tracker into web/public/mediapipe (gitignored) so the learner camera works
// without a CDN: the wasm runtime from node_modules, and the same model file the pipeline uses.
import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..');
const out = join(root, 'web', 'public', 'mediapipe');
const wasm = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const MODEL = 'hand_landmarker.task';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task';

const exists = (p) => stat(p).then((s) => s.size > 0, () => false);

await mkdir(join(out, 'wasm'), { recursive: true });
for (const name of await readdir(wasm)) await copyFile(join(wasm, name), join(out, 'wasm', name));

const dest = join(out, MODEL);
if (!(await exists(dest))) {
  const local = join(root, 'pipeline', 'models', MODEL);
  if (await exists(local)) {
    await copyFile(local, dest);
  } else {
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`hand model download failed: HTTP ${res.status}`);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  }
}
console.log(`mediapipe assets ready in ${out}`);
