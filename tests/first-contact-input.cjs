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
    await p.addInitScript(()=>localStorage.setItem('mech-tutorial-stars',JSON.stringify({tut0:1})));
    await p.goto((process.env.URL || 'http://localhost:4173/') + '?training=gate');
    await p.getByRole('button',{name:'Start wave now'}).waitFor();
    assert.equal(await p.locator('.coach .clock').textContent(),'45s');
    await p.evaluate(() => {
      const w = window.game.scene.keys.world;
      Object.assign(w.sim.player[0], { hot: true, heat: 87 });
      w.setPaused(false);
    });
    await press('vent-0');
    // Let the Kestrel cool below the vent threshold with the finger still down.
    await control('vent-0').waitFor({ state: 'detached' });
    await touch('touchEnd');
    const state = () => p.evaluate(() => {
      const w = window.game.scene.keys.world;
      return [w.paused, w.coach.step, w.sim.player[0].ventCD || 0];
    });
    assert.deepEqual(await state(), [false, 'ready', 0]);
    await control('mode').tap();
    assert.deepEqual(await state(), [true, 'ready', 0], 'Pause works after VENT disappears');
    await press('mode');
    await touch('touchCancel');
    assert.deepEqual(await state(), [true, 'ready', 0], 'cancellation never executes the order');
    await control('mode').tap();
    assert.deepEqual(await state(), [false, 'ready', 0]);
    await control('coachnext').tap();
    await p.waitForFunction(() => {
      const s = window.game.scene.keys.world.sim;
      return s.objectives[0].active && s.enemies.filter(e => e.group === 'wave' && e.kind === 'tank' && e.alive).length === 2;
    });
    assert.deepEqual(errors, []);
    assert.equal(await p.evaluate(() => localStorage.getItem('mc_errors')), null);
    console.log('PASS Disappearing VENT, Pause, touch cancellation, practice and both incoming tanks');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
