import {chromium,expect} from '@playwright/test';

const base=process.env.BENCHMATE_URL||'http://127.0.0.1:5180';
const browser=await chromium.launch({channel:process.env.BENCHMATE_BROWSER||'msedge'});
try{
  for(const width of [1440,390]){
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const button=name=>page.getByRole('button',{name,exact:true});
    const dialog=page.getByRole('dialog');
    await page.route('**/api/tutorialgen/**',route=>route.abort());
    await page.goto(base+'/demo/#bench');
    const sections=page.getByRole('toolbar',{name:'Step timeline'}).getByRole('button');
    const search=dialog.getByRole('searchbox',{name:'Question about this task'});
    const cases=[
      ['Open the printer workspace','printer off',/power|turn off/i],
      ['Position the drilling template','task is complete',/indentations|mark/i],
      ['Drill the mounting holes','size drill bit',/1\/16/],
      ['Clean the holes and rails','vacuum',/debris/i],
      ['Fit the backing plate','torque',/outside the tutorial/i],
      ['Mount and align the wiper','wiper binds',/hole/i],
      ['Check the nozzle position','G-code test',/on/i],
    ];
    for(const [i,[title,query,answer]] of cases.entries()){
      await sections.nth(i).click();
      if(i===0) {
        await button('Play guide').click();
        await expect.poll(()=>page.locator('.dm-learn video:visible').evaluate(v=>!v.paused)).toBe(true);
      }
      await button('Ask about this task').click();
      await expect.poll(()=>page.locator('.dm-learn video:visible').evaluate(v=>v.paused)).toBe(true);
      await expect(dialog.getByRole('heading',{name:title,exact:true})).toBeVisible();
      await expect(dialog.locator('.dm-chat-answer')).toHaveCount(0);
      await expect(dialog.getByText(/hand[ -]?wash|scrubb?ing/i)).toHaveCount(0);
      await search.fill('scrub');
      await expect(dialog.locator('.dm-chat-prompt')).toHaveCount(0);
      await search.fill(i===3?'drill bit':'vacuum');
      await expect(dialog.locator('.dm-chat-prompt')).toHaveCount(0);
      await search.fill(query);
      await dialog.locator('.dm-chat-prompt').first().click();
      await expect(dialog.locator('.dm-chat-answer')).toContainText(answer);
      await button('Close chat').click();
    }
    await sections.nth(3).click();
    await button('Ask about this task').click();
    await search.fill('vacuum');
    await search.press('Enter');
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
      await button('Ask about this task').click();await input.fill(question);await button('Send').click();
      await expect(dialog.locator('.dm-chat-answer')).toContainText(answer);
    }
    expect(errors).toEqual([]);await page.close();console.log('Chat verified at '+width+'px');
  }
}finally{await browser.close();}
