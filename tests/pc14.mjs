// Run with node tests/pc14.mjs. Use the game's existing compiler to load the pure TS simulation.
import { rolldown } from 'rolldown';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'pc14-regression-'));
try {
  const bundle = await rolldown({input:{air:'src/airRaid.ts',drills:'src/range.ts',items:'src/items.ts',projects:'src/discovery/project.ts',sim:'src/sim.ts',garage:'src/campaign.ts'},preserveEntrySignatures:'strict'});
  await bundle.write({dir,format:'es',entryFileNames:'[name].mjs',chunkFileNames:'[name].mjs'});
  await bundle.close();
  const load=name=>import(pathToFileURL(join(dir,name+'.mjs')));
  const {campaign,unlocked,enableExperimentals,unlockMechs,loadoutTons}=await load('garage');
  const {Sim,TICK,chargeFraction}=await load('sim');
  const {fitOptions,equip,startResearch}=await load('projects');
  const {ITEMS,PC14}=await load('items');
  const {makeRange,practiceSquad,scenarioIds,missionExercise,fieldTest,defaultExercise,practiceDraft,selectExercise}=await load('drills');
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
  // Start from the mission list, without going through the PC-14 shortcut.
  const deployed=cfg=>{
    const sim=new Sim(makeRange(cfg),practiceSquad(cfg));
    assert.deepEqual(sim.player.map(u=>[u.name,u.weapons.map(w=>w.itemId)]),
      c.roster.map(r=>[r.chassis,r.loadout.filter(Boolean)]),cfg.mission??cfg.course);
    assert(sim.player.every(u=>u.hp===u.maxHp));
    return sim;
  };
  const fitted=JSON.stringify(c);
  for(const mission of scenarioIds) {
    const cfg=missionExercise(mission);
    const sim=deployed(cfg);
    sim.damage(sim.player[i],11,'t');
    sim.roster[i].loadout[2]=null;
    deployed(cfg);
    assert.equal(JSON.stringify(c),fitted);
  }
  const radar=missionExercise('radar');
  const watch={...radar,watch:true};
  const demo=new Sim(makeRange(watch),practiceSquad(watch));
  assert.deepEqual(demo.player.map(u=>[u.name,u.weapons.length]),[['Warden',0]]);
  deployed(radar);
  selectExercise({...defaultExercise(),trial:true});
  assert.equal(practiceDraft(true).trial,true,'keep explicit training squad during a drill');
  deployed(practiceDraft(false));
  selectExercise();
  assert(equip('lrm',i,2));
  assert.equal(fieldTest(),undefined);
  deployed(missionExercise('sentry'));
  m.loadout=[null,null,'lrm'];
  assert(equip(id,i,2));
  const before=JSON.stringify(c);
  let seed=1117;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const scored=deployed(missionExercise('sentry'));
  scored.orderAttack(scored.player[i],scored.enemies[0]);
  for(let n=0;n<500 && !scored.events.some(e=>e.particle);n++)scored.step();
  assert.ok(scored.events.some(e=>e.e==='beam' && e.particle && e.team==='player'),'Bastion fires the PC-14 in normal scored combat');
  assert.equal(JSON.stringify(c),before);
  console.log('PASS  fitting, garage loadouts on all missions and retries, radar demo, practice and swapping');
  seed=1117;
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
  wait(15);
  assert.equal(chargeFraction(w,sim.tick),.5);
  assert.equal(b.heat,0);
  const save=sim.save();
  wait(14);
  assert(!e.overloadUntil);
  assert(!sim.events.some(x=>x.particle));
  wait(1);
  assert.equal(b.heat,ITEMS.pc14.heat);
  assert.equal(sim.tick-start,30);
  assert.equal((sim.tick-start)/TICK,1.5);
  assert.equal(w.charge,undefined);
  assert.equal(w.t,4.5);
  assert.equal(ITEMS.pc14.dmg,117);
  assert.equal(sim.dealt,117);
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
  wait(15);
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
    for(let n=0;n<30;n++)sim.step();
    assert(sim.events.some(x=>x.e==='beam' && x.particle && x.hit));
    assert.equal(e.overloadUntil,undefined);
  }
  assert.equal(JSON.stringify(c),before);
  console.log('PASS  cancellation, vehicles, turrets and garage isolation');
  {
    const {sim,e,w}=setup('Warlord',false);
    const burst=()=>sim.events.filter(x=>x.e==='beam' && x.particle);
    const advance=n=>{for(let j=0;j<n;j++)sim.step();};
    advance(30);
    assert.equal(burst().length,1);
    const saved=sim.save();
    advance(89);
    assert(!w.charge);
    advance(1);
    assert.equal(w.charge.start,sim.tick);
    advance(29);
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
  // A full-power front hit can kill a light mech via spill damage.
  // Force the impact location, leaving the normal charge and damage code intact.
  for (const [name,torso,arm,leg] of [['Jackal',0,0,3],['Raider',0,48,58],['Warlord',43,128,138]]) {
    for (const [loc,left] of Object.entries({t:torso,la:arm,ra:arm,ll:leg,rl:leg})) {
      const {sim,b,e}=setup(name,false);
      sim.rollLoc=()=>loc;
      for(const u of sim.player) if(u!==b)sim.setHeld(u,true);
      for(let i=0;i<30;i++)sim.step();
      assert.ok(sim.events.some(ev=>ev.e==='beam' && ev.particle && ev.hit),name+' '+loc);
      assert.equal(e.parts.t.hp,left,name+' '+loc+' torso after spill');
      assert.equal(e.alive,left>0);
      assert.equal(e.overloadUntil,left ? sim.tick+2*TICK : undefined);
      if (left) {
        for(let i=0;i<40;i++)sim.step();
        assert.equal(e.overloadUntil,undefined);
      }
    }
  }
  console.log('PASS  all 15 frontal hit locations, overload on survivors only');
  {
    // A manual D7 lock supersedes the ground order without inheriting an
    // existing charge. Follow the same moving aircraft until discharge.
    const {beginRun}=await load('air');
    const {sim,b,w,e}=setup('Warlord',false);
    assert.equal(w.charge.target,e.id);
    for(const u of sim.player) if(u!==b)sim.setHeld(u,true);
    const raid=sim.raid=beginRun(sim,b.x-4.8,b.x+25,b.y-4,0);
    const drone=raid.drones[0];
    // The returning flight starts beyond Bastion's own sight. Kestrel
    // supplies the contact while Bastion turns from the ground target.
    const scout=sim.player.find(u=>u.name==='Kestrel');
    Object.assign(scout,{x:b.x-3,y:b.y-2,face:Math.PI,torso:Math.PI});
    raid.locks[b.id]=drone.id;
    b.face=b.torso=Math.atan2(drone.y-b.y,drone.x-b.x);
    sim.step();
    assert.equal(w.charge.target,drone.id);
    const start=w.charge.start;
    for(let i=0;i<29;i++)sim.step();
    assert.equal(w.charge.start,start);
    assert.equal(raid.rounds.length,0);
    sim.step();
    assert.equal(raid.rounds[0].drone,drone.id);
    assert.equal(w.t,4.5);
    assert.equal(w.charge,undefined);
    assert.equal(e.overloadUntil,undefined);
    assert.equal(e.hp,e.maxHp);
    raid.locks[b.id]=raid.drones[1].id;
    sim.orderStop(b);
    assert.equal(raid.locks[b.id],undefined);
    console.log('PASS  PC-14 ground-to-air retargeting, D7 interception and Stop');
  }
} finally { await rm(dir,{recursive:true,force:true}); }
