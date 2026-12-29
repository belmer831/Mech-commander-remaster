// Serve dist at URL. Hold real model requests across multiple rendered frames.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
  const base = process.env.URL || 'http://127.0.0.1:4173/';
  const errors = [];
  async function boot(query, assets) {
    const page = await browser.newPage({ viewport: {width:390,height:844}, isMobile:true, hasTouch:true });
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://fonts.googleapis.com/**', r => r.abort());
    let release;
    const gate = new Promise(resolve => release = resolve);
    await page.route(assets, async r => (await gate) ? r.continue() : r.abort());
    await page.addInitScript(() => {
      localStorage.setItem('mech-tutorial-stars', '{"tut0":1}');
      window.addEventListener('game-ready', () => {
        window.framesChecked = 0;
        window.legacy = [];
        window.models = () => {
          const {hangar:h,world:w} = game.scene.keys;
          return [h?.kestrel,h?.bastion,h?.hunter,w?.crossingField?.ally.model,
            ...(w?.views || []).map(v => v.hunter)].filter(Boolean);
        };
        const check = () => {
          framesChecked++;
          for (const m of models()) for (const image of [m.low,m.high]) {
            if (image.visible && /^(legs|torso)_/.test(image.texture.key) && legacy.length < 5)
              legacy.push([framesChecked,m.asset,image.texture.key]);
          }
        };
        check();
        game.events.on('postrender', check);
      });
    });
    await page.goto(base+query, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.framesChecked >= 10);
    assert.deepEqual(await page.evaluate(() => legacy), [], 'legacy art during download');
    return {page,release};
  }

  try {
    // The adjacent bay hasn't even requested its model on the first frame.
    const bay = await boot('', /\/kestrel\/k02\.bin/);
    assert.ok(await bay.page.evaluate(() => models().length >= 2 && models().every(m => !m.modelReady)));
    bay.release(true);
    await bay.page.waitForFunction(() => models().every(m => m.modelReady && !m.low.visible && m.high.visible && m.high.alpha === 1));
    assert.deepEqual(await bay.page.evaluate(() => legacy), []);
    await bay.page.close();

    // The mission renderer also sets visibility every tick. Include the
    // separate, disarmed Warden on the far side of the Canal.
    const field = await boot('?training=crossing&launchCanvas=1', /\/(kestrel|warden|bastion)\/.*\.bin/);
    await field.page.locator('#sbx [data-a=go]').tap();
    await field.page.waitForFunction(() => !game.scene.keys.world.briefing);
    assert.ok(await field.page.evaluate(() => models().length >= 3 && models().every(m => !m.modelReady)));
    field.release(true);
    await field.page.waitForFunction(() => models().every(m => m.modelReady && !m.low.visible && m.high.visible));
    assert.deepEqual(await field.page.evaluate(() => legacy), []);
    await field.page.close();

    // A real failure must leave a playable fallback and let the next bay warm.
    const failed = await boot('?launchCanvas=1', /\/kestrel\/k02\.bin/);
    failed.release(false);
    await failed.page.waitForFunction(() => {
      const {kestrel,bastion} = game.scene.keys.hangar;
      return kestrel.low.visible && kestrel.high.visible && !kestrel.modelReady && bastion.modelReady;
    });
    assert.deepEqual(errors, []);
    console.log('PASS delayed garage and Canal models, first rendered poses and failed-load fallback');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
