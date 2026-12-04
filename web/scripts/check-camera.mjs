// End-to-end check of the learner camera and its path into the chat, in headless Chromium with a video file
// standing in for the webcam. Needs the web dev server (`npm run web`) and the API, with the built-in fake model so
// no question leaves the machine: `TUTORIALGEN_LLM_PROVIDER=fake python -m tutorialgen serve`.
//
//   node web/scripts/check-camera.mjs <demo url> <camera.y4m> <chromium> <out dir>
//
// Turns the camera on in Bench, practises task 1, moves to task 2, goes back to task 1, reads what the assistant
// would see and what a front end can pull, asks the real chat panel with the hands (and the API without), then
// deletes the hand data. Exits 1 if a check fails.
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(resolve(import.meta.dirname, '../../node_modules/playwright-core'));
const [url, camera, executablePath, out] = process.argv.slice(2);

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
const PID = 'x1c-wiper-mod-livestream-a21371';             // the sample course's pipeline project
const api = (path) => new URL(`/api/tutorialgen/projects/${PID}${path}`, url).href;
// asked from outside the page, so an expected 404 is not a page error
const get = async (path) => { const r = await page.request.get(api(path)); return { status: r.status(), body: await r.json().catch(() => null) }; };

await page.goto(`${url}#bench`);
const camPanel = page.locator('.vx');
await camPanel.waitFor({ timeout: 30000 });
await page.evaluate(async (pid) => {                       // what another front end would do
  const { learnerHands } = await import('/src/vision/index.js');
  window.seen = { frames: 0, withHands: 0, recording: null, stepId: null };
  learnerHands.subscribe(pid, (e) => {
    window.seen.frames += 1; window.seen.recording = e.recording; window.seen.stepId = e.stepId;
    if (e.hands.length) window.seen.withHands += 1;
  });
  window.hasStream = () => Boolean(learnerHands.stream(pid)?.active);
}, PID);
const t0 = Date.now();
await page.getByRole('button', { name: 'Turn camera on' }).click();
await page.locator('.vx__tracking').waitFor({ timeout: 90000 });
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
const sessionId = await page.evaluate((p) => sessionStorage.getItem(`benchmate-hand-session-${p}`), PID);
const live = (await get(`/learner/sessions/${sessionId}/live?seconds=2`)).body;
const subscriber = await page.evaluate(() => ({ ...window.seen, stream: window.hasStream() }));

async function equalFrames(width) {
  await page.setViewportSize({width,height:900});
  const expert=await page.locator('.dm-edited-video video').boundingBox();
  const camera=await page.locator('.vx__stage').boundingBox();
  return Math.abs(expert.width-camera.width)<1 && Math.abs(expert.height-camera.height)<1
    && Math.abs(camera.width/camera.height-16/9)<.01 && (width<1280 || Math.abs(expert.y-camera.y)<1);
}
const mobileFrames=await equalFrames(390), desktopFrames=await equalFrames(1440);
const confirm=page.getByRole('dialog',{name:'Confirm step override'});
const goTo = async (n) => {
  await page.locator('.dm-strip__seg').nth(n-1).click();
  if(await confirm.isVisible()) await confirm.getByRole('button',{name:/Move to/}).click();
  await page.waitForTimeout(5000);
};
const slider = page.getByRole('slider', { name: 'Guide playback position' });
await goTo(2);
const end = Number(await slider.inputValue());             // task 2 starts where task 1 ends (guide time)
await goTo(3);
await goTo(1);                                             // the learner goes back to task 1

// Drive the two model verdicts deterministically. The real media and frame extraction still run.
const sheets=[];
await page.route('**/learner/sessions/check-action',async route=>{
  sheets.push(route.request().postDataJSON());
  await route.fulfill({json:sheets.length===1
    ? {status:'unconfirmed',observation:'The part is obscured.'}
    : {status:'matched',observation:'The cover was lifted.'}});
});
const player = '.dm-learn__player video';
const state = () => page.evaluate((sel) => ({ paused: document.querySelector(sel).paused, guide: +document.querySelector('.dm-edited-seek').value, task: document.querySelector('.dm-learn__player ~ * .bm-badge')?.textContent }), player);
await page.evaluate((sel) => { document.querySelector(sel).muted = true; }, player);
await slider.fill(String(Math.round((end - 1.5) * 20) / 20));
await page.getByRole('button', { name: 'Play guide' }).click();
await page.waitForTimeout(4000);
await page.getByText('The part is obscured.').waitFor();
const atEnd = await state();
await page.getByRole('button',{name:'Override',exact:true}).click();
await confirm.getByRole('button',{name:'Stay on this step'}).click();
const stayed=(await state()).paused && await page.locator('.dm-strip__seg').first().getAttribute('aria-pressed')==='true';
// Cancellation leaves the failed result visible. A fresh retry can advance.
await page.getByRole('button',{name:'Retry check'}).click();
await page.waitForFunction(()=>document.querySelectorAll('.dm-strip__seg')[1].getAttribute('aria-pressed')==='true');
await page.waitForTimeout(2500);
const resumed = await state();
await page.getByRole('button', { name: 'Pause', exact: true }).click();
await goTo(1);

await page.locator('.vx summary').click();
await page.getByRole('button', { name: 'Show for this step' }).click();
await page.locator('.vx__context').waitFor({ timeout: 30000 });
const contextText = await page.locator('.vx__context').innerText();
const badges = await page.locator('.vx .bm-badge').allInnerTexts();
await camPanel.screenshot({ path: join(out, 'camera-panel.png') });
const session = (await get(`/learner/sessions/${sessionId}`)).body;

// The learner asks in the real chat panel.
await page.getByRole('button', { name: 'Ask about this task' }).click();
await page.getByText('Local test model').waitFor({ timeout: 30000 });
await page.getByRole('textbox', { name: 'Chat question' }).fill('What are my hands doing?');
const sentRequest = page.waitForRequest((r) => r.url().endsWith('/chat') && r.method() === 'POST');
await page.getByRole('button', { name: 'Send' }).click();
const request = await sentRequest;
const asked = request.postDataJSON();
const reply = await (await request.response()).json();
await page.locator('.dm-chat-answer').first().waitFor({ timeout: 30000 });
const answerShown = await page.locator('.dm-chat-answer').first().innerText();
const whileAsking = await page.evaluate(() => window.seen.recording);
await page.screenshot({ path: join(out, 'chat.png') });
await page.getByRole('button', { name: 'Close chat' }).click();
await page.waitForTimeout(1000);
const afterAsking = await page.evaluate(() => window.seen.recording);

const askApi = async (handSession) => {
  const r = await page.request.post(api('/chat'), { data: { question: 'What are my hands doing?', step_id: 's01', history: [], hand_session: handSession } });
  return { status: r.status(), ...(await r.json()) };
};
const withoutHands = await askApi(null);

await page.getByRole('button', { name: 'Stop' }).click();
const stopped = await page.evaluate(() => document.querySelector('.vx__video').srcObject === null && !window.hasStream());
await page.getByRole('button', { name: 'Delete my hand data' }).click();
await page.waitForFunction((p) => !sessionStorage.getItem(`benchmate-hand-session-${p}`), PID);
const deletedStatus = (await get(`/learner/sessions/${sessionId}/live`)).status;
const afterDelete = await askApi(sessionId);
await page.setViewportSize({ width: 390, height: 800 });
await page.waitForTimeout(300);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const problems = errors.filter((e) => !e.startsWith('INFO:'));
const tasks = [...new Set(session.segments.map((s) => s.step_id))];
const attempts = (step) => session.segments.filter((s) => s.step_id === step && s.frames_with_hands > 0).length;
const checks = {
  'hands are drawn over the preview': overlayPixels > 200,
  'a front end can subscribe to live poses and the camera stream': subscriber.withHands > 20 && subscriber.recording === true && subscriber.stream,
  'a front end can pull the newest poses over HTTP': live?.frames?.length > 5 && live.frames.some((f) => f.hands[0]?.landmarks.length === 21),
  'hand poses reach the server, per task attempt': attempts('s01') >= 2 && tasks.length >= 2 && session.segments[0].members.length > 1,
  'the tutorial pauses at the end of a task, then carries on': atEnd.paused && Math.abs(atEnd.guide - end) < 0.2 && !resumed.paused && resumed.guide > end,
  'cancelled override stays on task': stayed,
  'checks include both image sequences and the current task': sheets.length===2 && sheets.every(s=>s.sheet.length>5000 && s.task && s.expected_result),
  'camera and guide have equal desktop and mobile frames': mobileFrames && desktopFrames,
  'the panel shows what the assistant sees': contextText.includes('LEARNER HAND DATA') && contextText.includes('Task: '),
  'the chat panel sends the hand data and says so': asked.hand_session === sessionId && ['good', 'partial'].includes(reply.hand_data) && reply.from_hands === true && answerShown.includes('From your camera'),
  'recording pauses while the learner asks': whileAsking === false && afterAsking === true,
  'a question without the camera is unchanged': withoutHands.status === 200 && withoutHands.hand_data === null && withoutHands.from_hands === false,
  'stopping releases the camera': stopped,
  'deleted hand data is gone': deletedStatus === 404 && afterDelete.status === 200 && afterDelete.hand_data === 'unavailable',
  'fits a 390 px screen': overflow <= 0,
  'no page errors': problems.length === 0,
};
console.log(JSON.stringify({ checks, trackerLoadMs, overlayPixels, taskEnd: end, atEnd, resumed, badges, subscriber,
  liveFrames: live?.frames?.length, session, asked, reply, answerShown, errors: problems, contextText }, null, 1));
await browser.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
