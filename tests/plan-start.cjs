// Headless checks that every level opens in Plan: the mission, the sandbox, a restart and a resumed mission.
// (tests/tutorials.cjs checks the same for each training vignette.)
// Build, run `npx vite preview --port 4173`, then `node tests/plan-start.cjs` (screenshots go to /tmp/plan-start-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), out = [], errs = [];
  const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  await Promise.all(['deploy', 'sandbox'].map(async id => {
    const p = await (await b.newContext({ viewport: { width: 844, height: 390 } })).newPage();
    p.on('pageerror', e => errs.push(e.message));
    const st = () => p.evaluate(() => { const W = window.game.scene.getScene('world'), s = W.sim; return { paused: W.paused, t: s.time, lit: s.vis.reduce((a, v) => a + v, 0), fog: W.fogV === s.visVersion && s.visVersion > 0, resumed: W.resumed }; });
    // tap a UI button at its centre on the canvas, the way a finger would
    const tap = async k => {
      const r = await p.evaluate(k => { const U = window.game.scene.getScene('ui'), q = U.btn(k), c = window.game.canvas.getBoundingClientRect(), z = c.width / U.W; return { x: c.left + (q.x + q.w / 2) * z, y: c.top + (q.y + q.h / 2) * z }; }, k);
      await p.mouse.click(r.x, r.y);
    };
    const opened = (name, a) => rec(`${name} opens in Plan`, a.paused && a.t === 0 && a.lit > 50 && a.fog, `plan ${a.paused}, clock ${a.t}, ${a.lit} tiles visible, fog drawn ${a.fog}`);
    await p.goto('http://localhost:4173/'); await p.waitForTimeout(2000);
    await require('./training-progress.cjs')(p);
    await p.click('[data-a=missions]'); await p.click(`[data-a="${id}"]`); await p.waitForTimeout(2000);
    opened(id, await st());
    await p.screenshot({ path: `/tmp/plan-start-${id}.png` });
    await tap('mode'); await p.waitForFunction(() => window.game.scene.getScene('world').sim.time > 0.5, null, { timeout: 60000 });
    const run = await st(); rec(`${id} runs on Execute`, !run.paused && run.t > 0.5, `plan ${run.paused}, clock ${run.t.toFixed(1)}s`);
    if (id === 'deploy') {
      await p.evaluate(() => window.game.scene.getScene('world').saveNow()); await p.reload(); await p.waitForTimeout(2500);
      const r = await st(); rec('A resumed mission opens in Plan', r.resumed && r.paused && r.t > 0.5 && r.fog, `resumed ${r.resumed}, plan ${r.paused}, clock ${r.t.toFixed(1)}s`);
      await tap('mode'); await p.waitForTimeout(500);
    }
    await p.evaluate(() => window.game.scene.getScene('ui').restart()); await p.waitForTimeout(1500);
    opened(`${id} after a restart`, await st());
  }));
  rec('No page errors', !errs.length, errs.join('; ') || 'none');
  console.log(out.join('\n')); await b.close();
  process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
