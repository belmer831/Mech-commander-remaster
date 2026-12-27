// Portrait phone check: in Plan, tapping the selected mech itself makes where it stands a patrol point of its route.
// Build, run `npx vite preview --port 4173`, then `node tests/patrol-self.cjs` (screenshot goes to /tmp/patrol-self.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), out = [], errs = [];
  const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/'); await p.waitForSelector('[data-a=missions]'); await require('./training-progress.cjs')(p);
  await p.tap('[data-a=missions]'); await p.tap('[data-a=sandbox]'); await p.waitForSelector('#combat.plan .track'); await p.waitForTimeout(500);
  // finger taps on the map, at tile coordinates (dy: css px above the ground, to hit a mech's body)
  const tapAt = async (x, y, dy = 0) => {
    const q = await p.evaluate(([x, y]) => { const W = window.game.scene.getScene('world'), cam = W.cameras.main, c = window.game.canvas.getBoundingClientRect(), k = c.width / window.game.canvas.width, z = cam.zoom;
      const wx = (x - y) * 32 + 56 * 32 + 64, wy = (x + y) * 16 + 160;
      return { x: c.left + k * (cam.width / 2 + (wx - cam.scrollX - cam.width / 2) * z), y: c.top + k * (cam.height / 2 + (wy - cam.scrollY - cam.height / 2) * z), z: z * k }; }, [x, y]);
    await p.touchscreen.tap(q.x, q.y - dy * q.z); await p.waitForTimeout(150);
  };
  const st = () => p.evaluate(() => { const W = window.game.scene.getScene('world'), k = W.sim.player[1]; return { x: k.x, y: k.y, sel: W.selected.map(u => u.name), pts: W.sim.routePts(k), loop: k.loop, note: document.querySelector('#combat .notice')?.textContent, others: W.sim.player.filter(u => u !== k && u.loop).length }; });
  // the whole squad is selected at the start: the first tap on a mech picks it, and without a route a second tap changes nothing
  const s0 = await st(); await tapAt(s0.x, s0.y, 26); const s1 = await st(); await tapAt(s0.x, s0.y, 26); const s2 = await st();
  rec('Tapping a mech still selects it', s1.sel.length === 1 && s1.sel[0] === 'Kestrel' && !s2.loop, `selected ${s1.sel}, loop with no route ${JSON.stringify(s2.loop)}`);
  await p.evaluate(() => { const W = window.game.scene.getScene('world'), k = W.sim.player[1], c = W.cameras.main, x = k.x + 3, y = k.y + 1; c.centerOn((x - y) * 32 + 56 * 32 + 64, (x + y) * 16 + 160); W.ui.hintT = 0; }); await p.waitForTimeout(200);
  await tapAt(s0.x + 5, s0.y - 1); await tapAt(s0.x + 4, s0.y + 4);
  const r = await st(); await tapAt(s0.x, s0.y, 26); const a = await st();
  rec('Tapping it again closes a patrol through where it stands', r.pts.length === 2 && a.loop?.length === 3 && Math.hypot(a.loop[0].x - s0.x, a.loop[0].y - s0.y) < 0.01 && !a.others, `route of ${r.pts.length}, loop ${JSON.stringify(a.loop)}, notice "${a.note}"`);
  await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/patrol-self.png' });
  await tapAt(s0.x, s0.y, 26); const again = await st();
  rec('A further tap leaves the patrol as it is', again.loop?.length === 3, `loop of ${again.loop?.length}`);
  const run = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), s = W.sim, k = s.player[1], P = k.loop.map(q => ({ ...q })), seq = []; let added = null;
    for (const e of s.enemies) { e.alive = false; e.x = e.y = -99; } s.objectives = [];
    const walk = n => { for (let i = 0; i < n; i++) { s.step(); s.events.length = 0; P.forEach((q, j) => { if (Math.hypot(k.x - q.x, k.y - q.y) < 0.4 && seq[seq.length - 1] !== j) seq.push(j); }); } };
    walk(20 * 60); const laps = seq.join('');
    // stopped partway round a lap, its spot joins the loop between the points before and after it
    let n = 0; while (n++ < 2000 && (P.some(q => Math.hypot(k.x - q.x, k.y - q.y) < 1.2) || seq[seq.length - 1] !== 1)) walk(1);
    const here = { x: k.x, y: k.y }; added = s.loopHere(k).map(q => { const j = P.findIndex(o => Math.hypot(o.x - q.x, o.y - q.y) < 0.3); return j < 0 ? 'H' : j; }).join('');
    P.push(here); seq.length = 0; walk(20 * 60); return { laps, added, after: seq.join('') };
  });
  rec('It walks the loop back to its start, over and over', /^0?(120){2}/.test(run.laps), `points reached in order: ${run.laps}`);
  rec('Mid-patrol, its spot joins the loop in order', run.added === '01H2' && run.after.includes('01320132'), `loop order ${run.added}, then reached ${run.after} (3 is the new spot)`);
  rec('No page errors', !errs.length, errs.join('; ') || 'none');
  console.log(out.join('\n')); await b.close(); process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
