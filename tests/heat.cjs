// Headless checks for heat: a stock mech firing non-stop is warned, then shuts down after sustained fire and
// restarts by itself; Wait silences its guns with normal passive cooling; the portrait HUD shows all of it.
// Torso damage weakens cooling, and single weapons switched off stay quiet and keep a damaged mech running. Build, run `npx vite preview --port 4173`, then `node tests/heat.cjs`.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(1500);
  const out = await p.evaluate(() => {
    const Sim = window.__Sim, res = [];
    for (const name of ['Warden', 'Kestrel', 'Bastion']) {
      const s = new Sim(window.__mkSandbox()); s.updateMission = () => {}; s.map.height.fill(0); s.map.blocked.fill(0);
      for (const o of s.units) if (o.name !== name) { o.alive = false; o.x = o.y = -99; }
      const u = s.player.find(q => q.alive); u.x = u.px = 20; u.y = u.py = 20; u.beh = null;
      const e = s.mech('Raider', 'enemy', 25, 20); e.weapons = []; e.speed = 0; e.hp = e.maxHp = 1e9; for (const l in e.parts) e.parts[l].hp = 1e9;
      s.orderAttack(u, e);
      let warn = null, down = null, up = null, fired = 0, moved = 0;
      for (let i = 0; i < 40 * 20 && up === null; i++) {
        const x = u.x, y = u.y; if (u.shutdown > 0 && down !== null) u.path = [{ x: 30, y: 30 }];
        s.step(); if (u.shutdown > 0) moved += Math.hypot(u.x - x, u.y - y);
        for (const ev of s.events) if (ev.u === u) {
          if (ev.e === 'overheat') warn ??= i / 20; if (ev.e === 'shutdown') down ??= i / 20; if (ev.e === 'restart') up ??= i / 20;
          if (ev.e === 'fire' && down !== null && u.shutdown > 0 && i / 20 > down) fired++;
        }
        s.events.length = 0;
      }
      const after = u.heat;
      // Wait: at the warning level, the guns go quiet at once and cooling remains passive; Resume fires again
      s.orderAttack(u, e); u.heat = 75; s.setHeld(u, true); let quiet = 0, cool = 0, again = 0;
      for (let i = 0; i < 120; i++) { s.step(); quiet += s.events.filter(v => v.e === 'fire' && v.u === u).length; s.events.length = 0; if (!i) cool = (75-u.heat)*20/u.sink; }
      s.setHeld(u, false); for (let i = 0; i < 100; i++) { s.step(); again += s.events.filter(v => v.e === 'fire' && v.u === u).length; s.events.length = 0; }
      res.push({ name, warn, down, up, fired, moved, after, quiet, cool, again });
    }
    return res;
  });
  let bad = 0; const rec = (n, ok, d) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}: ${d}`); };
  for (const r of out) {
    rec(`${r.name} is warned, then shuts down under steady fire`, r.down >= 10 && r.down <= 25 && r.down - r.warn >= 1.5, `warned at ${r.warn}s, down at ${r.down}s`);
    rec(`${r.name} is locked while down, then restarts cooler`, Math.abs(r.up - r.down - 5) < 0.2 && !r.fired && r.moved < 0.01 && r.after <= 55, `${(r.up - r.down).toFixed(1)}s, ${r.fired} shots, moved ${r.moved.toFixed(2)}, heat ${r.after.toFixed(0)}`);
    rec(`${r.name} waiting: guns quiet, normal cooling, resumes`, !r.quiet && Math.abs(r.cool - .85) < .001 && r.again > 0, `${r.quiet} shots waiting, cooling factor ${r.cool}, ${r.again} shots after Resume`);
  }
  // Voluntary vent uses the same movement and firing lock as shutdown, but fully cools the reactor.
  const vent = await p.evaluate(() => {
    const s = new window.__Sim(window.__mkSandbox()); s.updateMission = () => {}; s.map.height.fill(0); s.map.blocked.fill(0);
    const u = s.player[0]; u.beh = null; u.heat = 69;
    const early = s.ventHeat(u); u.heat = 120; const late = s.ventHeat(u);
    u.heat = 119; const route = [{x: u.x+4,y:u.y}]; u.path = route; u.order = 'move';
    const started = s.ventHeat(u), initial = u.heat, duration = u.shutdown, x = u.x, y = u.y;
    let fired = 0, moved = 0;
    while (u.shutdown > 0 && u.alive) { s.think(u); moved += Math.hypot(u.x-x,u.y-y); fired += s.events.filter(v=>v.e==='fire'&&v.u===u).length; s.events.length=0; }
    const after = u.heat, kept = u.path===route, ready = s.canVent(u); u.heat=80; const repeat=s.ventHeat(u);
    const save = s.save(); const loaded = new window.__Sim(window.__mkSandbox()); loaded.load(save);
    const cooldownSaved = loaded.player[0].ventCD > 0;
    return {early, late, started, initial, duration, after, moved, fired, kept, ready, repeat, cooldownSaved};
  });
  rec('Emergency vent only works in the warning window', !vent.early && !vent.late && vent.started, JSON.stringify(vent));
  rec('Vent holds orders, stops movement and fire, then returns to zero heat in 3s', vent.initial===119 && Math.abs(vent.duration-3)<0.01 && vent.after===0 && !vent.moved && !vent.fired && vent.kept, JSON.stringify(vent));
  rec('Vent cannot be spammed; recharge survives mission save', !vent.repeat && vent.cooldownSaved, JSON.stringify(vent));
  // HUD, in Execute with the battle frozen by hand so the states hold still
  await p.click('#combat [data-cmd=mode]'); await p.waitForSelector('#combat:not(.plan)');
  const set = f => p.evaluate(f).then(() => p.waitForTimeout(250));
  const hud = () => p.evaluate(() => ({ alerts: [...document.querySelectorAll('#combat .alerts div')].map(d => d.innerText.replace(/\s+/g, ' ')), cards: [...document.querySelectorAll('#combat article')].map(a => a.className), cooling: !!document.querySelector('#combat article .cooling')?.offsetParent,
    fits: [...document.querySelectorAll('#combat .alerts div, #combat .cooling, #combat .identity')].every(d => d.scrollWidth <= d.clientWidth + 1), above: !document.querySelector('.alerts div') || document.querySelector('.alerts').getBoundingClientRect().bottom <= document.querySelector('#combat footer').getBoundingClientRect().top + 1 }));
  await set(() => { const s = window.game.scene.getScene('world').sim; s.step = () => {}; for (const u of s.player) { u.heat = 20; u.hot = false; } });
  const h0 = await hud(); rec('No alert when cool', !h0.alerts.length && !h0.cooling, JSON.stringify(h0));
  await set(() => { const s = window.game.scene.getScene('world').sim, [a, k] = s.player; k.heat = 82; k.hot = true; a.heat = 88; a.hot = true; a.shutdown = 3.4; });
  for (const [w, h] of [[390, 844], [320, 568]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500);
    const r = await hud(); await p.screenshot({ path: `/tmp/heat-${w}.png` });
    rec(`${w}px: alert names both mechs and the card counts down`, r.alerts.length === 2 && /Kestrel overheating/i.test(r.alerts[0]) && /Warden shut down Back in 4s/i.test(r.alerts[1]) && r.cooling && r.cards[0].includes('shut') && r.cards[1].includes('hot') && r.fits && r.above, JSON.stringify(r));
  }
  await p.setViewportSize({ width: 390, height: 844 }); await p.click('#combat [data-cmd=mode]'); await p.waitForSelector('#combat.plan'); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/heat-plan.png' });
  const ventButton = p.locator('#combat [data-cmd=vent-1]');
  await ventButton.click(); await p.waitForTimeout(250);
  rec('Vent alert button acts on the overheating mech in Plan', await p.evaluate(() => { const [a,k]=window.game.scene.getScene('world').sim.player; return a.ventFrom===undefined && k.ventFrom===82 && k.shutdown>0; }), JSON.stringify(await hud()));
  const gauge = () => p.evaluate(() => document.querySelector('[data-cmd=card1]').parentElement.style.getPropertyValue('--cool'));
  const levels = [await gauge()];
  for (const remaining of [.5, .25, 0]) {
    await p.evaluate(f => {
      const k=window.game.scene.getScene('world').sim.player[1];
      k.shutdown=k.down*f;
      if (!f) k.ventFrom=undefined;
    },remaining);
    await p.waitForTimeout(100);
    levels.push(await gauge());
  }
  rec('Vent gauge drains as the timer counts down',levels.join()==='100%,50%,25%,0%',levels.join());
  await set(() => { const k=window.game.scene.getScene('world').sim.player[1]; k.ventFrom=undefined; k.ventCD=0; k.shutdown=0; k.heat=82; k.hot=true; });
  const lane = await p.evaluate(() => document.querySelector('#combat .track b').textContent); rec('Plan lane shows the shutdown', /Shut down/.test(lane), lane);
  await p.click('#combat [data-cmd=card1]'); await p.click('#combat [data-cmd=pause]'); await p.waitForTimeout(250);
  const w1 = await hud(); rec('Hold Fire keeps the Vent alert available', w1.alerts.length === 2 && await ventButton.isVisible() && await p.evaluate(() => window.game.scene.getScene('world').sim.player[1].holdFire), JSON.stringify(w1.alerts));
  rec('No page errors', !errs.length, errs.join(' | ') || 'none');
  // torso damage: cooling falls, it overheats sooner and stays down longer; with one gun switched off it keeps running
  const torso = await p.evaluate(() => {
    const Sim = window.__Sim, go = (f, rest) => {
      const s = new Sim(window.__mkSandbox()); s.updateMission = () => {}; s.map.height.fill(0); s.map.blocked.fill(0);
      for (const o of s.units) if (o.name !== 'Warden') { o.alive = false; o.x = o.y = -99; }
      const u = s.player.find(q => q.alive); u.x = u.px = 20; u.y = u.py = 20; u.beh = null; u.parts.t.hp *= f; if (rest) s.setRest(u.weapons[1], true);
      const e = s.mech('Raider', 'enemy', 25.3, 20); e.weapons = []; e.speed = 0; e.hp = e.maxHp = 1e9; for (const l in e.parts) e.parts[l].hp = 1e9;
      s.orderAttack(u, e); let down = null, up = null; const shots = [0, 0, 0];
      for (let i = 0; i < 35 * 20; i++) { s.step(); for (const v of s.events) if (v.u === u) { if (v.e === 'shutdown') down ??= i / 20; if (v.e === 'restart') up ??= i / 20; if (v.e === 'fire') shots[u.weapons.indexOf(v.w)]++; } s.events.length = 0; }
      return { cool: s.cooling(u) / u.sink, down, lasted: up - down, shots };
    };
    // armor dropping past half says so once
    const s = new Sim(window.__mkSandbox()), u = s.player[0]; let said = 0; for (let i = 0; i < 9; i++) s.damage(u, u.parts.t.max / 10, 't'); said = s.events.filter(v => v.e === 'cooling' && v.u === u).length;
    // every gun off: silent, and it neither walks up to the enemy nor picks fights
    return { full: go(1), half: go(0.5), off: go(0.5, true), said };
  });
  rec('Torso damage weakens cooling', Math.abs(torso.full.cool - 1) < 0.01 && Math.abs(torso.half.cool - 0.7) < 0.01 && torso.half.down < torso.full.down - 1 && torso.half.lasted > torso.full.lasted + 1, JSON.stringify([torso.full, torso.half]));
  rec('A damaged mech keeps running with its laser switched off', torso.off.down === null && torso.off.shots[1] === 0 && torso.off.shots[0] > 20 && torso.off.shots[2] > 2, JSON.stringify(torso.off));
  rec('Half the torso gone is announced once', torso.said === 1, `${torso.said}`);
  // the buttons: tap a weapon to switch it off and on, hold to read its state; the Systems sheet does the same in Plan
  await set(() => { const s = window.game.scene.getScene('world').sim; for (const u of s.player) { u.heat = 20; u.hot = false; u.shutdown = 0; u.held = false; } const u = s.player[0]; u.heat = 80; u.hot = true; u.parts.t.hp = u.parts.t.max * 0.4; });
  const rest = () => p.evaluate(() => window.game.scene.getScene('world').sim.player[0].weapons.map(w => !!w.rest).join());
  await p.click('#combat [data-cmd=card0]'); await p.waitForTimeout(200);
  rec('Squad bar leaves Select all clear', await p.locator('#combat .squadbar [data-cmd=sys]').count() === 0);
  await p.click('#combat [data-cmd=menu]'); await p.click('#combat [data-cmd=sys]'); await p.waitForTimeout(200); await p.click('#combat [data-cmd=sysgun-1]'); await p.waitForTimeout(200);
  await p.screenshot({ path: '/tmp/guns-sheet.png' }); const sheet = await rest(); await p.click('#combat [data-cmd=close]'); await p.waitForTimeout(150);
  const sub = await p.evaluate(() => document.querySelector('#combat article small').textContent); await p.screenshot({ path: '/tmp/guns-plan.png' });
  rec('Systems sheet switches a weapon off in Plan', sheet === 'false,true,false', sheet + ' ' + sub);
  await p.click('#combat [data-cmd=mode]'); await p.waitForSelector('#combat .guns .rest'); await p.click('#combat [data-cmd=gun-0-2]'); await p.waitForTimeout(150); await p.screenshot({ path: '/tmp/guns-tap.png' });
  const two = await rest(); await p.waitForTimeout(2600); await p.screenshot({ path: '/tmp/guns-390.png' });
  await p.click('#combat [data-cmd=gun-0-1]'); const one = await rest();
  rec('Tapping a weapon switches it off, tapping again on', two === 'false,true,true' && one === 'false,false,true', `${two} -> ${one}`);
  await p.click('#combat [data-cmd=gun-0-0]', { delay: 600 }); await p.waitForTimeout(100);
  rec('Holding a weapon only shows its state', await rest() === one && await p.evaluate(() => document.querySelector('#combat [data-cmd=gun-0-0]').classList.contains('inspect')), await rest());
  await p.setViewportSize({ width: 320, height: 568 }); await p.waitForTimeout(2600); const h3 = await hud(); await p.screenshot({ path: '/tmp/guns-320.png' });
  rec('320px: the damaged mech alert fits', /Cooling \d+%/.test(h3.alerts[0]) && h3.fits, JSON.stringify(h3.alerts));
  rec('No page errors at the end', !errs.length, errs.join(' | ') || 'none');
  await b.close(); process.exit(bad ? 1 : 0);
})();
