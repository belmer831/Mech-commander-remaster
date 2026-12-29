// Minimum range of the Bastion's missiles (LRM 4 tiles, SRM6 2.5): they never fire at anything closer, a mech with nothing else steps
// back to use them, and the range display is a band with the dead zone cut out. Build, run `npx vite preview --port 4173`,
// then `node tests/missile-min-range.cjs`. Screenshots go to /tmp/min-*.png.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const rec = (name, ok, detail) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(process.env.URL || 'http://localhost:4173/'); await p.waitForFunction(() => window.__Sim);
    const res = await p.evaluate(() => {
      const Sim = window.__Sim, out = [];
      // an open field, one Bastion with this loadout (right arm, left arm, torso) and dummies this far to its east
      const setup = (loadout, dists, range = 'all') => {
        const armor = { la: 90, ra: 90, t: 170, ll: 100, rl: 100 }, beh = { range, cover: false, stick: false, fallback: 0, kite: false };
        const s = new Sim(window.__mk(), [{ chassis: 'Bastion', loadout, armor, beh }]), m = s.map, u = s.player[0];
        m.height.fill(0); m.blocked.fill(0); m.buildings.length = 0; s.crates = []; s.objectives = [];
        for (const e of s.enemies) { e.alive = false; e.x = e.y = -99; }
        u.x = u.px = 20.5; u.y = u.py = 20.5; for (const w of u.weapons) { w.t = 0; w.dmg = 0.01; w.heat = 0; }
        const es = dists.map(d => { const e = s.spawn({ type: 'turret', x: 20.5 + d, y: 20.5, group: 'dummy' }); e.weapons = []; e.hp = e.maxHp = 1e6; return e; });
        s.updateVision(); return { s, u, es };
      };
      const run = (s, u, sec) => {
        const r = { n: {}, near: 99, far: 0 };
        for (let i = 0; i < sec * 20; i++) {
          s.step(); r.far += Math.hypot(u.x - u.px, u.y - u.py);
          for (const q of s.events) if (q.e === 'fire' && q.u === u) { r.n[q.w.short] = (r.n[q.w.short] ?? 0) + 1; const t = u.fire ?? u.aim; if (q.w.kind === 'missile') r.near = Math.min(r.near, Math.hypot(t.x - u.x, t.y - u.y)); }
          s.events.length = 0;
        }
        return r;
      };
      const row = (name, r, ok) => out.push([name, ok, `shots ${JSON.stringify(r.n)}, closest missile shot ${r.near === 99 ? '-' : r.near.toFixed(1)}, walked ${r.far.toFixed(1)}`]);
      const L = [null, null, 'lrm'], S = ['ac', 'ac', 'srm6'];
      { const { s, u } = setup(L, [3], 'hold'); const r = run(s, u, 14); row('LRM on Hold, enemy at 3: silent, stays put', r, !r.n.LRM && r.far < 0.1); }
      { const { s, u } = setup(L, [4.2], 'hold'); const r = run(s, u, 14); row('LRM on Hold, enemy at 4.2: fires', r, r.n.LRM >= 2 && r.far < 0.1); }
      { const { s, u } = setup(L, [2, 7], 'hold'); const r = run(s, u, 14); row('LRM on Hold, enemies at 2 and 7: shells the far one', r, r.n.LRM >= 2 && r.near > 6.5 && r.far < 0.1); }
      for (const range of ['all', 'long', 'hold']) { const { s, u, es } = setup(L, [2], range); s.orderAttack(u, es[0]); const r = run(s, u, 20); row(`LRM ordered to attack at 2 (${range}): steps back just far enough and fires`, r, r.n.LRM >= 2 && r.near >= 4 && r.far > 2 && r.far < 5); }
      { const { s, u } = setup(L, [2]); const r = run(s, u, 20); row('LRM left to itself, enemy at 2: steps back and fires', r, r.n.LRM >= 2 && r.near >= 4 && r.far < 5); }
      { const { s, u, es } = setup(S, [2]); s.orderAttack(u, es[0]); const r = run(s, u, 10); row('Stock Bastion, enemy at 2: autocannons only, stays put', r, r.n.AC > 10 && !r.n.SRM6 && r.far < 0.1); }
      { const { s, u, es } = setup(S, [3]); s.orderAttack(u, es[0]); const r = run(s, u, 10); row('Stock Bastion, enemy at 3: everything fires', r, r.n.AC > 10 && r.n.SRM6 >= 2 && r.far < 0.1); }
      { const { s, u } = setup(L, []); s.orderFire(u, 22.5, 20.5); const r = run(s, u, 20); row('LRM shelling the ground 2 away: steps back first', r, r.n.LRM >= 2 && r.near >= 4 && r.far < 5); }
      { const { s, u } = setup(S, []); s.orderFire(u, 22.5, 20.5); const r = run(s, u, 10); row('Stock Bastion shelling the ground 2 away: guns do it, stays put', r, r.n.AC > 10 && !r.n.SRM6 && r.far < 0.1); }
      { const { s, u, es } = setup(L, [2]); const w = u.weapons[0], at = d => { es[0].x = u.x + d; return s.weaponStatus(u, w, es[0]); }; const st = [at(3.9), at(4.1), at(w.range + .1)].join(); out.push(['Weapon readout: too close, in range, too far', st === 'near,ok,far', st]); }
      { const { s } = setup(S, []), d = JSON.parse(s.save()); for (const u of d.units) for (const w of u.weapons) delete w.min; const ok = s.load(JSON.stringify(d)), m = s.player[0].weapons.map(w => w.min).join(); out.push(['Mission saved before this existed: minimums filled in', ok === false ? false : m === '0,0,2.5', `loaded ${ok}, minimums ${m}`]); }
      // walled in on every side: with nowhere to step back to it stays, rather than walking onto the target
      { const { s, u, es } = setup(L, [2]); const m = s.map; for (let y = 18; y <= 22; y++) for (let x = 18; x <= 24; x++) if (y === 18 || y === 22 || x === 18 || x === 24) m.blocked[y * m.w + x] = 1; s.orderAttack(u, es[0]); const r = run(s, u, 8); row('Boxed in at 2: stays put', r, r.far < 0.1 && !r.n.LRM); }
      return out;
    });
    for (const r of res) rec(...r);

    // the range display, on a phone
    await require('./training-progress.cjs')(p);
    // The campaign now unlocks Bastion with only an LRM. This fixture
    // exercises the full three-weapon card before switching to the LRM.
    await p.evaluate(()=>{window.__camp().roster.find(m=>m.chassis==='Bastion').loadout=['ac','ac','srm6'];});
    await p.tap('[data-a=missions]'); await p.tap('[data-a=deploy]'); await p.waitForSelector('#combat.plan');
    for (const [name, load] of [['stock', null], ['lrm', 'lrm']]) {
      await p.evaluate(load => {
        const W = game.scene.getScene('world'), s = W.sim, u = s.player[2]; W.speed = 0; s.vis.fill(1); s.explored.fill(1);
        if (load) { const w = u.weapons[2]; Object.assign(w, { name: 'Long-range missiles', short: 'LRM', range: 15, min: 4, arc: 15 * Math.PI / 180 }); u.weapons[0].off = u.weapons[1].off = true; u.face = u.pface = u.torso = u.ptorso = 0.35; }
        const e = s.enemies[0]; e.x = e.px = u.x + 1.6; e.y = e.py = u.y - 1.1; s.playerSees.add(e); u.target = e; u.order = 'attack';
      }, load);
      await p.tap('[data-cmd=card2]');
      await p.evaluate(() => { const W = game.scene.getScene('world'), u = W.sim.player[2]; W.cameras.main.centerOn((u.x - u.y) * 32 + 56 * 32 + 64, (u.x + u.y) * 16 + 160); });
      await p.waitForTimeout(500); await p.screenshot({ path: `/tmp/min-${name}.png` });
    }
    await p.tap('[data-cmd=mode]'); await p.waitForSelector('[data-cmd=gun-2-2]');
    const label = await p.locator('[data-cmd=gun-2-2]').getAttribute('aria-label'); rec('Card says why it is not firing', label.endsWith('Too close'), label);
    await p.screenshot({ path: '/tmp/min-execute.png' });
    rec('No page errors', !errs.length, errs.join('; ') || 'none');
  } finally { await b.close(); }
  process.exit(bad ? 1 : 0);
})();
