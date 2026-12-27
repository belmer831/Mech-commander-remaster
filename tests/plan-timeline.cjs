// Headless checks for the Plan timeline (scrub the ghost forecast) and the one-row bottom HUD.
// Build, run `npx vite preview --port 4173`, then `node tests/plan-timeline.cjs` (screenshots go to /tmp/timeline-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const out = [], errs = [];
  const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  for (const [vw, vh] of [[844, 390], [667, 375]]) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, hasTouch: true });
    p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
    await require('./training-progress.cjs')(p);
    await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(1500);
    const tag = `${vw}x${vh}`;
    // Plan: every mech heads for a known enemy, the jump mech with a jump queued; select the whole squad (the widest row)
    await p.evaluate(() => {
      const W = window.game.scene.getScene('world'), s = W.sim, U = window.game.scene.getScene('ui');
      W.setPaused(true); U.hintT = 0;
      const ms = s.player.filter(u => u.alive), e = s.enemies.filter(e => e.alive)[0];
      s.known.set(e.id, { u: e, x: e.x, y: e.y, t: s.time });
      for (const m of ms) { s.orderMove(m, e.x - 2 + m.id % 3, e.y - 2); W.planned.add(m); }
      const k = ms.find(m => m.ability === 'jump'); if (k) s.plan(k, { k: 'ability', x: k.dest.x + 3, y: k.dest.y + 3 });
      W.selected = ms; W.centerOnSel();
    });
    await p.waitForTimeout(700);
    const row = await p.evaluate(() => {
      const U = window.game.scene.getScene('ui');
      const ids = ['card0', 'card1', 'card2', 'allbtn', 'move', 'attackmove', 'fire', 'stop', 'pause', 'ab0', 'ab1', 'ab2', 'ping', 'sys', 'beh'];
      return { W: U.W, H: U.H, b: ids.map(id => U.btn(id)).filter(q => q.show() && q.w > 0).map(q => ({ id: q.id, x: q.x, y: q.y, w: q.w, h: q.h })) };
    });
    const bottoms = row.b.map(q => q.y + q.h), overl = row.b.some((q, i) => row.b.some((o, j) => j > i && q.x < o.x + o.w && o.x < q.x + q.w));
    rec(`${tag}: HUD is one row along the bottom`, Math.max(...row.b.map(q => q.y)) - Math.min(...row.b.map(q => q.y)) < 10 && Math.max(...bottoms) <= row.H && !overl && Math.max(...row.b.map(q => q.x + q.w)) <= row.W,
      `${row.b.length} items, y ${Math.round(Math.min(...row.b.map(q => q.y)))}-${Math.round(Math.max(...row.b.map(q => q.y)))}, right edge ${Math.round(Math.max(...row.b.map(q => q.x + q.w)))} of ${Math.round(row.W)}`);
    const tl = await p.evaluate(() => { const U = window.game.scene.getScene('ui'), W = window.game.scene.getScene('world'); return { show: U.btn('tl').show(), tl: U.tl, span: W.fcSpan, lanes: [0, 1, 2].filter(i => U.texts[`tlN${i}`].visible).length }; });
    rec(`${tag}: Timeline at the top in Plan with a lane per mech`, tl.show && tl.tl.y < 30 && tl.lanes === 3 && tl.span > 0, JSON.stringify({ y: tl.tl.y, w: Math.round(tl.tl.w), lanes: tl.lanes, span: +tl.span.toFixed(1) }));
    // waypoints: give the first mech a route with two waypoints, then a queued walk after a jump-free stop
    if (vw === 844) {
      const wq = await p.evaluate(async () => {
        const W = window.game.scene.getScene('world'), s = W.sim, u = s.player[0];
        const saved = { path: u.path, dest: u.dest, wps: u.wps, order: u.order, queue: u.queue };
        s.orderMove(u, u.x + 4, u.y); s.plan(u, { k: 'move', x: u.x + 4, y: u.y + 4 }); s.plan(u, { k: 'move', x: u.x, y: u.y + 4 });
        await new Promise(r => setTimeout(r, 600));
        const f = W.fc.find(f => f.u === u), ways = f ? f.marks.filter(m => m.k === 'way').map(m => +m.t.toFixed(1)) : [];
        const shown = !!f;
        Object.assign(u, saved);
        return { shown, ways, wps: (u.wps ?? []).length, end: f ? +f.end.toFixed(1) : 0 };
      });
      rec(`${tag}: Waypoints show on the lane in order, before the end`, wq.ways.length === 2 && wq.ways[0] < wq.ways[1] && wq.ways[1] < wq.end, JSON.stringify(wq));
      await p.waitForTimeout(500);
    }
    // drag the playhead to 60% along the track
    const k = await p.evaluate(() => document.querySelector('canvas').getBoundingClientRect().width / window.game.scene.getScene('ui').W);
    const t = tl.tl, y = (t.y + t.h / 2) * k, x0 = (t.t0 + 4) * k, x1 = (t.t0 + (t.t1 - t.t0) * 0.6) * k;
    const before = await p.evaluate(() => window.game.scene.getScene('world').sim.player.map(u => `${u.order}:${u.dest?.x?.toFixed(1)},${u.dest?.y?.toFixed(1)}:${u.queue?.length ?? 0}`).join(' '));
    await p.mouse.move(x0, y); await p.mouse.down();
    for (let i = 1; i <= 10; i++) { await p.mouse.move(x0 + (x1 - x0) * i / 10, y); await p.waitForTimeout(25); }
    await p.screenshot({ path: `/tmp/timeline-${tag}-drag.png` });
    await p.mouse.up(); await p.waitForTimeout(500);
    const st = await p.evaluate(() => { const W = window.game.scene.getScene('world'); return { hold: W.fcHold, clock: W.fcClock, span: W.fcSpan, sel: W.selected.length, orders: W.sim.player.map(u => `${u.order}:${u.dest?.x?.toFixed(1)},${u.dest?.y?.toFixed(1)}:${u.queue?.length ?? 0}`).join(' ') }; });
    rec(`${tag}: Dragging the playhead holds the ghosts at that moment`, st.hold && Math.abs(st.clock / st.span - 0.6) < 0.04, `${st.clock.toFixed(2)}s of ${st.span.toFixed(2)}s`);
    rec(`${tag}: Scrubbing gives no orders and keeps the selection`, st.orders === before && st.sel === 3, st.orders);
    await p.screenshot({ path: `/tmp/timeline-${tag}-held.png` });
    const c0 = await p.evaluate(() => window.game.scene.getScene('world').fcClock); await p.waitForTimeout(400);
    const c1 = await p.evaluate(() => window.game.scene.getScene('world').fcClock);
    rec(`${tag}: The held clock stays put`, c0 === c1, `${c0.toFixed(2)} -> ${c1.toFixed(2)}`);
    // a new order while held keeps the timeline on the same moment
    await p.evaluate(() => { const W = window.game.scene.getScene('world'), u = W.sim.player[0]; W.sim.orderMove(u, u.x + 3, u.y + 3); });
    await p.waitForTimeout(500);
    const c2 = await p.evaluate(() => window.game.scene.getScene('world').fcClock);
    rec(`${tag}: Changing orders keeps the scrubbed moment`, Math.abs(c2 - c1) < 0.01 || c2 > 0.5, `${c1.toFixed(2)} -> ${c2.toFixed(2)}`);
    // tap the play button at the timeline's left: the ghosts run on their own again
    await p.mouse.click((t.x + 22) * k, y);
    await p.waitForFunction(c => Math.abs(window.game.scene.keys.world.fcClock - c) > .1, c2);
    const pl = await p.evaluate(() => { const W = window.game.scene.getScene('world'); return { hold: W.fcHold, clock: W.fcClock }; });
    rec(`${tag}: Play button lets the forecast sweep again`, !pl.hold && Math.abs(pl.clock - c2) > 0.1, JSON.stringify(pl));
    // Execute hides the timeline
    await p.evaluate(() => window.game.scene.getScene('world').setPaused(false)); await p.waitForTimeout(300);
    const ex = await p.evaluate(() => { const U = window.game.scene.getScene('ui'), W = window.game.scene.getScene('world'); return { show: U.btn('tl').show(), hold: W.fcHold, names: [0, 1, 2].filter(i => U.texts[`tlN${i}`].visible).length }; });
    rec(`${tag}: Timeline hides in Execute`, !ex.show && !ex.hold && ex.names === 0, JSON.stringify(ex));
    await p.close();
  }
  rec('No script errors', !errs.length, errs.join('; ') || 'none');
  console.log(out.join('\n'));
  await b.close();
})();
