import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim,DT,ABILITY}=await load('sim');
const {TUTS,tutSquad,setupTut}=await load('tutorials');
const {drill}=(await runnerImport('./tests/evadeDrill.ts',{configFile:false})).module;
const t=TUTS.tut0, config={armed:false,run:false};
drill(t,config);
let seed=724;
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
function trial(armed,run=false,prepare=()=>{}){
  Object.assign(config,{run,armed});
  const s=new Sim(t.map(),tutSquad(t)),st={};
  setupTut(s,t,st);
  const k=s.player[0], e=s.enemies[0],events=[];
  prepare(s,k,e);
  for(let i=0;i<2/DT;i++){
    s.step(); t.track(s,st);events.push(...s.events);s.events.length=0;
  }
  return {s,k,e,st,events,boosts:events.filter(ev=>ev.e==='thrust').length};
}
for(let i=0;i<40;i++){
  for(const [armed,run,result] of [[false,false,'Hit'],[true,false,'Evaded'],[true,true,'Near miss'],[false,true,'Near miss']]){
    const {s,k,st,events,boosts}=trial(armed,run);
    assert.equal(st.result,result,JSON.stringify({st,x:k.x,y:k.y,boosts,run,armed,events:events.map(e=>e.e)}));
    assert.equal(boosts,Number(result==='Evaded'));
    assert.equal(k.abT>0,!!boosts);
    assert.equal(s.hits.enemy,Number(result==='Hit'));
    assert.equal(s.shots.enemy,1);
    assert.ok(!k.jump && !k.slip);
    if(boosts){
      assert.ok(k.abT<=ABILITY.jump.cd && k.abT>ABILITY.jump.cd-2);
      assert.equal(s.canUse(k),false);
      assert.equal(events.some(ev=>ev.e==='land'),false);
      assert.ok(Math.abs(Math.hypot(k.x-19.5,k.y-36)-3.5)<.001);
      assert.ok(k.x>22,'the drill keeps the entire dodge in frame');
      assert.equal(st.burn.elapsed,.4);
      assert.equal(events.filter(ev=>ev.e==='avoided' && ev.boosted).length,1);
    }
  }
}
console.log('160 independent trials passed');
for(const prepare of [
  (s,k)=>{k.abT=5},
  (s,k)=>{k.held=true},
  (s,k)=>{k.heat=105;k.sink=0},
  (s,k,e)=>{e.weapons[0].dmg=7},
  (s,k)=>{k.shutdown=5},
  (s,k)=>{for(let y=34;y<38;y++)for(const x of [18,20])s.map.blocked[y*s.map.w+x]=1},
]) {
  const {boosts,st}=trial(true,false,prepare);
  assert.equal(boosts,0,String(prepare));
  assert.equal(st.result,'Hit');
}
const {s,k,e,events}=trial(true);
const p=events.find(ev=>ev.e==='impact').projectile;
const j=events.find(ev=>ev.e==='thrust').slide;
assert.ok(Math.abs(j.dx*(p.sx-p.tx)+j.dy*(p.sy-p.ty))<1e-6);
s.fire(e,e.weapons[0],k.x,k.y,k);
for(let i=0;i<.7/DT;i++)s.step();
assert.equal(s.hits.enemy,1,'a second shot can hit during the shared cooldown');
assert.equal(s.events.some(ev=>ev.e==='avoided'),false);
assert.equal(k.evadeArmed,true);
console.log('Cooldown, heat, Wait, shutdown, weak fire, blocked ground, direction and second shot passed.');
const wall=trial(true,false,(s)=>{
  for(let y=34;y<38;y++)s.map.blocked[y*s.map.w+20]=1;
});
assert.equal(wall.st.result,'Evaded');
assert.ok(wall.k.x<19,'takes the alternate side when necessary');
const jump=trial(true,false,(s,k)=>assert.equal(s.useAbility(k,20.25,36),true));
assert.equal(jump.boosts,0);
assert.ok(jump.k.abT>0 && jump.k.evadeArmed);
assert.equal(jump.events.filter(ev=>ev.e==='land').length,1);
const disrupted=trial(true,false,(s,k)=>{
  const step=s.step.bind(s);
  s.step=()=>{
    step();
    if(k.slip){
      for(let y=34;y<38;y++)for(const x of [18,20])s.map.blocked[y*s.map.w+x]=1;
    }
  };
});
assert.equal(disrupted.boosts,1);
assert.equal(disrupted.st.result,'Hit','an interrupted thrust confers no invulnerability');
assert.equal(disrupted.events.some(ev=>ev.e==='avoided'),false);
console.log('Alternate exit, manual jump priority and interrupted evade passed.');
const corridor=trial(true,false,(s)=>{
  for(let y=32;y<=40;y++)for(const x of [16,22])s.map.blocked[y*s.map.w+x]=1;
});
assert.equal(corridor.st.result,'Evaded');
const partial=Math.hypot(corridor.k.x-19.5,corridor.k.y-36);
assert.ok(partial>=1.11 && partial<3.5,'the jets throttle back inside a corridor');
const ally=trial(true,false,(s)=>{
  s.add('tank','player','Ally',21.2,35.36,{hp:100,weapons:[],radius:.5,speed:0});
});
assert.equal(ally.st.result,'Evaded');
assert.ok(ally.k.x<17,'the clear endpoint beyond the ally is not a valid path');
console.log('Full-length dodge feedback, short fallback and occupied route passed.');

// A north-to-south round makes the two possible sides unambiguous.
// Exercise the selection policy with no scatter, then advance real sim ticks.
const {evade}=await load('evade');
function choose(setup=()=>{}) {
  const s=new Sim(t.map(),tutSquad(t)),st={};
  setupTut(s,t,st);
  const [u]=s.player,[tank]=s.enemies;
  Object.assign(u,{x:20,y:36.5,px:20,py:36.5,evadeArmed:true});
  Object.assign(tank,{x:20,y:30.5});
  s.map.blocked.fill(0);s.map.height.fill(0);
  s.fire(tank,tank.weapons[0],u.x,u.y,u);
  const p=s.projs[0];
  Object.assign(p,{tx:u.x,ty:u.y,dur:.35});
  const wall=(x,y)=>{s.map.blocked[y*s.map.w+x]=1;s.map.height[y*s.map.w+x]=2};
  setup(s,u,p,wall);
  evade(s,p,DT,20,ABILITY.jump.cd);
  return {s,u,p,wall};
}
assert.equal(choose().u.slip.dx,3.5,'stable left of shooter on an exact tie');
assert.equal(choose((s,u,p,wall)=>wall(16,35)).u.slip.dx,-3.5,'prefer shooter-facing cover');
assert.equal(choose((s,u)=>u.px+=.04).u.slip.dx,-3.5,'favor current stride');
assert.equal(choose((s,u,p)=>s.projs.push({...p,tx:23.5})).u.slip.dx,-3.5,'avoid a second impact');
assert.equal(choose((s,u)=>{s.map.hot=new Uint8Array(s.map.w*s.map.h);s.map.hot[36*s.map.w+21]=1}).u.slip.dx,-3.5,'avoid fire');
assert.equal(choose((s,u)=>u.queue=[{k:'ability',x:16,y:36}]).u.slip,undefined,'reserve a queued jump');
const corner=choose((s,u,p,wall)=>{
  p.sx=u.x+4;p.sy=u.y-4;
  // The center line misses the corner of this tile. The hull clips it.
  u.y=p.ty=u.py=36.35;
  wall(21,36);
});
assert.ok(corner.u.slip.dx<0 && corner.u.slip.dy<0,'reject diagonal corner clipping');
const blocked=choose();
blocked.s.step();
const first=blocked.u.x;
assert.ok(first>20 && first<21);
blocked.s.add('tank','player','Crossing ally',22.1,36.5,{hp:100,weapons:[],radius:.5,speed:0});
blocked.s.step();
assert.equal(blocked.u.x,first,'stop before a new blocker enters the next segment');
assert.equal(blocked.u.slip,undefined);
assert.ok(blocked.u.abT>0,'an interrupted burn still costs the charge');
console.log('Direction, cover, stride, crossfire, fire, reserved jump, corners and dynamic obstruction passed.');
