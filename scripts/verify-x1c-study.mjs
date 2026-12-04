import {chromium,expect} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';

const base=process.env.BENCHMATE_URL||'http://127.0.0.1:5186';
const catalog=JSON.parse(await readFile('pipeline/tutorialgen/prompts/x1c_references.json','utf8'));
const checks=[];
const browser=await chromium.launch({channel:process.env.BENCHMATE_BROWSER||'msedge'});
try{
  for(const mode of ['recorded','live']){
    const page=await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    if(mode==='recorded')await page.route('**/api/tutorialgen/**',r=>r.abort());
    await page.goto(base+'/demo/#bench');
    const button=name=>page.getByRole('button',{name,exact:true});
    const steps=page.getByRole('toolbar',{name:'Step timeline'}).getByRole('button');
    const dialog=page.getByRole('dialog');
    for(const [index,ref] of [[1,catalog[0]],[5,catalog[1]]]){
      await steps.nth(index).click();
      await button('Ask about this task').click();
      await expect(dialog.getByRole('heading',{level:2})).toHaveText(index===1?'Position the drilling template':'Mount and align the wiper');
      if(mode==='recorded'){
        await dialog.getByRole('searchbox').fill(ref.question);
        await button('Show answer').click();
      }else{
        await expect(dialog).toContainText('Live · project evidence');
        await dialog.getByLabel('Chat question').fill(ref.question);
        await button('Send').click();
      }
      const answer=dialog.locator('.dm-chat-answer').last();
      await expect(answer).toContainText(ref.excerpt,{timeout:45000});
      await answer.locator('summary').click();
      const quote=answer.locator('blockquote');
      await expect(quote.locator('p')).toHaveText(ref.excerpt);
      await expect(quote.locator('small')).toHaveText(index===1?'Mod creator instructions':'Official · Bambu Lab');
      await expect(quote.getByRole('link',{name:ref.title})).toHaveAttribute('href',ref.url);
      checks.push({mode,task:index+1,question:ref.question,excerpt:ref.excerpt,url:ref.url,
        label:await quote.locator('small').textContent()});
      await button('Close chat').click();
    }
    await steps.nth(3).click();
    await expect(page.getByText('References for this task',{exact:true})).toHaveCount(0);
    if(mode==='live'){
      await page.goto(base+'/demo/#studio');
      await button('Review experimental X1C chapters').click();
      if(await button('Skip tour').isVisible())await button('Skip tour').click();
      await page.getByLabel('Step title').fill('Check the workspace opening');
      const trim=page.getByLabel('Start time (seconds)');
      const edited=Number(await trim.inputValue())+3;
      await trim.fill(String(edited));await trim.press('Enter');
      await page.getByText('Fine actions',{exact:true}).click();
      await expect(page.locator('details[open] .st-transcript-line').first()).toBeVisible();
      await button('Private preview').click();
      await expect(page.locator('#dm-step-title:visible')).toContainText('Check the workspace opening');
      await button('Ask about this task').click();
      await dialog.getByLabel('Chat question').fill('What does this step show?');
      const sent=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/chat'));
      await button('Send').click();
      const {playback}= (await sent).postDataJSON();
      const source=await page.locator('.dm-learn video:visible').evaluate(v=>v.currentTime);
      expect(playback.source_time).toBeGreaterThanOrEqual(edited-.05);
      expect(Math.abs(source-playback.source_time)).toBeLessThan(.25);
      expect(playback.recording_time).toBeCloseTo(2940+source,0);
      expect(playback.chapter).toBe('Check the workspace opening');
      await expect(dialog.locator('.dm-chat-answer')).toBeVisible({timeout:45000});
      checks.push({mode:'edited preview',edited,source,playback});
      await button('Close chat').click();
      await button('Return to workflow').click();
      await button('All projects').click();
      await button('Review corrected X1C guide').click();
      await button('Private preview').click();
      const corrected=page.getByRole('toolbar',{name:'Step timeline'}).getByRole('button');
      await expect(corrected).toHaveCount(7);
      for(const [i,title] of [[1,'Position the drilling template'],[2,'Drill the mounting holes'],[3,'Clean the holes and rails']]){
        await corrected.nth(i).click();
        await expect(page.locator('#dm-step-title:visible')).toHaveText(title);
      }
      checks.push({mode:'label-corrected preview',tasks:await corrected.count()});
    }
    expect(errors).toEqual([]);
    await page.close();
  }
  await writeFile('docs/evidence/x1c-study/browser.json',JSON.stringify(checks,null,2)+'\n');
}finally{await browser.close();}
