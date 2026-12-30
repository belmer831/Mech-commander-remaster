// Run against a local production build with npm run preview and node tests/simulator.cjs.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const { checkSimulator } = await import('./range-flow.js');
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:390, height:844}, isMobile:true, hasTouch:true});
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (msg.text().startsWith('PASS')) console.log(msg.text()); });
    await page.addInitScript(() => {
      window.isolatedRangeFixture = true;
      window.addEventListener('game-ready', () => { window.startupComplete = true; }, {once:true});
      localStorage.setItem('mech-music', 'off');
    });
    const url = new URL(process.env.URL || 'http://127.0.0.1:4173/');
    url.searchParams.set('launchCanvas', '1');
    await page.goto(url.href);
    await page.evaluate('(' + checkSimulator.toString() + ')(console.log)');
    url.searchParams.set('sim', 'setup');
    await page.goto(url.href);
    await page.waitForSelector('.sim-config [data-mission=sentry]');
    await page.waitForFunction(() => window.startupComplete && !game.loop.running);
    assert.ok(await page.isHidden('#launch-error'));
    assert.ok(await page.isVisible('.sim-card'));
    await page.tap('.sim-config [data-back]');
    await page.tap('[data-a=bay]');
    await page.waitForSelector('[data-a=missions]');
    assert.equal(await page.locator('.sim-config').count(), 0);
    await page.evaluate(ids => {
      localStorage.setItem('mech-tutorial-stars', JSON.stringify(
        Object.fromEntries(ids.map(id => [id, 1]))
      ));
    }, require('./training-progress.cjs').order);
    await page.tap('[data-a=missions]');
    await page.tap('[data-a=deploy]');
    await page.waitForSelector('#combat.plan .squad article');
    await page.evaluate(() => game.scene.keys.world.saveNow());
    await page.reload();
    await page.waitForSelector('#combat.plan .squad article');
    assert.deepEqual(await page.evaluate(() => {
      const w = game.scene.keys.world;
      return [w.mission, w.resumed, w.paused, !!document.querySelector('.sim-config')];
    }), ['dustline', true, true, false]);
    console.log('PASS A simulator link resumes an interrupted campaign first');
    assert.deepEqual(errors, []);
    console.log('PASS Simulator entry, play, replay, records and garage isolation');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
