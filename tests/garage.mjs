import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const { Sim, DT } = (await runnerImport('./src/sim.ts', { configFile: false })).module;
const { TUTS, TUT_LIST, tutSquad, setupTut } = (await runnerImport('./src/tutorials.ts', { configFile: false })).module;
const { garageMap } = (await runnerImport('./src/garage/drill.ts', { configFile: false })).module;

const t = TUTS.garage;
function start(fire = false) {
  const sim = new Sim(garageMap(fire), tutSquad(t)), state = {};
  setupTut(sim, t, state);
  assert.ok(state.reviewed && !TUT_LIST.includes(t), 'a drill is outside campaign progression');
  return { sim, bay: state.garage, pilot: sim.player[0], state };
}
const { sim, bay, pilot, state } = start();
const pad = bay.terminal.pad, ticks = Math.round(3 / DT);
const payouts = [];
function run(n) {
  for (let i = 0; i < n; i++) {
    sim.step(false);
    t.track(sim, state);
    for (const event of sim.events) if (event.e === 'salvage') payouts.push(event.v);
    sim.events.length = 0;
  }
}
function reach({x, y}) {
  sim.orderMove(pilot, x, y);
  for (let i = 0; i < 200 && (pilot.dest || pilot.moving); i++) run(1);
  assert.ok(Math.hypot(pilot.x - x, pilot.y - y) < .3);
}

assert.equal(sim.enemies.length, 0);
assert.ok(!pilot.dest && !bay.open);
reach(pad);
run(10);
assert.ok(bay.terminal.active);
reach({x: pad.x, y: pad.y + 2});
assert.equal(bay.terminal.fraction, 0, 'leaving early cancels the link');
reach(pad);
assert.equal(bay.terminal.fraction, 1 / ticks);
run(ticks - 2);
assert.ok(!bay.open);
run(1);
assert.ok(bay.open && !bay.lift());
run(Math.round(1 / DT));
assert.ok(bay.lift() === 1 && bay.tray() > 0 && bay.tray() < 1);
assert.equal(sim.crates.length, 0, 'the moving pallet is not lootable');
run(ticks);
assert.ok(bay.ready && bay.tray() === 1);
assert.equal(sim.crates.length, 1);
assert.equal(sim.salvage, 0, 'opening the bay pays nothing');
const [gear] = sim.crates;
assert.ok(gear.pallet);
assert.equal(gear.x, bay.origin.x + 1.5);
assert.equal(gear.y, bay.origin.y + 2.75);
const index = Math.floor(gear.y) * sim.map.w + Math.floor(gear.x);
assert.ok(!sim.map.blocked[index] && sim.map.blocked[index - sim.map.w], 'stop just outside the solid bay');
reach(gear);
run(ticks);
assert.ok(bay.collected && bay.open && !bay.ready && bay.tray() === 0);
reach(pad);
run(2 * ticks);
assert.deepEqual(payouts, [30], 'one pickup, even after another link attempt');
assert.equal(sim.salvage, 30);
assert.equal(sim.crates.length, 0);

const live = start(true);
assert.ok(!live.bay.open && !live.bay.collected && !live.pilot.dest);
assert.equal(live.sim.salvage, 0);
assert.equal(live.sim.enemies.length, 1);
assert.equal(live.sim.enemies[0].target, live.pilot);
console.log('Salvage garage: interrupted link, deployment, one pickup, restart and live sentry passed.');
