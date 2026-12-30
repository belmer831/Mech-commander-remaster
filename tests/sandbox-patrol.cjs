// Headless checks for the flank drill sandbox, rear hits and patrol loops.
// Build, run `npx vite preview --port 4173`, then `node tests/sandbox-patrol.cjs` (screenshots go to /tmp/sandbox-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 } });
  const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="sandbox"]'); await p.waitForTimeout(1500);
  await p.screenshot({ path: '/tmp/sandbox-start.png' });
  const res = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'); W.setPaused(true);
    // the game rolls hit locations and reload timers with Math.random: seed it so these fights play out the same every run
    // (unseeded, the flank drill's rear-damage share wandered 15-23% around its 15% bar and failed about 1 run in 10)
    const rnd0 = Math.random; let seed = 12345;
    Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const Sim = W.sim.constructor, map0 = W.sim.map, out = [];
    const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
    const en = W.sim.enemies;
    rec('Sandbox loads', W.mission === 'sandbox' && en.length === 1 && en[0].name === 'Warlord' && W.sim.objectives[0].kind === 'kill',
      `mission ${W.mission}, enemies: ${en.map(e => e.name).join(', ')}, objective "${W.sim.objectives[0].name}"`);
    rec('Sandbox squad at full armor', W.sim.player.every(u => u.hp === u.maxHp), W.sim.player.map(u => `${u.name} ${u.hp}/${u.maxHp}`).join(', '));
    // a fresh copy of the sandbox map for each run (buildings and blocked tiles are per map)
    const mkSb = () => { const m = window.__mkSandbox(); return m; };
    const sq = () => window.__camp().roster.map(m => ({ ...m, armor: { la: 999, ra: 999, t: 999, ll: 999, rl: 999 } }));

    // REAR HITS: the same laser hit from in front and from behind
    {
      const s = new Sim(mkSb()), t = s.enemies[0]; t.torso = Math.PI; // looking west
      const hp0 = t.hp; s.hurt(t, 10, t.x - 5, t.y, 'player'); const front = hp0 - t.hp;
      const hp1 = t.hp; s.hurt(t, 10, t.x + 5, t.y, 'player'); const back = hp1 - t.hp;
      const hp2 = t.hp; s.hurt(t, 10, t.x, t.y - 5, 'player'); const side = hp2 - t.hp;
      rec('Rear hits do 1.75x', front === 10 && back === 17.5 && side === 10 && s.rearDealt === 17.5 && s.dealt === 37.5, `front ${front}, side ${side}, behind ${back}; tally ${s.dealt} dealt, ${s.rearDealt} from behind`);
    }

    // THE DRILL: all three straight at the target, versus a decoy pair in front while the Kestrel goes round the north lane
    const runFight = (flank) => {
      const s = new Sim(mkSb(), sq()), t = s.enemies[0];
      const [wd, ks, bs] = s.player; let taken = 0, ticks = 0, phase = 0;
      const hp0 = s.player.reduce((a, u) => a + u.hp, 0);
      if (!flank) for (const u of s.player) s.orderAttack(u, t);
      // Brent's plan: the fast Kestrel goes round the north lane behind the target and draws its fire; once the target has
      // turned to face it, the Warden and Bastion come in from the west, onto its back, and the Kestrel pulls away east
      else { s.orderMove(ks, 37.5, 18.5); s.appendMove(ks, 40.5, 28.5); }
      for (; ticks < 20 * 180 && !s.result; ticks++) {
        s.step(); s.events.length = 0;
        if (flank && phase === 0 && !ks.path.length) { phase = 1; s.orderAttack(ks, t); }
        if (flank && phase === 1 && t.target === ks && Math.cos(t.torso) > 0.5) { phase = 2; s.orderAttack(wd, t); s.orderAttack(bs, t); s.orderMove(ks, 43.5, 30.5); }
        if (flank && phase === 2 && !ks.path.length) { phase = 3; s.orderAttack(ks, t); }
      }
      taken = hp0 - s.player.reduce((a, u) => a + (u.alive ? u.hp : 0), 0);
      return { win: s.result === 'win', time: ticks / 20, rear: s.dealt ? s.rearDealt / s.dealt : 0, taken, ks: ks.hp / ks.maxHp };
    };
    const avg = (f, n) => { const rs = Array.from({ length: n }, f); const k = (key) => rs.reduce((a, r) => a + r[key], 0) / n; return { wins: rs.filter(r => r.win).length, time: k('time'), rear: k('rear'), taken: k('taken'), n }; };
    const head = avg(() => runFight(false), 6), flank = avg(() => runFight(true), 6);
    const fmt = r => `won ${r.wins}/${r.n}, ${r.time.toFixed(0)}s to kill, ${Math.round(r.rear * 100)}% of damage from behind, squad lost ${r.taken.toFixed(0)} armor`;
    rec('Head-on attack (baseline)', head.wins === head.n, fmt(head));
    rec('Decoy + flank attack lands hits from behind', flank.wins === flank.n && flank.rear > 0.15 && flank.rear > head.rear + 0.1, fmt(flank));

    // PATROL: a 3-point route; looping from the first point walks a triangle round and round
    {
      const s = new Sim(mkSb()); s.objectives = []; for (const e of s.enemies) { e.alive = false; e.x = e.y = -99; }
      const u = s.player[1]; const A = { x: 20.5, y: 16.5 }, B = { x: 30.5, y: 16.5 }, C = { x: 25.5, y: 20.5 };
      s.orderMove(u, A.x, A.y); s.appendMove(u, B.x, B.y); s.appendMove(u, C.x, C.y);
      const L = s.loopFrom(u, 0); const near = { A: 0, B: 0, C: 0 }; let was = '';
      for (let t = 0; t < 20 * 90; t++) {
        s.step(); s.events.length = 0;
        for (const [k, P] of Object.entries({ A, B, C })) if (Math.hypot(u.x - P.x, u.y - P.y) < 0.4 && was !== k) { near[k]++; was = k; }
      }
      rec('Patrol loop (tap 1st of 3)', L && L.length === 3 && near.A >= 3 && near.B >= 3 && near.C >= 3 && u.order === 'move', `loop of ${L && L.length}, visits in 90s: A ${near.A}, B ${near.B}, C ${near.C}; still ${u.order}`);
      // tapping the 2nd of 3 goes back and forth between the last two; never back to A
      const s2 = new Sim(mkSb()); s2.objectives = []; for (const e of s2.enemies) { e.alive = false; e.x = e.y = -99; }
      const v = s2.player[1]; s2.orderMove(v, A.x, A.y); s2.appendMove(v, B.x, B.y); s2.appendMove(v, C.x, C.y); s2.loopFrom(v, 1);
      let backToA = 0, bc = 0, lw = '';
      for (let t = 0; t < 20 * 60; t++) { s2.step(); s2.events.length = 0; if (t > 20 * 15 && Math.hypot(v.x - A.x, v.y - A.y) < 0.5) backToA++; for (const [k, P] of Object.entries({ B, C })) if (Math.hypot(v.x - P.x, v.y - P.y) < 0.4 && lw !== k) { bc++; lw = k; } }
      rec('Patrol loop (tap 2nd of 3)', backToA === 0 && bc >= 4, `back and forth B-C ${bc} legs, returned to A ${backToA} ticks`);
      // tapping the end closes the whole route back to where the mech started
      const s3 = new Sim(mkSb()); s3.objectives = []; for (const e of s3.enemies) { e.alive = false; e.x = e.y = -99; }
      const m = s3.player[1], st = { x: m.x, y: m.y }; s3.orderMove(m, A.x, A.y); const L3 = s3.loopFrom(m, 0);
      let home = 0, lh = false; for (let t = 0; t < 20 * 60; t++) { s3.step(); s3.events.length = 0; const h = Math.hypot(m.x - st.x, m.y - st.y) < 0.6; if (h && !lh) home++; lh = h; }
      rec('Patrol loop (tap the only point)', L3.length === 2 && home >= 2, `loop of ${L3.length} (start and end), passed its start ${home} times`);
      // any new order ends the patrol
      s.orderMove(u, 15.5, 28.5); rec('New order ends the patrol', !u.loop, `loop after a move order: ${JSON.stringify(u.loop)}`);
    }
    Math.random = rnd0;
    return out;
  });
  for (const r of res) console.log(r);
  // TAP A WAYPOINT through the real input path: in Plan, tap the ground three times, then tap the first point again
  const tap = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'); const cam = W.cameras.main;
    W.setPaused(true); const k = W.sim.player[1]; W.selected = [k];
    const scr = (x, y) => { const wx = (x - y) * 32 + 56 * 32 + 64, wy = (x + y) * 16 + 160, z = cam.zoom; return { x: cam.width / 2 + (wx - cam.scrollX - cam.width / 2) * z, y: cam.height / 2 + (wy - cam.scrollY - cam.height / 2) * z }; };
    const pts = [{ x: 18.5, y: 25.5 }, { x: 20.5, y: 24.5 }, { x: 19.5, y: 27.5 }];
    // keep the points on screen
    const c0 = scr(19.5, 26); cam.scrollX += (c0.x - cam.width / 2) / cam.zoom; cam.scrollY += (c0.y - cam.height / 2) / cam.zoom;
    for (const q of pts) { const s = scr(q.x, q.y); W.tap(s.x, s.y); }
    const before = W.sim.routePts(k).length;
    const s0 = scr(pts[0].x, pts[0].y); W.tap(s0.x + 3, s0.y + 2);
    return { before, loop: k.loop ? k.loop.length : 0, after: W.sim.routePts(k).length, toast: W.ui.texts.toast.text };
  });
  console.log(`${tap.loop === 3 && tap.after === 3 ? 'PASS' : 'FAIL'}  Tap first waypoint in Plan: route had ${tap.before} points, loop of ${tap.loop}, route still ${tap.after} points, toast "${tap.toast}"`);
  await p.waitForTimeout(400);
  await p.screenshot({ path: '/tmp/sandbox-patrol.png' });
  // run the real game for a few seconds with the patrol going, then pause for inspection
  await p.evaluate(() => { const W = window.game.scene.getScene('world'); W.setPaused(false); W.speed = 1; });
  await p.waitForTimeout(4000);
  await p.evaluate(() => { const W = window.game.scene.getScene('world'); W.setPaused(true); const t = W.sim.enemies[0]; W.sim.updateVision(); const s = { x: (t.x - t.y) * 32 + 56 * 32 + 64, y: (t.x + t.y) * 16 + 160 }; W.cameras.main.centerOn(s.x, s.y); });
  await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/sandbox-target.png' });
  // SCORE SHEET: play two quick runs to the end (all three attack head-on); the sheet shows totals and a bar per run
  // (stepping on through the short outro after the kill, which the score sheet waits for)
  const playOut = () => p.evaluate(() => { const W = window.game.scene.getScene('world'); W.setPaused(true); const s = W.sim, t = s.enemies[0];
    for (const u of s.player) s.orderAttack(u, t); for (let i = 0; i < 20 * 300 && !s.over; i++) s.step(); s.events.length = 0; W.setPaused(false);
    return { res: s.result, dealt: Math.round(s.dealt), taken: Math.round(s.taken), shots: s.shots, hits: s.hits }; });
  const r1 = await playOut(); await p.waitForTimeout(600);
  const sheet1 = await p.evaluate(() => { const el = document.getElementById('sbx'); return el ? { cols: el.querySelectorAll('.ch')[0].querySelectorAll('.col').length, text: el.innerText.replace(/\s+/g, ' ').slice(0, 260) } : null; });
  console.log(`${r1.res === 'win' && r1.taken > 0 && r1.shots.player > 0 && r1.hits.player > 0 && r1.hits.player <= r1.shots.player && r1.shots.enemy > 0 && r1.hits.enemy <= r1.shots.enemy ? 'PASS' : 'FAIL'}  Run stats tracked: ${JSON.stringify(r1)}`);
  console.log(`${sheet1 && sheet1.cols === 1 ? 'PASS' : 'FAIL'}  Score sheet after run 1: ${sheet1 && sheet1.text}`);
  await p.screenshot({ path: '/tmp/sandbox-sheet1.png' });
  await p.click('#sbx button.go'); await p.waitForTimeout(1200);
  const gone = await p.evaluate(() => !document.getElementById('sbx') && !window.game.scene.getScene('world').sim.result);
  await playOut(); await p.waitForTimeout(600);
  const cols2 = await p.evaluate(() => document.getElementById('sbx')?.querySelectorAll('.ch')[0].querySelectorAll('.col').length);
  console.log(`${gone && cols2 === 2 ? 'PASS' : 'FAIL'}  Run it again: sheet closed and a fresh run started (${gone}); after run 2 the charts show ${cols2} runs`);
  await p.screenshot({ path: '/tmp/sandbox-sheet2.png' });
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/sandbox-sheet-portrait.png' });
  console.log(errs.length ? `FAIL  Page errors: ${errs.join(' | ')}` : 'PASS  No page errors');
  await b.close();
})();
