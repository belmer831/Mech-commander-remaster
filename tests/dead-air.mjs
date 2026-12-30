// Run with node tests/dead-air.mjs from the project root.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async f=>(await runnerImport('./src/'+f+'.ts',{configFile:false})).module;
const {Sim,DT}=await load('sim');
const {TUTS,TUT_LIST,tutSquad,setupTut,grade}=await load('tutorials');
const {yard,bays,caches,dispatch,freight,pad}=await load('switchyard');
const m=TUTS.tutAir, nativeRandom=Math.random;
assert.deepEqual(TUT_LIST.slice(0,4).map(t=>t.id),['tut0','tut1','tutAir','tut2']);
function boot(seed=1){
  Math.random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
  const s=new Sim(m.map(),tutSquad(m)),st={};
  setupTut(s,m,st);
  const [k,w,b,r,j,g]=s.units;
  const move=(u,x,y)=>{const p=yard(x,y);s.orderMove(u,p.x,p.y)};
  const step=(n=1)=>{for(let i=0;i<n;i++){s.events.length=0;s.step();m.track(s,st)}};
  return {s,k,w,b,r,j,g,st,step,move};
}
function checkPanels(s,id,open){
  for(const [x,y] of bays[id]){
    const p=yard(x,y),i=p.y*s.map.w+p.x;
    assert.equal(s.map.blocked[i],open?0:1);
    assert.equal(s.map.height[i],open?0:3);
  }
}
function at(u,x,y) {
  const p=yard(x,y);
  Object.assign(u,{...p,px:p.x,py:p.y});
}

{
  const {s,r,step}=boot();
  assert(s.shroud && s.player.every(u=>u.holdFire));
  assert.deepEqual(s.enemies.map(u=>u.name),['Raider','Jackal','L6 Lance']);
  assert.equal(s.objectivePoint(s.objectives[2]),undefined);
  const cell=p=>Math.floor(p.y)*s.map.w+Math.floor(p.x);
  for(const p of [yard(12,31),yard(32,15)]){
    assert(s.explored[cell(p)] && !s.vis[cell(p)]);
  }
  for(const p of [...s.enemies,...s.objectives.slice(0,2),...caches])assert(!s.explored[cell(p)]);
  const i=Math.floor(r.y)*s.map.w+Math.floor(r.x);
  assert.equal(s.explored[i],0);
  assert(s.usePing(r.x,r.y));assert(s.pips.has(r.id));
  step(10);
  assert(s.pips.has(r.id) && !s.lastSeen.has(r.id) && !s.playerSees.has(r));
  assert.equal(s.objectivePoint(s.objectives[2]),undefined);
  assert.equal(s.explored[i],0);
  step(100);
  assert.equal(s.enemySees.size,0);
  assert.equal(s.taken,0);
  assert.equal(s.pings.length,0);
  console.log('PASS hidden patrol, anonymous scan and safe deployment');
}
function range(){
  const test=boot();
  const {s,k,r,j,g}=test;
  r.alive=j.alive=false;
  at(k,21.5,20.5);
  s.updateVision();
  assert(s.observes(g,k));
  return test;
}
{
  const {s,g,k,step}=range();
  const hp=k.hp, ticks=[];
  for(let i=0;i<47;i++){
    step();
    if(s.events.some(ev=>ev.e==='fire'&&ev.u===g))ticks.push(s.tick);
  }
  assert.deepEqual(ticks,[31,36,41,46]);
  assert.equal(hp-k.hp,60);
  assert(!g.target&&!g.lance.lock);
  step(58);
  assert(!g.lance.lock);
  step();assert.equal(g.lance.lock.start,106);
  console.log('PASS 1.5s warning, four 15-damage pulses, 3s cooldown');
}
{
  const {s,k,g,step}=range();
  step(26);
  s.smokes.push({x:g.x,y:g.y+2,r:1,t:.5});
  step(3);assert(!g.lance.lock);
  step(13);assert.equal(s.taken,0);
  assert(g.lance.lock.start>35);
  at(k,27.5,19.5);
  step();assert(!g.lance.lock);
  assert.equal(s.taken,0);
  console.log('PASS smoke and terrain both cancel the entire lock');
}
{
  const {s,k,b,g,step}=range();
  at(b,...dispatch);at(k,32,29);
  step(44);
  at(k,21.5,20.5);step(35);
  assert.equal(s.taken,15);
  checkPanels(s,'A',false);
  step();
  assert(g.offline && !g.alive && !g.lance.lock);
  assert.equal(s.salvage,0);
  checkPanels(s,'A',true);checkPanels(s,'B',false);
  step(62);
  assert.equal(s.taken,15);
  assert(!s.crates.some(c=>c.sourceId===g.id));
  console.log('PASS breaker cuts a live burst without awarding a wreck');
}
{
  const {s,k,r,j,step,g}=boot();
  r.alive=j.alive=false;at(k,...freight);
  step(79);checkPanels(s,'B',false);assert.equal(s.crates.length,0);
  step();checkPanels(s,'B',true);assert(g.alive && !s.objectives[0].done);
  assert.equal(s.salvage,0);
  assert.deepEqual(s.crates.map(c=>c.v),[10,20]);
  assert(s.crates.every(c=>s.explored[Math.floor(c.y)*s.map.w+Math.floor(c.x)]));
  assert(!s.observes(g,caches[0]) && s.observes(g,caches[1]));
  at(k,32.5,10.5);step();assert.equal(s.salvage,10);
  const restored=boot().s;assert(restored.load(s.save()));
  checkPanels(restored,'B',true);checkPanels(restored,'A',false);
  assert.deepEqual(restored.crates.map(c=>c.v),[20]);
  console.log('PASS garage before power, optional pickups, exposed deep stack and restore');
}

{
  const {s,k,w,b,r,j,g,step}=boot();
  // The patrol can be the first objective. No other kill or pickup is required.
  s.damage(r,r.hp*3);
  step();
  const [A,B,C,D]=s.objectives;
  assert(C.done && !A.done && !B.done && !D.active);
  j.active=false;j.patrol=[];j.path=[];
  at(k,...freight);at(b,...dispatch);
  step(80);
  assert(D.active && !D.done && g.offline);
  at(k,32,29);at(b,29,32);
  step(59);assert(!D.done);
  step();assert.equal(s.result,'win');
  assert.equal(s.salvage,0);
  assert(j.alive && w.alive);
  console.log('PASS Raider first, skip all loot, extract while Jackal is alive');
}

{
  const {s,k,r,step,move}=boot();
  const [A,B,,D]=s.objectives;
  assert(s.dist(A,D)>22 && s.dist(B,D)>22 && s.dist(A,B)>28);
  // Preserve the open near edge in projection. Taller scenery belongs at
  // the side of the loop, away from the view up the center from the pad.
  for(const b of s.map.buildings){
    const x=b.x-yard(0,0).x+b.w/2, y=b.y-yard(0,0).y+b.d/2;
    assert(x+y<=44 || Math.abs(x-y)>=4);
  }
  for(let i=0;i<26/DT;i++){
    step();
    assert(!s.enemySees.size && !s.playerSees.size);
  }
  move(k,22.5,21.5);
  for(let i=0;i<12/DT && !s.playerSees.has(r);i++)step();
  assert(s.playerSees.has(r) || s.enemySees.has(k));
  console.log('PASS safe deployment through a full patrol and an exposed central shortcut');
}

// From deployment to debrief using only squad orders, with no unit placements or combat overrides.
function run(freightFirst){
  const {s,k,w,b,r,st,step,move}=boot();
  const [A,B,,D]=s.objectives;
  const route=(u,...points)=>{
    const p=yard(...points.pop());
    s.orderMove(u,p.x,p.y,points.map(([x,y])=>yard(x,y)));
  };
  route(k,[32.5,18.5],freightFirst?freight:[32.5,13.5]);
  route(b,[8.5,31.5],dispatch);
  route(w,[32.5,24.5],[31.5,19.5],[27.5,20.5]);
  const scan=yard(22.5,20.5);
  assert(s.usePing(scan.x,scan.y) && s.pips.has(r.id));
  let first,shot=false,loot=false,deep=false,back=false,leave=false;
  for(let i=0;i<100/DT&&!s.result;i++){
    if(!first && (A.done||B.done))first=A.done?'A':'B';
    if(!A.done){
      assert(!s.enemySees.size && !s.playerSees.size);
    }else if(!shot && s.teamSees('player',r) && s.canAmbush(w,r)){
      shot=true;
      if(!freightFirst)move(k,...freight);
      for(const u of [w,b]){s.setHoldFire(u,false);s.orderAttack(u,r)}
    }
    if(B.done&&!loot){loot=true;move(k,32.5,10.5)}
    if(A.done&&B.done&&!deep&&s.salvage>=10){deep=true;move(k,25.5,10.5)}
    if(deep&&!back&&!s.crates.some(c=>c.sourceId==null)){back=true;route(k,[32.5,10.5],pad)}
    if(!leave&&D.active&&back){
      leave=true;
      for(const u of s.player){s.setHoldFire(u,false);move(u,...pad)}
    }
    step();
  }
  assert.equal(first,freightFirst?'B':'A');
  const result=grade(s,m,st);
  assert(result.win && result.lesson.ok && D.done);
  assert.equal(s.salvage,30);
  assert(s.player.every(u=>u.alive && s.dist(u,D)<=D.r));
  assert.equal(s.enemies.length,3);
  console.log('PASS',freightFirst?'Freight first':'Dispatch first',s.time.toFixed(1)+'s',result.stars);
}
run(false);run(true);
Math.random=nativeRandom;
