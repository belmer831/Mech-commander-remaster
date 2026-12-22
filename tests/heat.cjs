// Headless checks for heat: a stock mech firing non-stop is warned, then shuts down after 10-15s and
// restarts by itself; Wait silences its guns and cools it faster than the shutdown would; the portrait HUD shows all of it. Build, run `npx vite preview --port 4173`, then `node tests/heat.cjs`.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await p.click('[data-a="deploy"]'); await p.waitForTimeout(1500);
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
      // Wait: at the warning level, the guns go quiet at once and it cools below 30 sooner than a shutdown lasts; Resume fires again
      s.orderAttack(u, e); u.heat = 75; s.setHeld(u, true); let quiet = 0, cool = null, again = 0;
      for (let i = 0; i < 120; i++) { s.step(); quiet += s.events.filter(v => v.e === 'fire' && v.u === u).length; s.events.length = 0; if (cool === null && u.heat < 30) cool = i / 20; }
      s.setHeld(u, false); for (let i = 0; i < 100; i++) { s.step(); again += s.events.filter(v => v.e === 'fire' && v.u === u).length; s.events.length = 0; }
      res.push({ name, warn, down, up, fired, moved, after, quiet, cool, again });
    }
    return res;
  });
  let bad = 0; const rec = (n, ok, d) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}: ${d}`); };
  for (const r of out) {
    rec(`${r.name} is warned, then shuts down under steady fire`, r.down >= 8 && r.down <= 17 && r.down - r.warn >= 1.5, `warned at ${r.warn}s, down at ${r.down}s`);
    rec(`${r.name} is locked while down, then restarts cooler`, Math.abs(r.up - r.down - 5) < 0.2 && !r.fired && r.moved < 0.01 && r.after <= 55, `${(r.up - r.down).toFixed(1)}s, ${r.fired} shots, moved ${r.moved.toFixed(2)}, heat ${r.after.toFixed(0)}`);
    rec(`${r.name} waiting: guns quiet, cools fast, resumes`, !r.quiet && r.cool !== null && r.cool < 5 && r.again > 0, `${r.quiet} shots waiting, under 30 after ${r.cool}s, ${r.again} shots after Resume`);
  }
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
  const lane = await p.evaluate(() => document.querySelector('#combat .track b').textContent); rec('Plan lane shows the shutdown', /Shut down/.test(lane), lane);
  await p.click('#combat [data-cmd=card1]'); await p.click('#combat [data-cmd=pause]'); await p.waitForTimeout(250);
  const w1 = await hud(); rec('Tapping Wait answers the alert', w1.alerts.length === 1 && await p.evaluate(() => window.game.scene.getScene('world').sim.player[1].held), JSON.stringify(w1.alerts));
  rec('No page errors', !errs.length, errs.join(' | ') || 'none');
  await b.close(); process.exit(bad ? 1 : 0);
})();
