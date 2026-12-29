// Load this test module only in a throwaway, isolated browser fixture.
// Exercise the real scene transitions, campaign journal and end-of-run UI.
export async function checkSimulator(log) {
  if (!window.isolatedRangeFixture) throw Error('An isolated fixture is required');
  const el = selector=>document.querySelector(selector);
  const check=(condition,label)=>{ if(!condition) throw Error(label); log('PASS '+label); };
  async function until(test,label){
    const start=performance.now();
    while(!test()){
      if(performance.now()-start>45000)throw Error('Timed out waiting for '+label);
      await new Promise(requestAnimationFrame);
    }
  }
  const press=selector=>{
    const b=el(selector);
    if(!b || b.disabled)throw Error('Unavailable '+selector);
    b.click();
  };
  const act=id=>press('[data-a="'+id+'"]');
  const cmd=id=>press('[data-cmd="'+id+'"]');
  const awaitRange=async old=>{
    await until(()=>el('#combat.sim-hud .squad article')&&game.scene.keys.world.sim!==old,'range');
    return game.scene.keys.world;
  };
  await until(()=>el('#hud .garage-tabs'),'garage');
  const initial=__camp();
  initial.roster[0].armor.t-=13;
  initial.salvage=35;initial.projects={drum:1};
  __saveCamp();
  const saveKey='mech-proto-mission-v1',idKey='mech-proto-mission-id';
  const snapshot=()=>JSON.stringify([__camp(),localStorage.getItem('mech-proto-campaign-v1'),localStorage.getItem('mech-tutorial-stars')]);
  localStorage.setItem(idKey,'dustline');
  const garage=snapshot();
  act('missions');
  check(el('[data-a=deploy]').disabled && !el('[data-a=sandbox]').disabled,'practice available before training');
  act('sim-setup');press('[data-mode=practice]');
  check(el('[data-mode=practice]').getAttribute('aria-pressed')==='true'&&el('.sim-manifest').innerText.includes('Kestrel'),'garage roster named, free practice selected');
  const add=type=>press('[data-add="'+type+'"]'),minus=type=>press('[data-remove="'+type+'"]');
  const count=type=>Number(el('[data-unit="'+type+'"] b').textContent);
  const types=['turret','tank','heavy','Jackal','Raider','Warlord'];
  check(document.querySelectorAll('[data-add]').length===7 && el('[data-add=radar]'),'all seven types available');
  check(el('[data-run]').disabled,'empty formation cannot launch');
  types.forEach(add);
  check(types.every(t=>count(t)===1),'all six types in one formation');
  add('tank');add('Jackal');
  check(count('tank')===2&&count('Jackal')===2&&types.every(t=>el('[data-add="'+t+'"]').disabled),'cap at eight with duplicates');
  minus('Jackal');minus('Jackal');
  check(!count('Jackal')&&count('tank')===2&&el('[data-remove="Jackal"]').hidden,'minus changes only one type');
  add('Raider');add('Jackal');press('[data-option=waves][data-value="3"]');
  press('[data-option=course][data-value=flank]');
  check(count('Raider')===2&&el('.sim-config footer p').textContent.includes('24 enemies'),'terrain keeps mix, three waves of eight');
  press('[data-clear]');
  check(types.every(t=>!count(t))&&el('[data-run]').disabled,'clear resets counts');
  press('[data-back]');act('sandbox');
  let w=await awaitRange();
  const current=()=>w.sim.player[0];
  check(w.paused&&current().hp===current().maxHp&&w.sim.player.length===1,'full armor on the copied squad');
  localStorage.setItem(saveKey,'interrupted campaign');
  w.sim.damage(current(),10,'t');w.saveNow();
  check(current().hp<current().maxHp&&localStorage.getItem(saveKey)==='interrupted campaign'&&localStorage.getItem(idKey)==='dustline','real damage, independent save slot');
  const old=w.sim;
  cmd('sim-reset');w=await awaitRange(old);
  check(w.paused&&!w.sim.time&&current().hp===current().maxHp&&localStorage.getItem(saveKey)==='interrupted campaign','one-tap reset leaves campaign intact');
  localStorage.removeItem(saveKey);
  function fight(){
    const s=w.sim;
    for(const u of s.player)s.orderAttack(u,s.enemies[0]);
    for(let i=0;i<2000&&!s.over;i++) {s.step();s.events.length=0;}
    s.salvage=99;
    w.setPaused(false);w.saveNow();w.settle();
  }
  const result=()=>until(()=>el('#sbx.sim-results [data-a=again]'),'results');
  fight();await result();
  check(w.sim.result==='win'&&w.sim.dealt>0&&!w.sim.taken&&snapshot()===garage,'gunnery win, no salvage or research progress');
  const won=w.sim;act('again');w=await awaitRange(won);fight();await result();
  check(el('#sbx .ch').querySelectorAll('.col').length===2,'two runs in the matching setup');
  const replay=w.sim;
  act('setup');
  press('[data-option=course][data-value=flank]');
  check(count('turret')===1,'setup restores current drill');
  minus('turret');add('Warlord');press('[data-toggle=live]');
  press('[data-option=trial][data-value=true]');
  press('[data-run]');
  w=await awaitRange(replay);
  check(w.sim.player.length===3&&w.sim.enemies[0].name==='Warlord'&&w.sim.map.passive===false,'three training mechs against a live Warlord');
  for(const u of w.sim.player)w.sim.kill(u);
  w.sim.events.length=0;w.sim.finish('lose');w.sim.outro=0;w.settle();
  await result();
  check(w.sim.result==='lose'&&el('#sbx .ch').querySelectorAll('.col').length===1&&snapshot()===garage,'loss stays separate, new comparison group');
  act('leave');
  await until(()=>el('[data-a=settings]'),'Bay');
  check(snapshot()===garage&&initial.roster.length===1,'no free repairs or training mechs added to garage');
  act('settings');press('.sheet:not(.garage-page) [data-a=sim-setup]');
  press('[data-mode=practice]');
  check(el('[data-option=trial][data-value=false]').getAttribute('aria-pressed')==='true','new visit defaults to the garage after a training squad drill');
  press('[data-option=course][data-value=cover]');press('[data-toggle=fog]');
  press('[data-clear]');types.forEach(add);add('Jackal');add('tank');
  press('[data-option=waves][data-value="3"]');
  press('[data-run]');
  w=await awaitRange();
  const all=w.sim.enemies.map(e=>e.name).join('|');
  check(all==='Turret|Light tank|Light tank|Heavy tank|Jackal|Jackal|Raider|Warlord'&&w.sim.objectives[0].need===24&&w.sim.canPing(),'Settings, mixed formation, three waves and fog');
  check(w.sim.player.every(u=>w.sim.enemies.every(t=>w.sim.dist(u,t)>15)),'both camps start beyond missile range');
  for(let k=0;k<120;k++)w.sim.step();
  check(w.sim.shots.player===0&&w.sim.shots.enemy===0&&w.sim.enemies.every((t,i)=>w.sim.dist(t,w.sim.map.spawns[i])===0),'no shots or enemy advance before contact');
  w.setPaused(false);
  cmd('sim-set');
  check(count('Jackal')===2&&count('tank')===2,'setup restores the mixed wave');
  minus('Jackal');press('[data-option=course][data-value=range]');press('[data-back]');
  check(!w.paused&&w.sim.enemies.map(e=>e.name).join('|')===all,'cancel setup returns to same run');
  const original=w.sim;cmd('sim-reset');w=await awaitRange(original);
  check(w.sim.enemies.map(e=>e.name).join('|')===all&&w.sim.objectives[0].need===24,'retry retains composition after cancelled edits');
  w.sim.kill(current());w.sim.salvage=65;w.sim.events.length=0;w.saveNow();
  cmd('sim-exit');
  await until(()=>el('#hud .garage-tabs'),'exit');
  check(snapshot()===garage&&!localStorage.getItem(saveKey)&&localStorage.getItem(idKey)==='dustline','early exit, damage and salvage discarded');
  act('missions');act('sim-setup');
  check(el('[data-mode=missions]').getAttribute('aria-pressed')==='true'&&document.querySelectorAll('[data-mission]').length===4 && el('[data-mission=radar]'),'four scored missions in garage');
  press('[data-mission=last]');
  check(el('.sim-brief').innerText.includes('Raider')&&el('.sim-brief').innerText.includes('Warlord'),'visible wave manifest');
  check(el('.sim-manifest').innerText.includes('Kestrel')&&!el('.sim-manifest').innerText.includes('Bastion'),'Last Stand lists only owned mechs');
  press('[data-run]');w=await awaitRange();
  const battle=w.sim;
  check(battle.player.length===1&&battle.player[0].name==='Kestrel'&&battle.enemies.length===3&&battle.objectives[0].need===7,'Last Stand uses the starter garage');
  const destroyWave=()=>{
    for(const u of battle.enemies)if(u.alive)battle.kill(u);
    battle.step();battle.events.length=0;
  };
  const next=()=>{
    for(let i=0;i<80;i++)battle.step();
    battle.events.length=0;
  };
  destroyWave();
  await until(()=>el('#combat .notice')?.innerText.includes('Wave 2 in'),'wave alert');
  check(w.paused&&battle.rangeCountdown===80,'countdown respects Plan');
  next();
  await until(()=>el('#combat header small')?.innerText.includes('Wave 2/3'),'wave 2');
  check(!battle.result&&battle.enemies[3].name==='Heavy tank'&&battle.enemies[4].name==='Raider','wave 2 arrived');
  destroyWave();next();
  await until(()=>el('#combat header small')?.innerText.includes('Wave 3/3'),'wave 3');
  check(!battle.result&&battle.enemies[5].name==='Warlord','wave 3 arrived');
  destroyWave();battle.outro=0;w.setPaused(false);w.settle();
  await result();
  const best=localStorage.getItem('mech-sandbox-runs-best-v1-last');
  check(Number(best)>7000&&el('#sbx .sim-score').innerText.includes('New personal best')&&snapshot()===garage,'score saved, garage untouched');
  act('setup');
  check(el('[data-mission=last] .sim-record b').textContent===Number(best).toLocaleString('en-US'),'personal best in mission list');
  press('[data-back]');act('again');w=await awaitRange(battle);
  check(w.sim.enemies.length===3&&w.sim.rangeWave===1&&w.sim.player.every(m=>m.hp===m.maxHp),'retry with fresh armor and waves');
  for(const u of w.sim.player)w.sim.kill(u);
  w.sim.events.length=0;w.sim.finish('lose');w.sim.outro=0;w.settle();
  await result();
  check(localStorage.getItem('mech-sandbox-runs-best-v1-last')===best&&snapshot()===garage,'weaker result cannot overwrite record');
  act('leave');
  await until(()=>el('#hud .garage-tabs'),'garage after mission');
  // Bring a full squad from the garage for the live fight. The starter Bastion has only an LRM.
  act('settings');act('unlock-mechs');
  await until(()=>el('[data-a=unlock-mechs]:disabled'),'all chassis in garage');
  act('close');
  const fullGarage=snapshot();
  // Step a complete combat encounter to the natural outcome, leaving its report visible for phone QA.
  act('missions');act('sim-setup');press('[data-mission=sentry]');press('[data-run]');
  w=await awaitRange();
  const match=w.sim;
  check(match.player.length===3&&match.player[2].weapons.map(g=>g.itemId).join()==='lrm','newly owned Bastion retains its empty arms and LRM');
  let focus;
  for(let k=0;k<4000&&!match.over;k++){
    const target=match.enemies.find(u=>u.alive);
    if(target&&target!==focus){
      for(const mech of match.player)if(mech.alive)match.orderAttack(mech,target);
      focus=target;
    }
    match.step();match.events.length=0;
  }
  w.setPaused(false);w.settle();await result();
  check(match.result==='win'&&match.shots.enemy>0&&match.shots.player>0,'Sentry Line live combat');
  check(Number(localStorage.getItem('mech-sandbox-runs-best-v1-sentry'))>3000&&
    localStorage.getItem('mech-sandbox-runs-best-v1-last')===best&&snapshot()===fullGarage,'separate personal bests, garage unchanged');
  check(!localStorage.getItem('mc_errors'),'no runtime errors');
  log('ALL CHECKS PASSED');
}
