// Run with node tests/hold-defaults.mjs
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const load = async name => (await runnerImport('./src/' + name + '.ts', {configFile:false})).module;
const { Sim, DT } = await load('sim');
const { makeDrill } = await load('map');
const { campaign, unlockMechs } = await load('campaign');
const { TUTS, tutSquad } = await load('tutorials');
const { PRESETS, presetName } = await load('behavior');

unlockMechs('Bastion', 'Warden');
const { roster } = campaign();
assert.equal(roster.length, 3);
const guard = PRESETS.find(p => p.name === 'Guard').b;
for (const t of Object.values(TUTS)) {
  for (const m of tutSquad(t)) assert.deepEqual(m.beh, guard, t.title + ' ' + m.chassis);
}

// Walk each stock loadout to a tile in range of a stationary target. The
// mech should still fire, even after crossing both retreat thresholds.
for (const m of roster) {
  const map = makeDrill('turret');
  map.spawns[0].x = 22.5;
  const s = new Sim(map, [m]), [u] = s.player, [target] = s.enemies;
  assert.deepEqual(u.beh, guard, u.name);
  assert.equal(u.beh.fallback, 0);
  target.active = true;
  target.hp = target.maxHp = 10000;
  for (const w of target.weapons) w.dmg = 0;
  s.orderMove(u, 17.5, 28.5);
  for (let i = 0; i < 5 / DT && u.path.length; i++) s.step();
  assert.deepEqual([Math.floor(u.x), Math.floor(u.y)], [17, 28], u.name + ' follows the move order');
  const tile = [u.x, u.y];
  let fired = false;
  for (const fraction of [1, .49, .24]) {
    u.hp = u.maxHp * fraction;
    for (const p of Object.values(u.parts)) p.hp = p.max * fraction;
    for (let i = 0; i < 5 / DT; i++) {
      s.events.length = 0;
      s.step();
      fired ||= s.events.some(e => e.e === 'fire' && e.u === u);
      assert.deepEqual([u.x, u.y], tile, u.name + ' holds at ' + fraction);
      assert.ok(!u.fellBack && !u.path.length);
    }
  }
  assert.ok(fired, u.name + ' still fires on its own');
}

// A player-selected preset must still override the default on just that mech.
const saved = roster.map(m => m.chassis === 'Kestrel'
  ? {...m, beh: {...PRESETS.find(p => p.name === 'Sniper').b}} : m);
const sim = new Sim(makeDrill('tank'), saved);
const resumed = new Sim(makeDrill('tank'), roster);
assert.ok(resumed.load(sim.save()));
for (const s of [sim, resumed]) {
  assert.deepEqual(s.player.map(u => presetName(u.beh)), ['Guard', 'Sniper', 'Guard']);
  const scout = s.player.find(u => u.name === 'Kestrel');
  scout.hp = .49 * scout.maxHp;
  s.step();
  assert.ok(scout.fellBack, 'Sniper still enables fallback at half armor');
}
console.log('PASS  Three stock mechs hold and fire, custom profiles and fallback survive reload');
