// Headless checks for cover: light/heavy by chassis size and obstacle height, direction, firing over walls you hug,
// where shots land, missiles vs walls, and the on-screen compass and shield.
// Build, run `npx vite preview --port 4173`, then `node tests/cover.cjs` (screenshots go to /tmp/cover-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(1500);
  const out = [];
  const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);

  // a clear 9x5 patch of ground to stage things on: the unit stands at (cx, cy), an obstacle goes at (cx + 1, cy)
  await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), S = W.sim, m = S.map;
    for (let y = 4; y < m.h - 6; y++) for (let x = 4; x < m.w - 12; x++) {
      let ok = true;
      for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 8 && ok; dx++) if (m.height[(y + dy) * m.w + x + dx] || m.blocked[(y + dy) * m.w + x + dx]) ok = false;
      if (ok) { window.__spot = { x, y }; return; }
    }
  });
  const cover = await p.evaluate(() => {
    const S = window.game.scene.getScene('world').sim, m = S.map, { x, y } = window.__spot, i = y * m.w + x + 1;
    const res = {};
    for (const h of [1, 2, 3]) {
      m.height[i] = h;
      for (const cls of ['Light', 'Medium', 'Heavy']) {
        const t = { x: x + 0.5, y: y + 0.5, kind: 'mech', cls };
        const front = S.coverInfo(t, x + 6.5, y + 0.5), back = S.coverInfo(t, x - 5.5, y + 0.5);
        res[`${h}${cls[0]}`] = { lvl: front ? front.lvl : 0, parts: front ? front.parts.join('') : '', back: back ? back.lvl : 0 };
      }
      res[`${h}tank`] = S.coverInfo({ x: x + 0.5, y: y + 0.5, kind: 'tank', cls: '' }, x + 6.5, y + 0.5).lvl;
    }
    m.height[i] = 0;
    return res;
  });
  const L = k => cover[k].lvl;
  rec('Barricade: Light heavy, Medium light, Heavy none', L('1L') === 2 && L('1M') === 1 && L('1H') === 0, `${L('1L')} ${L('1M')} ${L('1H')}`);
  rec('Wall: Light hidden, Medium heavy, Heavy light', L('2L') === 3 && L('2M') === 2 && L('2H') === 1, `${L('2L')} ${L('2M')} ${L('2H')}`);
  rec('Building hides every size', L('3L') === 3 && L('3M') === 3 && L('3H') === 3, `${L('3L')} ${L('3M')} ${L('3H')}`);
  rec('Barricade covers a Medium\'s legs, a wall its legs and torso', cover['1M'].parts === 'llrl' && cover['2M'].parts === 'llrlt', `${cover['1M'].parts} / ${cover['2M'].parts}`);
  rec('Tanks count as short: barricade = heavy', cover['1tank'] === 2, `${cover['1tank']}`);
  rec('No cover from the far side', Object.values(cover).every(v => typeof v === 'number' || v.back === 0), 'shots from behind ignore the obstacle');

  // firing over a wall you hug
  const lof = await p.evaluate(() => {
    const S = window.game.scene.getScene('world').sim, m = S.map, { x, y } = window.__spot, i = y * m.w + x + 1;
    m.height[i] = 2;
    const mk = (cls, xx) => ({ x: xx + 0.5, y: y + 0.5, kind: 'mech', cls });
    const shooter = mk('Medium', x + 6);
    const r = {
      medHug: S.lof(shooter, shooter.x, shooter.y, mk('Medium', x)),
      heavyHug: S.lof(shooter, shooter.x, shooter.y, mk('Heavy', x)),
      lightHug: S.lof(shooter, shooter.x, shooter.y, mk('Light', x)),
      medBack: S.lof(shooter, shooter.x, shooter.y, mk('Medium', x - 1)),
      // a Medium standing at the wall fires out over it; a Light there can't
      outMed: S.lof(mk('Medium', x), x + 0.5, y + 0.5, shooter),
      outLight: S.lof(mk('Light', x), x + 0.5, y + 0.5, shooter),
      sight: S.los(shooter.x, shooter.y, x + 0.5, y + 0.5, 3),
    };
    m.height[i] = 0;
    return r;
  });
  rec('Medium and Heavy hugging a wall can be shot over it', lof.medHug && lof.heavyHug, JSON.stringify(lof));
  rec('Light hugging a wall is hidden from direct fire', !lof.lightHug, `${lof.lightHug}`);
  rec('A wall one tile away still blocks direct fire', !lof.medBack, `${lof.medBack}`);
  rec('Medium at a wall fires out over it, Light does not', lof.outMed && !lof.outLight, `${lof.outMed} / ${lof.outLight}`);

  // where shots land: 4,000 laser shots and 4,000 shells at a Medium behind a barricade, then behind a wall
  const hits = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), S = W.sim, m = S.map, { x, y } = window.__spot, i = y * m.w + x + 1;
    const tgt = S.player.find(u => u.cls === 'Medium'), saved = { x: tgt.x, y: tgt.y, parts: JSON.parse(JSON.stringify(tgt.parts)) };
    const foe = S.enemies.find(u => u.kind === 'mech') || S.enemies[0], fs = { x: foe.x, y: foe.y, active: foe.active };
    tgt.x = tgt.px = x + 0.5; tgt.y = tgt.py = y + 0.5; foe.x = foe.px = x + 5.5; foe.y = foe.py = y + 0.5;
    tgt.torso = 0; // facing the shooter, so no rear hits
    const run = (h, kind) => {
      m.height[i] = h;
      for (const l in tgt.parts) tgt.parts[l].hp = tgt.parts[l].max = 1e9;
      const n = { la: 0, ra: 0, t: 0, ll: 0, rl: 0 }, N = 4000;
      const w = { name: 'x', kind, range: 20, arc: Math.PI, cd: 1, t: 0, dmg: 1, shots: 1, heat: 0, loc: 't', off: false };
      for (let k = 0; k < N; k++) {
        const before = Object.fromEntries(Object.entries(tgt.parts).map(([l, q]) => [l, q.hp]));
        const real = Math.random; let r = 0; Math.random = () => (r++ === 0 && kind === 'ballistic' ? 0.5 : real()); // no spread on the first draw
        S.fire(foe, w, tgt.x, tgt.y, tgt); Math.random = real;
        while (S.projs.some(q => !q.done)) for (const q of S.projs) if (!q.done) S.moveProj(q);
        S.projs.length = 0; S.events.length = 0;
        for (const l in tgt.parts) if (tgt.parts[l].hp < before[l]) n[l]++;
      }
      return Object.fromEntries(Object.entries(n).map(([l, c]) => [l, c / N]));
    };
    const r = { barLas: run(1, 'energy'), wallLas: run(2, 'ballistic'), openLas: run(0, 'energy') };
    m.height[i] = 0;
    Object.assign(tgt, { x: saved.x, px: saved.x, y: saved.y, py: saved.y, parts: saved.parts }); tgt.hp = Object.values(saved.parts).reduce((a, q) => a + q.hp, 0);
    Object.assign(foe, { x: fs.x, px: fs.x, y: fs.y, py: fs.y, active: fs.active });
    return r;
  });
  const sum = o => Object.values(o).reduce((a, v) => a + v, 0), pc = v => `${(v * 100).toFixed(1)}%`;
  rec('Laser at a Medium behind a barricade never hits its legs', hits.barLas.ll === 0 && hits.barLas.rl === 0, Object.entries(hits.barLas).map(([l, v]) => `${l} ${pc(v)}`).join(', '));
  rec('...and lands ~58% of the time (90% x 65%)', Math.abs(sum(hits.barLas) - 0.585) < 0.03, pc(sum(hits.barLas)));
  rec('Shells at a Medium hugging a wall only hit its arms', hits.wallLas.ll + hits.wallLas.rl + hits.wallLas.t === 0 && Math.abs(hits.wallLas.la - 0.2) < 0.03 && Math.abs(hits.wallLas.ra - 0.2) < 0.03, Object.entries(hits.wallLas).map(([l, v]) => `${l} ${pc(v)}`).join(', '));
  rec('Laser in the open lands ~90%', Math.abs(sum(hits.openLas) - 0.9) < 0.03, pc(sum(hits.openLas)));

  // missiles: 25% less against a unit hugging a wall on that side, full damage over a barricade
  const mis = await p.evaluate(() => {
    const S = window.game.scene.getScene('world').sim, m = S.map, { x, y } = window.__spot, i = y * m.w + x + 1;
    const tgt = S.player[0], sx = tgt.x, sy = tgt.y, hp0 = JSON.parse(JSON.stringify(tgt.parts));
    tgt.x = x + 0.5; tgt.y = y + 0.5; tgt.torso = 0;
    const one = h => {
      m.height[i] = h; for (const l in tgt.parts) tgt.parts[l].hp = tgt.parts[l].max = 1e9;
      const pr = { id: 1, kind: 'missile', team: 'enemy', x: 0, y: 0, px: 0, py: 0, z: 0, pz: 0, sx: x + 6.5, sy: y + 0.5, tx: tgt.x, ty: tgt.y, t: 1, dur: 1, delay: 0, dmg: 10, splash: 0.7, arc: 1, done: false };
      S.moveProj(pr); S.events.length = 0;
      return Object.values(tgt.parts).reduce((a, q) => a + (1e9 - q.hp), 0);
    };
    const r = { open: one(0), bar: one(1), wall: one(2) };
    m.height[i] = 0; tgt.parts = hp0; tgt.x = sx; tgt.y = sy; tgt.hp = Object.values(hp0).reduce((a, q) => a + q.hp, 0);
    return r;
  });
  rec('Missile: full damage in the open and over a barricade, 25% less against a wall', mis.open === 10 && mis.bar === 10 && Math.abs(mis.wall - 7.5) < 1e-6, JSON.stringify(mis));

  // A wall beside a Medium has one green line. The same wall only protects the legs of a Heavy.
  const ui = await p.evaluate(async () => {
    const W = window.game.scene.getScene('world'), S = W.sim, m = S.map, { x, y } = window.__spot;
    for (const [dx, dy] of [[1, 0], [1, 1], [1, -1]]) m.height[(y + dy) * m.w + x + dx] = 2;
    m.height[(y + 1) * m.w + x] = 1;
    const med = S.player.find(u => u.cls === 'Medium'); W.selected = [med];
    W.setPaused(true); W.planned.clear(); W.hover = null; W.ui.mode = 'move';
    W.hoverTile = { x: x + 0.5, y: y + 0.5 };
    window.__rails = () => {
      const colors = [], layer = W.coverLayer;
      const capture = { lineStyle(w,c) { colors.push(c); }, beginPath(){}, moveTo(){}, lineTo(){}, strokePath(){}, lineBetween(){}, closePath(){}, fillStyle(){}, fillCircle(){} };
      W.coverLayer = () => capture;
      try { W.drawCoverPreviews(W.ground,1); } finally { W.coverLayer = layer; }
      return { green: colors.includes(0x94e6bf), amber: colors.includes(0xffcf7e), open: colors.includes(0xffad92) };
    };
    W.cameras.main.centerOn(...(() => { const v = W.views.find(o => o.u === med); const dx = (x - med.x), dy = (y - med.y); return [v.low.x + (dx - dy) * 32, v.low.y + (dx + dy) * 16]; })());
    await new Promise(r => setTimeout(r, 300));
    return { ...window.__rails(), sides: S.sides(x,y,2) };
  });
  rec('Move preview shows protected and exposed directions', ui.green && ui.open, JSON.stringify(ui));
  await p.screenshot({ path: '/tmp/cover-preview.png' });
  const ui2 = await p.evaluate(async () => {
    const W = window.game.scene.getScene('world'), S = W.sim, { x, y } = window.__spot;
    W.selected = [S.player.find(u => u.cls === 'Heavy') || S.player[0]];
    await new Promise(r => setTimeout(r, 200));
    return { ...window.__rails(), cls: W.selected[0].cls };
  });
  rec('Same tile has a light rail for a Heavy', ui2.amber || ui2.cls !== 'Heavy', JSON.stringify(ui2));
  await p.screenshot({ path: '/tmp/cover-preview-heavy.png' });

  // the combat shield: a Medium behind the wall from an awake enemy reads heavy; with the enemy round the side, flanked
  const sh = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), S = W.sim, { x, y } = window.__spot;
    const med = S.player.find(u => u.cls === 'Medium'), foe = S.enemies.find(u => u.kind === 'mech') || S.enemies[0];
    const keep = { mx: med.x, my: med.y, fx: foe.x, fy: foe.y, fa: foe.active };
    med.x = x + 0.5; med.y = y + 0.5; foe.x = x + 6.5; foe.y = y + 0.5; foe.active = true; med.hitBy = undefined; med.target = null;
    const a = S.coverState(med);
    foe.x = x + 0.5; foe.y = y - 5.5;
    const f = S.coverState(med);
    Object.assign(med, { x: keep.mx, y: keep.my }); Object.assign(foe, { x: keep.fx, y: keep.fy, active: keep.fa });
    return { a, f };
  });
  rec('Shield: heavy against an enemy across the wall', sh.a && sh.a.lvl === 2 && !sh.a.flank, JSON.stringify(sh.a));
  rec('Shield: flanked when that enemy comes round the side', sh.f && sh.f.lvl === 0 && sh.f.flank, JSON.stringify(sh.f));
  rec('No page errors', errs.length === 0, errs.join(' | ') || 'none');
  console.log(out.join('\n'));
  await b.close();
  process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
