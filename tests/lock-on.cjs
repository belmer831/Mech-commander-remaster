// Headless checks for lock-on targeting in the flank drill: who an enemy stays on, the 3-second rule, rear damage by kind, the
// target picker and the crosshair. Build, run `npx vite preview --port 4173`, then `node tests/lock-on.cjs` (screenshots: /tmp/lock-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  let bad = 0; const say = (ok, name, d) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${d}`); };
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.waitForSelector('[data-a=missions]'); await require('./training-progress.cjs')(p);
  await p.tap('[data-a=missions]'); await p.tap('[data-a=sandbox]'); await p.waitForSelector('#combat.plan .drill:not([hidden])');
  const out = await p.evaluate(() => {
    window.game.scene.getScene('world').setPaused(true);
    let seed = 7; const r0 = Math.random; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const res = [], rec = (n, ok, d) => res.push([ok, n, d]);
    // an open field, the target pinned in the middle, the Warden as bait 5 tiles west and the Kestrel 9.4 tiles east with guns off
    const mk = (kind, lock = true) => {
      const m = window.__mkDrill(kind); m.lockOn = lock; m.blocked.fill(0); m.height.fill(0); m.buildings.length = 0;
      const s = new window.__Sim(m), e = s.enemies[0], [d, f, o] = s.player; o.alive = false;
      if (e.speed) e.speed = 1e-6; e.active = true; e.retreated = true;
      for (const u of [d, f]) { u.beh = { ...u.beh, range: 'hold', fallback: 0 }; u.speed = 0; u.guard = 1; for (const w of u.weapons) w.rest = true; }
      Object.assign(d, { x: 25.5, y: 28.5 }); Object.assign(f, { x: 39.9, y: 28.5 }); f.face = f.torso = Math.PI;
      const run = secs => { for (let i = 0; i < secs * 20; i++) s.step(); }; run(3);
      return { s, e, d, f, run, guns: (u, on) => { for (const w of u.weapons) w.rest = !on; } };
    };
    for (const kind of ['Warlord', 'tank', 'turret']) {
      { const t = mk(kind), a = t.e.target === t.d; t.f.x = 32.5; t.run(10);
        rec(`${kind} keeps its lock when a flanker walks up`, a && t.e.target === t.d && t.e.aim === t.d, `flanker 2 tiles away, bait 5, for 10s`);
        const r = t.s.rearDealt; t.guns(t.f, true); t.run(10);
        const rear = t.s.rearDealt - r;
        rec(`${kind} keeps its lock while shot from behind`, t.e.target === t.d && (kind === 'turret' ? rear === 0 : rear > 0), `10s of fire, rear damage ${Math.round(rear)}`); }
      { const t = mk(kind); t.f.x = 32.5; t.guns(t.f, true); t.run(4); t.d.x = 10; let n = 0; while (t.e.target === t.d && n < 400) { t.s.step(); n++; }
        rec(`${kind} turns after 3s without a shot`, t.e.target === t.f && Math.abs(n / 20 - 3) < 0.2, `${(n / 20).toFixed(2)}s after the bait left its reach`);
        t.d.x = 25.5; t.guns(t.f, false); t.guns(t.d, true); t.run(10);
        rec(`${kind} is then locked on the other mech`, t.e.target === t.f, 'the first bait came back and fired for 10s'); }
      { const t = mk(kind); t.f.x = 32.5; t.guns(t.f, true); t.run(4); for (let k = 0; k < 4; k++) { t.d.x = 10; t.run(2); t.d.x = 25.5; t.run(0.2); }
        rec(`${kind}: the 3s start over with every shot it gets`, t.e.target === t.d, 'bait out of reach for 2s, four times'); }
      { const t = mk(kind); t.f.x = 32.5; t.d.x = 10; t.run(8);
        rec(`${kind} stays on it when nobody else is hitting it`, t.e.target === t.d, 'bait out of reach for 8s, flanker silent'); }
      { const t = mk(kind); t.f.x = 32.5; t.run(1); t.d.alive = false; t.run(0.2);
        rec(`${kind} picks a new target when the bait dies`, t.e.target === t.f, 'at once'); }
    }
    { const t = mk('Warlord'); t.f.x = 32.5; t.e.retreated = false; t.e.hp = t.e.maxHp * 0.2; t.e.speed = 1.3; let held = true; for (let i = 0; i < 160; i++) { t.s.step(); if (t.e.lock !== t.d.id || (t.e.aim && t.e.aim !== t.d)) held = false; }
      rec('Warlord keeps its lock while it pulls back', held, 'badly hurt, flanker beside it'); }
    { const t = mk('Warlord'); const m2 = window.__mkDrill('Warlord'); m2.buildings.length = 0; const s2 = new window.__Sim(m2); s2.load(t.s.save()); rec('Lock survives save and resume', s2.enemies[0].lock === t.d.id, `target id ${s2.enemies[0].lock}`); }
    // everywhere else nothing changes yet
    { const t = mk('tank', false); t.f.x = 32.5; t.guns(t.f, true); t.run(5); rec('Off the drill, tanks still have no rear', t.s.rearDealt === 0 && t.e.lock === undefined, `rear damage ${t.s.rearDealt}`); }
    rec('Missions and training keep the old rules', !window.__mk().lockOn && !window.__mkSandbox().lockOn, 'lockOn is off there');
    Math.random = r0; return res;
  });
  for (const [ok, n, d] of out) say(ok, n, d);

  // the picker: each target loads, and the choice goes away once the clock starts
  for (const [id, name] of [['tank', 'Tank'], ['turret', 'Turret'], ['Warlord', 'Warlord']]) {
    await p.tap(`[data-cmd=drill-${id}]`); await p.waitForFunction(n => window.game.scene.getScene('world').sim?.enemies[0]?.name === n && document.querySelector('#combat.plan .drill:not([hidden])'), name);
    await p.waitForTimeout(500); if (id !== 'Warlord') await p.screenshot({ path: `/tmp/lock-pick-${id}.png` });
    say(true, `Picker loads the ${name}`, await p.evaluate(() => { const e = window.game.scene.getScene('world').sim.enemies[0]; return `${e.name}, ${e.hp} armor`; }));
  }
  for (const kind of ['Warlord', 'tank']) {
    if (kind === 'tank') { await p.evaluate(() => window.game.scene.getScene('ui').restart()); await p.waitForSelector('#combat.plan .drill:not([hidden])'); await p.tap('[data-cmd=drill-tank]'); await p.waitForFunction(() => window.game.scene.getScene('world').sim.enemies[0].name === 'Tank' && window.game.scene.getScene('world').sim.time === 0); await p.waitForTimeout(500); }
    const st = await p.evaluate(() => {
      const W = window.game.scene.getScene('world'), s = W.sim, [d, f, o] = s.player, e = s.enemies[0];
      const put = (u, x, y, a) => Object.assign(u, { x, px: x, y, py: y, face: a, pface: a, torso: a, ptorso: a });
      put(d, 26.5, 28.5, 0); put(f, 35, 28.5, Math.PI); put(o, 16.5, 32.5, 0); for (const u of [d, f, o]) { u.beh = { ...u.beh, range: 'hold', fallback: 0 }; }
      s.updateVision(); for (let i = 0; i < 10; i++) s.step(); W.selected = [];
      W.cameras.main.stopFollow?.(); W.cameras.main.centerOn((e.x - e.y) * 32 + 56 * 32 + 64, (e.x + e.y) * 16 + 160);
      return { on: s.units.find(u => u.id === e.lock)?.name, hidden: document.querySelector('.drill').hidden };
    });
    await p.waitForTimeout(600); await p.screenshot({ path: `/tmp/lock-icon-${kind}.png` });
    say(st.on === 'Warden', `${kind} on screen locks the nearer Warden`, st.on);
  }
  await p.waitForTimeout(200); say(await p.evaluate(() => document.querySelector('.drill').hidden), 'Picker hides once the clock has started', 'hidden');
  say(!errs.length, 'No page errors', errs.join(' | ') || 'none');
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
