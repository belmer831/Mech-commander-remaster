// With the built game running on port 4173, run node tests/arm-recovery.cjs.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(60000);
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
    const deploy = page.locator('[data-a=deploy]');
    await page.waitForSelector('[data-a=missions]');
    await require('./training-progress.cjs')(page);
    // A save from before automatic arm recovery. Keep a wreck and some leg
    // damage in the roster to catch any accidental campaign-wide repair.
    await page.evaluate(() => {
      const [hunter, light, heavy] = window.__camp().roster;
      Object.assign(hunter.armor, { la: 0, ra: 0, ll: 32 });
      light.armor.la = 1;
      Object.assign(heavy.armor, { la: 0, t: 0 });
      window.__saveCamp();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-a=missions]');
    const bay = await page.evaluate(() => window.__camp());
    const [hunter, light, heavy] = bay.roster;
    assert.deepEqual([hunter.armor.la, hunter.armor.ra, hunter.armor.ll], [0, 0, 32]);
    assert.deepEqual([light.armor.la, light.armor.ra, heavy.armor.la, heavy.armor.t], [1, 45, 0, 0]);

    await page.tap('[data-a=missions]'); await deploy.tap();
    await page.waitForFunction(() => window.game.scene.isActive('world'));
    await page.evaluate(() => {
      const world = window.game.scene.keys.world;
      const u = world.sim.player[0];
      for (const arm of ['la', 'ra']) world.sim.damage(u, u.parts[arm].hp, arm);
      world.saveNow();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.game?.scene.keys.world?.resumed);
    const arms = () => page.evaluate(() => {
      const u = window.game.scene.keys.world.sim.player[0];
      return ['la', 'ra'].map(loc => [u.parts[loc].hp, u.weapons.find(w => w.loc === loc).off]);
    });
    assert.deepEqual(await arms(), [[0, true], [0, true]]);
    await page.tap('[data-cmd=menu]');
    await page.tap('[data-cmd=retreat]');
    await page.waitForSelector('[data-a=missions]');
    const returned = await page.evaluate(() => window.__camp());
    assert.equal(returned.salvage, bay.salvage);
    assert.deepEqual(returned.roster, bay.roster);
    await page.tap('[data-a=missions]'); await deploy.tap();
    await page.waitForFunction(() => window.game.scene.isActive('world') && !window.game.scene.keys.world.resumed);
    assert.deepEqual(await arms(), [[0, true], [0, true]]);
    console.log('PASS arm damage persists until a paid rebuild, existing roster, resume and redeployment');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
