// Attack orders in Plan: the target gets a blue rim and no red line, and an enemy out of reach also gets the walk to the spot
// the mech will fire from, which must be where it really ends up. Build, run `npx vite preview --port 4173`, then
// `node tests/attack-line.cjs`. SHOT=/tmp/x saves screenshots.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.clear()); // no resuming the last battle
    const open = async () => {
      await page.goto('http://localhost:4173/');
      await require('./training-progress.cjs')(page);
      await page.tap('[data-a=missions]'); await page.tap('[data-a=deploy]'); await page.waitForSelector('#combat.plan .track');
      // a harmless, immobile, visible target; the rest of the enemies out of the way. Record every line drawn on the ground layer.
      await page.evaluate(() => {
        const w = window.W = game.scene.getScene('world'), s = w.sim;
        s.map.reveal = true; window.E = s.enemies.find(e => e.kind === 'turret');
        for (const e of s.enemies) { e.weapons = []; if (e !== E) { e.alive = false; e.x = e.px = e.y = e.py = -99; } }
        E.active = true; E.hp = E.maxHp = 1e6; s.updateVision();
        window.home = s.player.map(u => [u.x, u.y]);
        window.place = (d, u = s.player[0]) => { // the free tile nearest to d tiles from the target, on the squad's side
          let best = null, bs = 1e9; const { w: mw, h: mh, blocked } = s.map;
          for (let y = 1; y < mh - 1; y++) for (let x = 1; x < mw - 1; x++) { if (blocked[y * mw + x]) continue; const q = Math.abs(Math.hypot(x + 0.5 - E.x, y + 0.5 - E.y) - d) * 5 + Math.hypot(x - home[0][0], y - home[0][1]) * 0.1; if (q < bs) { bs = q; best = [x + 0.5, y + 0.5]; } }
          [u.x, u.y] = [u.px, u.py] = best;
        };
        const g = w.ground, style = g.lineStyle.bind(g), line = g.lineBetween.bind(g), clear = g.clear.bind(g);
        const fill = g.fillStyle.bind(g), points = g.fillPoints.bind(g);
        let col = 0, cur = [], tint = 0, arcs = 0; window.lines = [];
        g.clear = () => { window.lines = cur; window.targetArcs = arcs; cur = []; arcs = 0; return clear(); };
        g.fillStyle = (c,a) => { tint=c; return fill(c,a); };
        g.fillPoints = (pts,...args) => {
          // The target is disarmed, so the rim has four uninterrupted quarters.
          // Match projected radius at the target, ignoring friendly selection.
          if (tint===0x8bd8ff && pts.length>2) {
            const v=w.views.find(v=>v.u===E).low;
            const distances=pts.map(p=>Math.hypot(p.x-v.x,2*(p.y-v.y)));
            if (Math.max(...distances)-Math.min(...distances)<12) arcs++;
          }
          return points(pts,...args);
        };
        g.lineStyle = (t, c, a) => { col = c; return style(t, c, a); };
        g.lineBetween = (x1, y1, x2, y2) => { cur.push({ col, x: (x1 + x2) / 2, y: (y1 + y2) / 2 }); return line(x1, y1, x2, y2); };
      });
    };
    // tap the target for real, with the camera on it
    const tapTarget = async i => {
      // Give the squad a real spotter for each long-range order. Revealing
      // the terrain no longer lets the player tap a hidden unit.
      await page.evaluate(i=>{
        const s=W.sim;
        const spot=s.player.find((_,index)=>index!==i);
        if(spot) Object.assign(spot,{x:E.x+1.5,px:E.x+1.5,y:E.y,py:E.y,torso:Math.PI,holdFire:true});
        s.updateVision();
      },i);
      await page.tap(`[data-cmd=card${i}]`);
      const at = await page.evaluate(async () => {
        const c = W.cameras.main, v = W.views.find(q => q.u === E).low; c.centerOn(v.x, v.y + 60); await new Promise(r => setTimeout(r, 150));
        const box = document.querySelector('canvas').getBoundingClientRect(), k = box.width / c.width, o = W.toWorldPx(0, 0);
        return { x: (v.x - o.x) * c.zoom * k + box.left, y: (v.y - 20 - o.y) * c.zoom * k + box.top };
      });
      await page.touchscreen.tap(at.x, at.y);
      await page.waitForFunction(i=>{
        const u=W.sim.player[i];
        return (u.target===E || u.queue?.some(s=>s.t===E)) && W.outlook;
      },i);
      await page.waitForTimeout(150);
    };
    const state = i => page.evaluate(i => { const u = W.sim.player[i], q = u.queue?.findIndex(s => s.k === 'attack') ?? -1; return { order: u.order, target: u.target === E, x: u.x, y: u.y, end: W.attackEnd(u, q) ?? null, path: u.path.length, q, arcs:window.targetArcs, red: window.lines.filter(l => l.col === 0xff5a36), dashes: window.lines.filter(l => [0x7d878f, 0xffc24a].includes(l.col)).length }; }, i);
    // run the battle until the mech has stood still for 3 seconds, and say where that is
    const settle = i => page.evaluate(i => { const s = W.sim, u = s.player[i]; let still = 0; for (let n = 0; n < 1600 && still < 60; n++) { u.heat = 0; s.step(); still = u.moving || u.queue.length ? 0 : still + 1; } return { x: u.x, y: u.y, still }; }, i);
    const near = (a, b, d, msg) => assert(Math.hypot(a.x - b.x, a.y - b.y) <= d, `${msg}: shown ${a.x.toFixed(1)},${a.y.toFixed(1)}, really ${b.x.toFixed(1)},${b.y.toFixed(1)}`);

    for (const i of [0, 1, 2]) {
      // far out of reach: tap shows the walk, the order itself is untouched by the preview, and the spot is the real one
      await open(); await page.evaluate(i => W.sim.player.forEach((u, k) => k === i ? place(20, u) : (u.x = u.px = u.y = u.py = 2.5 + k)), i);
      await tapTarget(i);
      await page.waitForFunction(i=>W.attackEnd(W.sim.player[i],-1),i);
      const a = await state(i);
      assert.equal(a.red.length,0);
      assert.equal(a.arcs,4,'active attack has one segmented rim');
      assert(a.order === 'attack' && a.target, 'the tap is an attack order'); assert(a.end, 'the walk is shown'); assert.equal(a.path, 0, 'the preview leaves the mech alone');
      if (process.env.SHOT) { await page.evaluate(i => { const v = W.views.find(q => q.u === W.sim.player[i]).low, e = W.views.find(q => q.u === E).low; W.cameras.main.centerOn((v.x + e.x) / 2, (v.y + e.y) / 2); }, i); await page.waitForTimeout(2300); await page.screenshot({ path: `${process.env.SHOT}-walk${i}.png` }); }
      const r = await settle(i); near(a.end, r, 0.8, `mech ${i} walks to its marker`);
      console.log(`PASS  Mech ${i}: out of reach, marker at ${a.end.x.toFixed(1)},${a.end.y.toFixed(1)}, stopped at ${r.x.toFixed(1)},${r.y.toFixed(1)}`);
    }
    // the same with the attack queued behind a walk, and no red line anywhere
    await open(); await page.evaluate(() => { W.sim.player.forEach((u, k) => { if (k) u.x = u.px = u.y = u.py = 2.5 + k; }); place(20); const u = W.sim.player[0]; W.sim.plan(u, { k: 'move', x: u.x + 2, y: u.y + 1 }); W.planned.add(u); });
    await tapTarget(0);
    await page.waitForFunction(()=>W.attackEnd(W.sim.player[0],0));
    const q = await state(0);
    assert.equal(q.q, 0, 'the attack is queued'); assert(q.end, 'the queued walk is shown');
    assert.equal(q.red.length,0); assert.equal(q.arcs,4,'queued order marks the target'); assert.equal(q.dashes, 0, 'no weapon status line to the target either');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-queued.png` });
    near(q.end, await settle(0), 0.8, 'queued attack walks to its marker');
    console.log('PASS  Queued attack: rim, no red line, walk shown and true');
    // in reach already (missiles, no cover seeking): rim only
    await open(); await page.evaluate(() => { const u = W.sim.player[2]; for (const w of u.weapons) { w.kind = 'missile'; w.range = 13; } W.sim.player.forEach((m, k) => { if (k < 2) m.x = m.px = m.y = m.py = 2.5 + k; }); place(8, u); });
    await tapTarget(2);
    const c = await state(2); assert(c.target && !c.end, 'nothing to walk, no marker');
    const r = await settle(2); near(c, r, 0.1, 'it stays put');
    console.log('PASS  Target in reach: no walk shown, none made');
    // the whole squad on one target: a spot each, and each one true
    await open(); await page.evaluate(() => { W.sim.player.forEach((u, k) => { place(20, u); u.x = u.px = u.x + (k === 1 ? 2 : 0); u.y = u.py = u.y + (k === 2 ? 2 : 0); }); });
    await page.evaluate(()=>{
      const s=W.sim,u=s.player[1];
      // For this group order, Kestrel is the spotter at the edge of its sight.
      place(9.8,u);
      u.torso=Math.atan2(E.y-u.y,E.x-u.x); s.updateVision();
    });
    await page.tap('[data-cmd=allbtn]'); await page.waitForTimeout(100);
    const g = await page.evaluate(async () => { W.sim.player.forEach(u => { W.sim.orderAttack(u, E); W.planned.add(u); }); const t = performance.now(); W.fcT = 0; await new Promise(r => setTimeout(r, 500)); return W.sim.player.map((u, i) => W.attackEnd(u, -1) ?? { x: u.x, y: u.y }); });
    assert.equal((await state(0)).arcs,4,'squad shares one target rim');
    for (const [i, p] of g.entries()) for (const o of g.slice(i + 1)) assert(Math.hypot(p.x - o.x, p.y - o.y) > 0.8, 'squadmates get different spots');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-squad.png` });
    console.log('PASS  Squad attack: a spot each', JSON.stringify(g.map(p => [p.x.toFixed(1), p.y.toFixed(1)])));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
