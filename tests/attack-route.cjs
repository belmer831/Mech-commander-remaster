// Attack orders walk no further than they need to: a missile mech fires over a wall from where it stands, or from the nearest
// spot in range, and never marches round the wall to its target. Build, run `npx vite preview --port 4173`, then
// `node tests/attack-route.cjs`. The last part taps First contact on a portrait phone; screenshots go to /tmp/route-*.png.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const rec = (name, ok, detail) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(process.env.URL || 'http://localhost:4173/'); await p.waitForFunction(() => window.__Sim && window.__tut);
    const res = await p.evaluate(() => {
      const Sim = window.__Sim, mk = window.__mk, out = [];
      // an open field with a wall at x = 24 from y = 4 to 20; the target stands 4 tiles behind it at (28.5, 12.5)
      const setup = (kinds, { x = 12.5, spot = true, wall = true, range = 'all' } = {}) => {
        const s = new Sim(mk()), m = s.map; m.height.fill(0); m.blocked.fill(0); m.buildings.length = 0; m.reveal = false; s.crates = []; s.objectives = [];
        for (const u of s.units) { u.alive = false; u.x = u.y = -99; }
        const [u, k] = s.player; u.alive = true; u.x = u.px = x; u.y = u.py = 12.5; u.beh = { range, cover: false, stick: false, fallback: 0, kite: false };
        const gun = u.weapons.find(w => w.kind !== 'missile'), R = { missile: 13, gun: 8 };
        u.weapons = kinds.map(q => ({ ...gun, kind: q === 'missile' ? 'missile' : 'ballistic', range: R[q], dmg: 0.01, off: false, t: 0 })); u.maxRange = Math.max(...u.weapons.map(w => w.range)); u.engage = 0.9 * Math.min(...u.weapons.map(w => w.range));
        if (wall) for (let y = 4; y <= 20; y++) { m.height[y * m.w + 24] = 2; m.blocked[y * m.w + 24] = 1; }
        if (spot) { k.alive = true; k.x = k.px = 28.5; k.y = k.py = 18.5; k.weapons = []; k.beh = { ...u.beh, range: 'hold' }; }
        const e = s.spawn({ type: 'turret', x: 28.5, y: 12.5, group: 'dummy' }); e.weapons = []; e.hp = e.maxHp = 1e6; s.updateVision();
        return { s, u, e };
      };
      const run = (s, u, sec) => { let far = 0, end = 0, first = null; for (let i = 0; i < sec * 20; i++) { s.step(); far += Math.hypot(u.x - u.px, u.y - u.py); if (u.path.length) end = Math.max(end, u.path[u.path.length - 1].x); for (const q of s.events) if (q.e === 'fire' && q.u === u) first ??= s.time; s.events.length = 0; } return { far, end, first }; };
      const row = (name, r, ok) => out.push([name, ok, `walked ${r.far.toFixed(1)} tiles, route went as far as x = ${r.end.toFixed(1)} (wall at 24), first shot ${r.first == null ? 'never' : r.first.toFixed(1) + 's'}`]);
      for (const range of ['all', 'hold', 'long']) {
        { const { s, u, e } = setup(['missile'], { x: 17.5, range }); s.orderAttack(u, e); const r = run(s, u, 10); row(`Missiles in range over a wall (${range}): fires from where it stands`, r, r.far < 0.1 && !r.end && r.first != null); }
        { const { s, u, e } = setup(['missile'], { x: 15.9, range }); s.orderAttack(u, e); const r = run(s, u, 10); row(`Missiles only just in range (${range}): fires from where it stands`, r, r.far < 0.1 && r.first != null); }
        { const { s, u, e } = setup(['missile'], { x: 10.5, range }); s.orderAttack(u, e); const r = run(s, u, 15); row(`Missiles out of range (${range}): walks to the near side and fires`, r, r.end < 23 && r.far < 8 && r.first != null); }
      }
      { const { s, u, e } = setup(['missile'], { x: 17.5, spot: false }); s.orderAttack(u, e); const r = run(s, u, 15); row('Missiles, nobody spotting: walks up to where it can see over the wall', r, r.end < 24 && r.first != null); }
      { const { s, u, e } = setup(['missile'], { x: 12.5 }); s.plan(u, { k: 'attack', t: e }); const r = run(s, u, 15); row('Attack queued in Plan: same', r, r.end < 23 && r.first != null); }
      { const { s, u, e } = setup(['gun'], { x: 14.5 }); s.orderAttack(u, e); const r = run(s, u, 25); row('Guns: walks until it has a clear shot', r, r.first != null); }
      { const { s, u, e } = setup(['gun'], { x: 14.5, wall: false }); s.orderAttack(u, e); const r = run(s, u, 15); row('Guns in the open: closes to its range and stops', r, r.first != null && Math.abs(r.far - 6.8) < 1.2); }
      { const { s, u, e } = setup(['gun'], { x: 21.5, wall: false }); e.speed = u.speed * 0.7; let on = 0; s.orderAttack(u, e); const k = s.player[1]; k.x = k.px = 36; k.y = k.py = 10;
        for (let i = 0; i < 160; i++) { e.px = e.x; e.x += u.speed * 0.7 / 20; e.moving = true; s.step(); if (Math.hypot(e.x - u.x, e.y - u.y) <= 8) on++; } out.push(['Guns chasing a target that walks away: keeps up with it', on > 96, `in range ${Math.round(on / 1.6)}% of the time`]); }
      { const { s, u } = setup(['missile'], { x: 12.5 }); s.orderFire(u, 28.5, 12.5); const r = run(s, u, 15); row('Missiles ordered to fire on the ground behind a wall: fires over it', r, r.end < 23 && r.first != null); }
      return out;
    });
    for (const r of res) rec(...r);

    // First contact with real taps: Kestrel up at the wall, tap the Bastion, tap the tank
    // (off: css px from the tank's middle. While the coach points at the tank, a near miss or a tap on its arrow still counts)
    const taps = [['plan', 'on its marker', 23, 29, [0, 0]], ['plan', 'on its marker, tap on the arrow', 23, 29, [0, -56]], ['plan', 'on its marker, near miss', 23, 29, [36, 12]],
      ['execute', 'on its marker', 23, 29, [0, 0]], ['plan', 'at the start', 24, 35, [0, 0]], ['execute', 'at the start', 24, 35, [0, 0]]];
    await Promise.all([taps.slice(0, 3), taps.slice(3)].map(async (list, n) => {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      for (const [i, [mode, where, x, y, off]] of list.entries()) {
        const p = await ctx.newPage(), t0 = Date.now(); p.on('pageerror', e => errs.push(e.message));
        await p.goto(process.env.URL || 'http://localhost:4173/'); await p.tap('[data-a="training"]'); await p.tap('#sbx [data-a="tut0"]'); await p.tap('#sbx [data-a="go"]'); await p.waitForSelector('#combat .coach:not([hidden])');
        await p.evaluate(([x, y]) => { const W = window.game.scene.getScene('world'), s = W.sim, k = s.player[0], st = W.tst; k.x = k.px = 19.5; k.y = k.py = 24.5; s.updateVision(); s.enemies[0].alive = false; s.enemies[0].hp = 0; st.checked = true; W.tut.coach(s, { paused: true, selected: [k] }, 4, st).next.go(); s.units.at(-1).rise = 0.01; s.step(); s.events.length = 0; const b = s.player[1]; b.x = b.px = x; b.y = b.py = y; s.updateVision(); if (y > 30) W.tut = { ...W.tut, coach: undefined }; }, [x, y]);
        if (mode === 'execute') await p.tap('[data-cmd=mode]');
        await p.tap('[data-cmd=card1]');
        // wait for the coach to point at the tank and the camera to settle on it
        await p.waitForFunction(free => { const W = window.game.scene.getScene('world'), c = W.cameras.main, k = `${c.scrollX.toFixed(1)},${c.scrollY.toFixed(1)}`; if (window.__cam !== k || !(free || W.coach?.at === W.sim.enemies[1])) { window.__cam = k; window.__n = 0; } return ++window.__n > 3; }, y > 30 || mode === 'execute', { polling: 60 });
        const at = await p.evaluate(async free => {
          const W = window.game.scene.getScene('world'), e = W.sim.enemies[1], cam = W.cameras.main, X = (e.x - e.y) * 32 + 56 * 32 + 64, Y = (e.x + e.y) * 16 + 160 - 26;
          if (free) { cam.centerOn(X, Y + 100); await new Promise(r => setTimeout(r, 100)); }
          const box = document.querySelector('canvas').getBoundingClientRect(), k = box.width / cam.width, o = W.toWorldPx(0, 0);
          return { x: (X - o.x) * cam.zoom * k + box.left, y: (Y - o.y) * cam.zoom * k + box.top };
        }, y > 30);
        await p.touchscreen.tap(at.x + off[0], at.y + off[1]); await p.waitForTimeout(400);
        const hit = await p.evaluate(() => { const W = window.game.scene.getScene('world'), b = W.sim.player[1], e = W.sim.enemies[1]; return b.target === e || !!b.queue?.some(q => q.t === e); });
        await p.screenshot({ path: `/tmp/route-${mode}-${n}${i}.png` });
        // run the battle on from there, faster than real time
        const q = await p.evaluate(([x, y]) => { const W = window.game.scene.getScene('world'), s = W.sim, b = s.player[1]; W.paused = true; let top = 99, far = 0; for (let i = 0; i < 300 && !s.dealt; i++) { s.step(); for (const w of b.path) top = Math.min(top, w.y); far = Math.max(far, Math.hypot(b.x - x, b.y - y)); } return { top, far, dealt: s.dealt }; }, [x, y]);
        rec(`First contact, ${mode}, Bastion ${where}: tapping the tank`, hit && q.dealt > 0 && (y === 29 ? q.far < 0.1 : q.top > 27), `${hit ? 'attack order' : 'NOT an attack order'}, moved ${q.far.toFixed(1)} tiles, route reached y = ${q.top === 99 ? 'none' : q.top.toFixed(1)} (wall at 23, marker at 29), dealt ${Math.round(q.dealt)}`);
        if (process.env.TIMES) console.log('  ', Date.now() - t0, 'ms'); await p.close();
      }
    }));
    rec('No page errors', !errs.length, errs.join('; ') || 'none');
  } finally { await b.close(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
