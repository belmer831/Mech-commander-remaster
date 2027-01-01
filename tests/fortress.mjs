import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const { Sim, DT } = (await runnerImport('./src/sim.ts', { configFile: false })).module;
const { TUTS, TUT_LIST, tutSquad, setupTut } = (await runnerImport('./src/tutorials.ts', { configFile: false })).module;
const { blocksJump, placeFortress } = (await runnerImport('./src/fortress/gate.ts', { configFile: false })).module;
const { findPath } = (await runnerImport('./src/path.ts', { configFile: false })).module;
const t = TUTS.fortress, map = t.map(), sim = new Sim(map, tutSquad(t));
setupTut(sim, t, {});
const u = sim.player[0], gate = map.fortress;
assert.equal(map.theme, 'garrison');
assert.ok(!TUT_LIST.includes(t));
assert.equal(TUTS.tut1.map().fortress, undefined);
const row = gate.y * map.w;
const bend = gate.wallSpan[1] - 1, north = gate.returnWing.y;
assert.deepEqual(TUTS.checkpoint.map().fortress.returnWing, gate.returnWing);
const checkTile = (x,y,solid) => {
  const i = y*map.w+x;
  assert.equal(map.blocked[i],solid?1:0);
  assert.equal(map.height[i],solid?3:0);
};

const check = open => {
  for (let x = gate.wallSpan[0]; x < gate.wallSpan[1]; x++) {
    const clear = open && x >= gate.x && x < gate.x + gate.width;
    assert.equal(map.blocked[row + x], clear ? 0 : 1);
    assert.equal(map.height[row + x], clear ? 0 : 3);
  }
  // The former straight extension is now open. Neither arm of the
  // return changes when the leaves open or when a mech crosses the gate.
  for (let y=north; y<=gate.y; y++) checkTile(bend,y,true);
  for (let x=bend+1; x<gate.returnWing.end; x++) {
    checkTile(x,north,true);
    checkTile(x,north+1,false);
    checkTile(x,gate.y,false);
  }
  assert.ok(!map.buildings.some(b=>b.y===north && b.x>bend));
  const h = north+2.5;
  assert.equal(sim.los(bend-.5,h,bend+1.5,h,3),false);
  assert.equal(sim.los(bend+2.5,north-.5,bend+2.5,north+1.5,3),false);
  assert.equal(sim.los(bend+1.5,h,bend+3.5,h,3),true);
  // Water borders the outside of the wall. Crossing the bridge
  // does not open a walking route through either arm or the canal.
  assert.equal(findPath(map,bend-.5,h,bend+1.5,h).length,0);
  assert.ok(findPath(map,bend-.5,gate.y-.5,bend+2.5,north-.5).length);
  assert.ok(findPath(map,bend+1.5,h,bend+3.5,h).length);
  assert.equal(sim.abilityTarget({...u,x:bend-.5,y:h},bend+1.5,h).ok,false);
  // A jump over open water into the east pocket and back is legal.
  const east=bend+2.5, bank=gate.y+4.5, quay=gate.y+.5;
  assert.deepEqual(sim.abilityTarget({...u,x:east,y:bank},east,quay),{x:east,y:quay,ok:true});
  assert.deepEqual(sim.abilityTarget({...u,x:east,y:quay},east,bank),{x:east,y:bank,ok:true});
  assert.ok(blocksJump(gate,{x:bend-.5,y:h},bend+1.5,h));
  assert.ok(blocksJump(gate,{x:bend+2.5,y:north-.5},bend+2.5,north+1.5));
  assert.ok(blocksJump(gate,{x:bend-.5,y:north-.5},bend+1.5,north+1.5));
  assert.ok(blocksJump(gate,{x:bend+1.5,y:gate.y+1.5},bend-.5,gate.y-.5));
  assert.ok(!blocksJump(gate,{x:bend+1.5,y:h},bend+1.5,gate.y+.5));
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

const flat = { w:map.w,h:map.h,blocked:new Uint8Array(map.w*map.h),height:new Uint8Array(map.w*map.h) };
const straight = {...gate,returnWing:undefined};
placeFortress(flat,straight);
assert.equal(flat.height[north*map.w+bend],0);
assert.ok(!blocksJump(straight,{x:bend-.5,y:north+2.5},bend+1.5,north+2.5));
for(const wing of [{y:north,end:map.w+1},{y:gate.y-1,end:map.w},{y:1.5,end:map.w}])
  assert.throws(()=>placeFortress(flat,{...gate,returnWing:wing}),/return needs room/);
assert.equal(flat.fortress,straight);

// The visible profile must never fold back in projection. A hidden
// vertical strip at the rear lip left a tooth on both sides of a join.
const { crown } = await import('../src/fortress/a2.js');
const projected = crown.map(([d,z])=>32*d - 32*Math.sqrt(1.5)*z);
for(let i=1;i<projected.length;i++)assert.ok(projected[i]<projected[i-1]);
console.log('Fortress corner layout, sealed returns and projected rail profile passed');
