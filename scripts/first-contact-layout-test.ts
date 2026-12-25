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
for(const [x,y] of points){
 const p=O(x,y);assert(!isBlocked(m,Math.floor(p.x),Math.floor(p.y)),`anchor blocked: ${x},${y}`);
 if(x!==8||y!==25)assert(findPath(m,m.playerStart.x,m.playerStart.y,p.x,p.y).length,`anchor unreachable: ${x},${y}`);
}
const k=s.player[0], tank=s.enemies[1],spot=O(9.5,10.5);
k.x=spot.x;k.y=spot.y;s.updateVision();
assert(s.teamSees('player',tank),'Kestrel sees the heavy tank from the lookout');
assert(!s.lof(k,k.x,k.y,tank),'the central structure blocks direct fire from the marker');
const left=O(13.5,5.5),east=O(20.5,1.5),right=O(15.5,5.5),west=O(1.5,6.5);
assert((s.coverInfo({...left,kind:'mech',cls:'Light'},east.x,east.y)?.parts.length??0)>=3,'east threat cover preserved');
assert((s.coverInfo({...right,kind:'mech',cls:'Light'},west.x,west.y)?.parts.length??0)>=3,'west threat cover preserved');
const raid=O(17.6,11.8),jump=O(15.5,6.5);assert(Math.hypot(raid.x-jump.x,raid.y-jump.y)<7,'jump approach within range');
assert(findPath(m,O(21,23.5).x,O(21,23.5).y,raid.x,raid.y).length,'raid approach remains traversable');
console.log(`PASS: ${points.length} tutorial/attack anchors, ${free} walkable tiles, void collision, spotting/direct-fire, both cover sides, jump reach, raid route, other levels unchanged`);
