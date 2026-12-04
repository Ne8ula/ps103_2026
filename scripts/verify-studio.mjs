import {chromium,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const url=process.env.BENCHMATE_URL||'http://127.0.0.1:5174';
const out=process.env.BENCHMATE_EVIDENCE||join(tmpdir(),'benchmate-studio-review');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BENCHMATE_BROWSER||'msedge'});
try {
  for(const width of [1440,393,320]){
    const context=await browser.newContext({viewport:{width,height:width===1440?960:852}});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const button=(name)=>page.getByRole('button',{name,exact:true});
    const click=name=>button(name).click();
    await page.goto(url);
    await page.screenshot({path:join(out,'login-'+width+'.png')});
    await click('Alex Expert Studio');await click('Sign in as Alex');
    const tour=page.getByRole('dialog',{name:'Editor tour'});
    await expect(tour).toBeVisible();
    if(width===393){
      await click('Skip tour');await page.reload();await expect(tour).toHaveCount(0);
      await click('Editor tour');
    }
    for(const [index,target] of ['projects','timeline','markers','selected','order','title','instruction','decisions','preview','publish'].entries()){
      await expect(tour.locator('.st-tour-meta')).toContainText((index+1)+' / 10');
      await expect.poll(()=>page.evaluate(name=>{
        const rect=selector=>document.querySelector(selector).getBoundingClientRect();
        const t=rect('[data-tour="'+name+'"]'), r=rect('.st-tour-ring'), c=rect('.st-tour-card');
        return t.width>0&&t.height>0&&t.top>=0&&t.bottom<=innerHeight+.5&&
          r.left<=t.left&&r.right>=t.right&&r.top<=t.top&&r.bottom>=t.bottom&&
          c.left>=0&&c.right<=innerWidth&&c.top>=0&&c.bottom<=innerHeight&&
          (c.top>=t.bottom||c.bottom<=t.top||c.left>=t.right||c.right<=t.left);
      },target),{message:'Coachmark geometry for '+target+' at '+width}).toBe(true);
      if(target==='instruction'){
        await page.screenshot({path:join(out,'tour-'+width+'.png')});
        await click('Previous tour step');await expect(tour.getByRole('heading')).toHaveText('Name the action');await click('Next');
      }
      await click(index===9?'Finish':'Next');
    }
    await expect(tour).toHaveCount(0);
    await page.reload();await expect(button('Editor tour')).toBeVisible();await expect(tour).toHaveCount(0);
    await click('Editor tour');await page.keyboard.press('Escape');await expect(button('Editor tour')).toBeFocused();
    await expect(page.locator('.st-step')).toHaveCount(22);
    await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
    await expect(button('Publish')).toBeDisabled();
    await page.screenshot({path:join(out,'editor-'+width+'.png')});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await click('Play source');await expect(button('Pause source')).toBeVisible();await click('Pause source');
    const scrub=page.getByLabel('Scrub source footage');
    await scrub.fill('18');await click('Split');await expect(page.locator('.st-step')).toHaveCount(23);
    await click('Move step up');await click('Delete');await expect(page.locator('.st-step')).toHaveCount(22);
    await click('Undo');await expect(page.locator('.st-step')).toHaveCount(23);
    await click('Add step');await expect(button('Private preview')).toBeDisabled();
    await page.getByLabel('Step title',{exact:true}).fill('Check the frame');
    await page.getByLabel('Instruction',{exact:true}).fill('Check the frame alignment.');
    await page.getByLabel('Start time (seconds)',{exact:true}).fill('21');await page.getByLabel('Start time (seconds)',{exact:true}).press('Enter');
    await page.getByLabel('End time (seconds)',{exact:true}).fill('22');await page.getByLabel('End time (seconds)',{exact:true}).press('Enter');
    await click('Private preview');await expect(button('Publish')).toBeEnabled();
    await click('Back to edit');
    if(width<761)await click('Step details');
    await page.getByLabel('Instruction',{exact:true}).fill('Align the frame and check it again.');
    await expect(button('Publish')).toBeDisabled();
    await page.reload();
    await expect(page.locator('.st-step')).toHaveCount(24);
    await click('Private preview');await click('Play guide');await expect(button('Pause')).toBeVisible();
    await click('Next step');await expect(page.locator('.st-reader-step .st-kicker')).toHaveText('Step 2 / 24');
    await click('Publish');await expect(button('Published')).toBeDisabled();
    await click('Switch account');await click('Jules Learner workspace');await click('Sign in as Jules');
    await page.getByRole('button',{name:/X1 Carbon wiper mod 24 steps/}).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('.st-reader')).toContainText('Step 1 / 24');
    await page.keyboard.press('Escape');
    await click('Profile');await click('Switch account');
    await click('Alex Expert Studio');await click('Sign in as Alex');
    if(width===1440){
      await click('Projects');
      await expect(page.getByLabel('Project',{exact:true})).toBeVisible();
      await page.getByLabel('Project',{exact:true}).selectOption('hand-washing-gemini-7c839f');
      await click('Open in editor');
      await expect(page.locator('.st-step')).toHaveCount(4);
      await page.waitForFunction(()=>document.querySelector('.st-screen video')?.readyState>=2);
      await expect(page.locator('h1')).toContainText(/hand.washing/i);
    }
    expect(errors).toEqual([]);
    await context.close();
    console.log('Verified '+width+'px, role routing, timeline edits, preview gate and learner publication.');
  }
} finally{await browser.close();}
