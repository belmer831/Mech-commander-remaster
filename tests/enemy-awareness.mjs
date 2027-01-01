// Run with node tests/enemy-awareness.mjs. Exercise the real Dustline patrol and simulation clock.
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim,DT}=await load('sim');
const {makeMap}=await load('map');
const {stateOf,SEARCH_SECONDS}=await load('enemyAwareness');
const {copyForPlan,fromPlan,project}=await load('intent');
const {awarenessAt}=await load('intentOverlay');
const place=(u,x,y)=>Object.assign(u,{x,y,px:x,py:y});
const clone=s=>fromPlan(structuredClone(copyForPlan(s)));
const advance=(s,t)=>{ while (s.time<t-1e-7) s.step(false); };
const patrol=s=>s.enemies.filter(e=>e.group==='town');
const silent=e=>{ for(const w of e.weapons) w.t=100; };
function dustline(escape) {
  const s=new Sim(makeMap());
  const k=s.player.find(p=>p.name==='Kestrel');
  s.units=s.units.filter(o=>o.team==='enemy'||o===k);
  s.setHoldFire(k,true);
  s.enemies.forEach(silent);
  place(k,16.5,32.5);
  if (escape) s.orderMove(k,1.5,45.5,[{x:1.5,y:32.5}]);
  else s.orderMove(k,1.5,32.5);
  const [a,b]=patrol(s);
  assert.deepEqual([stateOf(a),stateOf(b)],['unaware','unaware']);
  s.step(false);
  assert.deepEqual([stateOf(a),stateOf(b)],['engaged','engaged']);
  return {s,k,a,b};
}
{
  const {s,k,a,b}=dustline(true);
  advance(s,4);
  assert.deepEqual([stateOf(a),stateOf(b)],['searching','searching']);
  const leads=patrol(s).map(e=>structuredClone(e.awareness.lead));
  for(const e of [a,b]) {
    assert.equal(e.target,null); assert.equal(e.aim,null); assert.equal(e.lock,undefined);
    assert.ok(s.dist(e.dest,e.awareness.lead)<.1);
    assert.ok(!s.canTarget(e,k));
  }
  const restored=new Sim(makeMap()), plan=clone(s);
  assert.ok(restored.load(s.save()));
  const pose=s=>patrol(s).map(e=>[stateOf(e),e.x,e.y,e.torso,e.dest,e.patrolI]);
  // Allow the Warlord to clear the wider turn before checking its first probe.
  for (const sim of [s,restored,plan]) advance(sim,11);
  assert.deepEqual(pose(restored),pose(s));
  assert.deepEqual(pose(plan),pose(s));
  assert.ok(!s.remembered(k));
  assert.deepEqual(patrol(s).map(e=>e.awareness.lead),leads,'Hidden movement never updates the search point');
  assert.ok(a.dest.y>leads[0].y && b.dest.y<leads[1].y,'Patrol checks opposite exits');
  advance(s,leads[1].time+SEARCH_SECONDS-DT);
  assert.equal(stateOf(b),'searching');
  s.step(false);
  assert.equal(stateOf(b),'unaware');
  advance(s,24);
  for(const e of [a,b]) {
    assert.equal(stateOf(e),'unaware');
    assert.equal(e.awareness.lead,undefined);
    assert.ok(!e.active && e.patrolI===1 && e.path.length);
  }
  advance(s,48);
  assert.ok(a.patrolI>=2 && b.patrolI>=2,'Both resume the original loop');
  assert.equal(s.shots.enemy,0);
}
{
  const {s,k,a,b}=dustline(false);
  advance(s,10);
  const t=a.torso;
  assert.equal(stateOf(a),'searching');
  // Wait for line of sight on the revised route within the same search window.
  const deadline=a.awareness.lead.time+SEARCH_SECONDS;
  while(!a.target && s.time<deadline)s.step(false);
  assert(s.time<deadline);
  assert.ok(Math.abs(a.torso-t)>.2);
  assert.equal(a.target,k,'Doubling back within sight should lead to reacquisition');
  assert.equal(stateOf(b),'alert');
  assert.equal(b.awareness.lead.id,k.id);
  assert.ok(s.enemySees.has(k) && !s.hasContact(b,k) && !s.canTarget(b,k));
  assert.ok(!b.aim && !b.target && !b.lock);
  advance(s,s.time+2.3);
  assert.equal(b.target,k);
}
console.log('PASS Dustline split search, escape, resume patrol, save/plan copies, reacquisition and radio warning');

// Isolate a flat lane so a change of bearing is enough to make or break sight.
function lane(){
  const sim=new Sim(makeMap());
  sim.map.blocked.fill(0); sim.map.height.fill(0);
  sim.units=sim.units.filter(o=>o.name==='Kestrel'||o.group==='town');
  const [guard,other]=patrol(sim), scout=sim.player[0];
  for (const e of [guard,other]) {e.patrol=[];silent(e);}
  sim.setHoldFire(scout,true);
  place(scout,12.5,12.5); place(guard,18.5,12.5); place(other,41.5,37.5);
  sim.updateVision();
  return {s:sim,k:scout,a:guard,b:other};
}
{
  const {s,k,a,b}=lane();
  a.group='sentry';
  // Invisible muzzle flash behind a solid building. Sound has a rough bearing, no ID.
  for (let y=8;y<17;y++) s.map.height[y*s.map.w+14]=3;
  s.updateVision();
  assert.ok(!s.enemySees.has(k));
  s.fire(k,k.weapons[0],k.x,k.y+2,null);
  assert.equal(stateOf(a),'suspicious');
  assert.equal(stateOf(b),'unaware');
  assert.ok(!a.awareness.lead.id && a.dest.x>k.x+1 && a.dest.x<a.x);
  assert.ok(!s.canTarget(a,k));
  advance(s,2.9); assert.equal(stateOf(a),'suspicious');
  advance(s,6.5); assert.equal(stateOf(a),'unaware');
  assert.ok(s.dist(a,{x:18.5,y:12.5})<.2,'The guard returns to its post');
  const gun=s.spawn({type:'turret',group:'sentry',x:20.5,y:12.5});
  s.damage(gun,1,undefined,{x:11.5,y:11.5});
  assert.equal(stateOf(gun),'alert');
  assert.equal(stateOf(a),'alert');
  assert.equal(stateOf(b),'unaware');
  assert.ok(!a.target && !a.awareness.lead.id);
  advance(s,8.6);
  assert.equal(stateOf(a),'searching');
  assert.deepEqual([gun.x,gun.y,gun.path.length],[20.5,12.5,0]);
}
{
  const {s,k,a,b}=lane();
  // A radio call does not create a live sighting, even with two mechs in the same group.
  place(b,17.5,14.5); b.torso=0;
  s.updateVision();s.think(a);s.think(b);
  assert.equal(a.target,k); assert.equal(stateOf(b),'alert');
  assert.ok(!s.hasContact(b,k));
  const tip={...b.awareness.lead};
  const bastion=s.mech('Bastion','player',22.5,14.5);
  place(k,11.5,12.5);
  s.time+=DT;s.updateVision();s.think(a);s.think(b);
  assert.equal(b.target,bastion);assert.equal(a.target,k);
  assert.ok(!s.canTarget(b,k) && !s.canTarget(a,bastion));
  assert.equal(tip.x,12.5);
}
{
  const {s,k,a,b}=lane();
  b.group='remote';
  s.think(a);
  a.torso=0; s.time=.1; s.updateVision(); s.think(a);
  assert.equal(stateOf(a),'searching');
  assert.ok(!s.canAmbush(k,a));
  // Kestrel stays behind a searching enemy. The ambush clock is independent.
  a.torso=0; s.time=5.1; s.updateVision(); s.think(a);
  assert.equal(stateOf(a),'searching');assert.ok(s.canAmbush(k,a));
  const forecast=project(clone(s),3);
  const view={sim:s,paused:true,outlook:forecast,fcClock:0,fcSpan:3,fcHold:true};
  assert.equal(awarenessAt(view,a),'searching');
  assert.ok(forecast.awareness.every(change=>change.enemy===a.id),'The forecast must not reveal other defenders');
}
console.log('PASS suspicion, stationary sentry, guard return, individual contacts, five-second ambush and forecast visibility');
