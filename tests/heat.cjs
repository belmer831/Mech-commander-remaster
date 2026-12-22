// Headless checks for heat: a stock mech firing non-stop reaches the heat limit in 10-15s and slows down, but none of its guns
// is starved there. Build, run `npx vite preview --port 4173`, then `node tests/heat.cjs`.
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
      let limit = null, max = 0; const early = u.weapons.map(() => 0), late = u.weapons.map(() => 0);
      for (let i = 0; i < 70 * 20; i++) {
        s.step(); max = Math.max(max, u.heat);
        if (limit === null && u.weapons.some(w => w.t <= 0 && s.shotStatus(u, w, e) === 'heat')) limit = i / 20;
        for (const ev of s.events) if (ev.e === 'fire' && ev.u === u && i >= 400) late[u.weapons.indexOf(ev.w)]++;
        s.events.length = 0;
      }
      // share of its normal rate of fire each gun keeps over 50s at the limit
      const kept = u.weapons.map((w, k) => late[k] * w.cd / 50);
      res.push({ name, limit, max, kept: kept.map(k => Math.round(k * 100)), guns: u.weapons.map(w => w.short) });
    }
    return res;
  });
  let bad = 0; const rec = (n, ok, d) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}: ${d}`); };
  for (const r of out) {
    rec(`${r.name} reaches the limit under steady fire`, r.limit !== null && r.limit >= 8 && r.limit <= 17 && r.max <= 100, `after ${r.limit}s, peak heat ${r.max.toFixed(0)}`);
    rec(`${r.name} keeps every gun firing at the limit, slower`, r.kept.every(k => k >= 20 && k <= 95), r.guns.map((g, i) => `${g} ${r.kept[i]}%`).join(', '));
  }
  // the heat bar turns red near the limit
  const bar = hot => p.evaluate(h => { window.game.scene.getScene('world').sim.player[0].heat = h; }, hot).then(() => p.waitForTimeout(300)).then(() => p.evaluate(() => { const h = document.querySelector('#combat .heat'); return h.classList.contains('hot') + ' ' + h.firstElementChild.style.width; }));
  const cool = await bar(50), hot = await bar(92); await p.screenshot({ path: '/tmp/heat.png' });
  rec('Heat bar turns red near the limit', cool.startsWith('false') && hot.startsWith('true'), `${cool} / ${hot}`);
  rec('No page errors', !errs.length, errs.join(' | ') || 'none');
  await b.close(); process.exit(bad ? 1 : 0);
})();
