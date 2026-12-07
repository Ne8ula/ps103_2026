// Screenshots every slide of the revised deck and reports content that overflows its frame.
import {chromium} from '@playwright/test';
import {pathToFileURL} from 'node:url';
const out = process.argv[2];
const browser = await chromium.launch({channel: 'msedge'});
try {
  const p = await browser.newPage({viewport: {width: 1636, height: 982}});
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(pathToFileURL('BenchMate_Product_Studio_Final.html').href);
  const count = await p.locator('.slide').count();
  for (let i = 1; i <= count; i++) {
    if (i > 1) await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(900);
    const report = await p.evaluate(() => {
      const slide = document.querySelector('.slide:not([hidden])'), frame = slide.querySelector('.frame').getBoundingClientRect();
      const foot = slide.querySelector('.foot')?.getBoundingClientRect();
      const take = slide.querySelector('.frame > .take')?.getBoundingClientRect();
      const spill = [...slide.querySelectorAll('.frame *')].filter(e => {
        const r = e.getBoundingClientRect();
        if (!r.width || e.closest('.foot,.cover-art,.head')) return false;
        const hitsTake = take && !e.closest('.take') && r.bottom > take.top + 1 && r.top < take.top;
        return r.right > frame.right + 1 || (foot && r.bottom > foot.top + 1) || hitsTake;
      }).map(e => e.className || e.tagName);
      const v = slide.querySelector('video');
      return {title: slide.dataset.title, spill: [...new Set(spill)], video: v && {t: Math.round(v.currentTime), paused: v.paused, w: v.videoWidth, h: v.videoHeight}};
    });
    console.log(i, JSON.stringify(report));
    await p.screenshot({path: `${out}/revised-${String(i).padStart(2, '0')}.jpg`, quality: 70});
  }
  console.log('errors', errors);
} finally { await browser.close(); }
