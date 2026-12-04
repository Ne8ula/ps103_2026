import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium, expect} from '@playwright/test';

const base = process.env.BENCHMATE_URL || 'http://127.0.0.1:5180';
const raw = 'pipeline/demo/out/media/raw.mp4';
const browser = await chromium.launch({channel: process.env.BENCHMATE_BROWSER || 'msedge'});
const dir = await mkdtemp(join(tmpdir(), 'benchmate-export-'));
try {
  const page = await browser.newPage({reducedMotion: 'reduce'});
  const button = name => page.getByRole('button', {name, exact: true});
  await page.goto(base + '/demo/#studio');
  await page.getByRole('button', {name: /X1C nozzle wiper install/}).click();
  await button('Edit footage').click();
  await button('Skip tour').click();
  await page.waitForFunction(() => document.querySelector('.st-screen video')?.readyState >= 2);
  const steps = page.locator('.st-step');
  await expect(steps).toHaveCount(7);
  while (await steps.count() > 1) {
    await steps.last().click();
    await button('Delete').click();
  }
  async function trim(label, value) {
    const field = page.getByLabel(label, {exact: true});
    await field.fill(value);
    await field.press('Enter');
  }
  const start = page.getByRole('slider', {name: 'Trim start'});
  const end = page.getByRole('slider', {name: 'Trim end'});
  await start.scrollIntoViewIfNeeded();
  const box = await start.boundingBox(), x = box.x + box.width - 5, y = box.y + box.height / 2;
  const originalStart = Number(await start.getAttribute('aria-valuenow'));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 12, y);
  await page.mouse.up();
  assert.ok(Number(await start.getAttribute('aria-valuenow')) > originalStart);
  await button('Undo').click();
  assert.equal(Number(await start.getAttribute('aria-valuenow')), originalStart);
  const originalEnd = Number(await end.getAttribute('aria-valuenow'));
  await end.press('ArrowLeft');
  assert.equal(Number(await end.getAttribute('aria-valuenow')), originalEnd - .05);
  await trim('Start time (seconds)', '45');
  await trim('End time (seconds)', '52.5');
  await page.getByText('Clip decisions', {exact: false}).first().click();
  const decisions = page.getByRole('combobox', {name: /Clip decision/});
  await expect(decisions).toHaveCount(4);
  await decisions.nth(2).selectOption('cut');
  await page.getByLabel('Scrub source footage').fill('50.85');
  await button('Split').click();
  await button('Move step up').click();
  await button('Private preview').click();
  const slider = page.getByRole('slider', {name: 'Guide playback position'});
  const expectedDuration = 1.65 + 2.53 / 3 + 2.38 + .04;
  assert.ok(Math.abs(Number(await slider.getAttribute('max')) - expectedDuration) < .001);
  await button('Back to edit').click();
  await button('Export video').click();
  const link = page.getByRole('link', {name: /^Download (MP4|WEBM)$/});
  await expect(link.or(page.locator('.st-export [role=alert]'))).toBeVisible({timeout: 60000});
  if (await page.locator('.st-export [role=alert]').count()) throw Error(await page.locator('.st-export [role=alert]').innerText());
  const saving = page.waitForEvent('download');
  await link.click();
  const download = await saving;
  const filename = join(dir, download.suggestedFilename());
  await download.saveAs(filename);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', filename]));
  assert.ok(Math.abs(Number(probe.format.duration) - expectedDuration) < .08);
  assert.deepEqual(probe.streams.map(s => s.codec_type).sort(), ['audio', 'video']);

  function decode(file, time, options) {
    return execFileSync('ffmpeg', ['-v', 'error', '-ss', String(time), '-i', file, ...options, 'pipe:1']);
  }
  const frames = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v',
    '-show_frames', '-show_entries', 'frame=pts_time', '-of', 'json', filename])).frames;
  for (const edited of [.4, 1.9, 2.9]) {
    // FFmpeg seeks to the next output frame. Each encoded frame samples the
    // source frame already on screen at the corresponding edit time.
    const pts = Number(frames.find(frame => Number(frame.pts_time) >= edited - .00001).pts_time);
    const source = pts < 1.65 ? 50.85 + pts : pts < 1.65 + 2.53 / 3 ? 45 + (pts - 1.65) * 3
      : 47.53 + pts - (1.65 + 2.53 / 3);
    const args = ['-frames:v', '1', '-vf', 'scale=80:45', '-pix_fmt', 'rgb24', '-f', 'rawvideo'];
    const actual = decode(filename, pts - .0001, args), original = decode(raw, Math.floor(source * 15 + .001) / 15 - .0001, args);
    assert.equal(actual.length, 80 * 45 * 3);
    const mae = actual.reduce((sum, v, i) => sum + Math.abs(original[i] - v), 0) / actual.length;
    assert.ok(mae < 8, 'Picture differs at edited second ' + edited + ' by ' + mae);
  }
  function rms(file, time) {
    const pcm = decode(file, time, ['-t', '0.3', '-vn', '-ar', '8000', '-ac', '1', '-f', 'f32le']);
    const values = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
    return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length);
  }
  assert.ok(rms(filename, 1.9) < .001, 'Fast footage should be silent');
  const originalLevel = rms(raw, 48.1);
  assert.ok(originalLevel > .001);
  assert.ok(Math.abs(rms(filename, 1.65 + 2.53 / 3 + .57) / originalLevel - 1) < .35, 'Kept audio level differs');
  console.log('Verified trims, split, cut, 3x playback, reorder, preview and downloaded ' +
    probe.format.duration + 's ' + download.suggestedFilename() + ' against source frames and audio.');

  const phone = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true, reducedMotion: 'reduce'});
  await phone.goto(base + '/demo/#studio');
  await phone.getByRole('button', {name: /X1C nozzle wiper install/}).click();
  await phone.getByRole('button', {name: 'Edit footage', exact: true}).click();
  await phone.getByRole('button', {name: 'Skip tour'}).click();
  const session = await phone.context().newCDPSession(phone);
  for (const [name, dx] of [['Trim start', 4], ['Trim end', -4]]) {
    const handle = phone.getByRole('slider', {name, exact: true});
    await handle.scrollIntoViewIfNeeded();
    const rect = await handle.boundingBox(), before = Number(await handle.getAttribute('aria-valuenow'));
    const point = {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2};
    await session.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [point]});
    await session.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{...point, x: point.x + dx}]});
    await session.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    assert.ok((Number(await handle.getAttribute('aria-valuenow')) - before) * dx > 0);
    await phone.getByRole('button', {name: 'Undo', exact: true}).tap();
    await expect(handle).toHaveAttribute('aria-valuenow', String(before));
  }
  console.log('Verified both touch handles and undo at 390px.');
  if (process.env.BENCHMATE_FULL_EXPORT) {
    await phone.getByRole('button', {name: 'Private preview', exact: true}).click();
    const duration = Number(await phone.getByRole('slider', {name: 'Guide playback position'}).getAttribute('max'));
    await phone.getByRole('button', {name: 'Back to edit', exact: true}).click();
    await phone.getByRole('button', {name: 'Export video', exact: true}).click();
    const full = phone.getByRole('link', {name: /^Download (MP4|WEBM)$/});
    await expect(full.or(phone.locator('.st-export [role=alert]'))).toBeVisible({timeout: 240000});
    if (await phone.locator('.st-export [role=alert]').count()) throw Error(await phone.locator('.st-export [role=alert]').innerText());
    const pending = phone.waitForEvent('download');
    await full.click();
    const file = await pending, target = join(dir, 'full-' + file.suggestedFilename());
    await file.saveAs(target);
    const actual = Number(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','csv=p=0',target]));
    assert.ok(Math.abs(actual - duration) < .1);
    console.log('Full seven-task sample exported and verified at ' + actual.toFixed(2) + ' seconds.');
  }
} finally {
  await browser.close();
  await rm(dir, {recursive: true, force: true});
}
