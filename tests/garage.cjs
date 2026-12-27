// Production build on 4173. Settle the actual training mission, then use the
// player-facing controls through results, discovery, research, refit and reload.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(30000);
    const url = process.env.URL || 'http://127.0.0.1:4173/';
    const tap = key => page.tap(`button[data-a="${key}"]`);
    const camp = () => page.evaluate(() => window.__camp());
    const primary = page.locator('dialog.s3 .primary');
    const project = page.locator('[data-design=drum]');
    const checkPreviewFocus = async () => {
      const model = page.locator('dialog.s3 .scene canvas[role=img]');
      await model.waitFor({state:'visible'});
      await model.press('ArrowRight');
      assert.ok(await model.evaluate(el => el.matches(':focus-visible')), 'keyboard rotation keeps focus');
      assert.equal(await model.evaluate(el => getComputedStyle(el).outlineStyle), 'none', 'no frame over the model');
      assert.equal(await page.locator('#s3-guide').evaluate(el => getComputedStyle(el).textDecorationLine), 'underline');
    };
    const win = async () => {
      await page.waitForSelector('#combat .coach:not([hidden])');
      await page.evaluate(() => {
        const w = window.game.scene.keys.world;
        w.sim.finish('win');
        w.sim.outro = 0;
        w.settle();
        w.settle(); // even if the next frame also settles, payout is unique
      });
      await page.waitForSelector('#mission-debrief #hangar');
    };
    await page.goto(url);
    await tap('research');
    assert.equal(await project.count(),0);
    await page.locator('[data-short=true]').first().tap();
    await checkPreviewFocus();
    assert.equal(await primary.innerText().then(s=>s.toLowerCase()),'insufficient salvage');
    assert.equal(await primary.isDisabled(),true);
    await page.tap('dialog.s3 .inspect-back');
    await page.tap('.s3-locked a');
    await win();
    assert.equal((await camp()).salvage,10);
    await page.tap('#inspect-s3');
    assert.match(await page.innerText('dialog.s3 h1'),/S3 sentry cannon/i);
    assert.equal(await page.locator('dialog.s3 .switch-view').count(),0);
    assert.match(await primary.innerText(),/back to results/i);
    await primary.tap();
    await page.tap('#hangar');
    await tap('research');
    assert.equal(await project.getAttribute('data-stage'),'ready');
    assert.match(await project.innerText(),/S3 sentry cannon/i);
    await project.tap();
    assert.match(await primary.innerText(),/10 salvage/i);
    await page.tap('dialog.s3 .s3-origin');
    assert.match(await primary.innerText(),/back to blueprint/i);
    await primary.tap();
    await primary.tap();
    assert.equal((await camp()).salvage,0);
    assert.equal((await camp()).projects.drum,1);
    await primary.tap();
    await tap('training');
    await tap('tut0');
    await page.getByRole('button',{name:'Start mission'}).tap();
    await win();
    assert.equal((await camp()).salvage,0);
    assert.deepEqual((await camp()).researched,['drum']);
    assert.equal(await page.locator('#banked').textContent(),'Previously');
    await page.tap('#hangar');
    await tap('research');
    assert.equal(await project.getAttribute('data-stage'),'complete');
    await project.tap();
    assert.match(await primary.innerText(),/view in bay/i);
    const before = (await camp()).roster[2].loadout;
    await primary.tap();
    await page.waitForSelector('.s3-refit [data-a=equip]');
    assert.deepEqual((await camp()).roster[2].loadout,before,'preview preserves the campaign');
    await tap('equip');
    await page.tap('[data-a=hardpoint][data-v="1"]');
    await page.tap('[data-a=try-on][data-v=drum]');
    await tap('equip');
    await tap('back-bay');
    assert.equal(await page.locator('.bay-loadout [data-weapon=drum]').count(),2);
    await page.locator('.bay-loadout [data-weapon=drum]').first().tap();
    await checkPreviewFocus();
    assert.match(await primary.innerText(),/back to bay/i);
    await primary.tap();
    assert.equal((await camp()).salvage,0);
    await page.goto(url);
    await page.waitForSelector('.s3-bay');
    assert.deepEqual((await camp()).roster[2].loadout,['drum','drum',before[2]]);
    assert.equal((await camp()).salvage,0);
    assert.deepEqual(errors,[]);
    console.log('PASS S3 results, recovery, blueprint, one paid project, repeat win, reveal and two persisted mounts');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
