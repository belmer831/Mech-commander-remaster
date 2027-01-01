import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const load = async path => (await runnerImport(path, { configFile: false })).module;
const { DEPLOY_TIME, SEAT, liftFrame, headFrame, floorMuzzle, warningFrame } = await load('./src/checkpoint/sentry.ts');
const { alarmTime, turnSeconds } = await load('./src/checkpoint/alarm.ts');
const { Sim } = await load('./src/sim.ts');
const { TUTS, tutSquad, setupTut } = await load('./src/tutorials.ts');

assert.ok(Math.abs(alarmTime(turnSeconds)-DEPLOY_TIME)<1e-6);
assert.equal(warningFrame(1,true),7);
for (let i=0; i<=800; i++) {
  const frame=warningFrame(i/100,false);
  assert.ok(Number.isInteger(frame) && frame>0 && frame<8);
}
assert.deepEqual(liftFrame(0,0),{plate:8,head:null});
assert.deepEqual(liftFrame(1.724,0),{plate:55,head:null});
assert.deepEqual(liftFrame(1.725,2.2),{plate:SEAT,head:headFrame(0,0)});
for (const yaw of [.7,2.2,-1.9,Math.PI,2*Math.PI+.1]) {
  assert.deepEqual(liftFrame(DEPLOY_TIME,yaw),{plate:SEAT,head:headFrame(yaw,0)});
}
for (let i=0; i<16; i++) {
  const a=i*Math.PI/8;
  assert.equal(headFrame(a,0),57+i*3);
  assert.equal(headFrame(a-2*Math.PI,0),headFrame(a,0));
  for (let k=1; k<=3; k++) assert.equal(headFrame(a,k),105+16*(k-1)+i);
  const full=floorMuzzle(0,0,a,0), back=floorMuzzle(0,0,a,3);
  const dot=(full.x-back.x)*(Math.cos(a)-Math.sin(a)) + 2*(full.y-back.y)*(Math.cos(a)+Math.sin(a));
  assert.ok(dot>0, 'recoil draws the projectile socket toward the drum');
}

const drill=TUTS.checkpoint, sim=new Sim(drill.map(),tutSquad(drill)), state={};
setupTut(sim,drill,state);
const [hatch]=state.checkpoint.hatches;
const cell=Math.floor(hatch.y)*sim.map.w+Math.floor(hatch.x);
const pilot=sim.player[0];
assert.equal(sim.map.blocked[cell],0);
pilot.x=hatch.x;
pilot.y=hatch.y;
hatch.step(sim);
assert.equal(hatch.turningAt,undefined,'a parked mech keeps the hatch closed');
pilot.x+=1;
pilot.jump={tx:hatch.x,ty:hatch.y};
hatch.step(sim);
assert.equal(hatch.turningAt,undefined,'a reserved landing keeps the hatch closed');
pilot.jump=undefined;
hatch.step(sim);
assert.equal(hatch.turningAt,sim.time,'the fixed rim does not reserve the neighboring tile');
assert.equal(sim.map.blocked[cell],1);
sim.time=hatch.turningAt+turnSeconds-.001;
hatch.step(sim);
assert.equal(sim.enemies.length,0,'no targeting or firing until the barrel is extended');
sim.time+=.001;
hatch.step(sim);
hatch.step(sim);
assert.equal(sim.enemies.length,1);
assert.equal(sim.enemies[0].id,hatch.deployed);
assert.equal(sim.enemies[0].group,'checkpoint');
assert.equal(sim.enemies[0].torso,hatch.facing);
assert.equal(sim.map.blocked[cell],0);
console.log('Urban S3 deployment, occupied plates, traverse, recoil and combat handoff passed');
