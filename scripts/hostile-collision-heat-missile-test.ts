import assert from 'node:assert/strict';
import { Sim, DT, OVERHEAT } from '../src/sim';
import type { GameMap } from '../src/map';
const point=(x:number,y:number)=>({x,y});
function fresh(kind:'tank'|'Raider'='tank') {
  const w=18,h=12, map:GameMap={w,h,ground:new Uint8Array(w*h),blocked:new Uint8Array(w*h),height:new Uint8Array(w*h),walls:[],buildings:[],props:[],rocks:[],playerStart:point(3.5,5.5),spawns:[{type:kind,x:8.5,y:5.5,group:'test'}],sites:[],reveal:true};
  const sim=new Sim(map), u=sim.player[0], enemy=sim.enemies[0];
  for(const o of sim.player.slice(1)) o.alive=false;
  for(const o of sim.units) { o.weapons=[]; o.beh=null; o.watch=null; }
  return {sim,u,enemy,map};
}
function walk(sim:Sim,u:ReturnType<typeof fresh>['u'],e:ReturnType<typeof fresh>['enemy'],ticks:number) {
  for(let i=0;i<ticks;i++) {
    if(u.path.length) sim.walk(u);
    else if(u.loop?.length) sim.lap(u);
    sim.separate();
    assert(sim.dist(u,e)>=u.radius+e.radius-1e-5,'no hostile overlap');
  }
}
for(const kind of ['tank','Raider'] as const) {
  // Direct taps stop on approach side and do not displace the enemy.
  {const {sim,u,enemy}=fresh(kind); sim.orderMove(u,enemy.x,enemy.y);walk(sim,u,enemy,300);
   assert(u.x>3.5 && u.x<enemy.x && sim.dist(u,enemy)<1.7);assert.deepEqual(point(enemy.x,enemy.y),point(8.5,5.5));}
  // The path detours around enemies and reaches a point beyond them.
  {const {sim,u,enemy}=fresh(kind); sim.orderMove(u,13.5,5.5);walk(sim,u,enemy,500);
   assert(sim.dist(u,point(13.5,5.5))<.1,'detour reaches goal');assert.deepEqual(point(enemy.x,enemy.y),point(8.5,5.5));}
  // A patrol planned before contact will re-route when a unit enters its path.
  {const {sim,u,enemy}=fresh(kind);enemy.y=9.5;sim.orderMove(u,13.5,5.5);sim.loopFrom(u,0);enemy.y=5.5;
   let furthest=u.x;for(let i=0;i<700;i++){walk(sim,u,enemy,1);furthest=Math.max(furthest,u.x);}
   assert(furthest>13.3 && u.loop?.length,'patrol detours and remains active');assert.deepEqual(point(enemy.x,enemy.y),point(8.5,5.5));}
  // A solid one-tile passage with an enemy in the way cannot be forced open.
  {const {sim,u,enemy,map}=fresh(kind);for(let x=0;x<map.w;x++)for(let y=0;y<map.h;y++)if(y!==5)map.blocked[y*map.w+x]=1;
   sim.orderMove(u,13.5,5.5);walk(sim,u,enemy,500);assert(u.x<enemy.x && u.x>6);assert.deepEqual(point(enemy.x,enemy.y),point(8.5,5.5));}
}
{const {sim,u}=fresh();u.heat=81;assert(sim.ventHeat(u));for(let t=0;t<OVERHEAT.ventSecs/DT+2;t++)sim.think(u);assert.equal(u.heat,0);assert.equal(u.shutdown,0);assert(!u.hot);assert(u.ventCD!>0);}
{const {sim,u}=fresh();const weapon={name:'test',kind:'missile' as const,range:10,min:3,arc:Math.PI,cd:1,t:0,dmg:1,shots:1,heat:0,loc:'la' as const,off:false};
 const old=Math.random;try{Math.random=()=>.99;const errors=[3,6.5,10].map(d=>{const x=u.x+d;sim.fire(u,weapon,x,u.y,null);const p=sim.projs.at(-1)!;return Math.hypot(p.tx-x,p.ty-u.y);});assert(errors[0]>errors[1] && errors[1]>errors[2]);assert(errors[0]>.7 && errors[2]<.7);}finally{Math.random=old;}}
console.log('Passed: tank/mech direct movement, detour, moving obstacle patrol, blocked corridor, full vent, missile range spread.');
