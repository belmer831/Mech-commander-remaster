// Headless checks for burning fuel: a destroyed fuel depot spills fire onto the tiles around it, which hurts whoever stands
// in it, counts in the damage ratio, and is walked round and stepped out of.
// Build, run `npx vite preview --port 4173`, then `node tests/fuel-fire.cjs`. Screenshots go to /tmp/fire-*.png.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
  await p.goto(process.env.URL || 'http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await require('./training-progress.cjs')(p);
  await p.tap('[data-a=missions]'); await p.tap('[data-a="deploy"]'); await p.waitForSelector('#combat.plan .track');
  const res = await p.evaluate(() => {
    const Sim = window.__Sim, mk = window.__mk, out = [];
    const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
    // a flat, open field with one fuel depot on tile (20, 10) and one Warden
    const FX = 20, FY = 10;
    const setup = (beh = {}, ux = 12.5, uy = 10.5) => {
      const s = new Sim(mk()), m = s.map; m.height.fill(0); m.blocked.fill(0);
      m.buildings.length = 0; m.buildings.push({ x: FX, y: FY, w: 1, d: 1, h: 40, kind: 'fuel', hp: 70, maxHp: 70, alive: true, seed: 0, banner: false });
      m.blocked[FY * m.w + FX] = 1; m.height[FY * m.w + FX] = 3;
      m.reveal = true; s.crates = []; s.objectives = [];
      for (const u of s.units) if (u.team === 'enemy' || u.name !== 'Warden') { u.alive = false; u.x = u.y = -99; }
      const u = s.player.find(q => q.alive); u.x = u.px = ux; u.y = u.py = uy;
      u.beh = { range: 'all', cover: false, stick: true, fallback: 0, kite: false, ...beh };
      s.updateVision(); return { s, u, m };
    };
    const blow = s => s.hitBuilding(FX + 0.5, FY + 0.5, 999, 'player');
    const hot = (s, u) => s.map.hot[Math.floor(u.y) * s.map.w + Math.floor(u.x)] === 1;
    const run = (s, sec, f) => { for (let t = 0; t < sec * 20; t++) { s.step(); s.events.length = 0; f && f(t); } };
    const hpSum = u => u.hp;

    { const { s, m } = setup(); blow(s); let n = 0; for (let y = FY - 1; y <= FY + 1; y++) for (let x = FX - 1; x <= FX + 1; x++) n += m.hot[y * m.w + x];
      const far = Math.max(...s.fires.map(f => Math.hypot(f.x - FX, f.y - FY))), total = s.fires.length;
      let last = 0; run(s, 20, t => { if (s.fires.length) last = t / 20; });
      rec('Every tile next to the depot burns', n === 9 && far <= 2.3, `${n} of 9, ${total} tiles in all, furthest ${far.toFixed(1)} tiles out`);
      rec('It burns out', last > 9 && last < 13 && !m.hot.some(v => v), `last flame at ${last.toFixed(1)}s`); }
    { const { s, m } = setup(); for (let y = 5; y < 16; y++) { m.blocked[y * m.w + 21] = 1; m.height[y * m.w + 21] = 2; } blow(s);
      rec('Walls stop the spill', s.fires.every(f => f.x < 21) && s.fires.length > 4, `${s.fires.length} tiles burn, none at or past the wall`); }
    { const { s, u } = setup({ range: 'hold' }, 21.5, 10.5); blow(s); const after = hpSum(u), legs = u.parts.ll.hp + u.parts.rl.hp, arms = u.parts.la.hp + u.parts.ra.hp, t0 = s.taken; run(s, 3);
      const lost = after - u.hp, l2 = legs - u.parts.ll.hp - u.parts.rl.hp;
      rec('Standing in it burns the legs', lost > 20 && lost < 30 && Math.abs(l2 - lost) < 0.01, `lost ${lost.toFixed(1)} armor in 3s, ${l2.toFixed(1)} of it from the legs`);
      rec('Fire damage counts as damage taken', Math.abs(s.taken - t0 - lost) < 0.01, `${(s.taken - t0).toFixed(1)}`);
      rec('A mech on Hold stays put', Math.hypot(u.x - 21.5, u.y - 10.5) < 0.01, `at ${u.x.toFixed(1)}, ${u.y.toFixed(1)}`); }
    { const { s, u } = setup({}, 21.5, 10.5); blow(s); let t1 = null; run(s, 9, t => { if (t1 === null && !hot(s, u)) t1 = t / 20; });
      rec('An idle mech steps out by itself', t1 !== null && t1 < 5 && !hot(s, u), `clear after ${t1}s`); }
    { const { s, u } = setup({}, 21.5, 10.5); const v = s.player.find(q => q.name === 'Kestrel'); const e = s.spawn({ type: 'turret', x: 20.5, y: 12.5, group: 'x' }); e.active = true; e.weapons.forEach(w => w.dmg = 0);
      u.weapons.forEach(w => w.off = true); blow(s); s.dealt = 0; const h = e.hp; run(s, 4);
      rec('Enemies burn too, and it counts as damage dealt', e.hp < h ? Math.abs(s.dealt - (h - e.hp)) < 0.01 : !s.fires.some(f => f.x === 20 && f.y === 12), `turret lost ${(h - e.hp).toFixed(1)}, dealt ${s.dealt.toFixed(1)}`); }
    { const { s, u } = setup(); blow(s); run(s, 0.1); s.orderMove(u, 28.5, 10.5); let inF = 0; run(s, 14, () => { if (hot(s, u)) inF++; });
      rec('A new move order goes round the fire', inF === 0 && u.x > 27, `${inF} ticks in the fire, ended at x ${u.x.toFixed(1)}`); }
    { const { s, u, m } = setup(); m.blocked[FY * m.w + FX] = 0; s.orderMove(u, 28.5, 8.9); s.appendMove(u, 28.5, 14.5); m.blocked[FY * m.w + FX] = 1; run(s, 0.5); blow(s); let inF = 0; const w = u.wps.length; run(s, 18, () => { if (hot(s, u)) inF++; });
      rec('A mech already on its way reroutes, waypoints kept', inF === 0 && w === 1 && Math.hypot(u.x - 28.5, u.y - 14.5) < 0.2, `${inF} ticks in the fire, ${w} waypoint kept, ended at ${u.x.toFixed(1)}, ${u.y.toFixed(1)}`); }
    { const { s, u } = setup(); s.orderMove(u, 21.5, 11.5); run(s, 0.5); blow(s); run(s, 9); const o = hot(s, u);
      rec('A route that ended in the fire stops short of it', !o && u.taken === undefined && s.taken === 0, `ended at ${u.x.toFixed(1)}, ${u.y.toFixed(1)}, took ${s.taken.toFixed(1)}`); }
    { const { s, u, m } = setup(); for (let y = 0; y < m.h; y++) if (y !== FY) { m.blocked[y * m.w + FX] = 1; m.height[y * m.w + FX] = 3; } blow(s); s.orderMove(u, 28.5, 10.5); run(s, 14);
      rec('With no way round it walks through', u.x > 27, `ended at x ${u.x.toFixed(1)}`); }
    { const { s, u } = setup({}, 16.5, 10.5); const e = s.spawn({ type: 'tank', x: 21.5, y: 10.5, group: 'x' }); e.active = true; e.weapons.forEach(w => w.dmg = 0); u.weapons.forEach(w => w.off = true); u.beh.range = 'hold'; blow(s); let c = null; run(s, 8, t => { if (c === null && !hot(s, e)) c = t / 20; });
      rec('Enemy tanks drive out of it', c !== null && c < 6, `clear after ${c}s`); }
    { const { s, u } = setup({ stick: true }, 21.5, 10.5); const m = s.map; m.blocked[10 * m.w + 22] = 1; m.height[10 * m.w + 22] = 2; s.settle(u); const had = !!u.post; blow(s); run(s, 6); const outOf = !hot(s, u); run(s, 14);
      rec('A mech in assigned cover leaves while it burns, then goes back', had && outOf && s.atPost(u), `out during the fire ${outOf}, back at its cover ${s.atPost(u)}`); }
    { const { s, u } = setup(); blow(s); run(s, 2); const j = s.save(), s2 = new Sim(mk()); s2.map.buildings = s.map.buildings; s2.objectives = []; const ok = s2.load(j), n = s2.map.hot.reduce((a, v) => a + v, 0);
      rec('Survives save and resume', ok && s2.fires.length === s.fires.length && n === s.fires.length, `${s2.fires.length} fires, ${n} burning tiles`); }
    return out;
  });
  // on the real map, on a phone: blow a depot tank next to a mech and look at it
  await p.evaluate(() => { const W = window.game.scene.getScene('world'), s = W.sim, u = s.player[0]; s.map.reveal = true;
    for (const e of s.enemies) { e.alive = false; e.x = e.y = -50; } W.setPaused(false);
    u.x = u.px = 45.5; u.y = u.py = 16.5; s.updateVision();
    s.hitBuilding(47.5, 14.5, 999, 'player'); s.orderMove(u, 50.5, 13.5); for (let i = 0; i < 50; i++) s.step();
    const q = { x: (47.5 - 14.5) * 32 + 56 * 32 + 64, y: (47.5 + 14.5) * 16 + 160 }; W.cameras.main.centerOn(q.x, q.y); });
  await p.waitForTimeout(900); await p.screenshot({ path: '/tmp/fire-live.png' });
  await p.evaluate(() => window.game.scene.getScene('world').setPaused(true)); await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/fire-plan.png' });
  const vw = await p.evaluate(() => { const W = window.game.scene.getScene('world'); return { f: W.sim.fires.length, v: W.fireViews.size }; });
  res.push(`${vw.f > 8 && vw.v === vw.f ? 'PASS' : 'FAIL'}  Every burning tile is drawn, in Plan too: ${vw.v} of ${vw.f}`);
  const gone = await p.evaluate(() => { const W = window.game.scene.getScene('world'); for (let i = 0; i < 280; i++) W.sim.step(); W.render(0.016); return { f: W.sim.fires.length, v: W.fireViews.size }; });
  res.push(`${!gone.f && !gone.v ? 'PASS' : 'FAIL'}  Flames are cleared when it burns out: ${gone.v} left`);
  res.push(`${errs.length ? 'FAIL' : 'PASS'}  No page errors: ${errs.length}`);
  console.log(res.join('\n')); await b.close();
  process.exitCode = res.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
