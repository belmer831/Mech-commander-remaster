// Serve the production build and run node tests/tactical-pause.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const trainingProgress = require('./training-progress.cjs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const settings = () => page.tap('[data-a=settings]');
    const garage = value => page.locator('[data-a=tactical][data-v=' + value + ']');
    const mission = page.locator('[data-cmd=tactical]');
    const pressed = el => el.getAttribute('aria-pressed');
    await page.goto((process.env.URL || 'http://127.0.0.1:4173/') + '?launchCanvas=1');
    await settings();
    assert.equal(await pressed(garage('on')), 'true');
    await garage('off').tap();
    await page.reload();
    await settings();
    assert.equal(await pressed(garage('off')), 'true');
    await page.tap('button[data-a=close]');
    await trainingProgress(page);
    await page.tap('[data-a=missions]');
    await page.tap('[data-a=deploy]');
    await page.waitForSelector('#combat.plan .track');
    await page.tap('[data-cmd=menu]');
    assert.equal(await pressed(mission), 'false');
    await page.tap('[data-cmd=close]');

    // Put a real enemy in sight and advance exactly one simulation tick.
    const contact = fresh => page.evaluate(fresh => {
      const w = game.scene.keys.world, s = w.sim;
      const u = s.player.find(p => p.name === 'Kestrel'), e = s.enemies.find(e => e.alive && !e.rise);
      if (fresh) {
        s.map.height.fill(0);
        s.map.blocked.fill(0);
        s.orderMove(u, u.x + 5, u.y);
        Object.assign(e, { x: u.x + 3, y: u.y, px: u.x + 3, py: u.y });
        u.torso = 0;
        s.contactHistory = { seen: [] };
        s.updateVision();
      }
      w.setPaused(false);
      const interrupt = w.simulationTick();
      const result = [s.contactHistory.seen.includes(e.id), interrupt, w.paused, u.path.length > 0];
      if (!w.paused) w.setPaused(true);
      return result;
    }, fresh);
    assert.deepEqual(await contact(true), [true, false, false, true], 'off still records sightings');
    await page.tap('[data-cmd=menu]');
    await mission.tap();
    assert.equal(await pressed(mission), 'true');
    await page.tap('[data-cmd=close]');
    assert.deepEqual(await contact(false), [true, false, false, true], 'no retroactive pause');
    assert.deepEqual(await contact(true), [true, true, true, true], 'new encounter preserves route');
    assert.deepEqual(await contact(false), [true, false, false, true], 'resume without a second pause');

    await page.evaluate(() => {
      const w = game.scene.keys.world;
      for (const u of w.sim.player) w.sim.orderMove(u, u.x + 5, u.y);
      w.selected = [w.sim.player[1]];
      w.setPaused(true);
    });
    await page.waitForSelector('[data-cmd=stop]:enabled');
    assert.equal(await page.locator('.clear-orders').count(), 0);
    await page.tap('[data-cmd=stop]');
    assert.deepEqual(await page.evaluate(() => game.scene.keys.world.sim.player.map(u => u.order)),
      ['move', 'idle', 'move'], 'Stop only clears the selected route');

    const labels = await page.evaluate(() => {
      const w = game.scene.keys.world, cam = w.cameras.main;
      const left = w.toWorldPx(0, 0).x, right = w.toWorldPx(cam.width, 0).x;
      for (const [px, value] of [[2, 30], [cam.width - 2, 120]]) {
        const p = w.toWorldPx(px, value === 30 ? cam.height / 2 : 2);
        w.salvageReward(p.x, p.y, value);
      }
      return w.children.list.filter(t => t.text?.endsWith(' scrap')).map(t => {
        const box = t.getBounds();
        const canvasWidth = t.frame.cutWidth / t.frame.source.resolution;
        return [t.text, t.style.fontSize, Math.abs(canvasWidth - t.width) < 1,
          box.left >= left && box.right <= right && box.top >= w.toWorldPx(0, 0).y];
      });
    });
    assert.deepEqual(labels, [['+30 scrap', '18px', true, true], ['+120 scrap', '18px', true, true]]);

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => !game.scene.keys.world.ui.portrait);
    const tapCanvas = async id => {
      await page.waitForFunction(id => game.scene.keys.world.ui.btn(id).show(), id);
      const xy = await page.evaluate(id => {
        const ui = game.scene.keys.world.ui, b = ui.btn(id), rect = game.canvas.getBoundingClientRect();
        return [rect.x + (b.x + b.w / 2) * rect.width / ui.W, rect.y + (b.y + b.h / 2) * rect.height / ui.H];
      }, id);
      await page.touchscreen.tap(...xy);
    };
    await tapCanvas('debug');
    await tapCanvas('tactical');
    await page.waitForFunction(() => !game.scene.keys.world.tacticalPause);
    await tapCanvas('retreat');
    await settings();
    assert.equal(await pressed(garage('off')), 'true');
    assert.deepEqual(errors, []);
    console.log('Campaign contact, shared pause preference, both layouts and scrap pickup bounds passed');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
