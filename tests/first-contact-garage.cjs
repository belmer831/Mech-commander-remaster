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
    assert.equal(after.credits,600);
    await page.reload(); await bay();
    assert.deepEqual(await camp(),after);
    await page.tap('[data-a=page][data-v="1"]');
    assert.equal(await page.locator('.bay-loadout [data-a=empty-slot]').count(),2);
    assert.equal(await page.locator('.bay-loadout [data-weapon=lrm]').count(),1);
    await page.locator('.bay-loadout [data-a=empty-slot]').first().tap();
    assert.equal(await page.locator('.weapons [data-a=try-on]').count(),0);
    await page.tap('[data-a=hardpoint][data-v="2"]');
    await tap('remove');
    await page.tap('[data-a=try-on][data-v=lrm]'); await tap('equip');
    await tap('back-bay');
    assert.deepEqual(await camp(),after);
    await tap('open'); await page.locator('button[aria-label^="Repair all"]').tap();
    await page.getByText('Fully repaired',{exact:true}).waitFor(); await tap('close'); await bay();
    const repaired = await camp();
    assert.equal(repaired.credits,600-46*3);
    await page.goto(url+'?training=first-contact');
    assert.equal((await play(250)).banked,'Previously');
    assert.deepEqual(await camp(),repaired);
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
    assert.deepEqual(await loadOld(['ac','ac','srm6']),{...repaired,salvage:10});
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
