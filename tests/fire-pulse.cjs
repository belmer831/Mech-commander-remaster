// Headless check: when a weapon with a limited firing arc fires, the pulse follows its arc shape, not a full circle.
// Build, run `npx vite preview --port 4173`, then `node tests/fire-pulse.cjs` (screenshots go to /tmp/fire-pulse-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(300); await p.evaluate(() => window.game.scene.getScene('world').setPaused(false)); // levels open in Plan
  await p.waitForTimeout(1500);
  const info = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), m = W.sim.player.find(u => u.alive && u.weapons.some(w => w.arc < Math.PI - 0.01));
    W.selected = [m]; window.__m = m;
    W.cameras.main.centerOn(...(() => { const v = W.views.find(q => q.u === m); return [v.low.x, v.low.y]; })());
    return { name: m.name, arcs: m.weapons.map(w => [w.kind, w.range, +w.arc.toFixed(2)]) };
  });
  console.log(JSON.stringify(info));
  // center the camera on the mech, then pin a limited-arc weapon's reload timer high every frame so it keeps "firing"
  const shot = async (tag, fire) => {
    await p.evaluate(fire => {
      const W = window.game.scene.getScene('world'), m = window.__m;
      if (window.__fireIv) clearInterval(window.__fireIv);
      if (fire) { const w = m.weapons.find(w => w.arc < Math.PI - 0.01); window.__fireIv = setInterval(() => { w.t = (w.t || 0) + 0.2; }, 40); }
    }, fire);
    await p.waitForTimeout(400);
    await p.screenshot({ path: `/tmp/fire-pulse-${tag}.png` });
  };
  await shot('idle', false); await shot('firing', true); await shot('after', false);
  console.log(errs.length ? 'ERRORS ' + errs.join('; ') : 'no page errors');
  await b.close();
})();
