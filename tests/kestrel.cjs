// Build, serve dist on :4173 and run node tests/kestrel.cjs with Playwright.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({ viewport: {width:393, height:852}, deviceScaleFactor:2, isMobile:true, hasTouch:true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://fonts.googleapis.com/**', route => route.fulfill({contentType:'text/css', body:''}));
    await page.goto('http://localhost:4173/');
    await require('./training-progress.cjs')(page);
    await page.tap('[data-a=missions]'); await page.tap('[data-a=deploy]');
    await page.waitForFunction(() => window.game.scene.keys.world?.views?.filter(v => v.hunter?.cached && ['Kestrel','Warden'].includes(v.u.name)).length === 2, null, {timeout:60000});
    const result = await page.evaluate(() => {
      game.loop.sleep();
      const world = game.scene.keys.world, sim = world.sim;
      const scout = sim.player.find(u => u.name === 'Kestrel');
      const warden = sim.player.find(u => u.name === 'Warden');
      const target = sim.mech('Jackal','enemy',14.5,25.5);
      Object.assign(scout, {x:8.5, px:8.5, y:27.5, py:27.5});
      sim.map.reveal = true;
      sim.updateVision();
      world.cameras.main.centerOn(1376,722);
      let time = performance.now();
      world.setPaused(true);
      function tick(ms) { time += ms; game.step(time, ms); }
      tick(16);
      const fire = (unit, arm, hit, victim = target) => {
        const laser = unit.weapons.find(w => w.kind === 'energy' && w.loc === arm);
        // Isolate VFX from the map's cover layout and accuracy roll.
        const random = Math.random, cover = sim.coverInfo;
        try {
          sim.coverInfo = () => null;
          Math.random = () => hit ? .5 : .99;
          sim.fire(unit,laser,victim.x,victim.y,victim);
        } finally {
          Math.random = random;
          sim.coverInfo = cover;
        }
        world.handleEvents();
      };
      const lights = () => world.punch.lights.images.filter(i => i.visible).length;
      const expire = () => { for(let i=0;i<6;i++) tick(100); };
      fire(scout,'la',true); tick(50);
      const hitLights = lights();
      tick(100); tick(50);
      fire(scout,'ra',true); tick(50);
      const arms = world.beams.map(b => [b.arm, b.punch?.hit, b.punch?.height]);
      expire();
      const clean = !lights() && !world.beams.length;
      fire(scout,'ra',false); tick(50);
      const missLights = lights(), miss = world.beams[0].punch?.hit;
      expire();
      fire(warden,'la',true);
      fire(target,'ra',true,scout);
      tick(30);
      return {arms, hitLights, missLights, miss, clean, other:world.beams.map(b => b.punch?.hostile ?? null),
        otherLights:lights(), gameError:localStorage.getItem('mc_errors')};
    });
    assert.deepEqual(errors, []);
    assert.equal(result.gameError, null);
    assert.deepEqual(result.arms, [[0,true,46*.85],[1,true,46*.85]]);
    assert.equal(result.clean, true);
    assert.equal(result.miss, false);
    assert.ok(result.hitLights > result.missLights && result.missLights > 0);
    assert.deepEqual(result.other, [null,true], 'Only Jackal uses the hostile laser effect');
    assert.ok(result.otherLights > 0);
    console.log('PASS  Kestrel rig, both arms, hits, misses, expiry, Warden and hostile lasers');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
