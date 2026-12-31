// Run with node tests/universal-awareness.mjs. No simulator query flags.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim,CONTACT_MEMORY,AMBUSH}=await load('sim');
const {TUT_LIST,tutSquad,setupTut}=await load('tutorials');
const {MISSIONS}=await load('map');
const {makeRange,missionExercise,scenarios,courses}=await load('range');
const {drills,drillMap,drillSquad}=await load('awareness');
const {stateOf,SEARCH_SECONDS}=await load('enemyAwareness');
const {commandStatus}=await load('commandStatus');
const {copyForPlan}=await load('intent');
const {Planner}=await load('planner');
const {lockAt}=await load('intentOverlay');
const {shotTicks,defaultShotStyle}=await load('forecastFire');
const place=(u,x,y,a=0)=>Object.assign(u,{x,y,px:x,py:y,face:a,pface:a,torso:a,ptorso:a});
const maps=[
  ...TUT_LIST.map(t=>[t.title,()=>{
    const s=new Sim(t.map(),tutSquad(t));
    setupTut(s,t,{});return s;
  }]),
  ...Object.entries(MISSIONS).map(([id,map])=>[id,()=>new Sim(map())]),
  ...Object.keys(scenarios).map(id=>[id,()=>new Sim(makeRange(missionExercise(id)))]),
];
// Use each level's own defenders, including stationary guns, scripted tanks,
// patrols and live practice waves. Control sight with one removable wall.
const encounters=[
  ...maps,
  ...Object.keys(courses).map(course=>['Free practice · '+course,()=>new Sim(makeRange({
    course,trial:true,live:true,fog:true,targets:['turret','tank','Raider'],
  }))]),
  ...Object.keys(drills).map(id=>['Drill · '+id,()=>new Sim(drillMap(id),drillSquad(id))]),
];
let defenders=0;
for (const [name,create] of encounters) {
  const s=create();
  for (const wave of s.map.rangeWaves?.slice(1)??[]) for (const sp of wave) s.spawn(sp);
  const guards=s.enemies.filter(e=>e.kind!=='radar' && e.alive);
  assert(guards.length,name);
  s.map.blocked.fill(0); s.map.height.fill(0); s.smokes=[];
  const k=s.mech('Kestrel','player',20.5,20.5);
  const wall=height=>{
    for(let y=18;y<=22;y++) {
      const i=y*s.map.w+23;
      s.map.height[i]=height;
      s.map.blocked[i]=height?1:0;
    }
  };
  for (const e of guards) {
    const label=name+' / '+e.name;
    defenders++;
    s.units=[k,place(e,26.5,20.5,Math.PI)];
    wall(3);
    s.updateVision(false);
    const check=(state)=>{
      assert.equal(stateOf(e),state,label);
      const visible=state!=='unaware' && e.kind!=='roost';
      assert.equal(commandStatus(e,stateOf(e))?.icon,visible ? state : undefined,label);
      if(state!=='engaged') {
        assert(!e.target && !e.aim && !e.lock && !s.canTarget(e,k),label);
      }
      if(!e.speed)assert.deepEqual([e.x,e.y,e.path.length],[26.5,20.5,0],label);
    };
    const tick=seconds=>{ s.time+=seconds; s.updateVision(false); s.think(e); };
    check('unaware');
    s.fire(k,k.weapons[0],k.x,k.y+3,null);
    tick(.05); check('suspicious');
    tick(3); check('unaware');
    const ally=s.spawn({type:'Raider',group:e.group,x:22.5,y:20.5});
    s.updateVision(false); s.think(ally);
    assert.equal(ally.target?.id,k.id,label);
    tick(.05); check('alert');
    assert(s.enemySees.has(k) && !s.hasContact(e,k),label);
    tick(2); check('searching');
    wall(0);
    e.torso=Math.PI;
    tick(.05); check('engaged');
    assert.equal(e.target?.id,k.id,label);
    wall(3);
    ally.alive=false;
    tick(.05); check('searching');
    const lead={...e.awareness.lead};
    k.y+=2;
    tick(5); check('searching');
    assert(s.unseen(k),label);
    assert.deepEqual(e.awareness.lead,lead,label);
    tick(SEARCH_SECONDS-5); check('unaware');
    assert.equal(e.awareness.lead,undefined,label);
    k.y-=2;
  }
}
console.log('PASS all five states on',defenders,'defenders in',encounters.length,'missions, scenarios and drills');

// Retain each real map's flags, callbacks and mission data. Isolate an open
// lane for the same sight, fire and memory checks in every encounter.
function fixture(create) {
  const s=create();
  assert.equal(s.map.awareness,undefined);
  structuredClone(copyForPlan(s));
  s.units=[];s.smokes=[];s.known.clear();s.raid=undefined;
  s.map.height.fill(0);s.map.blocked.fill(0);
  const k=place(s.mech('Kestrel','player',20.5,20.5),20.5,20.5);
  const e=place(s.mech('Warlord','enemy',24.5,20.5),24.5,20.5);
  e.active=true;
  for(const w of k.weapons) w.t=0;
  s.updateVision();
  return {s,k,e};
}
assert.equal(AMBUSH,2.5);assert.equal(CONTACT_MEMORY,5);assert.equal(defaultShotStyle,'C');
for (const [name,create] of maps) {
  const {s,k,e}=fixture(create);
  assert(s.teamSees('player',e),name);
  assert(!s.teamSees('enemy',k),name);
  assert(s.canAmbush(k,e),name);
  assert(s.sensorArc(e,e.x-2,e.y));
  assert(!s.sensorArc(e,e.x-2.01,e.y));
  assert(s.sensorArc(e,e.x,e.y+6));
  assert(s.sensorArc(e,e.x,e.y-6));
  assert(!s.canTarget(e,k));
  s.map.height[20*s.map.w+22]=3;s.updateVision();
  assert(!s.teamSees('player',e),name);
  s.map.height.fill(0);s.updateVision();
  // Keep this a damage test even on maps where a laser can randomly miss.
  s.random=()=>0.5;
  assert(!Object.hasOwn(structuredClone(copyForPlan(s)), 'random'));
  assert.equal(s.random(),0.5);
  s.fire(k,k.weapons[0],e.x,e.y,e);
  assert(s.teamSees('enemy',k));
  assert(!s.canAmbush(k,e));
  assert(s.events.some(a=>a.e==='rear' && a.ambush && a.n===k.weapons[0].dmg*AMBUSH),name);
  s.time+=1.1;s.updateVision();
  assert(!s.enemySees.has(k) && s.remembered(k));
  assert(!s.canAmbush(k,e));
  s.time+=4;s.updateVision();
  assert(s.canAmbush(k,e),name);
  // Reveal terrain, including maps with no fog, must never reveal a unit.
  s.map.reveal=true;k.torso=Math.PI;s.updateVision();
  assert(!s.teamSees('player',e) && !s.canTarget(k,e));
}
console.log('PASS sight, ambush, disclosure, memory and LOS on',maps.map(([name])=>name).join(', '));
for(const [name,create] of [maps[0],maps[TUT_LIST.length],maps.at(-1)]) {
  const {s,k,e}=fixture(create);
  const b=place(s.mech('Bastion','player',29.5,20.5),29.5,20.5,Math.PI);
  s.updateVision(); s.enemyAI(e,[b]);
  assert.equal(e.target?.id,b.id,name);
  const hidden=place(s.mech('Raider','enemy',1.5,1.5),1.5,1.5);
  s.updateVision();
  const planner=new Planner();
  const preview=()=>{
    let view;
    const before=s.save();
    planner.request(s,(_,outlook)=>{ view=outlook; });
    assert.equal(s.save(),before,'Preview changed live game state');
    assert(view && !view.shifts.some(a=>a.enemy===hidden.id));
    return view;
  };
  s.setHoldFire(k,true);
  const held=preview();
  assert.equal(held.end,0,'No idle playback just because an enemy is visible');
  assert(held.openings.some(o=>o.actor===k.id && o.held));
  assert(!held.salvos.some(o=>o.actor===k.id));
  s.setHoldFire(k,false);
  const outlook=preview();
  assert(outlook.openings.some(o=>o.actor===k.id && !o.held));
  assert(shotTicks(outlook,k.id,'Key').some(a=>a.target===e.id));
  assert.equal(lockAt({sim:s,outlook,paused:true,fcSpan:10,fcClock:0,fcHold:false},e),b);
  e.torso=Math.PI/2; s.updateVision();
  assert(s.enemySees.has(k) && s.enemySees.has(b));
  s.hurt(e,100,k.x,k.y,k.team,'t',k);
  assert.equal(s.pressure(e,k),8);
  s.enemyAI(e,[k,b]);assert.equal(e.target?.id,k.id,name);
  const saved=s.save();
  const restored=create();assert(restored.load(saved));
  const enemy=restored.units.find(a=>a.id===e.id);
  const actor=restored.units.find(a=>a.id===k.id);
  assert.equal(restored.pressure(enemy,actor),8);
  assert.equal(enemy.target,actor);
  const old=JSON.parse(saved);
  for(const u of old.units) {
    delete u.contact;delete u.pressure;delete u.flashUntil;
    if(u.id===e.id)u.torso=0;
  }
  assert(restored.load(JSON.stringify(old)));
  const loaded=restored.units.find(a=>a.id===e.id);
  assert(!loaded.target && !loaded.lock);
  assert(!restored.enemySees.has(restored.units.find(a=>a.id===k.id)));
  s.time+=3;
  assert.equal(s.pressure(e,k),5);
  s.time+=3;
  assert.equal(s.pressure(e,k),0);
  planner.destroy();
}
console.log('PASS live targeting, preview, hold fire, damage pressure and current and pre-upgrade saves');

// The synchronous fallback must use the same cutoff as the browser worker.
{
  const {s,k,e}=fixture(maps[0][1]);
  const b=place(s.mech('Bastion','player',20.5,23.5),20.5,23.5);
  s.setHoldFire(b,true);
  s.updateVision();
  const planner=new Planner();
  function preview() {
    let result;
    planner.request(s,(plans,view)=>{ result={plans,view}; });
    const {plans,view}=result;
    for (const marker of [...view.shifts,...view.salvos,...view.openings])
      assert(marker.t<=view.end,'Predicted combat event after playback ends');
    return {end:Math.max(...plans.map(f=>f.end)),view};
  }
  for (const w of k.weapons) w.t=1.2;
  s.orderMove(k,k.x+1,k.y);
  const short=preview();
  assert(short.end>0 && short.end<1);
  assert.equal(short.view.end,short.end);
  assert.equal(short.view.salvos.length,0,'Reload finishes after the route');
  s.orderMove(b,b.x+5,b.y);
  const squad=preview();
  assert(squad.end>short.end && squad.end<10);
  assert.equal(squad.view.end,squad.end);
  assert(squad.view.salvos.some(a=>a.actor===k.id && a.t>short.end));
  s.orderStop(b);
  s.orderAttack(k,e);
  const attack=preview();
  assert.equal(attack.end,0,'Already in range');
  assert(attack.view.salvos.length>0);
  assert.equal(attack.view.end,attack.view.salvos[0].t,'Explicit stationary attack previews the first volley');
  planner.destroy();
}
console.log('PASS plan length, squad timing, stationary attack and combat marker cutoff');

// Pausing partway to the next patrol point should not replay the untraveled
// stretch twice, even when the two directions share the same ground.
{
  const {s,k,e}=fixture(maps[0][1]);
  place(e,28.5,20.5);
  s.setHoldFire(k,true);
  s.updateVision();
  s.orderMove(k,k.x+3,k.y);
  s.loopFrom(k,0);
  for (let i=0;i<8;i++) s.step(false);
  assert(k.x>20.5 && k.x<23.5);
  const planner=new Planner();
  const checkLap=()=>{
    const before=s.save();
    let f;
    planner.request(s,plans=>{ f=plans[0]; });
    assert.equal(s.save(),before);
    const last=f.segs.at(-1);
    const distance=f.segs.reduce((d,p)=>d+Math.hypot(p.bx-p.ax,p.by-p.ay),0);
    assert(Math.abs(distance-6)<1e-6);
    assert(Math.hypot(last.bx-k.x,last.by-k.y)<1e-6);
  };
  checkLap();
  place(k,23.5,20.5,Math.PI);
  assert(s.lap(k));
  place(k,22.5,20.5,Math.PI);
  checkLap();
  planner.destroy();
}
console.log('PASS paused on either leg of an out-and-back patrol');
