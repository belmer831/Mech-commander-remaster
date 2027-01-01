import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const { Sim, DT } = (await runnerImport('./src/sim.ts', { configFile: false })).module;
const { TUTS, TUT_LIST, tutSquad, setupTut } = (await runnerImport('./src/tutorials.ts', { configFile: false })).module;
const t = TUTS.terminal, s = new Sim(t.map(), tutSquad(t)), st = {};
setupTut(s, t, st);
const [u] = s.player, g = st.garage, pad = g.terminal.pad;
const ticks = Math.round(3 / DT);
assert.ok(!TUT_LIST.includes(t) && st.reviewed);
assert.equal(s.map.blocked[(Math.floor(pad.y)-1) * s.map.w + Math.floor(pad.x)], 1);
assert.equal(s.map.blocked[Math.floor(pad.y) * s.map.w + Math.floor(pad.x)], 0);
function run(n) {
  for (let i = 0; i < n; i++) {
    s.step(false);
    t.track(s, st);
    s.events.length = 0;
  }
}
function reach(x, y) {
  s.orderMove(u, x, y);
  for (let i = 0; i < 200 && (u.dest || u.moving); i++) run(1);
  assert.ok(Math.hypot(u.x-x, u.y-y) < .3);
}
reach(pad.x+1, pad.y-1);
run(ticks+5);
assert.equal(g.terminal.fraction, 0, 'standing alongside the screen cannot start a link');
reach(pad.x, pad.y);
run(15);
assert.ok(g.terminal.active && !g.open);
reach(pad.x, pad.y+2);
assert.equal(g.terminal.fraction, 0, 'departure cancels an incomplete hold');
reach(pad.x, pad.y);
assert.equal(g.terminal.fraction, 1/ticks, 'first stationary tick');
run(ticks-2);
assert.ok(!g.open);
run(1);
assert.ok(g.open && g.terminal.complete);
assert.ok(Math.abs(Math.sin(u.face)+1) < .02, 'idle pilot faces the screen');
run(2*ticks);
assert.equal(g.lift, 1, 'staying on the tile does not toggle again');
reach(pad.x, pad.y+2);
reach(pad.x, pad.y);
run(ticks*2);
assert.ok(!g.open && g.lift===0);
console.log('Terminal approach, cancellation, timing, orientation and re-entry passed');
