// Serve the built game on 4173 and run node tests/preview-status.cjs.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const page = await browser.newPage({
      viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true,
      reducedMotion: 'reduce', // Skip the optional flyover.
    });
    page.setDefaultTimeout(60000);
    await page.addInitScript(() => localStorage.setItem('mech-tutorial-stars', '{"tut0":1}'));
    await page.goto((process.env.URL || 'http://localhost:4173/') + '?training=crossing&launchCanvas=1',
      { waitUntil: 'domcontentloaded' });
    await page.tap('#sbx [data-a=go]');
    await page.waitForSelector('#combat.crossing.pause-lesson [data-cmd=coachnext]');

    // Test rendered labels. The DOM also contains the inactive status.
    const labels = () => page.locator('.paused-flag span:visible').allTextContents();
    const face = () => page.locator('.paused-flag span:visible').evaluate(
      el => getComputedStyle(el, '::before').backgroundColor);
    assert.deepEqual(await labels(), ['Paused']);
    const radioFace = await face();
    assert.equal(await page.evaluate(() => game.scene.keys.world.fcSpan), 0);
    await page.tap('[data-cmd=coachnext]');
    await page.waitForSelector('#combat.plan:not(.pause-lesson)');
    assert.deepEqual(await labels(), ['Paused']);
    assert.equal(radioFace, await face(), 'The radio uses the ordinary pause styling');

    // Queue a real walk, then skip its duration so the normal clock drives the return.
    await page.evaluate(() => {
      const w = game.scene.keys.world;
      w.sim.orderMove(w.sim.player[1], 23, 32);
    });
    await page.waitForFunction(() => game.scene.keys.world.fcSpan > 0);
    assert.deepEqual(await labels(), ['Paused']);
    await page.evaluate(() => {
      const w = game.scene.keys.world;
      w.fcClock = w.fcSpan;
    });
    await page.waitForSelector('#combat.rewinding');
    assert.deepEqual(await labels(), ['Rewind']);
    await page.waitForSelector('#combat.plan:not(.rewinding)');
    assert.deepEqual(await labels(), ['Paused']);
    console.log('PASS  Canal radio, planning, preview rewind and return show one status each');
  } finally {
    await browser.close();
  }
})();
