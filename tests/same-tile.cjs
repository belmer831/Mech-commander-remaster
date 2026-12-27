// Headless checks that mechs sent to the same tile each get their own spot instead of shoving each other off it.
// Build, run `npx vite preview --port 4173`, then `node tests/same-tile.cjs` (screenshot goes to /tmp/same-tile.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const errs = []; p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
  const url = process.env.URL || 'http://localhost:4173/';
  await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="sandbox"]'); await p.waitForTimeout(1500);
  const out = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'); W.setPaused(true);
    const out = [], rec = (n, ok, d) => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}: ${d}`), D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const mk = () => { const s = new window.__Sim(window.__mkSandbox()); for (const e of s.enemies) { e.alive = false; e.x = e.y = -99; } s.updateMission = () => {}; return s; };
    // run for secs, then watch 5 more seconds: how far everyone still shuffles about
    const run = (s, secs) => { for (let i = 0; i < secs * 20; i++) { s.step(); s.events.length = 0; } };
    const shuffle = s => { let d = 0; for (let i = 0; i < 100; i++) { s.step(); s.events.length = 0; for (const u of s.player) d += Math.hypot(u.x - u.px, u.y - u.py); } return d; };
    const gap = s => { let g = 1e9; const us = s.player; for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) g = Math.min(g, D(us[i], us[j])); return g; };
    const at = us => us.map(u => `${u.name} (${u.x.toFixed(1)}, ${u.y.toFixed(1)})`).join(', ');
    const open = (s, x, y) => s.freeSpot(x, y), start = mk().player[0], T = (() => { const s = mk(), f = open(s, start.x + 7, start.y + 1); return { x: f.x + 0.5, y: f.y + 0.5 }; })();
    {
      const s = mk(), [a, k] = s.player; s.orderMove(a, T.x, T.y); s.orderMove(k, T.x, T.y);
      const first = D(a.dest, T), second = D(k.dest, T); run(s, 25); const sh = shuffle(s);
      rec('Two mechs, one tile: both settle', sh < 0.01 && gap(s) > 0.85 && D(a, T) < 0.2 && D(k, T) < 1.6, `first sent ${D(a, T).toFixed(2)} from it, second ${D(k, T).toFixed(2)}; shuffle in 5s ${sh.toFixed(2)}`);
      rec('The adjusted spot is known as soon as the order is given', first < 0.01 && second > 0.85 && D(k, k.dest ?? k) < 0.1, `ends at ${first.toFixed(2)} and ${second.toFixed(2)} from the tile`);
    }
    {
      const s = mk(); for (const u of s.player) s.orderMove(u, T.x, T.y); run(s, 30); const sh = shuffle(s);
      rec('Three mechs, one tile', sh < 0.01 && gap(s) > 0.85 && s.player.every(u => D(u, T) < 1.7), `${at(s.player)}; shuffle ${sh.toFixed(2)}`);
    }
    {
      const s = mk(), [a, k] = s.player; s.orderMove(a, T.x, T.y); run(s, 15); const x = a.x, y = a.y; s.orderMove(k, T.x, T.y); run(s, 15); const sh = shuffle(s);
      rec('A mech already standing there keeps it', D(a, { x, y }) < 0.1 && sh < 0.01 && gap(s) > 0.85, at([a, k]));
    }
    {
      const s = mk(), [a, k] = s.player; s.orderMove(a, T.x, T.y); s.orderMove(k, T.x, T.y); const moved = D(k.dest, T); s.orderMove(a, T.x + 3, T.y + 3);
      const back = D(k.dest, T); run(s, 20);
      rec('The tile comes free: the second mech gets it after all', moved > 0.85 && back < 0.01 && D(k, T) < 0.2, `end ${moved.toFixed(2)} off, then ${back.toFixed(2)}; stands ${D(k, T).toFixed(2)} away`);
    }
    {
      const s = mk(), [a, k] = s.player, V = open(s, T.x - 3, T.y + 3); s.orderMove(a, T.x, T.y); s.orderMove(k, V.x + 0.5, V.y + 0.5); s.appendMove(k, T.x, T.y);
      rec('Waypoints survive the adjustment', k.wps.length === 1 && k.path.some(q => D(q, k.wps[0]) < 0.01) && D(k.dest, T) > 0.85, `${k.wps.length} waypoint, end ${D(k.dest, T).toFixed(2)} off`);
      run(s, 25); rec('... and it gets there', gap(s) > 0.85 && shuffle(s) < 0.01, at([a, k]));
    }
    {
      const s = mk(), [a, k] = s.player; s.orderMove(a, T.x, T.y); s.orderMove(k, start.x + 2, start.y + 1);
      // Mirror World.castAt. Resolve the jump from the end of the walk and queue the displayed pad.
      const pad = s.abilityTarget({ ...k, ...k.dest }, T.x, T.y);
      s.plan(k, { k: 'ability', x: pad.x, y: pad.y });
      const st = k.queue[0], off = D(st, T); run(s, 25);
      rec('A jump planned onto a taken tile lands beside it', pad.ok && off > 0.85 && D(k,pad)<.2 && gap(s) > 0.85 && shuffle(s) < 0.01 && !k.queue.length, `planned ${off.toFixed(2)} off; ${at([a, k])}`);
      const s2 = mk(), [c, d] = s2.player; const t = s2.abilityTarget(d, c.x, c.y); rec('Jump aim avoids a standing mech', t.ok && D(t, c) > 0.85, `lands ${D(t, c).toFixed(2)} from it`);
    }
    {
      // queued walk behind a jump: the plan's last stop is what counts
      const s = mk(), [a, k] = s.player; s.orderMove(k, start.x + 2, start.y + 1); s.plan(k, { k: 'ability', x: start.x + 4, y: start.y + 1 }); s.plan(k, { k: 'move', x: T.x, y: T.y }); s.orderMove(a, T.x, T.y);
      const first = D(k.queue[1], T), off = D(a.dest, T); run(s, 30);
      rec('Queued walks count, and first planned stays first', first < 0.01 && off > 0.85 && D(k, T) < 0.2 && gap(s) > 0.85, `queued end ${first.toFixed(2)} off, later order ${off.toFixed(2)} off; ${at([a, k])}`);
    }
    {
      const s = mk(), [a, k] = s.player; s.orderMove(a, T.x, T.y); s.orderMove(k, T.x + 4, T.y); run(s, 20); const pa = { x: a.x, y: a.y }, pk = { x: k.x, y: k.y };
      s.orderMove(a, pk.x, pk.y); s.orderMove(k, pa.x, pa.y); run(s, 20);
      rec('Two mechs can swap places', D(a, pk) < 0.3 && D(k, pa) < 0.3 && shuffle(s) < 0.01, at([a, k]));
    }
    {
      const s = mk(), [a, k] = s.player; s.orderMove(a, T.x, T.y); run(s, 15);
      s.orderMove(k, T.x, T.y - 3); s.appendMove(k, T.x + 3, T.y); s.loopFrom(k, 0); k.loop.splice(1, 0, { x: T.x, y: T.y }); let laps = 0, was = 0;
      for (let i = 0; i < 20 * 60; i++) { s.step(); s.events.length = 0; const n = D(k, { x: T.x, y: T.y - 3 }) < 0.5 ? 1 : 0; if (n && !was) laps++; was = n; }
      rec('A patrol gets past a mech parked on its route', laps >= 3, `${laps} laps in 60s`);
    }
    {
      // anywhere on the map, any order, nobody left shuffling
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let bad = [], n = 40;
      for (let i = 0; i < n; i++) {
        const s = mk(), f = open(s, start.x + rnd() * 14, start.y - 7 + rnd() * 14), q = { x: f.x + 0.1 + 0.8 * rnd(), y: f.y + 0.1 + 0.8 * rnd() };
        const us = [...s.player].sort(() => rnd() - 0.5); for (const u of us) { s.orderMove(u, q.x + (rnd() - 0.5) * 0.6, q.y + (rnd() - 0.5) * 0.6); if (rnd() < 0.4) run(s, rnd() * 6); }
        run(s, 40); const sh = shuffle(s); if (sh > 0.01 || gap(s) < 0.75 || s.player.some(u => u.path.length)) bad.push(`#${i} ${at(s.player)} shuffle ${sh.toFixed(2)} gap ${gap(s).toFixed(2)}`);
      }
      rec(`${n} random pile-ups all settle`, !bad.length, bad.slice(0, 4).join(' | ') || 'none left moving');
    }
    return out;
  });
  // the real thing in Plan: order two mechs to one tile by tapping it
  const spot = await p.evaluate(() => { const W = window.game.scene.getScene('world'), s = W.sim, u = s.player[0]; W.setPaused(true); W.selected = [u]; W.centerOnSel(); const f = s.freeSpot(u.x + 2.5, u.y - 2); return { x: f.x + 0.5, y: f.y + 0.5 }; });
  await p.waitForTimeout(500);
  const scr = await p.evaluate(({ x, y }) => { const W = window.game.scene.getScene('world'), cv = window.game.canvas.getBoundingClientRect(), c = W.cameras.main; let best = null, bd = 1e9; for (let a = 0; a < cv.width; a += 4) for (let b = 0; b < cv.height; b += 4) { const w = W.pickWorld(a * window.game.canvas.width / cv.width, b * window.game.canvas.height / cv.height), d = Math.hypot(w.x - x, w.y - y); if (d < bd) { bd = d; best = { x: cv.x + a, y: cv.y + b }; } } return best; }, spot);
  await p.touchscreen.tap(scr.x, scr.y); await p.waitForTimeout(300);
  await p.evaluate(() => { const W = window.game.scene.getScene('world'); W.selected = [W.sim.player[2]]; }); await p.touchscreen.tap(scr.x, scr.y); await p.waitForTimeout(700);
  const r = await p.evaluate(() => { const [a, , c] = window.game.scene.getScene('world').sim.player; return a.dest && c.dest ? { a: a.dest, c: c.dest, d: Math.hypot(a.dest.x - c.dest.x, a.dest.y - c.dest.y) } : null; });
  await p.screenshot({ path: '/tmp/same-tile.png' });
  out.push(`${r && r.d > 0.85 && r.d < 1.6 ? 'PASS' : 'FAIL'}  Tapping one tile for two mechs in Plan shows two ends: ${JSON.stringify(r)}`);
  out.push(`${errs.length ? 'FAIL' : 'PASS'}  No script errors: ${errs.join('; ') || 'none'}`);
  console.log(out.join('\n')); await b.close();
  process.exitCode = out.some(l => l.startsWith('FAIL')) ? 1 : 0;
})();
