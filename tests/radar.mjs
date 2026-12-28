// node tests/radar.mjs — deterministic checks against the live firing and impact code.
import assert from 'node:assert/strict';
import { rolldown } from 'rolldown';
import { pathToFileURL } from 'node:url';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir=await mkdtemp(join(tmpdir(),'radar-'));
const random=Math.random;
try {
  const bundle=await rolldown({input:{range:'src/range.ts',sim:'src/sim.ts',radar:'src/radar.ts'},preserveEntrySignatures:'strict'});
  await bundle.write({dir,format:'es',entryFileNames:'[name].mjs',chunkFileNames:'[name].mjs'});
  await bundle.close();
  const load=name=>import(pathToFileURL(join(dir,name+'.mjs')));
  const {Sim,DT}=await load('sim');
  const {missionExercise,makeRange,practiceSquad}=await load('range');
  const {linked,RELAY,signalTiles,inSignal}=await load('radar');
  const config=missionExercise('radar');
  const battle=new Sim(makeRange(config),practiceSquad(config));
  const [source,...guards]=battle.enemies;
  assert.equal(source.kind,'radar');
  assert.deepEqual([source.speed,source.maxRange,source.engage,source.weapons.length],[0,0,0,0]);
  assert.equal(battle.enemyCanSee(source,source),false);
  assert.ok(guards.every(e=>linked(battle.units,e)));
  assert.ok(!linked(battle.units,source) && !linked(battle.units,battle.player[0]));
  const tiles=signalTiles(battle.map,[source,source]);
  assert.equal(tiles.length,49);
  assert.equal(tiles.flatMap(t=>t.edges).filter(Boolean).length,36);
  assert.ok(tiles.every(t=>inSignal(source,t)));
  const edge=Math.floor(source.x)+RELAY.radius+1;
  const gun=guards[0];
  Object.assign(gun,{x:edge-.001,y:source.y});
  assert.equal(linked(battle.units,gun),true);
  gun.x=edge;
  assert.equal(linked(battle.units,gun),false);

  // Use an open cross-range lane, with only a single oncoming target.
  const test={course:'range',targets:['radar','turret','Raider','Jackal'],trial:true,fog:false,live:true};
  const sim=new Sim(makeRange(test),practiceSquad(test));
  const [relay,turret,raider,jackal]=sim.enemies;
  const [warden,kestrel,bastion]=sim.player;
  for(const u of sim.enemies)Object.assign(u,{x:22.5,y:32.5});
  Object.assign(relay,{y:30.5});
  const cannon=turret.weapons[0],missiles=raider.weapons.find(w=>w.kind==='missile');
  const laser=jackal.weapons[0];
  const shoot=(u,w,t)=>{sim.projs=[];sim.events=[];sim.fire(u,w,t.x,t.y,t);return sim.projs[0];};
  const cross=(t,v)=>Object.assign(t,{x:28.5,y:32.5,vx:0,vy:v,moving:!!v});
  Math.random=()=>.5;
  cross(warden,warden.speed);
  const shell=shoot(turret,cannon,warden);
  assert.ok(Math.abs(shell.ty-warden.y-6/15*warden.speed*RELAY.shellLead)<1e-6);
  const targetY=shell.ty;
  const second=sim.spawn({type:'radar',x:20.5,y:32.5,group:'extra'});
  assert.equal(shoot(turret,cannon,warden).ty,targetY);
  sim.kill(second);
  shoot(raider,missiles,warden);
  assert.ok(sim.projs[1].ty>sim.projs[0].ty,'launch delay contributes to lead');
  cross(warden,0);
  assert.equal(shoot(turret,cannon,warden).ty,warden.y);
  Math.random=()=>.95;
  shoot(jackal,laser,warden);
  assert.ok(sim.events.find(e=>e.e==='beam').hit);
  sim.kill(relay);
  assert.equal(linked(sim.units,turret),false);
  assert.equal(shell.ty,targetY,'existing shell does not retarget');
  assert.deepEqual(sim.radarFire,{shots:1,hits:1});
  while(!shell.done)sim.moveProj(shell);
  assert.deepEqual(sim.radarFire,{shots:2,hits:2},'in-flight shells retain their original link status');
  shoot(jackal,laser,warden);
  assert.ok(!sim.events.find(e=>e.e==='beam').hit);
  Math.random=()=>.5;
  cross(warden,warden.speed);
  assert.equal(shoot(turret,cannon,warden).ty,warden.y);

  // Even a linked direct-fire shot aimed at a covered part is intercepted.
  const live=sim.spawn({type:'radar',x:20.5,y:32.5,group:'extra'});
  // Isolate dispersion from movement. Identical rolls must be 30% tighter.
  cross(warden,0);
  Math.random=()=>.9;
  const dx=shoot(turret,cannon,warden).tx-warden.x;
  live.alive=false;
  assert.ok(Math.abs(dx-(shoot(turret,cannon,warden).tx-warden.x)*RELAY.spread)<1e-6);
  live.alive=true;
  cross(warden,warden.speed);
  const wall=32*sim.map.w+27;
  sim.map.height[wall]=2;
  sim.map.blocked[wall]=1;
  Math.random=()=>.99;
  const blocked=shoot(turret,cannon,warden);
  assert.deepEqual([blocked.tx,blocked.ty,blocked.loc],[27.5,32.5,undefined]);
  sim.map.height[wall]=sim.map.blocked[wall]=0;
  console.log('PASS relay footprint, overlapping fields, lead, beam threshold, shutdown and cover');

  // Same weapon, position and random seeds. Resolve each shell in real ticks.
  function sample(t,v,online,turn=false) {
    live.alive=online;
    let seed=123;
    Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    for(const p of sim.player)p.y=38;
    sim.hits.enemy=sim.shots.enemy=0;
    const gun={...cannon,dmg:0};
    for(let n=0;n<2000;n++){
      cross(t,v);
      const p=shoot(turret,gun,t);
      let tick=0;
      while(!p.done){
        if(tick++) t.y+=v*DT*(turn?-1:1);
        sim.moveProj(p);
      }
    }
    return sim.hits.enemy/sim.shots.enemy;
  }
  for(const t of [warden,kestrel,bastion]){
    const base=sample(t,t.speed,false),boost=sample(t,t.speed,true),reverse=sample(t,t.speed,true,true);
    console.log(t.name,'at 6 tiles', {base,boost,reverse});
    assert.ok(boost>base && reverse<boost);
  }
  assert.equal(sample(warden,0,true),sample(warden,0,false));
  console.log('PASS 6-tile crossing, stationary and reversal trials');
} finally {
  Math.random=random;
  await rm(dir,{recursive:true,force:true});
}
