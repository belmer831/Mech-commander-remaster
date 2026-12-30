// Run against a production preview. Drive the actual debrief and garage on a clean phone profile.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const url = process.env.URL || 'http://127.0.0.1:4173/';
    const tap = key => page.tap('button[data-a="'+key+'"]');
    const camp = () => page.evaluate(() => __camp());
    const bay = () => page.waitForSelector('.s3-bay');
    const play = async (salvage, reviewed = false) => {
      await page.waitForSelector('#combat .coach:not([hidden])');
      const armor = await page.evaluate(({salvage,reviewed}) => {
        const w = game.scene.keys.world, s = w.sim;
        const b = s.raise(__tut.tutSquad(__tut.TUTS.tut1).find(m => m.chassis === 'Bastion'),23,29);
        b.rise = 0;
        s.damage(s.player[0],14,'la');
        s.damage(s.player[0],5,'rl');
        s.damage(b,31,'t');
        s.damage(b,15,'ll');
        s.salvage = w.tst.salvageMax = salvage;
        w.tst.reviewed = reviewed;
        s.finish('win'); s.outro = 0;
        w.settle(); w.settle();
        return s.player.map(u => Object.fromEntries(Object.entries(u.parts).map(([k,v]) => [k,v.hp])));
      },{salvage,reviewed});
      await page.waitForSelector('#mission-debrief #hangar');
      assert.equal(await page.locator('#mission-debrief .finds').isVisible(),!reviewed,
        'Only skipped review runs omit the S3 and banked salvage panel');
      assert.match(await page.locator('#found').textContent(),new RegExp('^'+salvage+' '));
      const banked = await page.locator('#banked').textContent();
      await page.tap('#hangar'); await bay();
      return {armor,banked};
    };
    await page.goto(url); await bay();
    assert.deepEqual((await camp()).roster.map(m=>m.chassis),['Kestrel']);
    await tap('missions'); await tap('training'); await page.tap('#sbx [data-a=go]');
    const {armor,banked} = await play(370);
    const after = await camp();
    assert.equal(banked,'+370');
    assert.equal(after.salvage,370);
    assert.equal(await page.locator('.garage-bar .sv').textContent(),'370');
    assert.deepEqual(after.roster.map(m=>m.chassis),['Kestrel','Bastion']);
    assert.deepEqual(after.roster.map(m=>m.armor),armor);
    assert.deepEqual(after.roster[1].loadout,[null,null,'lrm']);
    assert.equal(after.missions,0);
    assert.ok(!('credits' in after));

    // Exercise the live transition before a reload can mask a scene restart.
    const tray=()=>page.evaluate(()=>['.s3-bay','.bay-loadout','.bay-actions'].map(sel=>{
      const {top,height}=document.querySelector(sel).getBoundingClientRect();
      return [top,height];
    }));
    const steady=()=>page.waitForFunction(()=>{
      const h=game.scene.keys.hangar;
      return !h.tweens.isTweening(h.cameras.main) && !document.querySelector('.dock')?.getAnimations().length;
    });
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const kestrel=await tray();
    assert.equal(await page.locator('.bay-actions small').textContent(),'4');
    const stableView=async()=>page.evaluate(async()=>{
      const h=game.scene.keys.hangar, cam=h.cameras.main, start=[cam.scrollX,cam.scrollY,cam.zoom];
      // Phaser polls shifted canvas bounds after a dialog closes, emitting
      // multiple RESIZE events even though the drawing size did not change.
      for(let i=0;i<4;i++){
        game.scale.refresh();
        await new Promise(requestAnimationFrame);
        if(h.cameras.main!==cam || h.tweens.isTweening(cam) ||
          [cam.scrollX,cam.scrollY,cam.zoom].some((n,k)=>n!==start[k]))return false;
      }
      return true;
    });
    assert.ok(await stableView(),'return to Bay keeps its original camera');
    await page.tap('[data-a=page][data-v="1"]'); await steady();
    assert.deepEqual(await tray(),kestrel,'empty mounts and a long weapon name must not shift the Bay');
    assert.equal(await page.locator('.bay-actions small').textContent(),'10');
    await tap('refit'); await steady();
    assert.ok(await stableView(),'Refit zoom stays put through repeated scale refreshes');
    await tap('back-bay'); await steady();
    assert.deepEqual(await tray(),kestrel);
    await tap('open');
    const repairs = page.locator('.repair-sheet');
    assert.ok(await repairs.evaluate(sheet => {
      const last = [...sheet.querySelectorAll('.armor .line')].at(-1).getBoundingClientRect();
      const total = sheet.querySelector('.repair-all').getBoundingClientRect();
      return sheet.scrollHeight === sheet.clientHeight && total.top >= last.bottom &&
        Math.abs(total.right - last.right) < 1;
    }));
    assert.doesNotMatch(await repairs.innerText(), /behavior|rounded up per part/i);
    assert.match(await repairs.innerText(), /cooling at \d+%/i);
    assert.equal(await page.locator('[data-a=repair][data-v="1:t"]').getAttribute('aria-label'),'Repair Torso for 11 salvage');
    await tap('close');
    await page.reload(); await bay();
    assert.deepEqual(await camp(),after);
    await page.tap('[data-a=page][data-v="1"]');
    assert.equal(await page.locator('.bay-loadout [data-a=empty-slot]').count(),2);
    assert.equal(await page.locator('.bay-loadout [data-weapon=lrm]').count(),1);
    await page.locator('.bay-loadout [data-a=empty-slot]').first().tap();
    assert.equal(await page.locator('.weapons [data-a=fit]').count(),0);
    await page.tap('[data-a=hardpoint][data-v="2"]');
    await tap('remove');
    await page.tap('[data-a=fit][data-v=lrm]');
    await tap('back-bay');
    assert.deepEqual(await camp(),after);
    await tap('open'); await page.getByRole('button',{name:'Repair all · 16 salvage'}).tap();
    await page.getByText('Fully repaired',{exact:true}).waitFor(); await tap('close'); await bay();
    const repaired = await camp();
    assert.equal(repaired.salvage,354,'charge 11 for the torso and 5 for the leg');
    await page.goto(url+'?training=first-contact');
    assert.equal((await play(250)).banked,'Previously');
    assert.deepEqual(await camp(),repaired);
    await tap('research');
    assert.equal(await page.locator('[data-design=hac]').count(),0);
    const focus = page.locator('[data-design=focus]');
    const controls = page.locator('dialog.s3 .controls');
    await focus.tap();
    await controls.getByRole('button',{name:/start research/i}).tap();
    for (const revisit of [false,true]) {
      if (revisit) await focus.tap();
      assert.equal(await controls.locator('button:visible').count(),1);
      await controls.getByRole('button',{name:/back to lab/i}).tap();
      await page.waitForSelector('.s3-lab [data-design=focus][data-stage=active]');
    }
    assert.equal((await camp()).salvage,154);
    assert.equal((await camp()).projects.focus,2);
    // An older untouched starter gets the correct rack without invented
    // salvage or armor. A custom loadout must survive the same migration.
    const loadOld = async loadout => {
      await page.evaluate(loadout => {
        const c = __camp();
        c.salvage = 10;
        c.roster[1].loadout = loadout;
        __saveCamp();
      },loadout);
      await page.goto(url); await bay();
      return camp();
    };
    const researching = await camp();
    assert.deepEqual(await loadOld(['ac','ac','srm6']),{...researching,salvage:10});
    const custom = [null,'lac','srm4'];
    assert.deepEqual((await loadOld(custom)).roster[1].loadout,custom);
    await tap('settings'); await tap('reset'); await tap('reset'); await bay();
    const starter = await camp();
    await page.goto(url+'?training=first-contact');
    await play(370,true);
    assert.deepEqual(await camp(),starter,'debug review never grants salvage, mechs or damage');
    assert.deepEqual(errors,[]);
    console.log('PASS first win, partial armor, missile-only Bastion, research gate, reload, repair and replay');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
