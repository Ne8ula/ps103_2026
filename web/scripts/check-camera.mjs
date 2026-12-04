// End-to-end check of the learner camera and its path into the chat, in headless Chromium with a video file
// standing in for the webcam. Needs the web dev server (`npm run web`) and the API, with the built-in fake model so
// no question leaves the machine: `TUTORIALGEN_LLM_PROVIDER=fake python -m tutorialgen serve`.
//
//   node web/scripts/check-camera.mjs <demo url> <camera.y4m> <chromium> <out dir> [demo-data dir]
//
// Turns the camera on in Bench, practises step 1, moves to step 2, goes back to step 1, reads what the assistant
// would see, asks the chat with and without the hands, then deletes the hand data. Exits 1 if a check fails.
// With [demo-data dir], that folder is served in place of web/public/demo-data.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(resolve(import.meta.dirname, '../../node_modules/playwright-core'));
const [url, camera, executablePath, out, dataDir] = process.argv.slice(2);

const browser = await chromium.launch({
  executablePath,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${camera}`,
    '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['camera'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url || ''}`.trim()); });
if (dataDir) {
  const TYPES = { json: 'application/json', mp4: 'video/mp4', vtt: 'text/vtt', html: 'text/html' };
  await page.route('**/demo-data/**', async (route) => {
    const file = new URL(route.request().url()).pathname.split('demo-data/')[1];
    const body = await readFile(join(dataDir, file));
    const headers = { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream', 'accept-ranges': 'bytes' };
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || '');
    if (!range) return route.fulfill({ status: 200, headers, body });
    const from = Number(range[1]);
    const to = range[2] ? Number(range[2]) : body.length - 1;          // seeking needs byte ranges
    return route.fulfill({ status: 206, headers: { ...headers, 'content-range': `bytes ${from}-${to}/${body.length}` }, body: body.subarray(from, to + 1) });
  });
}

await page.goto(`${url}#bench`);
const camPanel = page.locator('.vx');
await camPanel.waitFor({ timeout: 30000 });
const t0 = Date.now();
await page.getByRole('button', { name: 'Turn camera on' }).click();
await page.getByText(/hands? in view|Bring your hands into view/).waitFor({ timeout: 90000 });
const trackerLoadMs = Date.now() - t0;
await page.getByText(/\d hands? in view/).waitFor({ timeout: 30000 });
await page.waitForTimeout(7000);
const overlayPixels = await page.evaluate(() => {
  const c = document.querySelector('.vx__overlay');
  const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < a.length; i += 4) if (a[i]) n += 1;
  return n;
});
await page.screenshot({ path: join(out, 'camera-on.png') });

const goTo = async (n) => { await page.locator('.dm-strip__seg').nth(n - 1).click(); await page.waitForTimeout(5000); };
await goTo(2);
await goTo(3);
await goTo(1);                                             // the learner goes back to step 1

// With the camera on, playback stops once at the end of a step; pressing play again carries on.
const end = await page.evaluate(async () => (await (await fetch('../demo-data/data.json')).json()).offsets[0].end);
const player = '.dm-learn__player video';
const playFrom = async (t) => page.evaluate(async ([sel, t]) => { const v = document.querySelector(sel); v.muted = true; if (t != null) v.currentTime = t; await v.play(); }, [player, t]);
const state = () => page.evaluate((sel) => ({ paused: document.querySelector(sel).paused, time: +document.querySelector(sel).currentTime.toFixed(2), step: document.querySelector('.dm-strip__seg.is-on')?.textContent }), player);
await playFrom(end - 1.5);
await page.waitForTimeout(3500);
const atEnd = await state();
await playFrom(null);
await page.waitForTimeout(2000);
const resumed = await state();
await page.evaluate((sel) => document.querySelector(sel).pause(), player);
await goTo(1);

await page.locator('.vx summary').click();
await page.getByRole('button', { name: 'Show for this step' }).click();
await page.locator('.vx__context').waitFor({ timeout: 30000 });
const contextText = await page.locator('.vx__context').innerText();
const badges = await page.locator('.vx .bm-badge').allInnerTexts();
await camPanel.screenshot({ path: join(out, 'camera-panel.png') });

const projectId = await page.evaluate(() => Object.keys(sessionStorage).find((k) => k.startsWith('benchmate-hand-session-'))?.replace('benchmate-hand-session-', ''));
const session = await page.evaluate(async (p) => (await fetch(`/api/projects/${p}/learner/sessions/${sessionStorage.getItem(`benchmate-hand-session-${p}`)}`)).json(), projectId);

// The chat, the way a chat UI calls it: learnerHands.sessionId() sends the newest poses and names the session.
const ask = (handSession) => page.evaluate(async (given) => {
  const { learnerHands } = await import('/src/vision/index.js');
  const pid = (await (await fetch('../demo-data/data.json')).json()).project_id;
  const hand_session = given === undefined ? await learnerHands.sessionId(pid) : given;
  const r = await fetch(`/api/projects/${pid}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: 'What are my hands doing?', step_id: 's01', history: [], hand_session }) });
  const body = await r.json();
  return { status: r.status, hand_session, hand_data: body.hand_data, from_hands: body.from_hands, answer: body.answer ?? body };
}, handSession);
const withHands = await ask();
const withoutHands = await ask(null);

await page.getByRole('button', { name: 'Stop' }).click();
const stopped = await page.evaluate(() => document.querySelector('.vx__video').srcObject === null);
await page.getByRole('button', { name: 'Delete my hand data' }).click();
await page.waitForFunction((p) => !sessionStorage.getItem(`benchmate-hand-session-${p}`), projectId);
// asked from outside the page: the expected 404 is not a page error
const deletedStatus = (await page.request.get(new URL(`/api/projects/${projectId}/learner/sessions/${session.id}`, url).href)).status();
const afterDelete = await ask(session.id);
await page.setViewportSize({ width: 390, height: 800 });
await page.waitForTimeout(300);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const problems = errors.filter((e) => !e.startsWith('INFO:'));
const attempts = (step) => session.segments.filter((s) => s.step_id === step && s.frames_with_hands > 0).length;
const checks = {
  'hands are drawn over the preview': overlayPixels > 200,
  'hand poses reach the server, per step attempt': attempts('s01') >= 2 && attempts('s02') >= 1,
  'the tutorial pauses at the end of a step, then carries on': atEnd.paused && !resumed.paused,
  'the panel shows what the assistant sees': contextText.includes('LEARNER HAND DATA'),
  'the chat gets the hand data': withHands.status === 200 && ['good', 'partial'].includes(withHands.hand_data) && withHands.from_hands === true,
  'the chat without the camera is unchanged': withoutHands.status === 200 && withoutHands.hand_data === null && withoutHands.from_hands === false,
  'stopping releases the camera': stopped,
  'deleted hand data is gone': deletedStatus === 404 && afterDelete.status === 200 && afterDelete.hand_data === 'unavailable',
  'fits a 390 px screen': overflow <= 0,
  'no page errors': problems.length === 0,
};
console.log(JSON.stringify({ checks, trackerLoadMs, overlayPixels, stepEnd: end, atEnd, resumed, badges, projectId, session,
  withHands, withoutHands, afterDelete, errors: problems, contextText }, null, 1));
await browser.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
