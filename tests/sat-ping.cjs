// Headless checks for the satellite ping (squad scan with anonymous enemy pips).
// Build, run `npx vite preview --port 4173`, then `node tests/sat-ping.cjs` (screenshots go to /tmp/ping-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(300); await p.evaluate(() => window.game.scene.getScene('world').setPaused(false)); // levels open in Plan
  await p.waitForTimeout(1500);
  const out = [];
  const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  const btnPos = id => p.evaluate(id => { const U = window.game.scene.getScene('ui'), q = U.btn(id), c = window.game.canvas.getBoundingClientRect(); const k = c.width / U.W; return { x: c.left + (q.x + q.w / 2) * k, y: c.top + (q.y + q.h / 2) * k, w: q.w, shown: q.show() }; }, id);
  const run = n => p.evaluate(n => { const W = window.game.scene.getScene('world'); for (let i = 0; i < n; i++) W.sim.step(); }, n);
  // an enemy deep in the fog: centre the camera on it so its spot is the middle of the screen
  const tgt = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), s = W.sim;
    const e = s.enemies.filter(e => e.alive && e.x >= 0 && !s.teamSees('player', e)).sort((a, b) => Math.hypot(b.x - s.player[0].x, b.y - s.player[0].y) - Math.hypot(a.x - s.player[0].x, a.y - s.player[0].y))[0];
    const near = s.enemies.filter(o => o.alive && o.x >= 0 && Math.hypot(o.x - e.x, o.y - e.y) <= 6).length;
    return { id: e.id, x: e.x, y: e.y, near, total: s.enemies.filter(o => o.alive).length };
  });
  await p.evaluate(t => {
    const W = window.game.scene.getScene('world'), cv = window.game.canvas, cam = W.cameras.main;
    const c = W.pickWorld(cv.width / 2, cv.height / 2);
    cam.scrollX += ((t.x - t.y) - (c.x - c.y)) * 45.25; cam.scrollY += ((t.x + t.y) - (c.x + c.y)) * 22.63;
  }, tgt);
  await p.waitForTimeout(200);
  // where the enemy's tile is on screen now
  const spot = await p.evaluate(t => {
    const W = window.game.scene.getScene('world'), c = window.game.canvas.getBoundingClientRect();
    const k = window.game.canvas.width / c.width;
    for (let sx = 0; sx < c.width; sx += 4) for (let sy = 0; sy < c.height; sy += 4) { const w = W.pickWorld(sx * k, sy * k); if (Math.hypot(w.x - t.x, w.y - t.y) < 0.3) return { x: c.left + sx, y: c.top + sy }; }
    return null;
  }, tgt);
  const bp = await btnPos('ping');
  rec('Ping button shows in the command row', bp.shown && bp.w > 0, `shown ${bp.shown}, width ${bp.w}`);
  // drag from the ping button onto the enemy: the preview follows, release fires it
  await p.mouse.move(bp.x, bp.y); await p.mouse.down();
  await p.mouse.move(bp.x - 30, bp.y - 30, { steps: 4 });
  await p.mouse.move(spot.x, spot.y, { steps: 10 });
  const mid = await p.evaluate(() => { const U = window.game.scene.getScene('ui'); return { mode: U.mode, aim: U.aim, banner: U.texts.banner.text }; });
  rec('Dragging out of the button aims with a live preview', mid.mode === 'ping' && !!mid.aim && Math.hypot(mid.aim.x - tgt.x, mid.aim.y - tgt.y) < 0.6, `mode ${mid.mode}, aim ${mid.aim && mid.aim.x.toFixed(1)},${mid.aim && mid.aim.y.toFixed(1)} vs enemy ${tgt.x.toFixed(1)},${tgt.y.toFixed(1)}`);
  await p.waitForTimeout(150); await p.screenshot({ path: '/tmp/ping-aim.png' });
  await p.mouse.up(); await p.waitForTimeout(100);
  const st = () => p.evaluate(id => { const s = window.game.scene.getScene('world').sim; const pp = s.pips.get(id); return { left: s.ping.left, cd: s.ping.cd, pips: s.pips.size, pip: pp ? { ...pp, ...s.pipState(pp) } : null, live: s.pings.length, can: s.canPing(), known: s.known.has(id) }; }, tgt.id);
  const a = await st();
  rec('Release fires it: one charge used, cooldown starts', a.left === 1 && a.cd > 25 && a.live === 1, `charges left ${a.left}, cooldown ${a.cd.toFixed(1)}s, scans running ${a.live}`);
  rec('The fogged enemy shows as a live pip', !!a.pip && a.pip.live, `pips ${a.pips} (enemies within range ${tgt.near}), target pip ${JSON.stringify(a.pip)}`);
  rec('A pip reveals nothing else about the enemy', !a.known, `squad threat memory has it: ${a.known}`);
  await run(30); await p.waitForTimeout(250); await p.screenshot({ path: '/tmp/ping-live.png' });
  await run(60);
  rec('Scan is still running after 4s', (await st()).live === 1, 'extended scan');
  await run(80);
  const c = await st();
  rec('After 8s the scan ends and the pip turns last-known', c.live === 0 && !!c.pip && !c.pip.live, `scans ${c.live}, pip ${JSON.stringify(c.pip)}`);
  await run(100); await p.waitForTimeout(250); await p.screenshot({ path: '/tmp/ping-lastknown.png' });
  // cooldown blocks a second ping
  const blocked = await p.evaluate(() => window.game.scene.getScene('world').sim.usePing(10, 10));
  rec('Cannot ping again while recharging', !blocked, `second ping went off: ${blocked}`);
  // save and resume keep it
  const sv = await p.evaluate(() => { const W = window.game.scene.getScene('world'); const j = W.sim.save(); const before = W.sim.pips.size; const ok = W.sim.load(j); return { ok, before, after: W.sim.pips.size, left: W.sim.ping.left }; });
  rec('Suspend and resume keep charges and pips', sv.ok && sv.after === sv.before && sv.left === 1, JSON.stringify(sv));
  // Advance the remainder of the 30 s cooldown independently of render speed.
  await run(Math.ceil((await st()).cd * 20));
  const d = await st();
  rec('Recharged after 30s', d.can, `can ping ${d.can}`);
  await run(60);
  const faded = await st();
  rec('Pips fade 24s after the last contact', faded.pips === 0, `pips left ${faded.pips}`);
  await p.evaluate(() => window.game.scene.getScene('world').sim.usePing(20, 20)); await run(700);
  const e = await st();
  rec('Two charges per mission', e.left === 0 && !e.can, `left ${e.left}, can ${e.can}`);
  await p.waitForTimeout(200); await p.screenshot({ path: '/tmp/ping-empty.png' });
  rec('No page errors', !errs.length, errs.join('; ') || 'none');
  console.log(out.join('\n'));
  await b.close();
  process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
