// Run against the built game on port 4173. Compare the live transforms,
// including the final image scale, to catch either way of resizing a mech.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const { runnerImport } = await import('vite');
  const { CHASSIS } = (await runnerImport('./src/sim.ts', { configFile: false })).module;
  const { lens, bayFrame } = (await runnerImport('./src/discovery/bay.ts', { configFile: false })).module;
  const room = require('../src/discovery/bayCamera.json');
  const horizon = c => c.deck - c.eyeHeight * c.pixelsPerUnit;
  assert(Math.abs(lens.distance * lens.pixelsPerUnit - room.distance * room.pixelsPerUnit) < .001, 'room focal length changed');
  assert(Math.abs(horizon(lens) - horizon(room)) < .001, 'pilot and room horizons differ');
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

    const lineup = await p.evaluate(classes => {
      const { hangar: h, world } = window.game.scene.keys;
      return __camp().roster.map(({chassis}, i) => {
        h.goPage(i);
        const model = h.modelFor(chassis), image = model.high;
        const cls = classes[chassis];
        const axes = [0, 4, 8].map(offset => Math.hypot(...model.rig.world.slice(offset, offset + 3)));
        const pixels = image.displayWidth * image.parentContainer.scaleX * h.cameras.main.zoom;
        const hoist = image.parentContainer.list.some(o => o.texture?.key === 'mesa-hoist');
        return { chassis, combat: world.scaleOf({ kind: 'mech', cls }), axes, pixels, hoist, width: image.displayWidth };
      });
    }, classes);
    assert.equal(lineup.length, 3);
    for (const { chassis, combat, axes, pixels, hoist, width } of lineup) {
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
