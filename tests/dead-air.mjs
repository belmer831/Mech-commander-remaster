// Run with node tests/dead-air.mjs from the project root.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async f=>(await runnerImport('./src/'+f+'.ts',{configFile:false})).module;
const {Sim,DT}=await load('sim');
const {TUTS,TUT_LIST,tutSquad,setupTut,grade}=await load('tutorials');
const {yard,bays,caches}=await load('switchyard');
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
  at(k,15.5,16.5);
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
  at(k,17.5,14.5);
  step();assert(!g.lance.lock);
  assert.equal(s.taken,0);
  console.log('PASS smoke and terrain both cancel the entire lock');
}
{
  const {s,k,b,g,step}=range();
  at(b,3.5,12.5);at(k,14.5,24.5);
  step(44);
  at(k,15.5,16.5);step(35);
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
  r.alive=j.alive=false;at(k,21.5,6.5);
  step(79);checkPanels(s,'B',false);assert.equal(s.crates.length,0);
  step();checkPanels(s,'B',true);assert(g.alive && !s.objectives[0].done);
  assert.equal(s.salvage,0);
  assert.deepEqual(s.crates.map(c=>c.v),[10,20]);
  assert(s.crates.every(c=>s.explored[Math.floor(c.y)*s.map.w+Math.floor(c.x)]));
  assert(!s.observes(g,caches[0]) && s.observes(g,caches[1]));
  at(k,22.5,9.5);step();assert.equal(s.salvage,10);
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
  at(k,21.5,6.5);at(b,3.5,12.5);
  step(80);
  assert(D.active && !D.done && g.offline);
  at(k,14.5,24.5);at(b,10.5,24.5);
  step(59);assert(!D.done);
  step();assert.equal(s.result,'win');
  assert.equal(s.salvage,0);
  assert(j.alive && w.alive);
  console.log('PASS Raider first, skip all loot, extract while Jackal is alive');
}

// From deployment to debrief using only squad orders, with no unit placements or combat overrides.
function run(freightFirst){
  const {s,k,w,b,r,g,st,step,move}=boot();
  const [A,B,C,D]=s.objectives;
  let phase=0,delay=0,fire=false;
  move(k,23.5,15.5);move(w,23.5,17.4);move(b,3.5,10.5);
  for(let i=0;i<130/DT&&!s.result;i++){
    if(i===380)move(b,4.78,12.8);
    if(i===165)move(k,freightFirst?22.5:23.5,freightFirst?6.5:12.5);
    if(!phase&&(freightFirst?B.done:A.done)){
      assert.equal(A.done,!freightFirst);
      assert.equal(B.done,freightFirst);
      assert.equal(g.alive,freightFirst);
      phase=1;
      if(!freightFirst)move(k,22.5,6.5);
    }
    if(B.done&&!delay){s.usePing(25.5,20.5);delay=i+40;move(k,22.5,9.5)}
    if(phase===1&&A.done&&B.done&&i>=delay){phase=2;move(k,18.65,9.5)}
    if(phase===2&&i>delay&&!s.crates.some(c=>!c.sourceId)){phase=3;move(k,23.5,9.5)}
    if(!fire&&s.teamSees('player',r)&&A.done){
      fire=true;
      for(const u of [w,b]){s.setHoldFire(u,false);s.orderAttack(u,r)}
    }
    if(!fire&&phase>=2&&i>700&&w.order==='idle')move(w,19.5,15.5);
    if(D.active&&phase<4){
      assert(A.done&&B.done&&C.done);
      phase=4;
      for(const u of s.player){s.setHoldFire(u,false);move(u,12.5,24.5)}
    }
    step();
  }
  const result=grade(s,m,st);
  assert(result.win && result.lesson.ok && D.done);
  assert.equal(s.salvage,30);
  assert(s.player.every(u=>u.alive && s.dist(u,D)<=D.r));
  assert.equal(s.enemies.length,3);
  console.log('PASS',freightFirst?'Freight first':'Dispatch first',s.time.toFixed(1)+'s',result.stars);
}
run(false);run(true);
Math.random=nativeRandom;
