// Run against the built game on port 4173. Compare the live transforms,
// including the final image scale, to catch either way of resizing a mech.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const { runnerImport } = await import('vite');
  const { CHASSIS } = (await runnerImport('./src/sim.ts', { configFile: false })).module;
  const { lens, bayFrame, stationFraming } = (await runnerImport('./src/discovery/bay.ts', { configFile: false })).module;
  const room = require('../src/discovery/bayCamera.json');
  const horizon = c => c.deck - c.eyeHeight * c.pixelsPerUnit;
  assert(Math.abs(lens.distance * lens.pixelsPerUnit - room.distance * room.pixelsPerUnit) < .001, 'room focal length changed');
  assert(Math.abs(horizon(lens) - horizon(room)) < .001, 'pilot and room horizons differ');
  // Test the space actually left between the header and the dock, with
  // and without safe areas. Even a short screen must keep the whole mech.
  for (const [width, height] of [[390,378], [390,471], [375,334], [393,477], [412,480], [360,518], [430,466], [360,464], [390,305], [320,260]]) {
    const { scale, extension } = stationFraming(width, height, true);
    const inset = width / 2 - (348 + extension) * scale;
    assert(Math.abs(inset - 24 * width / 390) <= scale / 2 + .001, 'portrait post inset at ' + width + '×' + height);
    assert.equal(scale, Math.min(width / 724, height / 860), 'frame adjustment changed mech scale');
  }
  assert.deepEqual(stationFraming(390, 378, false), {scale: 378 / 970, extension: 0}, 'wide or refit crop changed');
  assert.deepEqual(stationFraming(360, 518, true), {scale: 360 / 724, extension: -31}, 'tall phone must pull the uprights inward');
  assert.equal(stationFraming(768, 420, true).extension, 184, 'excessive beam extension');
  const classes = Object.fromEntries(Object.entries(CHASSIS).map(([name, c]) => [name, c.cls]));
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await p.goto(process.env.URL || 'http://127.0.0.1:4173/');
    await require('./training-progress.cjs').fullRoster(p);
    await p.waitForFunction(() => {
      const h = window.game.scene.keys.hangar;
      return [h.hunter, h.kestrel, h.bastion].every(m => m?.modelReady);
    }, null, { timeout: 90000 });

    // Exercise the actual cropped sprites with a notched phone's insets.
    await p.addStyleTag({content: ':root{--safe-top:59px!important;--safe-bottom:34px!important;--control-bottom:34px!important}'});
    await p.evaluate(async () => {
      await document.fonts.ready;
      const h = window.game.scene.keys.hangar;
      h.alignPad(true);
      h.station.update(0);
    });
    const lineup = await p.evaluate(classes => {
      const { hangar: h, world } = window.game.scene.keys;
      return __camp().roster.map(({chassis}, i) => {
        h.goPage(i);
        const model = h.modelFor(chassis), image = model.high;
        const cls = classes[chassis];
        const axes = [0, 4, 8].map(offset => Math.hypot(...model.rig.world.slice(offset, offset + 3)));
        const pixels = image.displayWidth * image.parentContainer.scaleX * h.cameras.main.zoom;
        const hoist = image.parentContainer.list.some(o => o.texture?.key === 'mesa-hoist');
        const pad = image.parentContainer;
        const posts = pad.list.filter(o => o.visible && o.texture?.key?.endsWith('-portal'));
        const span = posts.length === 3 ? posts[2].x - posts[1].x : 0;
        const opening = (696 + span) * pad.scaleX * h.cameras.main.zoom;
        return { chassis, opening, combat: world.scaleOf({ kind: 'mech', cls }), axes, pixels, hoist, width: image.displayWidth };
      });
    }, classes);
    assert.equal(lineup.length, 3);
    for (const { chassis, opening, combat, axes, pixels, hoist, width } of lineup) {
      assert.equal(Math.round((390 - opening) / 2), 24, chassis + ' has the wrong post inset');
      assert(Math.abs(width * 12.5 / bayFrame - 74.5) < .01, chassis + ' lost the shared pullback');
      assert(axes.every(a => Math.abs(a - combat) < .001), chassis + ' has a different scale in combat');
      assert(Math.abs(pixels - lineup[0].pixels) < 1, chassis + ' is reframed in the bay');
      assert.equal(hoist, chassis !== 'Bastion', chassis + ' has the wrong overhead clearance');
    }
    console.log('PASS: all three bay rigs match combat at one camera scale.');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
