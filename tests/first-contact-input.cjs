// Serve a production build on 4173. A transient HUD button can disappear
// before touchend, sending the release to the map. Every later tap must work.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const p = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.setDefaultTimeout(15000);
    const input = await p.context().newCDPSession(p);
    const touch = (type, ...touchPoints) => input.send('Input.dispatchTouchEvent', { type, touchPoints });
    const control = id => p.locator('#combat [data-cmd="' + id + '"]');
    const press = async id => {
      await control(id).waitFor();
      const box = await control(id).boundingBox();
      await touch('touchStart', { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    };
    await p.goto((process.env.URL || 'http://localhost:4173/') + '?training=first-contact');
    await p.waitForSelector('#combat .coach:not([hidden])');
    // Enter the actual pre-wave briefing with six completed objectives and
    // both mechs. Leave time running as it is immediately after the Warlord.
    await p.evaluate(() => {
      const w = window.game.scene.keys.world, s = w.sim;
      const squad = window.__tut.tutSquad({ squad: [{ c: 'Bastion', load: [null, null, 'lrm'], hold: true }] });
      const b = s.raise(squad[0], 23, 29);
      w.handleEvents(); s.events.length = 0; b.rise = 0;
      for (const e of s.enemies) e.alive = false;
      for (const o of s.objectives.slice(0, 6)) o.active = o.done = true;
      w.selected = [b]; s.time = 170; s.salvage = 230;
      w.tst.prep = true;
      w.tut.track(s, w.tst);
      Object.assign(s.player[0], { hot: true, heat: 87 });
      w.updateCoach();
      w.setPaused(false);
    });
    await p.getByRole('button', { name: 'Plan defense' }).waitFor();
    await press('vent-0');
    // Let the Kestrel cool below the vent threshold with the finger still down.
    await control('vent-0').waitFor({ state: 'detached' });
    await touch('touchEnd');
    const state = () => p.evaluate(() => {
      const w = window.game.scene.keys.world;
      return [w.paused, w.coach.step, w.tst.ready === true, w.sim.player[0].ventCD || 0];
    });
    assert.deepEqual(await state(), [false, 'brief', false, 0]);
    await control('mode').tap();
    assert.deepEqual(await state(), [true, 'brief', false, 0], 'Pause works after VENT disappears');
    await press('mode');
    await touch('touchCancel');
    assert.deepEqual(await state(), [true, 'brief', false, 0], 'cancellation never executes the order');
    await control('mode').tap();
    assert.deepEqual(await state(), [false, 'brief', false, 0]);
    await control('coachnext').tap();
    await p.getByRole('button', { name: 'Start wave now' }).waitFor();
    assert.deepEqual(await state(), [true, 'ready', true, 0], 'Plan defense pauses and opens deployment');
    assert.equal(await p.locator('.coach .clock').textContent(), '45s');
    await control('coachnext').tap();
    await p.waitForFunction(() => {
      const s = window.game.scene.keys.world.sim;
      return s.objectives[6].active && s.enemies.filter(e => e.group === 'wave' && e.kind === 'tank' && e.alive).length === 2;
    });
    assert.deepEqual(errors, []);
    assert.equal(await p.evaluate(() => localStorage.getItem('mc_errors')), null);
    console.log('PASS Disappearing VENT, Pause, touch cancellation, Plan defense and both incoming tanks');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
