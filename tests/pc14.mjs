// Run with node tests/pc14.mjs. Use the game's existing compiler to load the pure TS simulation.
import { rolldown } from 'rolldown';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'pc14-regression-'));
try {
  const bundle = await rolldown({input:{drills:'src/range.ts',items:'src/items.ts',projects:'src/discovery/project.ts',sim:'src/sim.ts',garage:'src/campaign.ts'},preserveEntrySignatures:'strict'});
  await bundle.write({dir,format:'es',entryFileNames:'[name].mjs',chunkFileNames:'[name].mjs'});
  await bundle.close();
  const load=name=>import(pathToFileURL(join(dir,name+'.mjs')));
  const {campaign,unlocked,enableExperimentals,unlockMechs,loadoutTons}=await load('garage');
  const {Sim,TICK,chargeFraction}=await load('sim');
  const {fitOptions,equip,startResearch}=await load('projects');
  const {ITEMS,PC14}=await load('items');
  const {makeRange,practiceSquad,scenarioIds,missionExercise,fieldTest}=await load('drills');
  const c=campaign(), id=PC14.id;
  c.salvage=120; c.projects={drum:1};
  assert.equal(unlocked(id),false);
  assert.equal(startResearch(id),false);
  assert.equal(fieldTest(),undefined);
  assert.deepEqual(fitOptions(id),[]);
  enableExperimentals(); enableExperimentals();
  assert.equal(c.salvage,120);
  assert.deepEqual(c.projects,{drum:1});
  assert.equal(c.roster.length,2);
  assert.equal(c.roster[1].loadout[2],'lrm');
  unlockMechs('Warden');
  const m=c.roster.find(m=>m.chassis==='Bastion'), i=c.roster.indexOf(m);
  assert.deepEqual(fitOptions(id).map(o=>[o.i,o.k,o.loc]),[[i,2,'t']]);
  assert(!equip(id,i,0) && !equip(id,0,2));
  m.loadout=['hac','drum','lrm'];
  assert.equal(fitOptions(id)[0].blocked,'Too heavy');
  assert(!equip(id,i,2));
  m.loadout=['drum','drum','lrm'];
  const torso=m.armor.t;
  m.armor.t=0;
  assert(!equip(id,i,2));
  m.armor.t=torso;
  assert(equip(id,i,2));
  assert.deepEqual(m.loadout,['drum','drum',id]);
  assert.equal(loadoutTons(m),28);
  for(const mission of scenarioIds)assert(!practiceSquad(missionExercise(mission)).some(u=>u.loadout.includes(id)));
  assert(equip('lrm',i,2));
  assert.equal(fieldTest(),undefined);
  m.loadout=[null,null,'lrm'];
  assert(equip(id,i,2));
  const before=JSON.stringify(c);
  console.log('PASS  opt-in, mount, weight, repairs, arm preservation, swapping and fixed squads');
  let seed=1117;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  function setup(target='Warlord',live=true) {
    const cfg={...fieldTest(),targets:[target],live};
    const map=makeRange(cfg), sim=new Sim(map,practiceSquad(cfg));
    const p=map.playerStart,t=map.practiceCamp, facing=Math.atan2(t.y-p.y,t.x-p.x);
    for(const u of sim.units)u.face=u.pface=u.torso=u.ptorso=u.team==='player'?facing:facing+Math.PI;
    const b=sim.player.find(u=>u.name==='Bastion'),e=sim.enemies[0],w=b.weapons[0];
    sim.updateVision();
    sim.orderAttack(b,e);
    assert.equal(w.itemId,id);
    for(let j=0;j<500 && !w.charge;j++)sim.step();
    assert(w.charge,'Bastion should be able to close and acquire '+target);
    return {sim,b,e,w};
  }
  const {sim,b,e,w}=setup();
  const start=w.charge.start;
  const wait=ticks=>{for(let j=0;j<ticks;j++)sim.step();};
  wait(18);
  assert.equal(chargeFraction(w,sim.tick),.5);
  assert.equal(b.heat,0);
  const save=sim.save();
  wait(17);
  assert(!e.overloadUntil);
  assert(!sim.events.some(x=>x.particle));
  wait(1);
  assert.equal(b.heat,ITEMS.pc14.heat);
  assert.equal(sim.tick-start,36);
  assert.equal(w.charge,undefined);
  assert.equal(w.t,4.5);
  assert.equal(sim.dealt,ITEMS.pc14.dmg);
  assert.equal(e.overloadUntil,sim.tick+2*TICK);
  assert.equal(sim.events.filter(x=>x.e==='beam' && x.particle && x.hit).length,1);
  const pose=()=>[e.x,e.y,e.face,e.torso,...e.weapons.map(g=>g.t)];
  const frozen=pose();
  wait(39);
  assert.deepEqual(pose(),frozen);
  assert.equal(sim.canUse(e),false);
  wait(1);
  assert.equal(e.overloadUntil,undefined);
  wait(5);
  assert.notDeepEqual(pose(),frozen);
  assert(sim.load(save));
  wait(18);
  assert.equal(sim.enemies[0].overloadUntil,sim.tick+40);
  console.log('PASS  warmup, discharge, mech overload, exact recovery and mid-charge resume');
  for(const cancel of ['rest','stop','hold','lost','heat']){
    const {sim,b,e,w}=setup();
    if(cancel==='rest')sim.setRest(w,true);
    if(cancel==='stop')sim.orderStop(b);
    if(cancel==='hold')sim.setHeld(b,true);
    if(cancel==='lost'){e.x-=12;e.y-=12;sim.step();}
    if(cancel==='heat'){b.heat=150;sim.step();assert(b.shutdown>0);}
    assert(!w.charge && (cancel==='heat'||b.heat===0) && w.t<=0,cancel);
  }
  for(const name of ['heavy','turret']){
    const {sim,e}=setup(name,false);
    for(let n=0;n<36;n++)sim.step();
    assert(sim.events.some(x=>x.e==='beam' && x.particle && x.hit));
    assert.equal(e.overloadUntil,undefined);
  }
  assert.equal(JSON.stringify(c),before);
  console.log('PASS  cancellation, vehicles, turrets and garage isolation');
  {
    const {sim,e,w}=setup('Warlord',false);
    const burst=()=>sim.events.filter(x=>x.e==='beam' && x.particle);
    const advance=n=>{for(let j=0;j<n;j++)sim.step();};
    advance(36);
    assert.equal(burst().length,1);
    const saved=sim.save();
    advance(89);
    assert(!w.charge);
    advance(1);
    assert.equal(w.charge.start,sim.tick);
    advance(35);
    assert.equal(burst().length,1);
    advance(1);
    assert.equal(burst().length,2);
    assert(e.overloadUntil);
    assert(sim.load(saved));
    const enemy=sim.enemies[0];
    assert.equal(enemy.overloadUntil,sim.tick+40);
    advance(40);
    assert(!enemy.overloadUntil);
    console.log('PASS  fixed reload, second charge and mid-overload resume');
  }
} finally { await rm(dir,{recursive:true,force:true}); }
