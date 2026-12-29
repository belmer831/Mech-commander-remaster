// Headless scenario checks for mech behavior profiles. Build, run `npx vite preview --port 4173`, then `node tests/behavior-scenarios.cjs`.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(1500);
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
      u.x = u.px = L.x; u.y = u.py = L.y; u.beh = { ...beh }; u.torso = u.face = Math.atan2(L.dy, L.dx);
      const e = dummy(s, type, L.x + L.dx * dist, L.y + L.dy * dist);
      e.torso=e.face=u.face+Math.PI;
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
    const chase = (beh) => { const { s, u, e } = setup(beh, 8, 'Warlord'); e.engage = 2.5; let sum = 0, n = 0, near = 0, mn = 99; s.orderAttack(e, u);
      run(s, 40, t => { if (t > 60) { const d = s.dist(u, e); sum += d; n++; if (d < 4) near++; mn = Math.min(mn, d); } }); return { avg: sum / n, near: near / n, mn }; };
    const fmt = r => `average ${r.avg.toFixed(1)} tiles, inside 4 tiles ${Math.round(r.near * 100)}% of the time, closest ${r.mn.toFixed(1)}`;
    { const a = chase(B({ range: 'long', kite: true })), c = chase(B({ range: 'long', kite: false }));
      rec('Keep distance ON (Max range, chased 40s)', a.near < 0.15 && a.avg > c.avg + 1.5, fmt(a));
      rec('Keep distance OFF (Max range, chased 40s)', c.near > 0.5, fmt(c)); }
    // Hold never moves on its own: keep distance and fall back are ignored while holding, and squadmates can't shove it
    { const { s, u, e } = setup(B({ range: 'hold', kite: true }), 8, 'Warlord'); e.engage = 2.5; s.orderAttack(e, u); const x0 = u.x, y0 = u.y; let far = 0;
      run(s, 40, () => { far = Math.max(far, Math.hypot(u.x - x0, u.y - y0)); });
      rec('Hold ignores keep distance (chased 40s)', far < 0.3, `drifted at most ${far.toFixed(2)} tiles from its spot with keep distance ON`); }
    { const { s, u, e } = setup(B({ range: 'hold', fallback: 0.5 }), 6, 'turret'); e.weapons.forEach(w => w.range = 7.5); run(s, 2);
      for (const l in u.parts) u.parts[l].hp = Math.floor(u.parts[l].max * 0.4); u.hp = Object.values(u.parts).reduce((a, q) => a + q.hp, 0);
      const x0 = u.x, y0 = u.y; const r = run(s, 15); const mv = Math.hypot(u.x - x0, u.y - y0);
      rec('Hold ignores fall back', r.fb === 0 && mv < 0.3, `armor at 40% with fall back at 50%: moved ${mv.toFixed(2)} tiles, fell back ${r.fb} times`); }
    { const { s, u } = setup(B({ range: 'hold' }), 14); const o = s.player.find(q => q !== u && q.speed > 0); o.alive = true; o.beh = B({ range: 'all' });
      const L = { dx: Math.cos(u.face), dy: Math.sin(u.face) }; o.x = o.px = u.x - L.dx * 3; o.y = o.py = u.y - L.dy * 3; s.updateVision(); const x0 = u.x, y0 = u.y;
      s.orderMove(o, u.x + L.dx * 3, u.y + L.dy * 3); let far = 0; run(s, 8, () => { far = Math.max(far, Math.hypot(u.x - x0, u.y - y0)); });
      rec('Hold is not shoved by a squadmate walking through', far < 0.05, `squadmate walked through its tile, it was pushed at most ${far.toFixed(2)} tiles`);
      s.orderMove(u, u.x + L.dx * 2, u.y + L.dy * 2); run(s, 4); const mv = Math.hypot(u.x - x0, u.y - y0);
      rec('Hold still moves on a player order', mv > 1.5, `ordered 2 tiles, moved ${mv.toFixed(2)}`); }
    // SEEK COVER: many placements near barricades; compare how often the mech ends in cover with a clear shot
    { let on = 0, off = 0, n = 0; const s0 = fresh(); const cands = [];
      for (let y = 3; y < s0.map.h - 3; y++) for (let x = 3; x < s0.map.w - 3; x++) if (s0.map.height[y * s0.map.w + x] === 1) cands.push([x, y]);
      for (let k = 0; k < cands.length && n < 20; k += Math.max(1, Math.floor(cands.length / 25))) {
        const [bx, by] = cands[k];
        for (const cover of [true, false]) {
          const s = fresh(), u = s.player.find(q => q.alive); u.beh = B({ cover });
          // enemy 6 tiles beyond the barricade, mech 4 tiles on this side
          const f1 = s.freeSpot(bx + 6, by + 1), f2 = s.freeSpot(bx - 4, by); if (!f1 || !f2) break;
          u.x = u.px = f2.x + .5; u.y = u.py = f2.y + .5; const e = dummy(s, 'turret', f1.x + .5, f1.y + .5); u.torso=u.face=Math.atan2(e.y-u.y,e.x-u.x); s.updateVision();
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
    // FALL BACK economy: walks no further than it needs to, and not at all when nothing can reach it
    { const { s, u, e } = setup(B({ fallback: 0.5 }), 6, 'turret'); e.weapons.forEach(w => w.range = 7.5); run(s, 2);
      for (const l in u.parts) u.parts[l].hp = Math.floor(u.parts[l].max * 0.4); u.hp = Object.values(u.parts).reduce((a, q) => a + q.hp, 0);
      let walked = 0, lx = u.x, ly = u.y; const d0 = s.dist(u, e); run(s, 25, () => { walked += Math.hypot(u.x - lx, u.y - ly); lx = u.x; ly = u.y; });
      const needed = e.maxRange + 1.5 - d0, d = s.dist(u, e);
      rec('Fall back walks only as far as needed', d > e.maxRange + 1 && walked < needed + 1.5, `walked ${walked.toFixed(1)} tiles (needed about ${needed.toFixed(1)}), ended ${d.toFixed(1)} from a turret that reaches ${e.maxRange}`); }
    { const { s, u, e } = setup(B({ fallback: 0.5 }), 8.4, 'turret'); e.weapons.forEach(w => w.range = 7.5); e.maxRange = 7.5; u.beh.range = 'all';
      // 8.6 tiles from a turret that reaches 7.5: nothing can hit it where it stands
      for (const l in u.parts) u.parts[l].hp = Math.floor(u.parts[l].max * 0.4); u.hp = Object.values(u.parts).reduce((a, q) => a + q.hp, 0);
      const ex = e.x - u.x, ey = e.y - u.y, k = 8.6 / Math.hypot(ex, ey); u.x = u.px = e.x - ex * k; u.y = u.py = e.y - ey * k; s.updateVision();
      const x0 = u.x, y0 = u.y; const r = run(s, 15); const mv = Math.hypot(u.x - x0, u.y - y0);
      rec('Fall back when already out of reach', r.fb === 1 && mv < 0.3, `fell back, moved ${mv.toFixed(2)} tiles (was already safe)`); }
    // TWO FIGHTS: enemies ahead (pinned heavy mech, reach 9) and a turret the squad saw earlier, now back in the fog, behind.
    // Straight back from the mech leads into the turret's reach; the only safe ground is off to the side.
    const twoFights = (beh, lane = 30) => {
      const s = fresh(), u = s.player.find(q => q.alive); let L0 = null;
      // a lane with open ground on both sides
      for (const len of [lane, 26, 22]) { L0 = findLine(s, len); if (L0) break; }
      const M = { x: L0.x + L0.dx * 14, y: L0.y + L0.dy * 14 };
      const tur = dummy(s, 'turret', L0.x + L0.dx * 3, L0.y + L0.dy * 3); tur.weapons.forEach(w => w.range = 7.5); tur.maxRange = 7.5;
      // scout the turret first, then walk away so it is only remembered
      u.x = u.px = tur.x + L0.dx * 4; u.y = u.py = tur.y + L0.dy * 4; u.torso=Math.atan2(-L0.dy,-L0.dx); s.updateVision();
      if (!s.teamSees('player',tur)) throw Error('Scout never saw the turret');
      u.x = u.px = M.x; u.y = u.py = M.y; u.beh = { ...beh }; u.torso = u.face = Math.atan2(L0.dy, L0.dx);
      const foe = dummy(s, 'Warlord', M.x + L0.dx * 6, M.y + L0.dy * 6);
      s.updateVision(); return { s, u, tur, foe, seesTur: s.teamSees('player', tur) };
    };
    { const { s, u, tur, foe, seesTur } = twoFights(B({ fallback: 0.5 })); foe.speed = 0; run(s, 2);
      for (const l in u.parts) u.parts[l].hp = Math.floor(u.parts[l].max * 0.4); u.hp = Object.values(u.parts).reduce((a, q) => a + q.hp, 0);
      let mn = 99; const r = run(s, 30, () => { mn = Math.min(mn, s.dist(u, tur)); }); const df = s.dist(u, foe);
      rec('Fall back with a second known fight behind it', !seesTur && r.fb === 1 && mn > 7.5 && df > foe.maxRange + 1, `never came closer than ${mn.toFixed(1)} tiles to the remembered turret (reach 7.5), ended ${df.toFixed(1)} from the mech it ran from (reach ${foe.maxRange})`); }
    // (chaser near-time limit raised from 25% to 35% when weapon arcs were narrowed to 30-90 degrees: the chaser's own narrow arcs
    // change how it closes; the point of the check, never entering the remembered turret's reach, is unchanged)
    // (heat pinned at 0: this checks the route it backs off along, and a heat shutdown would stop it dead)
    { const { s, u, tur, foe, seesTur } = twoFights(B({ range: 'long', kite: true })); foe.engage = 2.5; s.orderAttack(foe, u);
      let inside = 0, n = 0, near = 0; run(s, 30, () => { u.heat = 0; n++; if (s.dist(u, tur) < 7.5) inside++; if (s.dist(u, foe) < 4 && s.los(foe.x, foe.y, u.x, u.y)) near++; });
      rec('Keep distance with a second known fight behind it (chased 30s)', !seesTur && inside / n < 0.05 && near / n < 0.35, `inside the remembered turret's reach ${Math.round(inside / n * 100)}% of the time, chaser inside 4 tiles with a line of fire ${Math.round(near / n * 100)}% of the time`); }
    // TARGET CHOICE: guns only (missiles off). One enemy is nearer but behind a wall, another a bit further with a clear shot:
    // it should fight the one it can already hit and stay put.
    { let done = false; const s0 = fresh();
      for (let y = 6; y < s0.map.h - 6 && !done; y++) for (let x = 6; x < s0.map.w - 6 && !done; x++) {
        if (s0.map.height[y * s0.map.w + x] !== 2) continue;
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const s = fresh(), u = s.player.find(q => q.alive), free = (X, Y) => !s.map.blocked[Math.floor(Y) * s.map.w + Math.floor(X)];
          const ux = x + .5 - dx * 2, uy = y + .5 - dy * 2, bx = x + .5 + dx * 2.6, by = y + .5 + dy * 2.6, ax = ux - dy * 5.2, ay = uy + dx * 5.2;
          if (!free(ux, uy) || !free(bx, by) || !free(ax, ay)) continue;
          u.x = u.px = ux; u.y = u.py = uy; u.beh = B({}); u.weapons.forEach(w => { if (w.kind === 'missile') w.off = true; });
          const hid = dummy(s, 'turret', bx, by), open = dummy(s, 'turret', ax, ay); s.updateVision();
          if (!s.teamSees('player', hid) || !s.teamSees('player', open) || s.los(ux, uy, bx, by) || !s.los(ux, uy, ax, ay)) continue;
          const r = run(s, 10); const mv = Math.hypot(u.x - ux, u.y - uy);
          rec('Picks the enemy it can already hit', u.target === open && mv < 0.3 && r.fires > 0, `nearer enemy (4.6 tiles) is behind a wall, further one (5.2) is in the open: attacked the ${u.target === open ? 'open' : u.target === hid ? 'walled' : 'neither'} one, moved ${mv.toFixed(2)} tiles, fired ${r.fires} times`);
          done = true; break;
        }
      }
      if (!done) rec('Picks the enemy it can already hit', false, 'no suitable wall found on the map to stage it'); }
    // GUNS ON THE ENEMY WHILE MOVING: backing away from a chaser, and falling back from a turret, the mech should keep
    // the enemy inside its firing arc (legs turned no further than the torso can twist) and keep shooting
    const ang = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
    { const { s, u, e } = setup(B({ range: 'long', kite: true }), 8, 'Warlord'); e.engage = 2.5; s.orderAttack(e, u); let mvT = 0, inArc = 0, bear = 0, lx = u.x, ly = u.y;
      const r = run(s, 40, () => { if (Math.hypot(u.x - lx, u.y - ly) > 0.01) { mvT++; const dir = Math.atan2(e.y - u.y, e.x - u.x); if (ang(u.face, dir) <= u.arc) inArc++; if (ang(u.torso, dir) < 0.2) bear++; } lx = u.x; ly = u.y; });
      rec('Backing away keeps its guns on the chaser', mvT > 100 && inArc / mvT > 0.95 && bear / mvT > 0.85 && r.fires >= 8, `while moving: enemy inside its firing arc ${Math.round(inArc / mvT * 100)}% of the time, torso on target ${Math.round(bear / mvT * 100)}%, fired ${r.fires} times in 40s`); }
    { const { s, u, e } = setup(B({ fallback: 0.5 }), 6, 'turret'); e.weapons.forEach(w => w.range = 7.5); run(s, 2);
      for (const l in u.parts) u.parts[l].hp = Math.floor(u.parts[l].max * 0.4); u.hp = Object.values(u.parts).reduce((a, q) => a + q.hp, 0);
      let mvT = 0, inArc = 0, lx = u.x, ly = u.y; run(s, 20, () => { if (Math.hypot(u.x - lx, u.y - ly) > 0.01) { mvT++; if (ang(u.face, Math.atan2(e.y - u.y, e.x - u.x)) <= u.arc) inArc++; } lx = u.x; ly = u.y; });
      const end = ang(u.face, Math.atan2(e.y - u.y, e.x - u.x));
      rec('Falling back keeps facing the threat', mvT > 20 && inArc / mvT > 0.95 && end <= u.arc && s.dist(u, e) > e.maxRange + 1, `turret inside its firing arc ${Math.round(inArc / mvT * 100)}% of the retreat, ended facing ${Math.round(end * 57.3)} degrees off it (arc is ${Math.round(u.arc * 57.3)} either side)`); }
    // FACING POINT: the torso keeps to one point set by engaging an enemy, follows it in sight, freezes where it was last seen,
    // moves only on a new engagement, and lets go 10 tiles out or once the squad knows that enemy is dead
    const off = (u, pt) => ang(u.torso, Math.atan2(pt.y - u.y, pt.x - u.x));
    // never engaged: a remembered enemy out of reach does not turn the torso; it walks facing forward
    { const { s, u, e } = setup(B({ range: 'hold' }), 11.5); u.beh = null; s.updateVision(); const L = { dx: Math.cos(u.face), dy: Math.sin(u.face) };
      s.orderMove(u, u.x - L.dx * 6, u.y - L.dy * 6); let worst = 0; run(s, 8, t => { if (t > 40 && u.moving) worst = Math.max(worst, ang(u.torso, u.face)); });
      rec('Never engaged: faces forward', !u.fp && worst < 0.1, `facing point ${u.fp ? 'set' : 'none'}, torso up to ${Math.round(worst * 57.3)} degrees off its legs while walking away from an unengaged enemy`); }
    // follows a moving enemy it fired at while it is in sight, then lets go when the squad sees it die
    { const { s, u, e } = setup(B({ range: 'hold' }), 6, 'Warlord'); const L = { dx: Math.cos(u.face), dy: Math.sin(u.face) };
      s.orderMove(e, e.x - L.dy * 3, e.y + L.dx * 3); let fol = 0, n = 0; run(s, 8, t => { if (u.fpId === e.id && u.fp) { n++; if (Math.hypot(u.fp.x - e.x, u.fp.y - e.y) < 0.01) fol++; } });
      const ex = e.x, ey = e.y; s.kill(e); run(s, 0.1); const freed = !u.fp && !u.fpId; run(s, 4);
      rec('Facing point follows the enemy it fired at, then lets go when it is seen destroyed', n > 100 && fol === n && freed && ang(u.torso, u.face) < 0.05, `followed it ${fol}/${n} ticks; let go after the kill: ${freed}, torso ${Math.round(ang(u.torso, u.face) * 57.3)} degrees off its legs`);
      // a second enemy walks into reach: it engages it and the point moves
      const e2 = dummy(s, 'turret', u.x - L.dy * 5, u.y + L.dx * 5); s.updateVision(); const r = run(s, 6);
      rec('Facing point moves only on a new engagement', u.fpId === e2.id && r.fires > 0 && Math.hypot(u.fp.x - e2.x, u.fp.y - e2.y) < 0.01, `fired ${r.fires} times at the new enemy, point now on ${u.fpId === e2.id ? 'it' : 'something else'}`); }
    // release: walks away from a frozen point; at 10 tiles the torso goes back to the legs
    { const { s, u, e } = setup(B({ range: 'hold' }), 6); run(s, 4); const had = u.fpId === e.id; const L = { dx: Math.cos(u.face), dy: Math.sin(u.face) }; u.beh = null;
      const last = { x: e.x, y: e.y }; e.x = e.y = e.px = e.py = -99; s.updateVision(); // it slips out of sight, still alive
      s.orderMove(u, u.x - L.dx * 9, u.y - L.dy * 9); let relD = -1, keptBefore = true;
      run(s, 14, () => { const d = s.dist(u, last); if (u.fp && d < 9.5 && off(u, u.fp) > 0.25 && u.moving) keptBefore = false; if (!u.fp && relD < 0) relD = d; });
      rec('Frozen facing point released at 10 tiles', had && keptBefore && relD > 9.9 && relD < 10.5 && ang(u.torso, u.face) < 0.05, `kept its guns on the last known spot while backing off, let go at ${relD.toFixed(1)} tiles, torso now ${Math.round(ang(u.torso, u.face) * 57.3)} degrees off its legs`); }
    // killed out of the squad's sight: nobody knows, so the point stays; seeing the wreck later lets it go
    { const { s, u, e } = setup(B({ range: 'hold' }), 6); run(s, 4); const had = u.fpId === e.id, at = { x: e.x, y: e.y }; u.beh = null;
      e.x = e.y = e.px = e.py = -99; s.updateVision(); s.kill(e); run(s, 3); const kept = u.fp && Math.hypot(u.fp.x - at.x, u.fp.y - at.y) < 0.01;
      e.x = e.px = at.x; e.y = e.py = at.y; run(s, 0.2);
      rec('Killed out of sight: keeps watching until the wreck is seen', had && kept && !u.fp, `watching the last known spot after the unseen kill: ${!!kept}; let go on seeing the wreck: ${!u.fp}`); }
    // walking straight away from its facing point (legs held still so they point at it) goes at 80% of forward speed;
    // with the legs free they twist sideways, so a real retreat is between the two
    { const sp = (back, hold) => { const { s, u, e } = setup(B({ range: 'hold' }), 6); u.beh = null; e.alive = false; e.x = e.y = -99; const L = { dx: Math.cos(u.face), dy: Math.sin(u.face) };
        if (back) s.engage(u, { id: 0, x: u.x + L.dx * 5, y: u.y + L.dy * 5 }); else { u.fp = null; u.face += Math.PI; }
        if (hold) u.turn = 0;
        s.orderMove(u, u.x - L.dx * 6, u.y - L.dy * 6); let d = 0, n = 0, px = u.x, py = u.y;
        run(s, 3, () => { if (u.moving) { d += Math.hypot(u.x - px, u.y - py); n++; } px = u.x; py = u.y; }); return d / n * 20; };
      const f = sp(false, true), bk = sp(true, true), side = sp(true, false);
      rec('Walking backward at 80% speed', Math.abs(bk / f - 0.8) < 0.02 && side / f >= 0.8, `forward ${f.toFixed(2)} tiles/s, straight backward ${bk.toFixed(2)} (${Math.round(bk / f * 100)}%), backing off with legs free ${side.toFixed(2)} (${Math.round(side / f * 100)}%)`); }
    // LEGS POINT WHERE IT WALKS: walking past an enemy it keeps its guns on (square to it, then away), the legs stay within
    // 30 degrees of the line of travel, forward or backward, while the torso stays on the enemy
    { const { s, u, e } = setup(B({ range: 'hold' }), 6); u.beh = null; s.engage(u, e); const L = { dx: Math.cos(u.face), dy: Math.sin(u.face) };
      s.orderMove(u, u.x - L.dy * 5 - L.dx * 1.5, u.y + L.dx * 5 - L.dy * 1.5); let n = 0, bad = 0, worst = 0, onT = 0, px = u.x, py = u.y;
      run(s, 12, () => { const mx = u.x - px, my = u.y - py; if (Math.hypot(mx, my) > 0.005) { n++; const dir = Math.atan2(my, mx); const o = Math.min(ang(u.face, dir), ang(u.face, dir + Math.PI)); worst = Math.max(worst, o); if (o > 0.52) bad++; if (off(u, e) < 0.2) onT++; } px = u.x; py = u.y; });
      rec('Legs point along the walk (sidestepping past an enemy)', n > 40 && bad === 0 && onT / n > 0.8, `legs up to ${Math.round(worst * 57.3)} degrees off the line of travel (limit 30) over ${n} moving ticks, torso on the enemy ${Math.round(onT / n * 100)}% of them`); }
    // TURNS THE SHORT WAY: torso twisted 100 degrees left, a new enemy appears 170 degrees to the right (190 to the left).
    // The short way for the torso is 90 degrees left; it must not swing 270 degrees right. The torso is free to rotate past the old body arc, without overshooting.
    { const { s, u, e } = setup(B({ range: 'hold' }), 6); e.alive = false; e.x = e.y = -99; u.beh = null; const f0 = u.face;
      u.torso = f0 - 100 / 57.3; const tb = f0 + 170 / 57.3; const t2 = dummy(s, 'turret', u.x + Math.cos(tb) * 6, u.y + Math.sin(tb) * 6); t2.flashUntil=s.time+1; s.updateVision(); s.engage(u, t2);
      let trav = 0, pt = u.torso, done = -1;
      run(s, 8, t => { trav += ang(pt, u.torso); pt = u.torso; if (done < 0 && off(u, t2) < 0.05) done = t; });
      rec('Turns the short way to a target behind', done >= 0 && Math.abs(trav - Math.PI / 2) < 0.06, `torso turned ${Math.round(trav * 57.3)} degrees in all to reach it (short way is 90), on target after ${(done / 20).toFixed(1)}s`); }
    // and in general: from many starting twists to targets all round, torso travel stays close to the short way
    { let worst = 0, wc = '', excess = 0;
      for (let t0 = -100; t0 <= 100; t0 += 50) for (let tg = -170; tg <= 180; tg += 25) {
        const { s, u, e } = setup(B({ range: 'hold' }), 6); e.alive = false; e.x = e.y = -99; u.beh = null; const f0 = u.face;
        u.torso = f0 + t0 / 57.3; const tb = f0 + tg / 57.3; const t2 = dummy(s, 'turret', u.x + Math.cos(tb) * 6, u.y + Math.sin(tb) * 6); t2.flashUntil=s.time+1; s.updateVision(); s.engage(u, t2);
        // turning back on itself: the torso turned one way, then the other (more than 5 degrees each)
        let pos = 0, neg = 0, pt = u.torso; run(s, 6, () => { const d = Math.atan2(Math.sin(u.torso - pt), Math.cos(u.torso - pt)); if (d > 0) pos += d; else neg -= d; pt = u.torso;  });
        excess = Math.max(excess, Math.abs(pos + neg - ang(f0 + t0 / 57.3, tb)));
        const ex = Math.min(pos, neg); if (ex > worst || (pos + neg > 4.2 && !wc)) { worst = Math.max(worst, ex); wc = `twist ${t0}, target ${tg}: ${Math.round(pos * 57.3)} right, ${Math.round(neg * 57.3)} left`; }
      }
      rec('Turns one way only, from any twist', worst < 0.09 && excess < 0.10, `worst back-and-forth ${Math.round(worst * 57.3)} degrees${wc ? ` (${wc})` : ''}, worst travel error ${(excess * 57.3).toFixed(1)} degrees`); }
    // hit from the side by an enemy it isn't facing while its own target is out of reach: turns to the attacker
    { const { s, u, e } = setup(B({ range: 'hold' }), 13); u.beh = null; s.orderAttack(u, e); u.order = 'idle'; const L = { dx: Math.cos(u.face), dy: Math.sin(u.face) };
      const a = s.spawn({ type: 'turret', x: u.x - L.dy * 5, y: u.y + L.dx * 5, group: 'dummy' }); a.active = true; a.weapons.forEach(w => w.dmg = 0.01); a.hp = a.maxHp = 1e6; s.updateVision();
      run(s, 6); rec('Turns to an attacker when its target is out of reach', u.fpId === a.id && off(u, a) < 0.2, `facing point on the ${u.fpId === a.id ? 'attacker' : 'old target'}, torso ${Math.round(off(u, a) * 57.3)} degrees off the attacker`); }
    { const { s, u, e } = setup(B({ range: 'hold' }), 6); u.beh = null; s.orderAttack(u, e); const L = { dx: Math.cos(u.face), dy: Math.sin(u.face) };
      const a = s.spawn({ type: 'turret', x: u.x - L.dy * 5, y: u.y + L.dx * 5, group: 'dummy' }); a.active = true; a.weapons.forEach(w => w.dmg = 0.01); a.hp = a.maxHp = 1e6; s.updateVision();
      const r = run(s, 6); rec('Keeps on its target in reach when hit from the side', u.fpId === e.id && r.fires > 0, `facing point stayed on ${u.fpId === e.id ? 'its target' : 'the attacker'}, fired ${r.fires} times`); }
    // enemy mechs play by the same rule
    { const { s, u, e } = setup(B({ range: 'hold' }), 6, 'Warlord'); e.weapons.forEach(w => w.dmg = 0); u.weapons.forEach(w => w.dmg = 0); e.speed = 0; e.face = e.pface = e.torso = Math.atan2(u.y - e.y, u.x - e.x); let fired = 0;
      for (let t = 0; t < 120; t++) { s.step(); for (const ev of s.events) if (ev.e === 'fire' && ev.u === e) fired++; s.events.length = 0; }
      s.kill(u); run(s, 2);
      rec('Enemy mechs keep the same facing point', fired > 0 && !e.fp, `enemy fired ${fired} times; let go after it saw its target go down: ${!e.fp}`); }
    // PER-WEAPON FIRING ARCS: legs locked, a target 25 degrees off them.
    // All guns fire when the torso reaches the target, even the narrow missile rack.
    { const { s, u, e } = setup(B({ range: 'hold' }), 5); const fx = u.face + 25 / 57.3; e.x = e.px = u.x + Math.cos(fx) * 5; e.y = e.py = u.y + Math.sin(fx) * 5;
      const srm = u.weapons.find(w => w.kind === 'missile'); srm.arc = 10 / 57.3; const spd = u.speed; u.speed = 0; s.updateVision();
      const by = new Map(); const tally = () => { for (const ev of s.events) if (ev.e === 'fire' && ev.u === u) by.set(ev.w.kind, (by.get(ev.w.kind) ?? 0) + 1); };
      for (let t = 0; t < 200; t++) { s.step(); tally(); s.events.length = 0; }
      const locked = { b: by.get('ballistic') ?? 0, en: by.get('energy') ?? 0, m: by.get('missile') ?? 0 }; by.clear(); u.speed = spd;
      for (let t = 0; t < 200; t++) { s.step(); tally(); s.events.length = 0; }
      const legsOff = Math.round(ang(u.face, Math.atan2(e.y - u.y, e.x - u.x)) * 57.3);
      rec('Arc follows the torso even with legs locked', locked.b > 0 && locked.en > 0 && locked.m > 0 && (by.get('missile') ?? 0) > 0, `target 25 degrees off locked legs: AC fired ${locked.b}, laser ${locked.en}, 10-degree missile rack ${locked.m}; legs freed: turned to ${legsOff} degrees off, missile rack then fired ${by.get('missile') ?? 0}`); }
    return out;
  });
  console.log(res.join('\n'));
  await b.close();
})();
