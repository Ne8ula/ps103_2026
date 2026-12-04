import {chromium,expect} from '@playwright/test';

const base=process.env.BENCHMATE_URL||'http://127.0.0.1:5180';
const browser=await chromium.launch({channel:process.env.BENCHMATE_BROWSER||'msedge'});
try {
  async function createCourse(file) {
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const button=name=>page.getByRole('button',{name,exact:true});
    if (file && process.env.BENCHMATE_TEST_API) {
      await page.route('**/api/tutorialgen/**', async route=>{
        const path=new URL(route.request().url()).pathname.replace('/api/tutorialgen','');
        await route.fulfill({response:await route.fetch({url:process.env.BENCHMATE_TEST_API+path})});
      });
    }
    try {
      await page.goto(base+'/demo/#studio');
      await button('New project').click();
      await page.getByLabel('Project name').fill('Course creation check');
      await button('Create project').click();
      if(file) await page.locator('input[type=file]').setInputFiles(file);
      else await button('Use sample materials').click();
      await button('Start AI annotation').click();
      const next=button('Review footage');
      await expect(next).toBeEnabled({timeout:file?180000:20000});
      if(file)await expect(page.locator('.bm-outline .bm-motion-frame').first()).toBeAttached();
      await next.click();
      await button('Skip tour').click();
      await page.getByLabel('Step title').fill('Inspect the prepared material');
      await button('Continue to questions').click();
      const answer=page.getByRole('textbox',{name:'Answer'}).first();
      if(await answer.count()){
        await answer.fill('Confirm the alignment before continuing.');
        await button('Save answer').first().click();
      }
      await page.getByRole('button',{name:/^(Update the course|Continue with draft)$/}).click();
      await expect(button('Private preview')).toBeEnabled({timeout:file?180000:20000});
      await expect(button('Publish to Bench')).toBeDisabled();
      await button('Private preview').click();
      await expect(page.locator('#dm-step-title:visible')).toHaveText('Inspect the prepared material');
      await button('Back to finalize').click();
      await button('Publish to Bench').click();
      await page.getByRole('button',{name:/Course creation check/}).click();
      await page.getByRole('link',{name:'Open in Bench'}).click();
      await expect(page.getByLabel('Course',{exact:true})).toContainText('Course creation check');
      if(errors.length)throw Error(errors.join('\n'));
      console.log('Created and published via '+(file?'Python upload':'recorded annotation'));
    }catch(e){console.error((await page.locator('body').innerText()).slice(-1500));throw e;}
    finally {await page.close();}
  }
  const approval=await browser.newPage({reducedMotion:'reduce'});
  await approval.goto(base+'/demo/#studio');
  const action=name=>approval.getByRole('button',{name,exact:true});
  await action('New project').click();
  await approval.getByLabel('Project name').fill('Outline approval');
  await action('Create project').click();
  await action('Use sample materials').click();
  await action('Start AI annotation').click();
  await expect(approval.locator('.bm-outline ol>li')).toHaveCount(7);
  await action('Approve outline').click();
  await action('Continue with draft').click();
  await expect(action('Publish to Bench')).toBeDisabled();
  await action('Private preview').click();
  await expect(approval.locator('.bm-glossary li')).toHaveCount(4);
  await approval.close();
  await createCourse();
  if(process.env.BENCHMATE_TEST_VIDEO)await createCourse(process.env.BENCHMATE_TEST_VIDEO);
  for (const width of [1440,390]) {
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const button=name=>page.getByRole('button',{name,exact:true});
    await page.goto(base+'/demo/');
    await page.getByRole('link',{name:/Open Studio/}).click();
    await page.getByRole('button',{name:/X1C nozzle wiper install/}).click();
    await button('Edit footage').click();
    await button('Next').click();
    await button('Skip tour').click();
    if(width<700) await button('Step details').click();
    await page.getByLabel('Step title').fill('Verify the wiper position');
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Editor overflows '+width);
    if(process.env.BENCHMATE_EVIDENCE)await page.screenshot({path:process.env.BENCHMATE_EVIDENCE+'/studio-'+width+'.png'});
    await button('Back to project').click();
    await expect(button('Publish to Bench')).toBeDisabled();
    await button('Private preview').click();
    await expect(page.locator('#dm-step-title:visible')).toHaveText('Verify the wiper position');
    const player=page.locator('.dm-learn video:visible');
    const activeCaption=()=>player.evaluate(v=>Array.from(v.textTracks).find(t=>t.label==='Action captions')?.activeCues?.[0]?.text||'');
    await expect.poll(activeCaption).toMatch(/glass|components/i);
    const overlay=page.getByRole('group',{name:'Current action'});
    await expect(overlay.locator('.guide-cue__action')).toHaveText(await activeCaption());
    await expect(overlay.locator('.guide-cue__task')).toHaveText('Task 01 / 07');
    const actions=page.getByRole('region',{name:'Actions in this task'});
    const firstAction=await actions.locator('button').first().innerText();
    const timestamp=actions.locator('button:enabled').nth(1);
    const actionLabel=await timestamp.locator('.dm-outline2__label').innerText();
    await timestamp.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const dock=page.getByRole('group',{name:'Floating video controls'});
    await expect(dock).toBeVisible();
    const originalVideo=await player.elementHandle();
    const scrollBefore=await page.evaluate(()=>scrollY);
    await timestamp.click();
    await expect.poll(activeCaption).toBe(actionLabel);
    await expect(overlay.locator('.guide-cue__action')).toHaveText(actionLabel);
    const cueBox=await overlay.boundingBox();
    const videoBox=await player.boundingBox();
    expect(cueBox.x).toBeGreaterThanOrEqual(videoBox.x);
    expect(cueBox.y+cueBox.height).toBeLessThan(videoBox.y+videoBox.height);
    await button('Floating video captions').click();
    await expect(overlay).toHaveCount(0);
    await button('Floating video captions').click();
    await expect(overlay.locator('.guide-cue__action')).toHaveText(actionLabel);
    await expect.poll(()=>player.evaluate(v=>!v.paused)).toBe(true);
    expect(Math.abs(await page.evaluate(()=>scrollY)-scrollBefore)).toBeLessThan(2);
    const bounds=await dock.boundingBox();
    expect(bounds.x+bounds.width).toBeGreaterThan(width-35);
    expect(bounds.y).toBeGreaterThan(900/2);
    if(width<700)expect(bounds.y+bounds.height).toBeLessThan((await page.locator('.dm-pager:visible').boundingBox()).y);
    await button('Dismiss floating video').click();
    await expect(dock).toBeHidden();
    await timestamp.click();
    await expect(dock).toBeVisible();
    await button('Pause floating video').click();
    await button('Return to full-size video').click();
    await expect(dock).toBeHidden();
    expect(await player.evaluate((v,original)=>v===original,originalVideo)).toBe(true);
    await expect(page.getByRole('heading',{name:'Required precautions'})).toBeVisible();
    await page.locator('.dm-detail summary').filter({hasText:'Details'}).click();
    await expect(page.locator('.dm-task-facts dt')).toContainText(['Tools','Materials','Instructions','Completion check']);
    await button('Action captions').click();
    await expect.poll(activeCaption).toBe('');
    await expect(overlay).toHaveCount(0);
    await page.getByRole('toolbar',{name:'Step timeline'}).getByRole('button',{name:/^Step 2:/}).click();
    await expect(actions.locator('button').first()).not.toHaveText(firstAction,{useInnerText:true});
    await button('Action captions').click();
    await expect.poll(activeCaption).toMatch(/template|guide hole/i);
    await expect(overlay.locator('.guide-cue__task')).toHaveText('Task 02 / 07');
    const seekBar=page.getByRole('slider',{name:'Guide playback position'});
    const sectionStart=Number(await seekBar.inputValue());
    const secondTitle=await page.locator('#dm-step-title:visible').innerText();
    const secondAction=await actions.locator('button').first().innerText();
    await seekBar.fill((sectionStart-.25).toFixed(2));
    await expect(page.locator('#dm-step-title:visible')).toHaveText('Verify the wiper position');
    await button('Play guide').click();
    await expect(page.locator('#dm-step-title:visible')).toHaveText(secondTitle);
    await expect(actions.locator('button').first()).toHaveText(secondAction,{useInnerText:true});
    await button('Pause').click();
    const sections=page.getByRole('toolbar',{name:'Step timeline'}).getByRole('button');
    await expect(sections).toHaveCount(7);
    const actionLists=new Set();
    for(let index=0;index<7;index++){
      await sections.nth(index).click();
      await expect(actions).toBeVisible();
      actionLists.add(await actions.innerText());
    }
    expect(actionLists.size).toBe(7);
    await sections.nth(4).click();
    const study=page.locator('.dm-study-sheet .bm-motion');
    await expect(study.locator('.bm-motion-phase')).toHaveText('Center screw loosely threaded');
    const figureBox=await study.boundingBox();
    const listBox=await actions.boundingBox();
    if(width>1000)expect(figureBox.x+figureBox.width).toBeLessThanOrEqual(listBox.x+1);
    else expect(figureBox.y+figureBox.height).toBeLessThanOrEqual(listBox.y+1);
    await button('Play motion').click();
    await expect(study.locator('.bm-motion-phase')).toHaveText('Align the two outside holes');
    await expect(button('Replay motion')).toBeVisible({timeout:2800});
    await expect(study.locator('.bm-motion-phase')).toHaveText('Snug the center screw');
    for(const [index,start,finish] of [[5,'Check upward and downward play','The mount should move freely'],
                                      [6,'Locate the console input','X selects the axis to home']]){
      await sections.nth(index).click();
      await expect(study.locator('.bm-motion-phase')).toHaveText(start);
      await page.getByRole('slider',{name:'Motion diagram frame'}).fill('35');
      await expect(study.locator('.bm-motion-phase')).toHaveText(finish);
    }
    await page.getByRole('toolbar',{name:'Step timeline'}).getByRole('button',{name:/^Step 1:/}).click();
    await expect.poll(activeCaption).toMatch(/glass|components/i);
    const motion=page.getByRole('slider',{name:'Motion diagram frame'});
    await expect(motion).toHaveValue('0');
    await button('Play motion').click();
    await expect.poll(()=>motion.inputValue()).not.toBe('0');
    await button('Compare with recorded movement').click();
    const recording=page.getByLabel('Recorded movement',{exact:true});
    await expect(recording).toHaveAttribute('src',/raw/);
    await button('Play recording').click();
    await expect.poll(()=>recording.evaluate(v=>v.currentTime)).toBeGreaterThan(50.8);
    await button('View movement diagram').click();
    await page.locator('.bm-glossary summary').click();
    const glossary=page.locator('.bm-glossary');
    const details=glossary.locator('li img');
    await expect(details).toHaveCount(4);
    expect(new Set(await details.evaluateAll(images=>images.map(img=>img.src))).size).toBe(4);
    for(const diagram of await details.all()){
      await diagram.scrollIntoViewIfNeeded();
      await expect.poll(()=>diagram.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
      await expect(diagram).toHaveAttribute('alt',/.+/);
      const box=await diagram.boundingBox();
      expect(box.width).toBeGreaterThan(230);
      expect(box.x+box.width).toBeLessThanOrEqual(width);
    }
    await page.locator('.bm-glossary li').filter({hasText:'Avoid overtightening'}).getByRole('button').click();
    await expect(page.locator('.bm-spoken:visible')).toContainText('Avoid overtightening');
    await button('Pause').click();
    await button('Play guide').click();
    await expect.poll(()=>page.locator('.dm-learn video:visible').evaluate(v=>v.currentTime)).toBeGreaterThan(0);
    await button('Back to finalize').click();
    await button('Publish to Bench').click();
    await page.getByRole('button',{name:/X1C nozzle wiper install/}).click();
    await page.getByRole('link',{name:'Open in Bench'}).click();
    await expect(page.locator('#dm-step-title:visible')).toHaveText('Verify the wiper position');
    await button('Give feedback').click();
    await page.getByLabel('Feedback on step 1').fill('The new title is clear.');
    await button('Send').click();
    await page.reload();
    await expect(page.locator('#dm-step-title:visible')).toHaveText('Verify the wiper position');
    await expect(page.getByText('The new title is clear.')).toBeVisible();
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Bench overflows '+width);
    await expect(page.getByRole('link',{name:'Little Cat guided project'})).toHaveCount(0);
    const taskPanel = page.getByRole('complementary',{name:'All steps'});
    await taskPanel.getByRole('button',{name:'Ask about this task'}).click();
    await expect(page.getByRole('dialog',{name:'Ask about this task'})).toBeVisible();
    if(errors.length) throw Error(errors.join('\n'));
    await page.close();
    console.log(width+'px: edited, previewed, published, reopened in Bench, opened task chat');
  }
}finally{await browser.close();}
