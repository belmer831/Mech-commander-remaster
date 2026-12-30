// Run with node tests/range.mjs. Use the game's existing compiler to load the pure TS simulation.
import { rolldown } from 'rolldown';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'sim-regression-'));
try {
  const bundle = await rolldown({input:{drills:'src/range.ts',scoring:'src/rangeScore.ts',report:'src/sandboxReport.ts',sim:'src/sim.ts',garage:'src/campaign.ts'},preserveEntrySignatures:'strict'});
  await bundle.write({dir,format:'es',entryFileNames:'[name].mjs',chunkFileNames:'[name].mjs'});
  await bundle.close();
  const load=name=>import(pathToFileURL(join(dir,name+'.mjs')));
  const {campaign,unlockMechs}=await load('garage'), {Sim}=await load('sim');
  const {courses,targetNames,makeRange,practiceSquad,exercise,missionExercise,scenarioIds,scenarios,selectExercise,opposition}=await load('drills');
  let seed = 7;
  const random=Math.random;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const garage=campaign();
  garage.roster[0].armor.t=4;
  garage.salvage=46;
  garage.projects={drum:2};
  let checks=0;
  for(const size of [1,2,3]){
    if(size===2)unlockMechs('Bastion');
    const trial=size===3;
    const saved=JSON.stringify(garage);
    for (const course of Object.keys(courses)) for (const target of Object.keys(targetNames))
    for (const fog of [false,true]) for (const live of [false,true]) {
      const c={course,targets:[target],trial,fog,live}, squad=practiceSquad(c);
      if(size===2) assert.deepEqual(squad[1].loadout,[null,null,'lrm']);
      const sim=new Sim(makeRange(c),squad);
      sim.updateVision();
      assert.equal(sim.player.length,size);
      assert.equal(sim.canPing(),fog);
      for(const u of sim.units){
        u.face=u.pface=u.torso=u.ptorso=Math.atan2(sim.map.spawns[0].y-sim.map.playerStart.y,sim.map.spawns[0].x-sim.map.playerStart.x)+(u.team==="player"?0:Math.PI);
        assert.equal(u.hp,u.maxHp);
        assert.equal(sim.map.blocked[Math.floor(u.y)*sim.map.w+Math.floor(u.x)],0);
      }
      const t=sim.enemies[0];
      for(const u of sim.player)assert.ok(sim.dist(u,t)>15);
      for(let i=0;i<100;i++)sim.step();
      assert.equal(sim.shots.enemy+sim.shots.player,0,'Shots before approach');
      assert.equal(t.x,sim.map.spawns[0].x);
      assert.equal(t.y,sim.map.spawns[0].y);
      for (const u of sim.player)sim.orderAttack(u,t);
      for(let i=0;i<20*450 && !sim.result;i++){sim.step();sim.events.length=0;}
      if(!live){
        assert.equal(sim.taken,0);assert.equal(sim.shots.enemy,0);
        assert.equal(t.x,sim.map.spawns[0].x);assert.equal(t.y,sim.map.spawns[0].y);
      }
      if(target==='radar')assert.equal(sim.shots.enemy,0);
      else if(live)assert.ok(sim.shots.enemy>0,JSON.stringify(c));
      assert.ok(sim.result,JSON.stringify(c));
      if(!live)assert.equal(sim.result,'win',JSON.stringify(c));
      assert.equal(JSON.stringify(garage),saved);
      checks++;
    }
  }
  console.log('PASS',checks,'terrain, enemy, roster, fire and vision combinations.');
  const {bestScore,scoreParts,finishScore}=await load('scoring');
  const {recordRun,loadRuns,resetRuns,lastFlight}=await load('report');
  globalThis.localStorage={
    setItem(k,v){this[k]=String(v);},getItem(k){return this[k]??null;},removeItem(k){delete this[k];}
  };
  const baseline=JSON.stringify(garage);
  const create=c=>{
    const s=new Sim(makeRange(c),practiceSquad(c));
    const {playerStart:p,spawns:[t]}=s.map;
    const facing=Math.atan2(t.y-p.y,t.x-p.x);
    for(const u of s.units)u.face=u.pface=u.torso=u.ptorso=facing+(u.team==='player'?0:Math.PI);
    s.updateVision();
    return s;
  };
  const liveEnemies=s=>s.enemies.filter(t=>t.alive);
  const tick=s=>{s.step();s.events.length=0;};
  function checkWaves(c){
    const s=create(c),groups=opposition(c);
    const total=groups.flat().length;
    let kills=0;
    s.damage(s.player[0],1,'t');
    const hp=s.player[0].hp;
    for (const [i,group] of groups.entries()) {
      assert.equal(s.rangeWave,i+1);
      assert.equal(s.rangeCountdown,0);
      assert.equal(s.objectives[0].need,total);
      assert.equal(s.result,null);
      assert.equal(s.player[0].hp,hp);
      const targets=liveEnemies(s).filter(t=>!t.satelliteOf);
      assert.deepEqual(targets.map(t=>t.name),group.map(t=>targetNames[t]));
      for(const t of targets){
        assert.equal(s.map.blocked[Math.floor(t.y)*s.map.w+Math.floor(t.x)],0);
        for(const other of s.units)if(other.alive&&other!==t)assert.ok(s.dist(other,t)>=1.29);
        if(t.kind==='tank')assert.deepEqual([t.hp,t.speed,t.weapons[0].dmg],t.cls==='Light'?[150,2,7]:[240,1.5,15]);
        s.kill(t);kills++;
      }
      tick(s);
      assert.equal(s.objectives[0].prog,kills);
      assert.equal(scoreParts(s).combat,kills*1000);
      if(kills<total){
        // Occupy the entrance between waves. Arrivals must never stack on a player.
        Object.assign(s.player[0], {x:targets[0].x,y:targets[0].y});
        assert.equal(s.rangeCountdown,80);
        for(let k=0;k<79;k++)tick(s);
        assert.equal(s.result,null);assert.equal(liveEnemies(s).length,0);
        tick(s);assert.ok(liveEnemies(s).every(t=>s.dist(t,s.player[0])>=4));
      }
    }
    assert.equal(s.result,'win');
    assert.equal(s.crates.length,0);
    return s;
  }
  let combinations=0;
  for(const course of Object.keys(courses))for(const target of Object.keys(targetNames))
  for(const count of [1,2,3,4,5,6,7,8])for(const waves of [1,2,3]){
    const c={course,targets:Array(count).fill(target),waves,trial:true,live:false,fog:false};
    const s=checkWaves(c);
    assert.equal(finishScore(s,c),undefined);combinations++;
  }
  console.log('PASS',combinations,'custom formations, timers, collision checks and final-wave wins.');
  const mix=['turret','tank','tank','heavy','Jackal','Jackal','Raider','Warlord'];
  for (const course of Object.keys(courses)){
    const c={course,targets:mix,waves:3,live:true,fog:false,trial:true};
    const complete=checkWaves(c);
    assert.equal(complete.enemies.length,24);
    assert.equal(finishScore(complete,c),undefined);
    const s=create(c);
    for(let i=0;i<20*20;i++)tick(s);
    assert.equal(s.shots.enemy+s.shots.player,0);
    assert.ok(s.enemies.every((u,i)=>s.dist(u,s.map.spawns[i])===0));
    assert.ok(s.player.every(u=>s.enemies.every(t=>s.dist(u,t)>15)));
    const chase=s.enemies.find(u=>u.name==='Jackal');
    for(const u of s.player)s.orderAttack(u,chase);
    for(let i=0;i<20*30&&!s.result&&!s.shots.enemy;i++)tick(s);
    assert.ok(s.shots.enemy>0,'defenders respond after approach in '+course);
    const alerted=create(c);
    alerted.damage(alerted.enemies[0],1);
    for(let i=0;i<20;i++)tick(alerted);
    assert.ok(alerted.enemies.some((u,i)=>alerted.dist(u,alerted.map.spawns[i])>.2),'enemy rushes on damage');
  }
  const recipe=(targets)=>({course:'cover',targets,live:false,trial:true,fog:false});
  for (const [targets,n] of [[['tank','Raider'],1],[['tank','turret'],1],[['tank','Raider'],2]]){
    const c=recipe(targets);selectExercise(c);recordRun(checkWaves(c));
    assert.equal(loadRuns().length,n);
  }
  assert.equal(loadRuns().length,2,'only identical compositions compare');
  console.log('PASS mixed 24-enemy battles, approach, contact, retaliation and run history.');
  assert.equal(new Set(Object.values(scenarios).flatMap(s=>s.waves.flat())).size,Object.keys(targetNames).length);
  // The Roost has isolated solo presets even on a starter account.
  const builds={
    kestrel:['Kestrel','las','las'],warden:['Warden','ac','las','srm4'],
    bastion:['Bastion','ac','ac','lrm'],missiles:['Bastion','lrm']
  };
  for(const [solo,[name,...weapons]] of Object.entries(builds)){
    const c={...missionExercise('roost'),trial:true,solo};
    selectExercise(c);
    const battle=create(exercise()),[u]=battle.player;
    assert.equal(battle.player.length,1);
    assert.deepEqual([u.name,...u.weapons.map(w=>w.itemId)],[name,...weapons]);
    assert.deepEqual([u.x,u.y,u.hp],[31.5,31.5,u.maxHp]);
    assert.equal(lastFlight(solo),undefined);
    seed=171;
    battle.orderAttack(u,battle.enemies[0]);
    for(let i=0;i<20*100&&!battle.result;i++)tick(battle);
    assert.ok(battle.result,solo);
    recordRun(battle);
    assert.equal(loadRuns().length,1);
    const last=lastFlight(solo);
    assert.equal(last.flight.down,battle.losses.filter(l=>l.name==='H3 Hummingbird').length);
    assert.equal(last.flight.launched,battle.wing.serial);
    assert.equal(last.flight.armor,Math.round(100*u.hp/u.maxHp));
    assert.equal(bestScore('roost',solo),scoreParts(battle).total);
    assert.equal(bestScore('roost'),0);
    const retry=create(exercise());
    assert.equal(retry.player[0].hp,u.maxHp);
    assert.equal(retry.wing.serial,0);
    assert.equal(retry.time,0);
  }
  assert.equal(JSON.stringify(garage),baseline);
  assert.equal(lastFlight('kestrel').n,1);
  resetRuns();
  assert.equal(lastFlight('kestrel'),undefined);
  console.log('PASS solo Roost presets, retries, comparison, scores and garage isolation.');
  // Keep the combat balance benchmark on its original three fully armed mechs.
  // These are now fitted in the garage, not supplied by the scenario.
  const starter=garage.roster;
  garage.roster=practiceSquad(recipe(['tank']));
  garage.roster[0].rescued=true;
  garage.roster[0].armor.t=4;
  garage.roster[0].rescueDue=9;
  const armed=JSON.stringify(garage);
  for(const id of scenarioIds){
    const c=missionExercise(id);
    assert.ok(c.live&&!c.trial&&!c.fog);
    const s=checkWaves(c);
    const total=opposition(c).flat().length;
    assert.deepEqual(s.player.map(u=>u.name),garage.roster.map(m=>m.chassis));
    assert.deepEqual(s.player.map(u=>u.weapons.map(w=>w.itemId)),garage.roster.map(m=>m.loadout.filter(Boolean)));
    selectExercise(c);
    assert.equal(bestScore(id),0);
    assert.equal(finishScore(create(c),c),undefined);
    recordRun(s);
    const best=bestScore(id);
    assert.equal(best,scoreParts(s).total);
    assert.ok(best>1000*total);
    assert.equal(loadRuns()[0].score.improved,true);
    assert.equal(finishScore(s,c).improved,false);
    const loss=create(c);
    loss.kill(loss.enemies[0]);
    for(const unit of loss.player)loss.kill(unit);
    tick(loss);assert.equal(loss.result,'lose');
    assert.deepEqual(scoreParts(loss),{combat:1000,speed:0,armor:0,total:1000});
    for(let i=0;i<15;i++)recordRun(loss);
    assert.equal(loadRuns().length,12);
    assert.equal(bestScore(id),best);
    assert.equal(loadRuns().at(-1).score.improved,false);
    const retry=create(c);
    assert.equal(retry.rangeWave,1);assert.equal(retry.rangeCountdown,0);
    assert.ok(retry.player.every(u=>u.hp===u.maxHp));
    // Real combat with a simple player policy. No forced deaths or scripted mission ends.
    let cleared=0;
    for(let run=0;run<6;run++){
      // Keep combat trials reproducible independently of the earlier exercise matrix.
      seed=7+run;
      const battle=create(c);
      let last;
      for(let k=0;k<20*360&&!battle.result;k++){
        const t=liveEnemies(battle)[0];
        if(t&&t!==last){
          for(const mech of battle.player)if(mech.alive)battle.orderAttack(mech,t);
          last=t;
        }
        tick(battle);
      }
      assert.ok(battle.result,'no outcome in '+id+' run '+run);
      assert.ok(battle.shots.enemy>0&&battle.shots.player>0);
      if(battle.result==='win'){
        cleared++;
        assert.equal(battle.rangeWave,scenarios[id].waves.length);
        assert.equal(battle.enemies.length,total+(id==='radar'?2:0));
      }
      console.log(id,run+1,battle.result,'wave',battle.rangeWave,Math.round(battle.endTime)+'s',scoreParts(battle));
    }
    assert.ok(cleared>0,id+' must be beatable');
  }
  assert.equal(JSON.stringify(garage),armed);
  garage.roster=starter;
  // Play both a live skirmish and all 24 targets to a natural result using only attack orders.
  for(const live of [true,false]){
    const c={course:'range',targets:mix,trial:true,waves:3,live,fog:false};
    const match=create(c);
    let focus;
    for(let k=0;k<20*550&&!match.result;k++){
      const enemy=liveEnemies(match)[0];
      if(enemy && (enemy!==focus||k%160===0)){
        for(const mech of match.player)if(mech.alive)match.orderAttack(mech,enemy);
        focus=enemy;
      }
      tick(match);
    }
    assert.ok(match.result&&match.shots.player>0);
    assert.equal(match.shots.enemy>0,live);
    if(!live){
      assert.equal(match.result,'win');
      assert.equal(match.objectives[0].prog,24);
      assert.equal(match.rangeWave,3);
    }
    console.log('PASS mixed',live?'live':'passive',match.result,'after',Math.round(match.endTime),'s,',match.objectives[0].prog,'destroyed.');
  }
  // A disarmed practice Jackal used to chase Bastion inside missile minimum range indefinitely.
  const duel=create({course:'cover',targets:['Jackal'],trial:false,fog:true,live:true});
  const jackal=duel.enemies[0],bastion=duel.player.find(u=>u.name==='Bastion');
  for(const u of duel.player) if(u!==bastion) duel.kill(u);
  Object.assign(bastion,{x:32.5,y:33.5});
  Object.assign(jackal,{x:31.5,y:32.5});
  duel.updateVision();
  duel.orderAttack(jackal,bastion);
  for(const gun of jackal.weapons) gun.off=true;
  assert.ok(duel.tooClose(bastion,duel.dist(bastion,jackal)));
  duel.orderAttack(bastion,jackal);
  tick(duel);
  assert.ok(jackal.alive && !jackal.target && !jackal.path.length);
  for(let i=0;i<20*120&&!duel.result;i++) tick(duel);
  assert.equal(duel.result,'win');
  console.log('PASS disarmed Jackal stops pursuing, Bastion can get back into missile range.');
  assert.ok(scenarioIds.every(id=>bestScore(id)>0));
  assert.equal(JSON.stringify(garage),baseline);
  resetRuns();assert.ok(scenarioIds.every(id=>bestScore(id)===0));
  selectExercise();
  console.log('PASS scoring, independent records beyond 12 runs, restart, defeat, campaign isolation.');
  Math.random=random;
  const saved=JSON.stringify(garage);
  const squad=practiceSquad(exercise());
  squad[0].loadout[0]=null;squad[0].armor.t=0;
  assert.equal(JSON.stringify(garage),saved);
  garage.roster.forEach(m=>m.loadout.fill(null));
  for(const id of scenarioIds){
    const config=missionExercise(id);
    assert(config.trial);
    assert(create(config).player.some(u=>u.weapons.length),'a fully unarmed garage can still practice');
  }
  console.log('PASS detached loadout and armor.');
}finally {await rm(dir,{recursive:true,force:true});}
