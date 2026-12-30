// node tests/roost.mjs
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async n=>(await runnerImport('./src/'+n+'.ts',{configFile:false})).module;
const {Sim,DT}=await load('sim');
const {makeRange,practiceSquad,missionExercise}=await load('range');
const {ROOST,doorPose}=await load('roost');
const c=missionExercise('roost');
function setup(hold=true,trial=false){
  const s=new Sim(makeRange(c),practiceSquad({...c,trial}));
  for(const u of s.player){
    u.face=u.torso=-Math.PI*.75;
    u.holdFire=hold;
  }
  s.updateVision();
  return s;
}
function run(s,seconds){
  for(let i=0;i<Math.round(seconds/DT);i++)s.step();
}
assert.deepEqual(doorPose(0),{drop:0,slide:0,lift:0});
assert.deepEqual(doorPose(.5),{drop:1,slide:0,lift:0});
assert.deepEqual(doorPose(1.8),{drop:1,slide:1,lift:0});
assert.deepEqual(doorPose(3.5),{drop:1,slide:1,lift:1});
assert.deepEqual(doorPose(5.18),{drop:1,slide:0,lift:1});
assert.deepEqual(doorPose(ROOST.seal),{drop:0,slide:0,lift:1});

const s=setup(),u=s.player[0];
run(s,3.3);
assert.equal(s.wing.serial,0);
run(s,.3);
assert.equal(s.wing.serial,1);
const d=s.wing.drones[0], w=u.weapons[0];
const near={...d,x:u.x-3,y:u.y-3};
assert.equal(s.weaponStatus(u,w,near),'ok');
assert.equal(s.weaponStatus(u,{...w,kind:'missile'},near),'blocked');
assert.equal(s.weaponStatus(u,{...w,range:4.3},near),'far','height counts toward range');
run(s,2.5);
assert.equal(s.shots.enemy,4,'two staggered pairs');
assert.equal(s.hits.enemy,4);
assert.equal(s.shots.player,0);
run(s,20);
assert.equal(s.wing.serial,2,'no more than two H3s per Roost');
s.enemies[0].alive=false;
s.wing.drones.length=0;
run(s,12);
assert.equal(s.wing.serial,2);

const passive=setup();
passive.map.passive=true;
run(passive,5);
assert.equal(passive.wing.serial,0);
assert.equal(passive.enemies[0].launchAt,undefined);
const interrupted=setup();
run(interrupted,2);
interrupted.enemies[0].alive=false;
run(interrupted,5);
assert.equal(interrupted.wing.serial,0);

const aa=setup(false);
run(aa,7);
assert.equal(aa.wing.serial,1);
assert.ok(aa.losses.some(l=>l.name==='H3 Hummingbird'));
assert.equal(aa.hits.player,2);
const full=setup(true,true);
run(full,4);
const resumed=setup(true,true);
assert.ok(resumed.load(full.save()));
assert.deepEqual(resumed.wing,full.wing);
run(resumed,2.5);
assert.ok(resumed.shots.enemy>0);
console.log('Roost doors, launch, AA, burst, cap, interruption and restore passed');
