import {chromium} from '@playwright/test';
import {preview} from 'vite';
const server = await preview({configFile:'web/vite.config.js',preview:{port:4198,host:'127.0.0.1',strictPort:true}});
const browser=await chromium.launch({channel:'msedge'});
try {
  const p=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'});
  await p.route('**/api/tutorialgen/**',r=>r.abort());
  const b=name=>p.getByRole('button',{name,exact:true});
  await p.goto('http://127.0.0.1:4198/demo/#studio');
  await b('Review corrected X1C guide').click({timeout:6000});
  if(await b('Skip tour').isVisible())await b('Skip tour').click();
  await p.locator('video').first().evaluate(v=>{v.pause();v.currentTime=146;});
  await p.waitForTimeout(700);
  await p.screenshot({path:'tmp/maker-day-4/studio.png'});
  await p.goto('http://127.0.0.1:4198/demo/#bench');
  const timeline=p.getByRole('toolbar',{name:'Step timeline'}).getByRole('button');
  await timeline.nth(1).click();
  await p.locator('.dm-learn video:visible').evaluate(v=>{v.pause();v.currentTime=116;});
  await p.waitForTimeout(600);
  await p.screenshot({path:'tmp/maker-day-4/bench.png'});
  await b('Ask about this task').click();
  const dialog=p.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('Which two printed components does the SteinWipe guide include?');
  await b('Show answer').click();
  await dialog.locator('.dm-chat-answer').last().locator('summary').click();
  await p.screenshot({path:'tmp/maker-day-4/chat.png'});
} finally {await browser.close();await server.close();}
