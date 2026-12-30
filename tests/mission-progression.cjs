// Exercise the production garage and real settlement code with forced outcomes.
// Serve dist at URL or localhost:4173, then run node tests/mission-progression.cjs.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {order} = require('./training-progress.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    const url = process.env.URL || 'http://127.0.0.1:4173/';
    const tap = key => page.tap('[data-a="'+key+'"]');
    const modes = page.locator('.s3-missions button[data-a=deploy]');
    const open = async n => {
      await tap('missions');
      await page.waitForSelector('.s3-missions');
      assert.deepEqual(await modes.evaluateAll(nodes=>nodes.map(el=>el.disabled)),[n<order.length]);
      assert.ok(await page.isEnabled(".s3-missions button[data-a=sandbox]"));
      if (n===order.length) return;
      const card=page.locator('.training-card');
      assert.equal(await card.locator('small').textContent(),'Mission '+(n+1)+' of '+order.length);
      assert.equal(await card.locator('button').getAttribute('data-v'),order[n]);
      assert.equal(await page.locator('.training-replay').count(),0);
      if(n===0) assert.equal(await card.locator('b').textContent(),'First Contact');
      if(n===2) assert.equal(await card.locator('b').textContent(),'Dead Air');
      if(n===1) assert.equal(await card.locator('b').textContent(),'Pinned at the Crossing');
    };
    const run = async (n,result,fromTab=true) => {
      if(fromTab) await tap('training');
      await page.waitForSelector('#sbx [data-a=go]');
      assert.equal(await page.locator('#sbx .tl').count(),0);
      assert.equal(await page.evaluate(()=>game.scene.keys.world.mission),order[n]);
      await tap('go');
      if((n===1 || n===2) && await page.locator('#crossing-tour button').count()) await page.click('#crossing-tour button');
      await page.waitForFunction(()=>!game.scene.keys.world.briefing);
      await page.evaluate(outcome=>{
        const w=game.scene.keys.world;
        if(w.mission==='tut0') w.sim.salvage=200;
        if(w.mission==='tut1' && outcome==='win'){
          w.sim.salvage=120;
          const u=w.sim.mech('Warden','player',16,37);
          for(const [part,hp] of Object.entries({la:0,ra:0,t:12,ll:0,rl:26}))u.parts[part].hp=hp;
          u.hp=38;
        }
        w.sim.finish(outcome); w.sim.outro=0; w.settle();
      },result);
      await page.waitForSelector(n<=1 && result==='win'?'#mission-debrief #hangar':'#sbx [data-a=leave]');
      assert.equal(await page.locator('#sbx [data-a=next]').count(), Number(n>1 && n<order.length-1 && result==='win'));
    };
    const owned = () => page.evaluate(()=>__camp().roster.map(m=>m.chassis));
    await page.goto(url);
    await open(0);
    // A disabled button cannot be used to bypass the training requirement.
    await modes.first().evaluate(el=>{el.disabled=false; el.click()});
    assert.equal(await modes.first().isDisabled(),true);
    await run(0,'lose');
    assert.deepEqual(await owned(),['Kestrel']);
    await tap('leave');
    await open(0);
    await run(0,'win');
    assert.deepEqual(await owned(),['Kestrel','Bastion']);
    await page.tap('#hangar');
    await open(1);
    await run(1,'lose');
    await tap('leave');
    await page.reload();
    await open(1);
    assert.deepEqual(await owned(),['Kestrel','Bastion']);
    console.log('PASS first win, loss, reload and lock');
    for(let n=1;n<order.length;n++) {
      await run(n,'win',n!==3);
      assert.deepEqual(await owned(),['Warden','Kestrel','Bastion']);
      if (n===1) {
        const recap = page.locator('#mission-debrief');
        assert.equal(await recap.locator('#training').textContent(), 'Training 02');
        assert.equal(await recap.locator('#results-title').textContent(), 'Pinned at the Crossing');
        assert.equal(await recap.locator('.hero-unit:visible').count(), 3);
        assert.equal(await recap.locator('#rescue-title').textContent(), 'Warden Rescued');
        assert.equal(await recap.locator('.finds').isVisible(), false);
        assert.equal(await recap.locator('.rescue-line small').textContent(), 'Repair in hangar');
        const fit = await recap.locator('.screen').evaluate(el => ({
          overflow: el.scrollHeight - el.clientHeight,
          gap: el.getBoundingClientRect().bottom - el.querySelector('#hangar').getBoundingClientRect().bottom
        }));
        assert.equal(fit.overflow, 0);
        assert(fit.gap >= 8);
        await recap.locator('#enter').tap();
        assert.equal(await recap.locator('#list .member').count(), 3);
        await recap.locator('[data-pick=Warden]').tap();
        assert.equal(await recap.locator('[data-route=Warden]').getAttribute('aria-pressed'), 'true');
        assert.equal(await recap.locator('[data-route=Bastion]').getAttribute('aria-pressed'), 'false');
        await recap.locator('#exit').tap();
        assert.equal(await page.locator('#sbx [data-a=again]').count(),0);
        assert.deepEqual(await page.locator('.recovery-bill b').allTextContents(), ['+120','286 salvage']);
      }
      if (n===2) { await tap('next'); continue; }
      if (n===1) await page.tap('#mission-debrief #hangar');
      else await tap('leave');
      if (n===1) {
        await page.waitForSelector('.s3-bay .bay-actions [data-a=open]');
        assert.equal(await page.locator('.s3-bay .identity b').textContent(),'Warden');
        assert.equal(await page.locator('.rescue-note, .s3-bay [data-a=replay-crossing]').count(),0);
        assert.equal(await page.locator('.garage-bar .cr').first().textContent(),'2 / 3');
        const salvage=await page.evaluate(()=>__camp().salvage);
        const framing=()=>page.evaluate(async()=>{
          await document.fonts.ready;
          const h=window.game.scene.keys.hangar, c=h.cameras.main;
          return [c.zoom,c.scrollX,c.scrollY,h.S,document.querySelector('.dock.s3-bay').offsetTop];
        });
        await page.waitForSelector('.second-chance.landed',{timeout:60000});
        const landed=await framing();
        await tap('open');
        await page.tap('.repair-sheet button[data-a=close]');
        assert.deepEqual(await framing(),landed,'recovery prompt must not resize or move the bay');
        assert.deepEqual(await page.locator('.s3-bay .offline-mount:visible > span:last-child').allTextContents(),['Destroyed','Destroyed']);
        assert.equal(await page.locator('.s3-bay [data-weapon="srm4"] .offline-mount').count(),0);
        await tap('open');
        assert.doesNotMatch(await page.innerText('.repair-sheet'), /Depot supplies/i);
        await page.getByRole('button',{name:'Rebuild all · 190 salvage'}).tap();
        assert.equal(await page.evaluate(()=>__camp().roster[0].armor.la),18);
        await page.getByRole('button',{name:'Repair all · 96 salvage'}).tap();
        await page.getByText('Fully repaired',{exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>__camp().salvage),salvage-286);
        await page.tap('.repair-sheet button[data-a=close]');
        await page.waitForSelector('.s3-bay');
        assert.equal(await page.locator('.s3-bay .offline-mount').count(),0);
        assert.equal(await page.locator('.rescue-note').count(),0);
        assert.equal(await page.locator('.garage-bar .cr').first().textContent(),'3 / 3');
      }
      await open(n+1);
    }
    console.log('PASS next briefing, all training missions and unlock');
    await page.reload();
    await open(order.length);
    await page.selectOption('.training-replay select','tut4');
    await tap('training');
    await page.waitForSelector('#sbx [data-a=go]');
    assert.equal(await page.evaluate(()=>game.scene.keys.world.mission),'tut4');
    await tap('leave');
    await open(order.length);
    await tap('sandbox');
    await page.waitForFunction(()=>game.scene.keys.world?.mission==='sandbox');
    await page.evaluate(()=>game.scene.keys.ui.toHangar());
    await open(order.length);
    await tap('deploy');
    await page.waitForFunction(()=>game.scene.keys.world?.mission==='dustline');
    assert.deepEqual(await page.evaluate(()=>game.scene.keys.world.sim.player.map(u=>u.name)),['Warden','Kestrel','Bastion']);
    await page.evaluate(()=>{const w=game.scene.keys.world;w.settle('retreat'); w.ui.toHangar()});
    await page.waitForSelector('#hud .garage-tabs');
    await page.evaluate(()=>localStorage.setItem('mech-tutorial-stars',JSON.stringify({tut0:1,tut2:2})));
    await page.reload();
    await tap('missions');
    assert.equal(await page.locator('[data-a=training]').getAttribute('data-v'),'tut1');
    assert.equal(await modes.first().isEnabled(),true);
    assert.deepEqual(errors,[]);
    console.log('PASS replays, both modes, existing campaign and out-of-order training saves');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
