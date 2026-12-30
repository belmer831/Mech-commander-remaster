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
  const bundle=await rolldown({input:{range:'src/range.ts',sim:'src/sim.ts',radar:'src/radar.ts',
    art:'src/radarArt.ts',iso:'src/iso.ts'},preserveEntrySignatures:'strict'});
  await bundle.write({dir,format:'es',entryFileNames:'[name].mjs',chunkFileNames:'[name].mjs'});
  await bundle.close();
  const load=name=>import(pathToFileURL(join(dir,name+'.mjs')));
  const {Sim,DT}=await load('sim');
  const {missionExercise,makeRange,practiceSquad}=await load('range');
  const {linked,RELAY,signalTiles,inSignal,powered}=await load('radar');
  const {fieldGeometry,servingStation}=await load('art');
  const {toWorld}=await load('iso');
  const config=missionExercise('radar');
  const battle=new Sim(makeRange(config),practiceSquad(config));
  const [source,left,right,postA,postB]=battle.enemies;
  const guards=[left,right];
  assert.equal(battle.player.length,1);
  assert.equal(battle.map.walls.length,0);
  assert.equal(RELAY.radius,8);
  assert.ok(!guards.some(g=>inSignal(source,g)));
  for(const post of [postA,postB])assert.equal(signalTiles(battle.map,[post]).length,81);
  assert.ok(inSignal(postA,{x:postA.x+5,y:postA.y}));
  assert.ok(!inSignal(postA,{x:postA.x+5,y:postA.y+1}));
  assert.ok([postA,postB].every(p=>p.weapons.length===0 && p.speed===0 && p.hp===18));
  postA.signalOff=true;
  const states=()=>guards.map(g=>linked(battle.units,g));
  assert.deepEqual(states(),[false,true]);
  source.signalOff=true;
  assert.deepEqual(states(),[false,false]);
  source.signalOff=false;
  assert.deepEqual(states(),[false,true]);
  postA.signalOff=false;
  assert.equal(source.kind,'radar');
  assert.deepEqual([source.speed,source.maxRange,source.engage,source.weapons.length],[0,0,0,0]);
  assert.equal(battle.enemyCanSee(source,source),false);
  assert.ok(guards.every(e=>linked(battle.units,e)));
  assert.ok(!linked(battle.units,source) && !linked(battle.units,battle.player[0]));
  const tiles=signalTiles(battle.map,[source,source]);
  assert.equal(tiles.length,197);
  assert.equal(tiles.flatMap(t=>t.edges).filter(Boolean).length,68);
  assert.ok(tiles.every(t=>inSignal(source,t)));
  // The larger footprints overlap. Every lit tile receives exactly one bonus.
  const network=[source,postA,postB], lit=signalTiles(battle.map,network);
  assert.ok(lit.length<197+2*81);
  const unique=new Set(lit.map(t=>t.x+t.y*battle.map.w));
  assert.equal(unique.size,lit.length);
  assert.equal(servingStation(network,left),postA);
  assert.equal(servingStation(network,right),postB);
  assert.equal(servingStation([source,postB],left),undefined);
  assert.equal(servingStation(network,{...left,team:'player'}),undefined);
  // Project each stripe back onto the grid. Every powered tile must be
  // marked, without bridging gaps between fields or crossing missing ground.
  function checkHatch(map,stations) {
    const tiles=signalTiles(map,stations);
    const expected=new Set(tiles.map(t=>t.x+t.y*map.w)),marked=new Set();
    for(const [a,b] of fieldGeometry(tiles).hatch) {
      assert.ok(a.x<b.x && Math.abs(a.x+a.y-b.x-b.y)<1e-6);
      for(let x=a.x+.5;x<b.x;x++) {
        const p=toWorld(x,a.y+a.x-x);
        marked.add(Math.floor(p.x)+map.w*Math.floor(p.y));
      }
    }
    assert.deepEqual(marked,expected);
  }
  checkHatch(battle.map,network);
  checkHatch(battle.map,[source,postB]);
  checkHatch(battle.map,[]);
  const island=new Uint8Array(56*56).fill(1);
  island[10+10*56]=0;
  checkHatch({w:56,h:56,island},[{x:10,y:10},{x:24,y:52}]);
  assert.deepEqual(fieldGeometry(signalTiles(battle.map,[...network,postA])),fieldGeometry(lit));
  console.log('PASS hatch coverage, overlaps, gaps and signal recipients');
  for(let y=0;y<battle.map.h;y++)for(let x=0;x<battle.map.w;x++){
    assert.equal(linked(battle.units,{...left,x:x+.5,y:y+.5}),unique.has(x+y*battle.map.w));
  }
  for(const hubFirst of [true,false]) {
    const s=new Sim(makeRange(config),practiceSquad(config));
    const [hub,a,b,pa,pb]=s.enemies;
    s.spawn({type:'radar',x:18.5,y:30.5,group:'extra',network:'other'});
    const other=s.spawn({type:'radar',x:19.5,y:30.5,group:'support',satelliteOf:'other'});
    if(!hubFirst){
      s.damage(pa,pa.hp);
      assert.equal(linked(s.units,a),false);
      assert.equal(linked(s.units,b),true);
      assert.ok(powered(s.units,hub));
      s.updateMission();
      assert.equal(s.objectives[0].prog,0);
    }
    s.damage(hub,hub.hp);
    assert.equal(linked(s.units,a)||linked(s.units,b),false);
    assert.ok(powered(s.units,other));
    assert.equal(pb.offline,true);
    assert.equal(s.losses.length,hubFirst?1:2);
    assert.equal(s.crates.length,0);
    s.updateMission();
    assert.equal(s.objectives[0].prog,1);
  }
  // Run the exact observation drill with identical seeds and different signal states.
  function watch(off) {
    let seed=7;
    Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    const c={...config,watch:true},s=new Sim(makeRange(c),practiceSquad(c));
    const [w]=s.player;
    w.face=w.pface=w.torso=w.ptorso=3*Math.PI/4;
    for(const u of s.enemies)u.face=u.pface=u.torso=u.ptorso=Math.PI/4;
    s.enemies[0].signalOff=off;
    let min=w.x,max=w.x;
    for(let t=0;t<180/DT;t++) {
      s.step();s.events=[];
      min=Math.min(min,w.x);max=Math.max(max,w.x);
    }
    assert.ok(max-min>5 && w.loop && w.hp===w.maxHp && !s.result);
    assert.equal(s.shots.player,0);
    assert.ok(s.shots.enemy>100);
    assert.equal(s.radarFire.shots,off?0:s.shots.enemy);
    console.log(off?'Unlinked':'Linked',s.hits.enemy,'/',s.shots.enemy);
    return s.hits.enemy/s.shots.enemy;
  }
  assert.ok(watch(false)>watch(true));
  console.log('PASS linked posts, hub shutdown, independent networks and observation drill');

  const edge=Math.floor(source.x)+RELAY.radius+1;
  const gun=guards[0];
  Object.assign(gun,{x:edge-.001,y:source.y});
  assert.equal(linked(battle.units,gun),true);
  gun.x=edge;
  assert.equal(linked(battle.units,gun),false);

  // Use an open cross-range lane, with only a single oncoming target.
  const test={course:'range',targets:['radar','turret','Raider','Jackal'],trial:true,fog:false,live:true};
  const roster=practiceSquad(test);
  roster[2].loadout=[null,null,'lrm'];
  const range=new Sim(makeRange(test),roster);
  const heavy=range.player[2],lrm=heavy.weapons[0];
  assert.deepEqual([lrm.min,lrm.range,heavy.maxRange],[4,14,14]);
  const reach=d=>range.weaponStatus(heavy,lrm,{x:heavy.x-d,y:heavy.y,b:null});
  assert.deepEqual([3.99,4,13,14,14.01].map(reach),['near','ok','ok','ok','far']);
  heavy.maxRange=lrm.range=13;heavy.engage=11.7;
  assert.ok(range.load(range.save()));
  const saved=range.player[2];
  assert.deepEqual([saved.weapons[0].range,saved.maxRange,saved.engage],[14,14,12.6]);
  console.log('PASS LRM limits, weapon status and saved reach');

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
