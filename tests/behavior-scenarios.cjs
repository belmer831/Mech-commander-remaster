// Headless scenario checks for mech behavior profiles. Build, run `npx vite preview --port 4173`, then `node tests/behavior-scenarios.cjs`.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await p.click('[data-a="deploy"]'); await p.waitForTimeout(1500);
  const res = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'); W.setPaused(true);
    const Sim = W.sim.constructor, mk = window.__mk;
    const out = [];
    // fresh sim with only the Warden (AC 7, LAS 6, SRM 9) and no enemies
    const fresh = () => { const s = new Sim(mk()); for (const u of s.units) if (u.team === 'enemy' || u.name !== 'Warden') { u.alive = false; u.x = u.y = -99; } return s; };
    // an open straight line from a start tile in direction (dx,dy)
    const findLine = (s, len) => {
      for (let y = 4; y < s.map.h - 4; y += 2) for (let x = 4; x < s.map.w - 4; x += 2) for (const [dx, dy] of [[1, 0], [0, 1], [0.7071, 0.7071], [0.7071, -0.7071]]) {
        let ok = true;
        for (let k = 0; k <= len && ok; k += 0.5) { const X = Math.floor(x + .5 + dx * k), Y = Math.floor(y + .5 + dy * k); for (const [a, c] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = X + a, yy = Y + c; if (xx < 0 || yy < 0 || xx >= s.map.w || yy >= s.map.h || s.map.height[yy * s.map.w + xx] > 0) ok = false; } }
        if (ok) return { x: x + .5, y: y + .5, dx, dy };
      } return null;
    };
    const dummy = (s, type, x, y) => { const e = s.spawn({ type, x, y, group: 'dummy' }); e.active = true; e.hp = e.maxHp = 1e6; if (e.parts) for (const l in e.parts) e.parts[l].hp = e.parts[l].max = 1e6; e.weapons.forEach(w => w.dmg = 0); return e; };
    // the mech starts 10 tiles into an open lane so it has room to back up; the enemy is further down the lane
    const setup = (beh, dist, type = 'turret') => {
      const s = fresh(), L0 = findLine(s, dist + 12), u = s.player.find(q => q.alive), L = { ...L0, x: L0.x + L0.dx * 10, y: L0.y + L0.dy * 10 };
      u.x = u.px = L.x; u.y = u.py = L.y; u.beh = { ...beh }; u.face = Math.atan2(L.dy, L.dx);
      const e = dummy(s, type, L.x + L.dx * dist, L.y + L.dy * dist);
      s.updateVision(); return { s, u, e };
    };
    const run = (s, sec, f) => { let fires = 0, fb = 0; for (let t = 0; t < sec * 20; t++) { s.step(); for (const ev of s.events) { if (ev.e === 'fire' && ev.u.team === 'player') fires++; if (ev.e === 'fallback') fb++; } s.events.length = 0; f && f(t); } return { fires, fb }; };
    const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
    const B = (o) => ({ range: 'all', cover: false, fallback: 0, kite: false, ...o });

    // ENGAGE: Hold. Visible enemy 7 tiles off, no orders: must not move, must fire.
    { const { s, u, e } = setup(B({ range: 'hold' }), 7); const x0 = u.x, y0 = u.y; const r = run(s, 15); const mv = Math.hypot(u.x - x0, u.y - y0);
      rec('Hold (no order)', mv < 0.3 && r.fires > 0, `moved ${mv.toFixed(2)} tiles, fired ${r.fires} times`); }
    // ENGAGE: Hold, enemy beyond reach: still doesn't advance
    { const { s, u } = setup(B({ range: 'hold' }), 8.5); const x0 = u.x, y0 = u.y; run(s, 15); const mv = Math.hypot(u.x - x0, u.y - y0);
      rec('Hold (enemy seen, out of reach)', mv < 0.3, `moved ${mv.toFixed(2)} tiles`); }
    // ENGAGE: Max range: auto-engages a seen enemy 8.5 off; also explicit attack from 12
    { const { s, u, e } = setup(B({ range: 'long' }), 12); s.orderAttack(u, e); run(s, 20); const d = s.dist(u, e);
      rec('Max range (attack order from 12)', d > 7.6 && d <= 9, `stopped ${d.toFixed(1)} tiles off (wants ~8.3, longest weapon 9)`); }
    { const { s, u, e } = setup(B({ range: 'all' }), 12); s.orderAttack(u, e); run(s, 20); const d = s.dist(u, e);
      rec('All weapons (attack order from 12)', d > 4.4 && d <= 6, `stopped ${d.toFixed(1)} tiles off (wants ~5.4, shortest weapon 6)`); }
    { const { s, u, e } = setup(B({ range: 'all' }), 8.3); const r = run(s, 20); const d = s.dist(u, e);
      rec('All weapons (auto-engage, no order)', d > 4.4 && d <= 6 && r.fires > 0, `walked in on its own to ${d.toFixed(1)} tiles, fired ${r.fires} times`); }
    { const { s, u, e } = setup(B({ range: 'long' }), 4); s.orderAttack(u, e); run(s, 15); const d = s.dist(u, e);
      rec('Max range, keep distance OFF, starting close', d < 5, `stayed at ${d.toFixed(1)} tiles (no back-off without keep distance)`); }
    // KEEP DISTANCE: a slow chaser walks at the mech
    // a chaser that wants to get within 2.5 tiles; measure, after the first 3s, the average distance and the share of time it was inside 4 tiles
    const chase = (beh) => { const { s, u, e } = setup(beh, 9, 'Warlord'); e.engage = 2.5; let sum = 0, n = 0, near = 0, mn = 99; s.orderAttack(e, u);
      run(s, 40, t => { if (t > 60) { const d = s.dist(u, e); sum += d; n++; if (d < 4) near++; mn = Math.min(mn, d); } }); return { avg: sum / n, near: near / n, mn }; };
    const fmt = r => `average ${r.avg.toFixed(1)} tiles, inside 4 tiles ${Math.round(r.near * 100)}% of the time, closest ${r.mn.toFixed(1)}`;
    { const a = chase(B({ range: 'long', kite: true })), c = chase(B({ range: 'long', kite: false }));
      rec('Keep distance ON (Max range, chased 40s)', a.near < 0.15 && a.avg > c.avg + 1.5, fmt(a));
      rec('Keep distance OFF (Max range, chased 40s)', c.near > 0.5, fmt(c)); }
    { const a = chase(B({ range: 'hold', kite: true })), c = chase(B({ range: 'hold', kite: false }));
      rec('Keep distance ON with Hold (chased 40s)', a.avg > c.avg + 1.5 && a.mn > 2, fmt(a));
      rec('Keep distance OFF with Hold (chased 40s)', c.near > 0.5, fmt(c)); }
    // SEEK COVER: many placements near barricades; compare how often the mech ends in cover with a clear shot
    { let on = 0, off = 0, n = 0; const s0 = fresh(); const cands = [];
      for (let y = 3; y < s0.map.h - 3; y++) for (let x = 3; x < s0.map.w - 3; x++) if (s0.map.height[y * s0.map.w + x] === 1) cands.push([x, y]);
      for (let k = 0; k < cands.length && n < 20; k += Math.max(1, Math.floor(cands.length / 25))) {
        const [bx, by] = cands[k];
        for (const cover of [true, false]) {
          const s = fresh(), u = s.player.find(q => q.alive); u.beh = B({ cover });
          // enemy 6 tiles beyond the barricade, mech 4 tiles on this side
          const f1 = s.freeSpot(bx + 6, by + 1), f2 = s.freeSpot(bx - 4, by); if (!f1 || !f2) break;
          u.x = u.px = f2.x + .5; u.y = u.py = f2.y + .5; const e = dummy(s, 'turret', f1.x + .5, f1.y + .5); s.updateVision();
          s.orderAttack(u, e); run(s, 15);
          const inCov = !!s.coverFrom(u, e.x, e.y) && s.canHitFrom(u, u.x, u.y, e);
          if (cover) { on += inCov; n++; } else off += inCov;
        }
      }
      rec('Seek cover', on > off && on >= n * 0.4, `ended in cover with a shot ${on}/${n} times with it on, ${off}/${n} with it off`); }
    // FALL BACK thresholds: set armor to a level, see if it triggers, then check it ends out of reach and stays out
    const fall = (thr, frac) => {
      const { s, u, e } = setup(B({ range: 'all', fallback: thr }), 6, 'turret'); e.weapons.forEach(w => w.range = 7.5);
      run(s, 3);
      for (const l in u.parts) u.parts[l].hp = Math.max(1, Math.floor(u.parts[l].max * frac)); u.hp = Object.values(u.parts).reduce((a, q) => a + q.hp, 0);
      const r = run(s, 25); const d = s.dist(u, e);
      return { fb: r.fb, d, reach: e.maxRange + 1, tgt: u.target, order: u.order };
    };
    for (const [thr, frac, want] of [[0.5, 0.6, false], [0.5, 0.4, true], [0.25, 0.35, false], [0.25, 0.2, true], [0, 0.1, false]]) {
      const r = fall(thr, frac), label = `Fall back ${thr ? thr * 100 + '%' : 'Never'} at ${frac * 100}% armor`;
      if (want) rec(label, r.fb === 1 && r.d > r.reach && !r.tgt, `fell back, ended ${r.d.toFixed(1)} tiles away (enemy reach ${r.reach - 1}), not re-engaging (${r.order})`);
      else rec(label, r.fb === 0 && r.d < 7, `did not fall back, still fighting at ${r.d.toFixed(1)} tiles`);
    }
    return out;
  });
  console.log(res.join('\n'));
  await b.close();
})();
