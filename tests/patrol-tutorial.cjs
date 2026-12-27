// Patrol loops in guided training (First contact), on a portrait phone: tapping a waypoint of the selected mech's route,
// or the mech itself, makes a patrol, in Plan and in Execute. A tap on the coach's marker still does the coached move.
// Build, run `npx vite preview --port 4173`, then `node tests/patrol-tutorial.cjs` (screenshot /tmp/patrol-tutorial.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), out = [], errs = [];
  const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.tap('[data-a=missions]'); await p.tap('[data-a="training"]'); await p.tap('#sbx [data-a="tut0"]'); await p.waitForSelector('#sbx [data-a="go"]'); await p.tap('#sbx [data-a="go"]');
  await p.waitForSelector('#combat .coach:not([hidden])'); await p.waitForTimeout(600);
  // finger taps at tile coordinates (dy: css px above the ground, to hit a mech's body)
  const tapAt = async (x, y, dy = 0) => {
    const q = await p.evaluate(([x, y]) => { const W = window.game.scene.getScene('world'), cam = W.cameras.main, c = window.game.canvas.getBoundingClientRect(), k = c.width / window.game.canvas.width, z = cam.zoom;
      const wx = (x - y) * 32 + 56 * 32 + 64, wy = (x + y) * 16 + 160;
      return { x: c.left + k * (cam.width / 2 + (wx - cam.scrollX - cam.width / 2) * z), y: c.top + k * (cam.height / 2 + (wy - cam.scrollY - cam.height / 2) * z), z: z * k }; }, [x, y]);
    await p.touchscreen.tap(q.x, q.y - dy * q.z); await p.waitForTimeout(150);
  };
  const st = () => p.evaluate(() => { const W = window.game.scene.getScene('world'), k = W.sim.player[0]; return { name: k.name, x: k.x, y: k.y, coached: !!W.tut?.coach, at: W.coach?.at ? { x: W.coach.at.x, y: W.coach.at.y } : null, paused: W.paused, sel: W.selected.map(u => u.name), pts: W.sim.routePts(k), loop: k.loop }; });
  // pick two open spots near the mech, clear of the coach's marker, and centre the view on them
  const spots = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), s = W.sim, k = s.player[0], at = W.coach?.at, out = [];
    W.selected = [k]; W.ui.hintT = 0;
    for (const [dx, dy] of [[3, 0], [3, 3], [0, 3], [-3, 0], [0, -3], [-3, -3], [3, -3], [-3, 3]]) {
      const x = Math.floor(k.x + dx) + 0.5, y = Math.floor(k.y + dy) + 0.5, i = Math.floor(y) * s.map.w + Math.floor(x);
      if (x < 1 || y < 1 || x >= s.map.w - 1 || y >= s.map.h - 1 || s.map.blocked[i] || (at && Math.hypot(at.x - x, at.y - y) < 2.5)) continue;
      out.push({ x, y }); if (out.length === 2) break;
    }
    const c = W.cameras.main, mx = (k.x + out[0].x + out[1].x) / 3, my = (k.y + out[0].y + out[1].y) / 3; c.centerOn((mx - my) * 32 + 56 * 32 + 64, (mx + my) * 16 + 160);
    return out;
  });
  await p.waitForTimeout(200);
  const s0 = await st();
  rec('First contact is coached', s0.coached && s0.sel.length === 1, `coached ${s0.coached}, paused ${s0.paused}, selected ${s0.sel}, marker ${JSON.stringify(s0.at)}`);
  // Plan: a two-point route, then tap its first point
  await p.evaluate(() => window.game.scene.getScene('world').setPaused(true));
  await tapAt(spots[0].x, spots[0].y); await tapAt(spots[1].x, spots[1].y);
  const r = await st(); await tapAt(spots[0].x, spots[0].y); const a = await st();
  rec('Plan: tap a waypoint of the route', r.pts.length === 2 && a.loop?.length === 2, `route of ${r.pts.length}, loop ${JSON.stringify(a.loop)}`);
  await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/patrol-tutorial.png' });
  // Plan: a fresh route, then tap the mech itself
  await p.evaluate(() => { const W = window.game.scene.getScene('world'); W.sim.orderStop(W.sim.player[0]); W.sim.player[0].holdT = 0; });
  await tapAt(spots[0].x, spots[0].y); await tapAt(spots[1].x, spots[1].y);
  const me = await st(); await tapAt(me.x, me.y, 26); const b2 = await st();
  rec('Plan: tap the mech itself', b2.loop?.length === 3 && Math.hypot(b2.loop[0].x - me.x, b2.loop[0].y - me.y) < 0.01, `loop ${JSON.stringify(b2.loop)}`);
  // Execute: same two taps
  await p.evaluate(() => { const W = window.game.scene.getScene('world'); W.sim.orderStop(W.sim.player[0]); W.sim.player[0].holdT = 0; W.setPaused(false); W.speed = 0.0001; });
  await tapAt(spots[0].x, spots[0].y); await tapAt(spots[1].x, spots[1].y);
  const e0 = await st(); await tapAt(spots[1].x, spots[1].y); const e1 = await st();
  rec('Execute: tap a waypoint of the route', !e0.paused && e1.loop?.length >= 2, `paused ${e0.paused}, route ${e0.pts.length}, loop ${JSON.stringify(e1.loop)}`);
  await p.evaluate(() => { const W = window.game.scene.getScene('world'); W.sim.orderStop(W.sim.player[0]); W.sim.player[0].holdT = 0; });
  await tapAt(spots[0].x, spots[0].y); const em = await st(); await tapAt(em.x, em.y, 26); const e2 = await st();
  rec('Execute: tap the mech itself', e2.loop?.length === 2, `loop ${JSON.stringify(e2.loop)}`);
  // the coach's marker keeps priority: with the route ending on the marker, a tap on it is a move, not a patrol
  const mk = await p.evaluate(() => { const W = window.game.scene.getScene('world'), k = W.sim.player[0], at = W.coach?.at; if (!at || 'hp' in at) return null;
    W.sim.orderStop(k); W.sim.orderMove(k, at.x, at.y); return { x: at.x, y: at.y }; });
  if (mk) { await tapAt(mk.x, mk.y); const m1 = await st(); rec('A tap on the coach marker stays the coached move', !m1.loop, `loop ${JSON.stringify(m1.loop)}`); }
  else rec('A tap on the coach marker stays the coached move', true, 'no ground marker at this step (nothing to check)');
  rec('No page errors', !errs.length, errs.join('; ') || 'none');
  console.log(out.join('\n')); await b.close(); process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
