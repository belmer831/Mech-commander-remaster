import { TUTS, tutSquad, setupTut } from '../src/tutorials';
import { Sim } from '../src/sim';
import { findPath, isBlocked } from '../src/path';
import { makeMap } from '../src/map';
const assert=(ok:unknown,msg:string)=>{if(!ok)throw new Error(msg);};
const t=TUTS.tut0,m=t.map(),s=new Sim(m,tutSquad(t));setupTut(s,t,{});
const O=(x:number,y:number)=>({x:x+10,y:y+14});
const points=[[8,25],[12,20],[20,15.5],[9.5,10.5],[10,5],[13,15],[13.5,5.5],[15.5,5.5],[20.5,1.5],[1.5,6.5],[15.5,6.5],[15.5,15.5],[21,23.5],[17.6,11.8],[1.5,26],[-.5,9.5],[13,25],[4,25.5],[20.5,25.5],[1.5,12],[-7,9.5],[-5,9.5]];
assert(m.island&&m.theme==='desert','first contact uses the desert island');
assert(!TUTS.tut1.map().island && !makeMap().island,'other maps remain unchanged');
let free=0;
for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++){
  const i=y*m.w+x;if(!m.island![i])assert(isBlocked(m,x,y)&&m.height[i]===0,'void is blocked and offers no cover');
  if(!isBlocked(m,x,y))free++;
}
assert(free===617 && m.island!.reduce((a,b)=>a+b,0)===654,'approved island and walkable footprint unchanged');
assert((m.desert?.scrap?.length??0)>0 && (m.desert?.dressing?.length??0)>0,'curated scrapyard dressing present');
for(const d of m.desert!.scrap!) {
  assert(m.rocks.some(r=>r.x===d.x&&r.y===d.y)&&m.height[d.y*m.w+d.x]===2,'scrap variations only replace existing full-cover obstacles');
}
for(const d of m.desert!.dressing!) {
  const x=Math.floor(d.x),y=Math.floor(d.y),i=y*m.w+x;
  assert(m.island![i]&&!isBlocked(m,x,y)&&m.height[i]===0,'ground dressing introduces no collision or cover');
}
for(const [x,y] of points){
 const p=O(x,y);assert(!isBlocked(m,Math.floor(p.x),Math.floor(p.y)),`anchor blocked: ${x},${y}`);
 if(x!==8||y!==25)assert(findPath(m,m.playerStart.x,m.playerStart.y,p.x,p.y).length,`anchor unreachable: ${x},${y}`);
}
const k=s.player[0], tank=s.enemies[1],spot=O(9.5,10.5);
k.x=spot.x;k.y=spot.y;s.updateVision();
assert(s.teamSees('player',tank),'Kestrel sees the heavy tank from the lookout');
assert(!s.lof(k,k.x,k.y,tank),'the central structure blocks direct fire from the marker');
// Chassis-specific height affordances: use actual First Contact map tiles.
const bastion={...k,name:'Bastion',cls:'Heavy'};
assert(s.los(k.x,k.y,tank.x,tank.y,s.eye(k)),'Kestrel eyes clear wall');
assert(s.lof(bastion,k.x,k.y,tank),'Bastion arm fire clears adjacent wall');
const behindWall=O(9.5,10.5);
assert(s.coverInfo({...behindWall,kind:'mech',cls:'Light'},tank.x,tank.y)?.parts.length===5,'wall grants Kestrel full direct-fire cover');
assert(s.coverInfo({...behindWall,kind:'mech',cls:'Heavy'},tank.x,tank.y)?.parts.slice().sort().join(',')==='ll,rl','wall grants Bastion leg cover only');
const low=O(13.5,5.5), lowTarget=O(16.5,5.5);
assert(s.coverInfo({...low,kind:'mech',cls:'Light'},lowTarget.x,lowTarget.y)?.parts.slice().sort().join(',')==='ll,rl,t','low barricade protects Kestrel legs and torso under current rules');
assert(s.coverInfo({...low,kind:'mech',cls:'Heavy'},lowTarget.x,lowTarget.y)?.parts.length===0,'low barricade grants Bastion no cover');
assert(s.lof(k,low.x,low.y,{...tank,...lowTarget}) && s.lof(bastion,low.x,low.y,{...tank,...lowTarget}),'both chassis can fire over low barricade');
const buildingA=O(.5,2.5), buildingB=O(4.5,2.5);
assert(!s.los(buildingA.x,buildingA.y,buildingB.x,buildingB.y,s.eye(k))&&!s.los(buildingA.x,buildingA.y,buildingB.x,buildingB.y,s.eye(bastion)),'tall workshop blocks both chassis sight');
assert(!s.lof(bastion,buildingA.x,buildingA.y,{...tank,...buildingB}),'tall workshop blocks Bastion direct fire');
const left=O(13.5,5.5),east=O(20.5,1.5),right=O(15.5,5.5),west=O(1.5,6.5);
assert((s.coverInfo({...left,kind:'mech',cls:'Light'},east.x,east.y)?.parts.length??0)>=3,'east threat cover preserved');
assert((s.coverInfo({...right,kind:'mech',cls:'Light'},west.x,west.y)?.parts.length??0)>=3,'west threat cover preserved');
const raid=O(17.6,11.8),jump=O(15.5,6.5);assert(Math.hypot(raid.x-jump.x,raid.y-jump.y)<7,'jump approach within range');
assert(findPath(m,O(21,23.5).x,O(21,23.5).y,raid.x,raid.y).length,'raid approach remains traversable');
console.log(`PASS: ${points.length} tutorial/attack anchors, ${free} walkable tiles, void collision, spotting/direct-fire, chassis cover and firing thresholds, both cover sides, jump reach, raid route, other levels unchanged`);
