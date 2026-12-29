// Run with node tests/universal-awareness.mjs. No simulator query flags.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim,CONTACT_MEMORY,AMBUSH}=await load('sim');
const {TUT_LIST,tutSquad,setupTut}=await load('tutorials');
const {MISSIONS}=await load('map');
const {makeRange,missionExercise,scenarios}=await load('range');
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
  assert.equal(s.pressure(e,k),5);
  s.enemyAI(e,[k,b]);assert.equal(e.target?.id,k.id,name);
  const saved=s.save();
  const restored=create();assert(restored.load(saved));
  const enemy=restored.units.find(a=>a.id===e.id);
  const actor=restored.units.find(a=>a.id===k.id);
  assert.equal(restored.pressure(enemy,actor),5);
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
  assert.equal(s.pressure(e,k),0);
  planner.destroy();
}
console.log('PASS live targeting, preview, hold fire, damage pressure and current and pre-upgrade saves');
