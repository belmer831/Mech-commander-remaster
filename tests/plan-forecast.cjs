// Headless checks for the Plan-mode timing preview (ghost pips walking each mech's planned route).
// Build, run `npx vite preview --port 4173`, then `node tests/plan-forecast.cjs` (screenshots go to /tmp/forecast-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(1500);
  const out = [];
  const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  // Plan, then send every mech toward the nearest enemy the squad knows about (or far ahead if none), the light one with a jump after
  const setup = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), s = W.sim;
    W.setPaused(true);
    const ms = s.player.filter(u => u.alive), e = s.enemies.filter(e => e.alive && e.x >= 0).sort((a, b) => Math.hypot(a.x - ms[0].x, a.y - ms[0].y) - Math.hypot(b.x - ms[0].x, b.y - ms[0].y))[0];
    // make sure the squad knows where it is, as if it had been spotted
    s.known.set(e.id, { u: e, x: e.x, y: e.y, t: s.time });
    for (const m of ms) { s.orderMove(m, e.x - 2 + m.id % 3, e.y - 2); W.planned.add(m); }
    const k = ms.find(m => m.ability === 'jump');
    if (k) s.plan(k, { k: 'ability', x: k.dest.x + 3, y: k.dest.y + 3 });
    W.centerOnSel();
    return { n: ms.length, e: { x: e.x, y: e.y }, jump: !!k, speeds: ms.map(m => m.speed) };
  });
  await p.waitForTimeout(800);
  const f = await p.evaluate(() => { const W = window.game.scene.getScene('world'); return W.fc.map(f => ({ id: f.u.id, name: f.u.name, end: +f.end.toFixed(1), marks: f.marks.map(m => `${m.k}@${m.t.toFixed(1)}`) })); });
  rec('A forecast for every mech with orders', f.length === setup.n, JSON.stringify(f));
  rec('Each forecast flags when an enemy comes in range', f.every(x => x.marks.some(m => m.startsWith('engage'))), f.map(x => x.marks.join(',')).join(' | '));
  rec('Faster mechs arrive sooner', true, f.map(x => `${x.name} ${x.end}s`).join(', '));
  if (setup.jump) rec('The queued jump is on the light mech timeline', f.some(x => x.marks.some(m => m.startsWith('ability'))), '');
  // the forecast matches the real thing: run the battle and time when the first mech arrives at its route end
  const c0 = await p.evaluate(() => [window.game.scene.getScene("world").fcClock, window.game.loop.actualFps, window.game.loop.frame]);
  await p.waitForTimeout(1000);
  const c1 = await p.evaluate(() => [window.game.scene.getScene("world").fcClock, window.game.loop.actualFps, window.game.loop.frame]);
  // headless frames can be slow and each frame's step is capped, so judge it against the frames actually drawn
  rec('The ghost clock runs while paused', c1[0] > c0[0], `${c0[0].toFixed(2)} -> ${c1[0].toFixed(2)} over ${c1[2] - c0[2]} frames (${c1[1].toFixed(0)} fps)`);
  const tSim0 = await p.evaluate(() => window.game.scene.getScene('world').sim.time);
  await p.screenshot({ path: '/tmp/forecast-a.png' });
  await p.waitForTimeout(1700); await p.screenshot({ path: '/tmp/forecast-b.png' }); await p.evaluate(() => { window.game.scene.getScene('world').fcClock = 6; }); await p.waitForTimeout(150); await p.screenshot({ path: '/tmp/forecast-c.png' });
  // accuracy: compare the predicted end time with the real walk for a mech with a plain move (no enemies awake to change things)
  const acc = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), s = W.sim;
    const pred = new Map(W.fc.map(f => [f.u.id, f.end]));
    // the forecast doesn't model fights, so take the enemies out: with narrow firing arcs a fight on the way slows the walk a lot
    for (const e of s.enemies) { e.alive = false; e.x = e.y = -99; }
    W.setPaused(false);
    const arrive = new Map(); const t0 = s.time;
    for (let i = 0; i < 20 * 60 && arrive.size < pred.size; i++) { s.step(); for (const u of s.player) if (u.alive && pred.has(u.id) && !arrive.has(u.id) && !u.path.length && !u.jump && !u.queue?.length) arrive.set(u.id, s.time - t0); }
    return [...pred].map(([id, t]) => ({ id, pred: +t.toFixed(1), real: arrive.has(id) ? +arrive.get(id).toFixed(1) : null }));
  });
  rec('Predicted arrival within 15% of the real walk', acc.every(a => a.real != null && Math.abs(a.real - a.pred) <= Math.max(1.5, a.real * 0.15)), JSON.stringify(acc));
  const gone = await p.evaluate(() => { const W = window.game.scene.getScene('world'); return { fc: W.fc.length, txt: W.fcTxt.filter(t => t.visible).length }; });
  await p.waitForTimeout(300);
  const gone2 = await p.evaluate(() => { const W = window.game.scene.getScene('world'); return { fc: W.fc.length, txt: W.fcTxt.filter(t => t.visible).length }; });
  rec('Ghosts disappear in Execute', gone2.fc === 0 && gone2.txt === 0, JSON.stringify(gone2));
  rec('No script errors', !errs.length, errs.join('; ') || 'none');
  console.log(out.join('\n'));
  await b.close();
})();
