// The damage ratio counts every way of dealing and taking damage: weapons, jump landings and fuel tanks going up.
// Build, run `npx vite preview --port 4173`, then `node tests/ratio-tally.cjs`.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  try {
    await p.goto('http://localhost:4173/'); await p.waitForFunction(() => window.__Sim && window.__tut);
    const r = await p.evaluate(() => {
      const mk = () => { const s = new window.__Sim(window.__tut.TUTS.tut6.map()); s.dealt = s.taken = 0; s.log = []; return s; };
      const lost = u => u.maxHp - u.hp;
      const fuel = (s, x, y) => { const f = { x, y, w: 1, d: 1, h: 40, kind: 'fuel', hp: 1, maxHp: 1, alive: true, seed: 0, banner: false }; s.map.buildings.push(f); return f; };
      const out = {};
      { const s = mk(), e = s.enemies[0]; fuel(s, Math.floor(e.x) + 1, Math.floor(e.y)); s.hitBuilding(Math.floor(e.x) + 1, Math.floor(e.y), 5, 'player'); out.fuel = [s.dealt, lost(e), s.taken]; }
      { const s = mk(), e = s.enemies[0]; fuel(s, Math.floor(e.x) + 1, Math.floor(e.y)); s.hitBuilding(Math.floor(e.x) + 1, Math.floor(e.y), 5, 'enemy'); out.theirs = [s.dealt, lost(e)]; }
      { const s = mk(), u = s.player[0], h = u.hp; for (const o of s.player.slice(1)) { o.x = 1.5; o.y = 1.5; } fuel(s, Math.floor(u.x) + 1, Math.floor(u.y)); s.hitBuilding(Math.floor(u.x) + 1, Math.floor(u.y), 5, 'player'); out.own = [s.taken, h - u.hp]; }
      { const s = mk(), e = s.enemies[0], k = s.player.find(u => u.ability === 'jump'); for (const u of s.units) u.weapons = []; k.x = e.x - 5; k.y = e.y; e.speed = 0; s.useAbility(k, e.x - 1, e.y); for (let i = 0; i < 60; i++) s.step(); out.jump = [s.dealt, lost(e)]; }
      // the record behind the breakdown names the attacker, how it landed, and survives a save
      { const s = mk(), e = s.enemies[0], u = s.player[0]; s.hurt(e, 10, e.x - Math.cos(e.torso) * 5, e.y - Math.sin(e.torso) * 5, 'player', undefined, u); s.time += 3; s.hurt(u, 7, e.x, e.y, 'enemy', undefined, e);
        const t = new window.__Sim(window.__tut.TUTS.tut6.map()); t.load(s.save()); const n = p => t.log.filter(p).reduce((a, h) => a + h.n, 0);
        out.log = [t.log.length, t.log[0].by.name === u.name && t.log[0].to.name === e.name && t.log[0].how === 'behind', n(h => h.to.team === 'enemy') === s.dealt, n(h => h.to.team === 'player') === s.taken, t.log[1].s - t.log[0].s]; }
      return out;
    });
    console.log(JSON.stringify(r));
    assert.deepEqual(r.fuel, [45, 45, 0]); assert.deepEqual(r.theirs, [0, 45]); assert.deepEqual(r.own, [45, 45]); assert.deepEqual(r.jump, [12, 12]);
    assert.deepEqual(r.log, [2, true, true, true, 3]);
    console.log('PASS  fuel tanks and jump landings count in the damage ratio');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
