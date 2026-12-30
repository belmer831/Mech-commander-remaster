import { TUTS, tutSquad, setupTut, type TutState } from '../src/tutorials';
import { ABILITY, Sim } from '../src/sim';
import { findPath, isBlocked } from '../src/path';
import { makeMap } from '../src/map';
import { approachSpawn, FIRST_CONTACT_INLETS } from '../src/desertLayout';
const assert=(ok:unknown,msg:string)=>{if(!ok)throw new Error(msg);};
const t=TUTS.tut0,m=t.map(),s=new Sim(m,tutSquad(t));setupTut(s,t,{});
const O=(x:number,y:number)=>({x:x+10,y:y+14});
const points=[[8,25],[12,20],[20,15.5],[8.5,10.2],[6.5,.5],[13,15],[13.5,5.5],[15.5,5.5],[20.5,1.5],[1.5,6.5],[15.5,7.5],[16.5,14.5],[21,23.5],[17.6,11.8],[1.5,26],[-.5,9.5],[13,25],[4,25.5],[20.5,25.5],[1.5,12],[-1.5,10.5],[-.5,9.5]];
assert(m.island&&m.theme==='desert','first contact uses the desert island');
const crossing=TUTS.tut1.map();
assert(crossing.island && crossing.theme==='garrison' && crossing.desert?.key==='crossing-4','Canal uses Garrison Mile with its own fallback terrain');
assert(!TUTS.tut2.map().island && !makeMap().island,'other maps remain unchanged');
let free=0;
for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++){
  const i=y*m.w+x;if(!m.island![i])assert(isBlocked(m,x,y)&&m.height[i]===0,'void is blocked and offers no cover');
  if(!isBlocked(m,x,y))free++;
}
assert(m.island!.reduce((a,b)=>a+b,0)===22*31+6*4,'only six 2x2 approach tabs interrupt the rectangular island');
assert(m.approaches?.length===FIRST_CONTACT_INLETS.length,'every arrival module is configured');
for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++){
  const inside=x>=10&&x<32&&y>=11&&y<42;
  const tabs=m.approaches!.filter(a=>x>=a.x&&x<a.x+2&&y>=a.y&&y<a.y+2);
  assert(!!m.island![y*m.w+x]===(inside||tabs.length===1),'perimeter contains only main arena and exact arrival modules');
  if(tabs.length)assert(!inside&&!isBlocked(m,x,y)&&m.height[y*m.w+x]===0,'arrival tiles are clear and outside arena');
}
for(const a of m.approaches!){
  const [dx,dy]=a.inward;
  for(let lane=0;lane<2;lane++){
    const [x,y]=approachSpawn(a,lane);
    assert(x>=a.x&&x<a.x+2&&y>=a.y&&y<a.y+2,'spawn within the corresponding inlet');
    assert(findPath(m,x,y,x+dx*3,y+dy*3).length,'approach has route into interior');
    assert(findPath(m,m.playerStart.x,m.playerStart.y,x,y).length,'approach connected to playing field');
  }
  const [x0,y0]=approachSpawn(a),[x1,y1]=approachSpawn(a,1);
  assert(Math.hypot(x1-x0,y1-y0)>1,'paired enemy positions never overlap');
}
assert((m.desert?.scrap?.length??0)>0 && (m.desert?.dressing?.length??0)>0,'curated scrapyard dressing present');
// These are ground details. A track pair originates at the open side of an
// inlet, and loose parts leave room for the lift and its painted surround.
for(const path of m.desert!.tracks??[]){
  assert(path.length===4,'haul tracks have four cubic controls');
  const start=path[0];
  assert(m.approaches!.some(a=>Math.hypot(start.x-a.x-1-a.inward[0],start.y-a.y-1-a.inward[1])<.15),'tracks start at an inlet mouth');
}
for(const d of [...m.desert!.dressing!,...(m.desert!.scrub??[])]){
  assert(Math.max(Math.abs(d.x-m.hatch!.x),Math.abs(d.y-m.hatch!.y))>2,'keep salvage clear of moving lift and its surround');
  assert(!m.approaches!.some(a=>d.x>=a.x&&d.x<a.x+2&&d.y>=a.y&&d.y<a.y+2),'inlets stay free of loose parts');
}
for(const d of m.desert!.scrap!) {
  assert(m.rocks.some(r=>r.x===d.x&&r.y===d.y)&&m.height[d.y*m.w+d.x]===2,'scrap variations only replace existing full-cover obstacles');
}
for(const d of m.desert!.dressing!) {
  const x=Math.floor(d.x),y=Math.floor(d.y),i=y*m.w+x;
  assert(m.island![i]&&!isBlocked(m,x,y)&&m.height[i]===0,'ground dressing introduces no collision or cover');
}
const scrap=m.desert!.scrap!;
const wreck=O(0,18);
for(const offset of [0,1]){
  assert(scrap.some(d=>d.style===11+offset && d.x===wreck.x && d.y===wreck.y+offset),
    'interceptor reuses both west edge obstacles in nose-to-tail order');
}
for(const [dx,dy] of [[1,-1],[2,-1],[1,0],[2,0],[1,1]]){
  const x=wreck.x+dx,y=wreck.y+dy;
  assert(!isBlocked(m,x,y) && m.height[y*m.w+x]===0,'detached wing and debris stay walkable without cover');
  assert(findPath(m,m.playerStart.x,m.playerStart.y,x+.5,y+.5).length,'approach to wreck stays open');
}
assert(scrap.some(d=>d.style===8),'burst pipe present');
for(const piece of scrap.filter(d=>d.style===8 || d.style===9)){
  const step=piece.style===8 ? 1 : -1;
  assert(scrap.some(s=>s.x===piece.x+step && s.y===piece.y && s.style===piece.style+step),
    'both halves of the burst pipe occupy adjacent full-cover cells');
}
for(const [x,y,u,v,width] of m.desert!.drifts??[]){
  assert(width>0 && Math.hypot(x-u,y-v)>0,'each sand drift has a width and direction');
}
for(const [x,y] of points){
 const p=O(x,y);assert(!isBlocked(m,Math.floor(p.x),Math.floor(p.y)),`anchor blocked: ${x},${y}`);
 if(x!==8||y!==25)assert(findPath(m,m.playerStart.x,m.playerStart.y,p.x,p.y).length,`anchor unreachable: ${x},${y}`);
}
const k=s.player[0], tank=s.enemies[1],spot=O(8.5,10.2);
// Sweep the vision refresh phases on the actual approach from the turret wreck.
for (let phase=0; phase<4; phase++) {
  const run=new Sim(t.map(),tutSquad(t)), state:TutState={};setupTut(run,t,state);
  const scout=run.player[0], [gun,heavy]=run.enemies;
  gun.alive=false;
  scout.x=gun.x;scout.y=gun.y;run.tick=phase;run.updateVision();
  run.orderMove(scout,spot.x,spot.y);
  for(let tick=0; tick<200 && !run.teamSees('player',heavy); tick++) run.step();
  assert(run.teamSees('player',heavy) && run.dist(scout,spot)<.3,'first contact with the tank is at the wall');
  const range=run.dist(scout,heavy);
  assert(range<=run.sight(scout) && range>run.sight(scout)-.2,'tank just inside visual range');
  assert(run.vis[Math.floor(heavy.y)*m.w+Math.floor(heavy.x)]===1,'tank tile is visible');
  assert(!run.lof(scout,scout.x,scout.y,heavy) && run.coverInfo(scout,heavy.x,heavy.y)?.h===2,'lookout has wall cover');
  const view={paused:true,selected:[scout]};
  t.coach!(run,view,4,state).next!.go();
  const tick=()=>{run.step();t.track!(run,state);run.events.length=0;};
  for(let i=0;i<400;i++) tick();
  const support=run.player[1];
  assert(run.dist(support,m.hatch!)<.01 && run.dist(support,heavy)>support.maxRange,'lift is outside missile range');
  assert(!state.salvo && heavy.hp===heavy.maxHp && run.teamSees('player',heavy),'spotting alone does not start the attack');
  // The distance Bastion must walk depends on the fitted missile rack's reach.
  const approach=run.dist(support,heavy)-support.maxRange;
  run.orderAttack(support,heavy);
  for(let i=0;i<160 && !state.salvo;i++) tick();
  assert(state.salvo && run.dist(support,heavy)<=support.maxRange+.01 && run.dist(support,m.hatch!)>=approach-.01,'Bastion closes into missile range on command');
  assert(run.dist(scout,spot)<.3 && run.dist(support,heavy)>run.sight(support),'Kestrel still spots for Bastion');
}
assert(m.buildings.length===1,'only the original corner workshop remains');
assert(s.dist(m.hatch!,O(13,15))===0,'Bastion rises on the original lift');
k.x=spot.x;k.y=spot.y;k.torso=Math.atan2(tank.y-k.y,tank.x-k.x);s.updateVision();
assert(s.teamSees('player',tank),'Kestrel sees the heavy tank from the lookout');
assert(!s.lof(k,k.x,k.y,tank),'the central structure blocks direct fire from the marker');
// Chassis-specific height affordances: use actual First Contact map tiles.
const bastion={...k,name:'Bastion',cls:'Heavy'};
assert(s.los(k.x,k.y,tank.x,tank.y,s.eye(k)),'Kestrel eyes clear wall');
assert(s.lof(bastion,k.x,k.y,tank),'Bastion arm fire clears adjacent wall');
const behindWall=O(8.5,10.2);
assert(s.coverInfo({...behindWall,kind:'mech',cls:'Light'},tank.x,tank.y)?.parts.length===5,'wall grants Kestrel full direct-fire cover');
assert(s.coverInfo({...behindWall,kind:'mech',cls:'Heavy'},tank.x,tank.y)?.parts.slice().sort().join(',')==='ll,rl','wall grants Bastion leg cover only');
const low=O(13.5,5.5), lowTarget=O(16.5,5.5);
assert(s.coverInfo({...low,kind:'mech',cls:'Light'},lowTarget.x,lowTarget.y)?.parts.slice().sort().join(',')==='ll,rl,t','low barricade protects Kestrel legs and torso under current rules');
assert(s.coverInfo({...low,kind:'mech',cls:'Heavy'},lowTarget.x,lowTarget.y)?.parts.length===0,'low barricade grants Bastion no cover');
assert(s.lof(k,low.x,low.y,{...tank,...lowTarget}) && s.lof(bastion,low.x,low.y,{...tank,...lowTarget}),'both chassis can fire over low barricade');
const buildingA=O(.5,2.5), buildingB=O(4.5,2.5);
assert(!s.los(buildingA.x,buildingA.y,buildingB.x,buildingB.y,s.eye(k))&&!s.los(buildingA.x,buildingA.y,buildingB.x,buildingB.y,s.eye(bastion)),'tall workshop blocks both chassis sight');
assert(!s.lof(bastion,buildingA.x,buildingA.y,{...tank,...buildingB}),'tall workshop blocks Bastion direct fire');
const inlet=(id:string)=>{const [x,y]=approachSpawn(m.approaches!.find(a=>a.id===id)!);return {x,y};};
const left=O(13.5,5.5),east=inlet('east-light'),right=O(15.5,5.5),west=inlet('west-light');
assert((s.coverInfo({...left,kind:'mech',cls:'Light'},east.x,east.y)?.parts.length??0)>=3,'east threat cover preserved');
assert((s.coverInfo({...right,kind:'mech',cls:'Light'},west.x,west.y)?.parts.length??0)>=3,'west threat cover preserved');
const raid=O(17.6,11.8),jump=O(15.5,7.5),support=O(16.5,14.5);
assert(s.dist(right,support)>ABILITY.jump.range && s.dist(jump,support)<=ABILITY.jump.range,'walk to the wall before jumping');
assert(!s.los(jump.x,jump.y,support.x,support.y) && s.los(support.x,support.y,raid.x,raid.y),'jump clears the wall for a firing lane');
// Reverse the usual intercept. Escape the raid lane while retaining a
// sighting for indirect fire, without requiring an impact on the tank.
{
  const run=new Sim(t.map(),tutSquad(t));
  setupTut(run,t,{});
  for(const enemy of run.enemies) enemy.alive=false;
  const scout=run.player[0], threat=run.spawn({type:'tank',group:'raid',...raid});
  Object.assign(scout,O(15.5,12.5));
  threat.speed=0;
  run.updateVision();
  assert(run.teamSees('enemy',scout) && run.lof(threat,threat.x,threat.y,scout),'scout starts exposed');
  const pad=O(15.5,4.5);
  assert(run.useAbility(scout,pad.x,pad.y),'jump from the raid lane');
  for(let i=0;i<30 && scout.jump;i++)run.step();
  run.updateVision();
  assert(!scout.jump && run.dist(scout,pad)<.001,'land eight tiles away across the wall');
  assert(run.teamSees('player',threat) && !run.teamSees('enemy',scout) && !run.lof(threat,threat.x,threat.y,scout),'keep spotting from safety');
}
assert(findPath(m,inlet('east-raid').x,inlet('east-raid').y,raid.x,raid.y).length,'raid approach remains traversable');
// Exercise the real finale tracker (two tanks and then two mechs) rather
// than only proving that the authored spawn points are on the island.
const waveMap=t.map(),wave=new Sim(waveMap,tutSquad(t)),st={prep:true,ready:true,eta:0};
setupTut(wave,t,st);wave.time=10;t.track!(wave,st);
const wavePort=waveMap.approaches!.find(a=>a.id==='west-wave')!;
const inPort=(u:{x:number;y:number})=>u.x>=wavePort.x&&u.x<wavePort.x+2&&u.y>=wavePort.y&&u.y<wavePort.y+2;
let arrivals=wave.enemies.filter(e=>e.group==='wave');
assert(arrivals.length===2&&arrivals.every(inPort),'finale tanks actually enter via the marked wave inlet');
assert(Math.hypot(arrivals[0].x-arrivals[1].x,arrivals[0].y-arrivals[1].y)>1,'first pair spawns without overlap');
for(const u of arrivals)u.alive=false;
wave.time=11;t.track!(wave,st);wave.time=18;t.track!(wave,st);
arrivals=wave.enemies.filter(e=>e.group==='wave'&&e.alive);
assert(arrivals.length===2&&arrivals.every(inPort)&&arrivals.every(u=>u.kind==='mech'),'second-wave mechs use the very same marked inlet');
// A squad staying against the wall used to leave the second wave off-map.
const parked = wave.player[0];
parked.x=23.5; parked.y=24.5;
wave.time=23;
for (const u of arrivals) { u.target=parked; u.path=[]; }
wave.updateVision();
t.track!(wave,st);
assert(arrivals.every(u=>u.path.length && u.path[u.path.length-1].x>u.x),'stalled second wave routes out of the inlet');
console.log(`PASS: ${points.length} tutorial/attack anchors, ${free} walkable tiles, void collision, spotting/direct-fire, chassis cover and firing thresholds, both cover sides, jump reach, raid route, six connected approach modules and both finale waves, separate Crossing terrain`);

