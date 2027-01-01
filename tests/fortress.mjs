import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const { Sim, DT } = (await runnerImport('./src/sim.ts', { configFile: false })).module;
const { TUTS, TUT_LIST, tutSquad, setupTut } = (await runnerImport('./src/tutorials.ts', { configFile: false })).module;
const { blocksJump } = (await runnerImport('./src/fortress/gate.ts', { configFile: false })).module;
const { findPath } = (await runnerImport('./src/path.ts', { configFile: false })).module;
const t = TUTS.fortress, map = t.map(), sim = new Sim(map, tutSquad(t));
setupTut(sim, t, {});
const u = sim.player[0], gate = map.fortress;
assert.equal(map.theme, 'garrison');
assert.ok(!TUT_LIST.includes(t));
assert.equal(TUTS.tut1.map().fortress, undefined);
const row = gate.y * map.w;
const check = open => {
  for (let x = gate.wallSpan[0]; x < gate.wallSpan[1]; x++) {
    const clear = open && x >= gate.x && x < gate.x + gate.width;
    assert.equal(map.blocked[row + x], clear ? 0 : 1);
    assert.equal(map.height[row + x], clear ? 0 : 3);
  }
  assert.equal(sim.abilityTarget(u, 15, 24.4).ok, open);
  assert.equal(sim.los(15, 20.4, 15, 24.4, 3), open);
  assert.equal(sim.los(15, 20.4, 15, 24.4, 2), open);
  assert.equal(findPath(map, 15, 20.4, 15, 24.4).length > 0, open);
  assert.ok(blocksJump(gate, { x: 18, y: 20 }, 18, 24));
  assert.ok(blocksJump(gate, { x: 15, y: 24 }, 20, 20));
  assert.ok(!blocksJump(gate, { x: 18, y: 20 }, 12, 20));
};
check(false);
gate.opening = true;
const ticks = Math.round(gate.travel / DT);
for (let i = 1; i < ticks; i++) sim.step(false);
assert.ok(gate.progress > 0 && gate.progress < 1);
check(false);
sim.step(false);
assert.equal(gate.progress, 1);
check(true);
assert.equal(t.map().fortress.progress, 0);
console.log('Gate 07 movement, vision, fire, jump and opening tests passed');
