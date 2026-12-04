// Exercise a rejected final check followed by a successful retry on a published phone guide.
// Pass the learner URL, a Y4M camera recording, Chromium executable and the host's public leaf certificate.
import assert from 'node:assert/strict';
import {X509Certificate,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';

const [url,recording,executablePath,certFile]=process.argv.slice(2);
const cert=new X509Certificate(readFileSync(certFile));
const fingerprint=createHash('sha256').update(cert.publicKey.export({type:'spki',format:'der'})).digest('base64');
const browser=await chromium.launch({executablePath,args:[
  '--ignore-certificate-errors-spki-list='+fingerprint,'--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture='+resolve(recording),'--enable-unsafe-swiftshader',
]});
try {
  const page=await browser.newPage({hasTouch:true,permissions:['camera'],viewport:{width:390,height:844}});
  let checks=0;
  await page.route('**/learner/sessions/check-action',async route=>{
    const body=route.request().postDataJSON();
    assert.equal(body.task,'Reassemble the printer');
    assert.ok(body.sheet.length>1000);
    checks++;
    await route.fulfill({json:checks===1?{status:'unconfirmed',observation:'The cover is obscured.'}:
      {status:'matched',observation:'The tube and covers are seated.'}});
  });
  await page.goto(url);
  const timeline=page.locator('.dm-strip__seg');
  await timeline.last().click();
  assert.equal(await page.locator('.dm-detail').count(),1);
  await page.getByRole('button',{name:'Turn camera on'}).click();
  await page.locator('.vx__tracking').waitFor({timeout:45000});
  const slider=page.getByRole('slider',{name:'Guide playback position'});
  await slider.fill(String(Number(await slider.getAttribute('max'))-1));
  await page.getByRole('button',{name:'Play guide'}).click();
  await page.getByText('Action not confirmed',{exact:true}).waitFor();
  assert.ok(await page.locator('.dm-edited-video video').evaluate(video=>video.paused));
  await page.getByRole('button',{name:'Retry check'}).click();
  await page.locator('.vx-verdict--matched').waitFor();
  assert.equal(await timeline.last().getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:'Finish session'}).click();
  await page.getByRole('heading',{name:'Session finished'}).waitFor();
  assert.match(await page.locator('.handoff-summary').innerText(),/1 camera-approved · 0 manual · 13 unchecked/);
  assert.equal(await page.locator('.vx video').count(),0);
  assert.equal(checks,2);
  console.log('Final checkpoint, rejection, retry, approved finish and camera teardown passed.');
} finally {await browser.close();}
