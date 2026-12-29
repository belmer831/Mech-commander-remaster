// Headless checks for the per-mech Hold Fire / Open Fire button.
// Build, run `npx vite preview --port 4173`, then `node tests/pause-resume.cjs` (screenshots go to /tmp/pause-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(300); await p.evaluate(() => window.game.scene.getScene('world').setPaused(false)); // levels open in Plan
  await p.waitForTimeout(1500);
  const out = [];
  const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  // tap a UI button the way a finger would: at its centre on the canvas
  const tap = async id => {
    const r = await p.evaluate(id => { const U = window.game.scene.getScene('ui'), q = U.btn(id), c = window.game.canvas.getBoundingClientRect(); const k = c.width / U.W; return { x: c.left + (q.x + q.w / 2) * k, y: c.top + (q.y + q.h / 2) * k }; }, id);
    await p.mouse.click(r.x, r.y); await p.waitForTimeout(150);
  };
  const run = n => p.evaluate(n => { const W = window.game.scene.getScene('world'); for (let i = 0; i < n; i++) W.sim.step(); }, n);
  // select the first mech and send it a long way east
  await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), u = W.sim.player[0]; W.selected = [u];
    W.sim.orderMove(u, u.x + 12, u.y);
  });
  await run(20);
  const pos = () => p.evaluate(() => { const u = window.game.scene.getScene('world').sim.player[0]; return { x: u.x, y: u.y, held: !!u.holdFire, path: u.path.length, order: u.order, other: window.game.scene.getScene('world').sim.player[1].x }; });
  const a = await pos();
  await tap('pause');
  const b1 = await pos(); await run(60); const b2 = await pos();
  rec('Hold Fire lets the selected mech keep walking', b1.held && Math.hypot(b2.x - b1.x, b2.y - b1.y) > 0.3, `held ${b1.held}, moved ${Math.hypot(b2.x - b1.x, b2.y - b1.y).toFixed(3)} tiles in 60 ticks`);
  rec('It keeps its route while holding fire', b2.path > 0 && b2.order === 'move', `order ${b2.order}, ${b2.path} path points left`);
  const ui = await p.evaluate(() => { const U = window.game.scene.getScene('ui'); return { all: U.allHeld(), card: U.texts.cc0.text }; });
  rec('Button and card show held fire', ui.all && ui.card === 'Fire held', `resume shown ${ui.all}, card "${ui.card}"`);
  await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/pause-held.png' });
  await tap('pause');
  const c1 = await pos(); await run(30); const c2 = await pos();
  rec('Open Fire carries on along the same route', !c1.held && Math.hypot(c2.x - c1.x, c2.y - c1.y) > 0.3, `moved ${Math.hypot(c2.x - c1.x, c2.y - c1.y).toFixed(2)} tiles in 30 ticks after resume`);
  // a new movement order also retains fire discipline
  await tap('pause'); await run(5);
  await p.evaluate(() => { const W = window.game.scene.getScene('world'), u = W.sim.player[0]; W.sim.orderMove(u, u.x, u.y + 4); });
  const d1 = await pos(); await run(30); const d2 = await pos();
  rec('A new move preserves Hold Fire', d1.held && Math.hypot(d2.x - d1.x, d2.y - d1.y) > 0.3, `held ${d1.held}, moved ${Math.hypot(d2.x - d1.x, d2.y - d1.y).toFixed(2)}`);
  // pausing only touches the selection
  const other = await p.evaluate(() => !!window.game.scene.getScene('world').sim.player[1].holdFire);
  rec('Other mechs can still fire', !other, `second mech held: ${other}`);
  await p.screenshot({ path: '/tmp/pause-after.png' });
  rec('No page errors', !errs.length, errs.join('; ') || 'none');
  console.log(out.join('\n'));
  await b.close();
  process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
