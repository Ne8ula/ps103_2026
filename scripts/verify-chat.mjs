import {chromium,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const base=process.env.BENCHMATE_URL||'http://127.0.0.1:5180';
const examples=JSON.parse(await readFile(new URL('../web/src/demo/assets/chat-examples.json',import.meta.url),'utf8'));
const browser=await chromium.launch({channel:process.env.BENCHMATE_BROWSER||'msedge'});
try{
  for(const width of [1440,390]){
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const button=name=>page.getByRole('button',{name,exact:true});
    const dialog=page.getByRole('dialog');
    await page.route('**/api/tutorialgen/**',route=>route.abort());
    await page.goto(base+'/demo/#bench');
    await button('Ask about this task').click();
    for(const row of examples){
      await dialog.locator('.dm-chat-prompt').filter({hasText:row.request.question}).click();
      await expect(dialog.locator('.dm-chat-answer')).toContainText(row.response.answer);
      await expect(dialog.locator('.dm-chat-answer small').first()).toContainText('Offline');
    }
    await button('Show all 26 questions').click();
    await expect(dialog.locator('.dm-chat-prompt')).toHaveCount(26);
    const search=dialog.getByRole('searchbox',{name:'Search recorded questions'});
    await search.fill('torque');
    await dialog.locator('.dm-chat-prompt').click();
    await expect(dialog.locator('.dm-chat-answer')).toContainText('Outside the tutorial');
    await search.fill('vacuum');
    await dialog.locator('.dm-chat-prompt').click();
    const response=dialog.locator('.dm-chat-answer');
    await expect(response).toContainText(/debris/i);
    await response.locator('summary').click();
    await expect(response.locator('blockquote').first()).toContainText('Tutorial');
    await response.getByRole('button',{name:/Watch at/}).first().click();
    await expect(dialog).toBeHidden();
    await expect.poll(()=>page.locator('.dm-learn video:visible').evaluate(v=>v.currentTime)).toBeGreaterThan(100);
    await button('Ask about this task').click();
    const panel=await dialog.boundingBox();
    if(width<700)expect(panel.y).toBeGreaterThan(100);
    else expect(panel.x).toBeGreaterThan(width/2);
    await button('Close chat').click();
    await page.unroute('**/api/tutorialgen/**');
    if(process.env.BENCHMATE_TEST_API){
      await page.route('**/api/tutorialgen/**',async route=>{
        const path=new URL(route.request().url()).pathname.replace('/api/tutorialgen','');
        try{await route.fulfill({response:await route.fetch({url:process.env.BENCHMATE_TEST_API+path})});}
        catch(e){if(!page.isClosed())throw e;}
      });
      await button('Ask about this task').click();
      const input=page.getByLabel('Chat question');
      await input.fill('What do I check? @');
      await dialog.locator('.dm-chat-options button').filter({hasText:'Chapter 6'}).click();
      await input.fill((await input.inputValue())+'@0:15');
      const nextRequest=page.waitForRequest(req=>req.method()==='POST'&&req.url().endsWith('/chat'));
      await button('Send').click();
      const payload=(await nextRequest).postDataJSON();
      expect(payload.mentions).toHaveLength(2);
      expect(payload.mentions[0].chapter).toContain('wiper');
      expect(payload.mentions[1].source_time).toBeGreaterThan(0);
      await expect(dialog.locator('.dm-chat-answer')).toHaveCount(1);
      const jump=dialog.getByRole('button',{name:/Watch at/}).first();
      await jump.click();
      await expect(dialog).toBeVisible();
      await expect.poll(()=>page.locator('.dm-edited-video video').evaluate(v=>!v.paused)).toBe(true);
      await input.fill('And the next part?');
      const follow=page.waitForRequest(req=>req.method()==='POST'&&req.url().endsWith('/chat'));
      await button('Send').click();
      expect((await follow).postDataJSON().history.map(h=>h.role)).toEqual(['user','assistant']);
      await expect(dialog.locator('.dm-chat-answer')).toHaveCount(2);
      await button('Close chat').click();
      await page.goto(base+'/demo/#studio');
      await page.getByRole('button',{name:/X1C nozzle wiper install/}).click();
      await button('Tune and test chat').click();await button('Expert guidance').click();
      await button('Add reviewed answer').click();
      const question='What should I check on this mount?';
      const answer='Check that the backing plate sits flat.';
      await dialog.getByLabel('Question',{exact:true}).fill(question);
      await dialog.getByLabel('Reviewed answer',{exact:true}).fill(answer);
      await button('Save guidance').click();
      await expect(dialog.getByRole('status')).toContainText('Saved');
      await button('Test chat').click();
      await dialog.getByRole('button',{name:question,exact:true}).click();
      await expect(dialog.locator('.dm-chat-answer')).toContainText(answer);
      await button('Close chat').click();await button('Private preview').click();
      await button('Back to finalize').click();await button('Publish to Bench').click();
      await page.getByRole('button',{name:/X1C nozzle wiper install/}).click();
      await page.getByRole('link',{name:'Open in Bench'}).click();
      await button('Ask about this task').click();await dialog.getByRole('button',{name:question,exact:true}).click();
      await expect(dialog.locator('.dm-chat-answer')).toContainText(answer);
    }
    expect(errors).toEqual([]);await page.close();console.log('Chat verified at '+width+'px');
  }
}finally{await browser.close();}
