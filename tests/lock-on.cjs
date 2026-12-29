// Shared target scoring, acquisition and contact loss across all enemy kinds.
// Run node tests/lock-on.cjs against the production preview on 4173.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({executablePath:process.env.CHROME});
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  let bad = 0; const say = (ok, name, d) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${d}`); };
  await p.goto(process.env.URL || 'http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload();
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
    for (const kind of ['Warlord','tank','turret']) {
      const {s,e,d,f,run}=mk(kind);
      rec(kind+' selects the visible bait',e.target===d,d.name);
      // Keep both in the forward arc, with the flanker just one tile farther.
      Object.assign(f,{x:d.x,y:d.y+2.5});run(.2);
      rec(kind+' favors the existing lock before pressure',e.target===d,e.target?.name);
      s.hurt(e,100,f.x,f.y,'player','t',f);run(.1);
      rec(kind+' switches to the heavy hitter',s.pressure(e,f)===5 && e.target===f,e.target?.name);
      f.x=45;run(.1);
      rec(kind+' releases unseen lock immediately',e.target===d && e.lock===d.id,e.target?.name);
      d.x=10;run(.1);
      rec(kind+' has no invisible target',!e.target && !e.aim && !e.lock,'lost both');
      run(3.1);
      rec(kind+' pressure expires',s.pressure(e,f)===0,s.pressure(e,f));
    }
    for(const lock of [true,false]) {
      const {s,e,d,f,run}=mk('Warlord',lock);
      f.x=e.x+4;f.y=e.y;f.torso=Math.PI;
      s.updateVision();
      rec('Rear flanker unseen before firing',!s.enemySees.has(f) && s.canAmbush(f,e),'range '+lock);
      const before=s.rearDealt; s.fire(f,f.weapons[0],e.x,e.y,e);run(.1);
      rec('Opening shot exposes the attacker',s.rearDealt>before && s.enemySees.has(f),'range '+lock);
      d.alive=false;run(.1);
      rec('Destroyed bait can never hold a lock',e.target!==d,'range '+lock);
    }
    for (const [kind,lock,hasRear] of [['turret',true,false],['tank',true,true],['tank',false,false],['Warlord',false,true]]) {
      const {s,e}=mk(kind,lock);
      rec(kind+' rear armor',s.hasRear(e)===hasRear,'range '+lock);
    }
    Math.random = r0; return res;
  });
  for (const [ok, n, d] of out) say(ok, n, d);

  // Replace the formation from Setup and verify the new run starts in Plan.
  const pick = async (id, name) => {
    await p.tap('#combat .drill [data-cmd=sim-set]');
    await p.tap('[data-clear]');
    await p.tap('[data-add="'+id+'"]');
    await p.tap('[data-run]');
    await p.waitForFunction(n => {
      const sim = game.scene.keys.world.sim;
      return sim.enemies.length === 1 && sim.enemies[0].name === n && !sim.time &&
        document.querySelector('#combat.plan .drill') && !document.querySelector('.sim-config');
    }, name);
  };
  for (const [id, name] of [['tank','Light tank'], ['heavy','Heavy tank'], ['turret','Turret'], ['Warlord','Warlord']]) {
    await pick(id, name);
    say(true, `Picker loads the ${name}`, await p.evaluate(() => {
      const e = game.scene.keys.world.sim.enemies[0];
      return `${e.name}, ${e.hp} armor`;
    }));
  }
  for (const kind of ['Warlord', 'tank']) {
    if (kind === 'tank') await pick('tank','Light tank');
    const st = await p.evaluate(() => {
      const W = window.game.scene.getScene('world'), s = W.sim, e = s.enemies[0];
      const d = s.player.find(u=>u.name==='Warden'), [f,o] = s.player.filter(u=>u!==d);
      const put = (u, x, y, a) => Object.assign(u, { x, px: x, y, py: y, face: a, pface: a, torso: a, ptorso: a });
      put(d, e.x+2, e.y+2, Math.PI); put(f, e.x+5, e.y+5, Math.PI); put(o, 34.5, 34.5, Math.PI); for (const u of [d, f, o]) { u.beh = { ...u.beh, range: 'hold', fallback: 0 }; }
      s.updateVision(); for (let i = 0; i < 10; i++) s.step(); W.selected = [];
      W.cameras.main.stopFollow?.(); W.cameras.main.centerOn((e.x - e.y) * 32 + 56 * 32 + 64, (e.x + e.y) * 16 + 160);
      return { on: s.units.find(u => u.id === e.lock)?.name };
    });
    await p.waitForTimeout(600); await p.screenshot({ path: `/tmp/lock-icon-${kind}.png` });
    say(st.on === 'Warden', `${kind} on screen locks the nearer Warden`, st.on);
  }
  say(await p.isVisible('#combat .drill [data-cmd=sim-set]') && !await p.isVisible('.sim-config'),
    'Setup remains accessible without covering combat', 'closed');
  say(!errs.length, 'No page errors', errs.join(' | ') || 'none');
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
