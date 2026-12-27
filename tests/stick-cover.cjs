// Headless checks for Stick to cover: a mech ordered into cover stays there, treats a hit from an uncovered side as being
// in the open, and goes back afterwards. Build, run `npx vite preview --port 4173`, then `node tests/stick-cover.cjs`.
// Screenshots go to /tmp/stick-*.png.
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
    const B = o => ({ range: 'all', cover: false, stick: true, fallback: 0, kite: false, ...o });
    // a flat 30x16 field; the Warden (Medium) starts at (12.5, 10.5) and its cover, a wall, stands east of (14, 10)
    const X = 14.5, Y = 10.5;
    const setup = (beh, { wall = true, go = true } = {}) => {
      const s = new Sim(mk()), m = s.map; m.height.fill(0); m.blocked.fill(0); m.buildings.length = 0;
      m.reveal = true; s.crates = []; s.objectives = [];
      for (const u of s.units) if (u.team === 'enemy' || u.name !== 'Warden') { u.alive = false; u.x = u.y = -99; }
      if (wall) for (const y of [9, 10, 11]) { m.height[y * m.w + 15] = 2; m.blocked[y * m.w + 15] = 1; }
      const u = s.player.find(q => q.alive); u.x = u.px = 12.5; u.y = u.py = Y; u.beh = { ...beh };
      for (const l in u.parts) u.parts[l].hp = u.parts[l].max = 1e5; u.hp = u.maxHp = 5e5;
      s.updateVision(); if (go) { s.orderMove(u, X, Y); run(s, 4); }
      return { s, u };
    };
    const foe = (s, x, y, o = {}) => { const e = s.spawn({ type: 'turret', x, y, group: 'dummy' }); e.active = true; e.hp = e.maxHp = 1e6; e.weapons.forEach(w => { w.dmg = o.dmg ?? 0.01; w.range = o.reach ?? 9.5; }); e.maxRange = o.reach ?? 9.5; s.updateVision(); return e; };
    const run = (s, sec, f) => { let fires = 0; for (let t = 0; t < sec * 20; t++) { s.step(); for (const ev of s.events) if (ev.e === 'fire' && ev.u.team === 'player') fires++; s.events.length = 0; f && f(t); } return fires; };
    const off = u => Math.hypot(u.x - X, u.y - Y);

    { const { s, u } = setup(B()); foe(s, X + 8.3, Y); let far = 0; const f = run(s, 15, () => { far = Math.max(far, off(u)); });
      rec('On: stays in cover and shoots what it can reach', !!u.post && far < 0.2 && f > 0, `drifted ${far.toFixed(2)} tiles, fired ${f} times`); }
    { const { s, u } = setup(B({ stick: false })); foe(s, X + 8.3, Y); run(s, 15);
      rec('Off: leaves cover to pursue', !u.post && off(u) > 1.5, `moved ${off(u).toFixed(1)} tiles from its cover`); }
    { const { s, u } = setup(B(), { wall: false }); foe(s, X + 8.3, Y); run(s, 15);
      rec('On, but ordered to open ground: pursues', !u.post && off(u) > 1.5, `moved ${off(u).toFixed(1)} tiles`); }
    { const { s, u } = setup(B({ kite: true, range: 'long' })); foe(s, X + 3, Y); let far = 0; run(s, 10, () => { far = Math.max(far, off(u)); });
      rec('An enemy close in front of the cover does not make it back off', far < 0.2, `drifted ${far.toFixed(2)} tiles with keep distance on`); }

    { const { s, u } = setup(B()); const e = foe(s, X + 8, Y); s.orderAttack(u, e); let far = 0; run(s, 6, () => { far = Math.max(far, off(u)); }); const kept = u.target === e;
      e.x = e.px = X + 13; run(s, 6, () => { far = Math.max(far, off(u)); });
      rec('Attack order in reach: fights from cover, no chase', kept && far < 0.2 && u.order === 'idle', `drifted ${far.toFixed(2)} tiles, order ${u.order} once the target got away`); }
    { const { s, u } = setup(B()); const e = foe(s, X + 13, Y); s.orderAttack(u, e); run(s, 12);
      rec('Attack order out of reach: goes', off(u) > 3, `moved ${off(u).toFixed(1)} tiles`); }
    { const { s, u } = setup(B(), { go: false }); const e = foe(s, X + 8, Y); s.plan(u, { k: 'move', x: X, y: Y }); s.plan(u, { k: 'attack', t: e }); run(s, 12);
      rec('Planned move into cover, then attack: fights from cover', off(u) < 0.2 && u.target === e, `${off(u).toFixed(2)} tiles from its cover, order ${u.order}`); }

    { const { s, u } = setup(B()); foe(s, X + 8, Y, { dmg: 1 }); run(s, 15);
      rec('Hit from the covered side: stays', off(u) < 0.2 && u.hitT > 0 && !u.flankBy, `was hit, ${off(u).toFixed(2)} tiles from its cover`); }
    { const { s, u } = setup(B()); const a = foe(s, X + 8, Y); run(s, 3); const f = foe(s, X - 7.5, Y, { dmg: 1 }); let far = 0, on = 0; run(s, 10, () => { far = Math.max(far, off(u)); if (u.target === f) on++; });
      f.alive = false; run(s, 10);
      rec('Hit from behind: fights that attacker as if in the open', on > 60 && far > 1, `on the flanker ${Math.round(on / 2)}% of 10s, went ${far.toFixed(1)} tiles`);
      rec('...then goes back to its cover', off(u) < 0.6 && u.order === 'idle' && s.atPost(u), `${off(u).toFixed(2)} tiles from its cover, order ${u.order}`); }
    { const { s, u } = setup(B()); const a = foe(s, X + 8, Y); s.orderAttack(u, a); run(s, 2); foe(s, X - 7.5, Y, { dmg: 1 }); run(s, 8);
      rec('Hit from behind while on a player attack order: keeps to the order', u.target === a && off(u) < 0.2, `${off(u).toFixed(2)} tiles from its cover`); }
    { const { s, u } = setup(B({ cover: true })); const m = s.map; m.height[10 * m.w + 12] = 2; m.blocked[10 * m.w + 12] = 1; run(s, 1); const f = foe(s, X - 6.5, Y + 0.2, { dmg: 1 }); m.height[10 * m.w + 12] = 1; run(s, 12);
      const c = s.coverInfo(u, f.x, f.y);
      rec('Seek cover on: hit from behind, finds cover from that side', !!c && c.lvl > 0, `cover level ${c ? c.lvl : 0} against the flanker, ${off(u).toFixed(1)} tiles from its first spot`); }

    { const { s, u } = setup(B()); foe(s, X + 8.3, Y); run(s, 3); s.map.height.fill(0); s.map.blocked.fill(0); run(s, 12);
      rec('Cover destroyed: pursues again', !u.post && off(u) > 1.5, `moved ${off(u).toFixed(1)} tiles`); }
    { // (a turret can't see over the wall well enough to scare it off, so the enemy here counts as a walker)
      const { s, u } = setup(B({ fallback: 0.5 })); const e = foe(s, X + 7, Y); e.speed = 1e-6; run(s, 2); for (const l in u.parts) u.parts[l].hp *= 0.4; u.hp *= 0.4; run(s, 15); const away = off(u);
      s.orderMove(u, X, Y); run(s, 25);
      rec('Falls back out of cover at its armor threshold, but holds if sent back in', away > 2 && off(u) < 0.2, `fell back ${away.toFixed(1)} tiles, then stood ${off(u).toFixed(2)} from the cover it was sent to`); }
    { const { s, u } = setup(B()); const s2 = new Sim(mk()), json = s.save(); s2.map.buildings = s.map.buildings; s2.objectives = []; const ok = s2.load(json), v = s2.units.find(q => q.id === u.id);
      rec('Survives save and resume', ok && !!v.post && v.beh.stick, `post ${JSON.stringify(v.post)}`); }
    { const { s, u } = setup(B()); const o = s.player.find(q => q !== u); o.alive = true; o.beh = B(); o.x = o.px = X; o.y = o.py = Y - 4; s.orderMove(o, X, Y + 4); let far = 0; run(s, 8, () => { far = Math.max(far, off(u)); });
      rec('Not shoved out of cover by a squadmate', far < 0.05, `pushed ${far.toFixed(2)} tiles`); }
    return out;
  });
  // the toggle on a phone in portrait: on by default (also for profiles saved before it existed), saved to the roster
  const ui = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), U = window.game.scene.getScene('ui'); W.selected = [W.sim.player[0]]; U.openBeh(); return W.sim.player[0].beh.stick; });
  await p.waitForTimeout(200); await p.screenshot({ path: '/tmp/stick-panel.png' });
  const on = await p.locator('#beh [data-a=stick].on').textContent();
  await p.tap('#beh [data-a=stick][data-v="0"]'); await p.waitForTimeout(100);
  const after = await p.evaluate(() => ({ s: window.game.scene.getScene('world').sim.player[0].beh.stick, over: document.querySelector('#beh .box').scrollWidth - document.querySelector('#beh .box').clientWidth }));
  await p.screenshot({ path: '/tmp/stick-panel-off.png' });
  await p.tap('#beh [data-a=stick][data-v="1"]'); await p.tap('#beh .done');
  res.push(`${ui && on === 'Yes' && after.s === false && after.over <= 0 ? 'PASS' : 'FAIL'}  Behavior sheet toggle: default ${on}, after tapping No: ${after.s}, overflow ${after.over}`);
  // squad card says so once a mech stands in its cover
  await p.evaluate(() => { const W = window.game.scene.getScene('world'), s = W.sim, u = s.player[0], m = s.map; W.setPaused(false); W.setPaused(true);
    let best = null; for (let y = 2; y < m.h - 2; y++) for (let x = 2; x < m.w - 2; x++) if (!m.blocked[y * m.w + x] && s.hasCover({ x, y }, s.size(u))) { const d = Math.hypot(x - u.x, y - u.y); if (!best || d < best.d) best = { x: x + .5, y: y + .5, d }; }
    s.orderMove(u, best.x, best.y); for (let i = 0; i < 400 && u.path.length; i++) s.step(); });
  await p.waitForTimeout(400); const sub = await p.locator('#combat [data-cmd=card0] small').textContent(); await p.screenshot({ path: '/tmp/stick-card.png' });
  res.push(`${sub === 'In cover' ? 'PASS' : 'FAIL'}  Squad card shows it: "${sub}"`);
  res.push(`${errs.length ? 'FAIL' : 'PASS'}  No page errors: ${errs.length}`);
  console.log(res.join('\n')); await b.close();
  process.exitCode = res.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
