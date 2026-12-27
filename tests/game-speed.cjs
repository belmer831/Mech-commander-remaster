// Serve dist on 4173. Exercise the real controls and clock in both HUDs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    for (const [width, height] of [[320,568], [844,390]]) {
      const p = await browser.newPage({ viewport: { width,height }, isMobile:true, hasTouch:true });
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      await p.goto(process.env.URL || 'http://127.0.0.1:4173/');
      await require('./training-progress.cjs')(p);
      await p.tap('[data-a=missions]');
      await p.tap('[data-a=sandbox]');
      await p.waitForFunction(() => game.scene.keys.world.sim && !!game.scene.keys.ui.texts?.slow);
      const tapSpeed = async () => {
        if (width < height) return p.tap('#combat [data-cmd=slow]');
        const [x,y] = await p.evaluate(() => {
          const ui = game.scene.keys.ui, btn = ui.btn('slow'), r = game.canvas.getBoundingClientRect();
          return [r.left+(btn.x+btn.w/2)*r.width/ui.W, r.top+(btn.y+btn.h/2)*r.height/ui.H];
        });
        await p.touchscreen.tap(x,y);
      };
      for (const [index,rate] of [1, 1.5, 0.5, 1].entries()) {
        if (index) await tapSpeed();
        await p.waitForFunction(rate => {
          const { world,ui } = game.scene.keys;
          const label = ui.portrait ? document.querySelector('#combat [data-cmd=slow]')?.textContent : ui.texts.slow.text;
          return world.speed === rate && label === rate + '×';
        }, rate);
        const elapsed = await p.evaluate(() => {
          const w = game.scene.keys.world;
          if (!w.paused) throw Error('Changing speed left Plan');
          // Include the fraction of the 20 Hz step waiting in the accumulator.
          const clock = () => w.sim.time + w.acc;
          const start = clock();
          w.frame(0,100);
          if (clock() !== start) throw Error('Time advanced during Plan');
          w.setPaused(false);
          for (let i=0; i<10; i++) w.frame(i*100,100);
          w.setPaused(true);
          return clock() - start;
        });
        assert.ok(Math.abs(elapsed - 0.66*rate) < 1e-6, rate+'× advanced '+elapsed);
        console.log(width+' × '+height, rate+'×', elapsed.toFixed(2), 'simulation seconds');
      }
      assert.deepEqual(errors,[]);
      await p.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
