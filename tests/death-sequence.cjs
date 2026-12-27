// Headless check: a destroyed mech gets a full death sequence (throes, reactor blast, toppled torso, burning wreck), and the
// kill that decides a mission plays out in slow motion before the end screen shows, in the sandbox and in a mission.
// Build, run `npx vite preview --port 4173`, then `node tests/death-sequence.cjs` (frames go to /tmp/death-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const out = [], rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  const W = (fn, arg) => p.evaluate(([f, a]) => { const W = window.game.scene.getScene('world'); return new Function('W', 'a', `return (${f})(W, a)`)(W, a); }, [fn.toString(), arg]);

  // ---- sandbox: kill the Warlord, the run's only enemy ----
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="sandbox"]'); await p.waitForTimeout(300); await p.evaluate(() => window.game.scene.getScene('world').setPaused(false)); // levels open in Plan
  await p.waitForTimeout(1200);
  const k0 = await W(W => {
    const e = W.sim.enemies[0], v = W.views.find(q => q.u === e), m = W.sim.player[0];
    // bring the Warlord into the squad's sight so its death is on screen
    e.x = e.px = m.x + 3; e.y = e.py = m.y + 1; W.sim.updateVision();
    W.cameras.main.centerOn(0, 0);
    for (const l in e.parts) e.parts[l].hp = 1; let n = 0; while (e.alive && n++ < 500) W.sim.damage(e, 5);
    return { alive: e.alive, result: W.sim.result, x: v.low.x, y: v.low.y, t: W.sim.time };
  });
  // The client caps delta per frame. Wait on its effects clock on slower renderers.
  const wreckAge = ms => p.waitForFunction(ms => {
    const w = window.game.scene.keys.world;
    return w.fxNow - w.views.find(v => v.u === w.sim.enemies[0]).dieAt >= ms;
  },ms,{timeout:60000});
  await wreckAge(80);
  const a = await W(W => {
    const e = W.sim.enemies[0], v = W.views.find(q => q.u === e), c = W.cameras.main;
    return { result: W.sim.result, slow: W.slow, report: !!document.getElementById('sbx'), over: W.sim.over, tint: v.high.tintTopLeft, ang: v.high.angle, pilot: !!W.children.getByName('pilot'), panning: c.panEffect.isRunning };
  });
  await p.screenshot({ path: '/tmp/death-0250.png' });
  rec('Sandbox kill decides the run', !k0.alive && a.result === 'win', `alive ${k0.alive}, result ${a.result}`);
  rec('Final kill plays in slow motion with the camera swinging onto it', a.slow < 1 && a.panning, `slow ${a.slow}, camera panning ${a.panning}`);
  rec('No score sheet yet; mech in death throes, pilot out', !a.report && !a.over && Math.abs(a.ang) < 12 && a.pilot, `report ${a.report}, over ${a.over}, torso angle ${a.ang.toFixed(1)}, pilot ${a.pilot}`);
  await wreckAge(620); await p.screenshot({ path: '/tmp/death-1750.png' });
  await wreckAge(1170); await p.screenshot({ path: '/tmp/death-2750.png' });
  const bb = await W(W => { const e = W.sim.enemies[0], v = W.views.find(q => q.u === e); return { ang: v.high.angle, tint: v.high.tintTopLeft, report: !!document.getElementById('sbx'), scorch: W.children.list.filter(o => o.depth === -49).length }; });
  rec('Reactor blew: torso toppled and charred, scorch mark left', bb.ang > 11 && bb.tint === 0x2e2a28 && bb.scorch >= 1, `angle ${bb.ang.toFixed(1)}, tint #${bb.tint.toString(16)}, scorch marks ${bb.scorch}`);
  rec('Still no score sheet at 2.75s', !bb.report, `report ${bb.report}`);
  await p.waitForSelector('#sbx',{timeout:90000});
  const c = await W(W => ({ report: !!document.getElementById('sbx'), slow: W.slow, ts: W.tweens.timeScale, time: W.sim.time, end: W.sim.endTime, over: W.sim.over }));
  await p.screenshot({ path: '/tmp/death-6250.png' });
  rec('Score sheet shows after the outro, at normal speed again', c.report && c.over && c.slow === 1 && c.ts === 1, `report ${c.report}, slow ${c.slow}, tweens ${c.ts}`);
  rec('Recorded run time stops at the kill', Math.abs(c.end - k0.t) < 0.2 && c.time > c.end + 2, `kill at ${k0.t.toFixed(2)}s, endTime ${c.end.toFixed(2)}s, clock ran to ${c.time.toFixed(2)}s`);

  // ---- mission: lose the whole squad; no damage or salvage changes during the outro ----
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(300); await p.evaluate(() => window.game.scene.getScene('world').setPaused(false)); // levels open in Plan
  await p.waitForTimeout(1200);
  let m0 = await W(W => {
    for (const u of W.sim.player) { for (const l in u.parts) u.parts[l].hp = 1; let n = 0; while (u.alive && n++ < 500) W.sim.damage(u, 5); }
    return {};
  });
  await p.waitForFunction(() => window.game.scene.keys.world.sim.result);
  const m0b = await W(W => ({ result: W.sim.result, end: !!document.querySelector('#sbx .mission') }));
  Object.assign(m0, m0b);
  await p.waitForTimeout(1050);
  const m1 = await W(W => { const ui = W.scene.get('ui'), e = W.sim.enemies.find(q => q.alive); const hp = e?.hp; if (e) W.sim.damage(e, 50); return { end: !!document.querySelector('#sbx .mission'), hit: e ? e.hp === hp : true }; });
  await p.screenshot({ path: '/tmp/death-mission-1200.png' });
  await p.waitForSelector('#sbx .mission',{timeout:90000});
  const m2 = await W(W => ({ end: !!document.querySelector('#sbx .mission'), txt: document.querySelector('#sbx .mission h2')?.textContent ?? '' }));
  await p.screenshot({ path: '/tmp/death-mission-end.png' });
  rec('Mission loss waits for the outro before the end screen', m0.result === 'lose' && !m0.end && !m1.end && m2.end, `result ${m0.result}; end screen at 0s ${m0.end}, 1.2s ${m1.end}, ~7s ${m2.end} ("${m2.txt.split('\n')[0]}")`);
  rec('Nothing takes damage once the mission is decided', m1.hit, `enemy hp unchanged ${m1.hit}`);
  rec('No script errors', !errs.length, errs.join(' | ') || 'none');
  console.log(out.join('\n')); await b.close();
  process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
