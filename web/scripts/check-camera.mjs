// End-to-end check of the learner camera in headless Chromium, with a video file standing in for the webcam.
// Needs the API (`python -m tutorialgen serve`) and the web dev server (`npm run web`) running.
//
//   node web/scripts/check-camera.mjs <demo url> <camera.y4m> <chromium> <out dir> [demo-data dir]
//
// Turns the camera on in Bench, practises step 1, moves to step 2, goes back to step 1, then reads what the
// assistant would see. With [demo-data dir], that folder is served in place of web/public/demo-data.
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
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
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

await page.getByRole('button', { name: 'Stop' }).click();
const stopped = await page.evaluate(() => document.querySelector('.vx__video').srcObject === null);
await page.setViewportSize({ width: 390, height: 800 });
await page.waitForTimeout(300);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

console.log(JSON.stringify({ trackerLoadMs, stepEnd: end, atEnd, resumed, badges, projectId, session, stopped, overflowAt390: overflow, errors, contextText }, null, 1));
await browser.close();
