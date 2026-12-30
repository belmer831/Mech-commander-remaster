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
    const bastionLoadout = async () => (await camp()).roster.find(m=>m.chassis==='Bastion').loadout;
    const primary = page.locator('dialog.s3 .primary');
    const project = page.locator('[data-design=drum]');
    const model = page.locator('dialog.s3 .scene canvas[role=img]');
    const view = async () => {
      await model.waitFor({state:'visible'});
      assert.equal(await page.getByRole('button',{name:'Reset view'}).count(),0);
      return model.evaluate(async canvas => {
        await new Promise(requestAnimationFrame);
        return canvas.toDataURL();
      });
    };
    const checkPreviewFocus = async () => {
      const initial = await view();
      await model.press('ArrowRight');
      assert.ok(await view() !== initial, 'the open model rotates');
      assert.ok(await model.evaluate(el => el.matches(':focus-visible')), 'keyboard rotation keeps focus');
      assert.equal(await model.evaluate(el => getComputedStyle(el).outlineStyle), 'none', 'no frame over the model');
      assert.equal(await page.locator('#s3-guide').evaluate(el => getComputedStyle(el).textDecorationLine), 'underline');
      return initial;
    };
    const win = async (first = true) => {
      if (first) await page.waitForSelector('#combat .coach:not([hidden])');
      else await page.waitForFunction(() => window.game?.scene?.keys.world?.tut && !game.scene.keys.world.briefing);
      await page.evaluate(() => {
        const w = window.game.scene.keys.world;
        if (w.tut.id === 'tut0') w.sim.salvage = 370;
        w.sim.finish('win');
        w.sim.outro = 0;
        w.settle();
        w.settle(); // even if the next frame also settles, payout is unique
      });
      await page.waitForSelector(first ? '#mission-debrief #hangar' : '#sbx [data-a=leave]');
    };
    await page.goto(url);
    const labTab = page.getByRole('navigation', {name:'Garage'}).getByRole('button', {name:/^Lab$/i});
    await labTab.tap();
    assert.equal(await labTab.getAttribute('aria-current'),'page');
    assert.equal(await page.locator('.s3-lab h2').textContent(),'Lab');
    await tap('settings');
    const back = page.getByRole('button', {name:'Back to Lab',exact:true});
    assert.equal(await back.textContent(),'Back to Lab');
    assert.equal(await page.locator('.garage-tabs').count(),0);
    await back.tap();
    assert.equal(await project.count(),0);
    const badges = await page.locator('.s3-record').evaluateAll(buttons => buttons.map(row => {
      const badge = row.querySelector('canvas + .s3-category');
      const name = badge.nextElementSibling;
      const box = badge.getBoundingClientRect();
      return { id:row.dataset.design, category:badge.title, label:row.getAttribute('aria-label'),
        icon:badge.querySelector('svg path').getAttribute('d'), round:box.width===box.height && getComputedStyle(badge).borderRadius==='50%',
        aligned:box.left >= badge.previousElementSibling.getBoundingClientRect().right && box.right <= name.getBoundingClientRect().left,
        fits:name.matches('.s3-item') && name.scrollWidth<=name.clientWidth };
    }));
    const symbols = new Map();
    for (const [id,category] of [['ac','Ballistic'],['las','Energy'],['srm4','Missile']]) {
      const sample = badges.find(b=>b.id===id);
      assert.equal(sample.category,category);
      symbols.set(category,sample.icon);
    }
    assert.equal(new Set(symbols.values()).size,3);
    for (const b of badges) {
      assert.equal(b.icon,symbols.get(b.category));
      assert.ok(b.label.includes(b.category) && b.round && b.aligned && b.fits, b.label);
    }
    const blueprints = page.locator('.s3-record[data-stage=ready]');
    assert.equal(await blueprints.count(),0);
    await page.tap('.s3-locked a');
    await win();
    assert.equal((await camp()).salvage,370);
    await page.tap('#inspect-s3');
    assert.match(await page.innerText('dialog.s3 h1'),/S3 sentry cannon/i);
    assert.equal(await page.locator('dialog.s3 .switch-view').count(),0);
    assert.match(await primary.innerText(),/back to results/i);
    await primary.tap();
    await page.tap('#hangar');
    await labTab.tap();
    assert.equal(await project.getAttribute('data-stage'),'ready');
    assert.equal(await project.getAttribute('aria-label'),'Twin drum cannons, Ballistic, 180 salvage, 1 mission');
    assert.deepEqual(await blueprints.evaluateAll(rows=>rows.map(r=>r.dataset.design)),['drum','focus']);
    assert.equal(await page.locator('[data-design=pc14]').count(),0);
    const rows = await blueprints.evaluateAll(buttons => buttons.map(button => {
      const name = button.querySelector('.s3-item').getBoundingClientRect();
      const cost = button.querySelector('.s3-price').getBoundingClientRect();
      return {right:cost.right, gap:cost.left-name.right,
        offset:Math.abs((name.top+name.bottom-cost.top-cost.bottom)/2)};
    }));
    for (const row of rows) {
      assert.ok(row.gap > 0 && row.offset < 1, 'name and cost align');
      assert.equal(row.right,rows[0].right,'costs align at the right edge');
    }
    const laser=page.locator('[data-design=focus]');
    assert.match(await laser.innerText(), /2 missions/i);
    await laser.tap();
    assert.match(await primary.innerText(),/200 salvage/i);
    assert.match(await page.innerText('dialog.s3 .s3-requirements'),/2 missions/i);
    await checkPreviewFocus();
    await back.tap();
    await project.tap();
    assert.match(await primary.innerText(),/180 salvage/i);
    const blueprint = await checkPreviewFocus();
    await page.tap('dialog.s3 .switch-view');
    const fitted = await checkPreviewFocus();
    await page.tap('dialog.s3 .switch-view');
    assert.ok(await view() === blueprint, 'returning to the blueprint restores its default pose');
    await page.tap('dialog.s3 .switch-view');
    assert.ok(await view() === fitted, 'returning to Bastion restores its default pose');
    await page.tap('dialog.s3 .switch-view');
    assert.match(await page.innerText('dialog.s3 .s3-origin'),/S3 sentry cannon/i);
    await page.tap('dialog.s3 .s3-origin');
    assert.match(await primary.innerText(),/back to blueprint/i);
    await primary.tap();
    await primary.tap();
    assert.equal((await camp()).salvage,190);
    assert.equal((await camp()).projects.drum,1);
    assert.match(await primary.innerText(), /back to lab/i);
    await primary.tap();
    await page.waitForSelector('.s3-lab [data-design=drum][data-stage=active]');
    await laser.tap();
    assert.equal(await primary.isDisabled(),true);
    assert.equal(await primary.innerText().then(s=>s.toLowerCase()),'insufficient salvage');
    assert.match(await page.innerText('dialog.s3 .s3-requirements'),/10 short/i);
    await back.tap();
    await tap('missions');
    assert.equal(await page.locator('[data-a=training]').getAttribute('data-v'),'tut1');
    await tap('training');
    await page.tap('#sbx [data-a=go]');
    await win(false);
    assert.equal((await camp()).salvage,190);
    assert.deepEqual((await camp()).researched,['drum']);
    await page.tap('#sbx [data-a=leave]');
    assert.match(await page.locator('#hud .msg').textContent(),/Open the Lab/);
    await labTab.tap();
    assert.equal(await project.getAttribute('data-stage'),'complete');
    await project.tap();
    assert.match(await primary.innerText(),/view in bay/i);
    const before = await bastionLoadout();
    await primary.tap();
    await page.waitForSelector('.s3-refit [data-a=fit][data-v=drum]');
    assert.deepEqual(await bastionLoadout(),before,'opening the Lab design does not equip it');
    await page.tap('[data-a=fit][data-v=drum]');
    await page.tap('[data-a=hardpoint][data-v="1"]');
    await page.tap('[data-a=fit][data-v=drum]');
    await tap('back-bay');
    assert.equal(await page.locator('.bay-loadout [data-weapon=drum]').count(),2);
    await page.locator('.bay-loadout [data-weapon=drum]').first().tap();
    assert.equal(await page.locator('.mounts [aria-pressed=true]').getAttribute('data-v'),'0');
    await page.tap('[data-a=inspect-weapon][data-v=drum]');
    assert.match(await primary.innerText(),/back to refit/i);
    const weapon = await checkPreviewFocus();
    await primary.tap();
    await page.tap('[data-a=inspect-weapon][data-v=drum]');
    assert.ok(await view() === weapon, 'reopening an equipped weapon restores its default pose');
    await primary.tap();
    assert.equal((await camp()).salvage,190);
    await page.goto(url);
    await page.waitForSelector('.s3-bay');
    assert.deepEqual(await bastionLoadout(),['drum','drum',before[2]]);
    assert.equal((await camp()).salvage,190);
    await page.goto(url+'?training=first-contact');
    await win();
    assert.equal(await page.locator('#banked').textContent(),'Previously');
    assert.equal((await camp()).salvage,190);
    assert.deepEqual(errors,[]);
    console.log('PASS S3 results, recovery, blueprint, one paid project, repeat win, reveal and two persisted mounts');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
