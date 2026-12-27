// Headless checks for the reload variance: matching weapons fire slightly apart (never on the same tick), every reload is
// within 5% of the catalog time, and the average rate of fire is unchanged. Build, run `npx vite preview --port 4173`, then
// `node tests/weapon-stagger.cjs`.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(1500);
  const out = await p.evaluate(() => {
    const Sim = window.__Sim, res = [];
    for (const [name, over] of [['Kestrel', false], ['Bastion', false], ['Bastion', true]]) {
      const r = { name: name + (over ? ' overcharged' : ''), same: 0, first: [], gaps: [], iv: [], k: over ? 2 : 1 };
      for (let run = 0; run < 40; run++) {
        const s = new Sim(window.__mkSandbox()); s.updateMission = () => {}; s.map.height.fill(0); s.map.blocked.fill(0);
        for (const o of s.units) if (o.name !== name) { o.alive = false; o.x = o.y = -99; }
        const u = s.player.find(q => q.alive); u.x = u.px = 20; u.y = u.py = 20; u.face = u.torso = 0; u.beh = null;
        const e = s.mech('Raider', 'enemy', 24, 20); e.weapons = []; e.speed = 0; e.hp = e.maxHp = 1e9; for (const l in e.parts) e.parts[l].hp = 1e9;
        const pair = u.weapons.filter(w => w.name === u.weapons[0].name), at = pair.map(() => []);
        for (const w of u.weapons) w.t = -5; // both long since ready, as after a walk between fights
        s.orderAttack(u, e);
        for (let i = 0; i < 20 * 12; i++) {
          u.heat = 0; if (over) u.over = 5; s.step();
          for (const ev of s.events) if (ev.e === 'fire' && ev.u === u) { const n = pair.indexOf(ev.w); if (n >= 0) at[n].push(i); }
          s.events.length = 0;
        }
        r.cd = pair[0].cd; r.same += at[0].filter(t => at[1].includes(t)).length;
        r.first.push(Math.abs(at[0][0] - at[1][0]) / 20);
        for (const t of at[0]) r.gaps.push(Math.min(...at[1].map(q => Math.abs(q - t))) / 20);
        for (const a of at) for (let i = 1; i < a.length; i++) r.iv.push((a[i] - a[i - 1]) / 20);
      }
      res.push(r);
    }
    return res;
  });
  let bad = 0; const rec = (n, ok, d) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}: ${d}`); };
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length, f = v => v.toFixed(3);
  for (const r of out) {
    const cd = r.cd / r.k;
    rec(`${r.name}: the pair never fires on the same tick`, r.same === 0 && r.gaps.length > 100, `${r.same} of ${r.gaps.length} shots, ${f(avg(r.gaps))}s apart on average, ${f(Math.max(...r.gaps))}s at most`);
    rec(`${r.name}: opening shots are a touch apart`, Math.max(...r.first) <= 0.25, `${f(Math.min(...r.first))} to ${f(Math.max(...r.first))}s`);
    // a reload can also stretch by the gap when both come up on the same tick, and by up to a tick from rounding either way
    rec(`${r.name}: reloads vary by about 5%`, new Set(r.iv).size > 1 && Math.min(...r.iv) >= cd * 0.95 - 0.051 && Math.max(...r.iv) <= cd * 1.055 + 0.251, `${f(Math.min(...r.iv))} to ${f(Math.max(...r.iv))}s around ${f(cd)}s`);
    rec(`${r.name}: average rate of fire is unchanged`, Math.abs(avg(r.iv) / cd - 1) < 0.04, `${f(avg(r.iv))}s against ${f(cd)}s`);
  }
  rec('No page errors', !errs.length, errs.join(' | ') || 'none');
  await b.close(); process.exit(bad ? 1 : 0);
})();
