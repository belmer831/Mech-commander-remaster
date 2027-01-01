import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const {Sim,DT,LOCS}=(await runnerImport('./src/sim.ts',{configFile:false})).module;
const {TUTS,TUT_LIST,tutSquad,setupTut}=(await runnerImport('./src/tutorials.ts',{configFile:false})).module;
const {repairMap,restore}=(await runnerImport('./src/repair/drill.ts',{configFile:false})).module;
const t=TUTS.repair;
function launch(fire=false){
  const sim=new Sim(repairMap(fire),tutSquad(t)),st={};
  setupTut(sim,t,st);
  const u=sim.player[0],r=st.repair,p=r.center;
  function run(n=1) {
    for(let i=0;i<n;i++){
      sim.step(false);
      if (!sim.result) t.track(sim,st);
      sim.events.length=0;
    }
  }
  function move(x,y) {
    sim.orderMove(u,x,y);
    for(let j=0;j<150 && (u.dest||u.moving);j++)run();
    assert.ok(Math.hypot(x-u.x,y-u.y)<.12,JSON.stringify([x,y,u.x,u.y]));
  }
  return {sim,u,r,p,run,move};
}
const eq=(n,v)=>assert.ok(Math.abs(n-v)<1e-6,n+' vs '+v);
assert.ok(!TUT_LIST.includes(t));
{
  const {u,r,run,move,p,sim}=launch();
  eq(u.hp/u.maxHp,.42);
  for(const i of [-1,0])for(const j of [-1,0])assert.equal(sim.map.blocked[(p.y+j)*sim.map.w+p.x+i],0);
  run(50);eq(r.delivered,0);assert.ok(!u.dest);
  move(p.x,p.y);run(13);eq(u.hp/u.maxHp,.42);
  for(let i=0;i<130&&r.delivered<6;i++)run();
  assert.equal(r.delivered,6);
  const hp=u.hp,reserve=r.reserve;
  move(p.x+2,p.y+2);run(20);eq(r.extension,0);eq(r.reserve,reserve);eq(u.hp,hp);
  move(p.x,p.y);run(240);eq(u.hp/u.maxHp,.77);assert.ok(r.spent);
  eq(u.hp,LOCS.reduce((n,l)=>n+u.parts[l].hp,0));
  move(p.x+1,p.y+1);move(p.x,p.y);run(200);eq(u.hp/u.maxHp,.77);eq(sim.salvage,0);
}
{
  const {u,r,run,move,p}=launch();
  restore(u,u.maxHp*.55);
  move(p.x,p.y);run(150);
  eq(u.hp,u.maxHp);eq(r.reserve,.32);
  const part=u.parts.la;part.hp=0;u.hp-=part.max;
  run(200);eq(part.hp,0);eq(r.reserve,.32);
  u.alive=false;eq(restore(u,22),0);
}
{
  const {u,r,p,run,move,sim}=launch(true);
  move(p.x,p.y);run(190);
  assert.ok(u.alive && sim.taken>0 && r.spent);
}
{
  const {r,u,p,sim,run}=launch();
  sim.orderMove(u,p.x-2,p.y-2);run(140);eq(r.delivered,0);
  u.x=p.x;u.y=p.y;u.shutdown=3;r.step(sim);eq(r.extension,0);
  u.shutdown=0;u.jump={};r.step(sim);eq(r.extension,0);
}
{
  const {pose,radius,tileWidth}=(await runnerImport('./src/repair/crane.ts',{configFile:false})).module;
  const {hardware,joints}=(await runnerImport('./src/repair/hardware.ts',{configFile:false})).module;
  const data=hardware(),m=new Float32Array(12*16),origin=[0,0,0];
  assert.ok(radius<=tileWidth);
  eq(pose(14.45,1,origin).angle-pose(1.4,0,origin).angle,Math.PI*2);
  // Sweep every rendered vertex, including partial extensions during a walk-off.
  let farthest=0;
  for (let frame=0;frame<=150;frame++) for(const reach of [0,.45,1]) {
    const p=pose(1.4+frame*13.05/150,reach,origin);
    if (reach===1 && p.heat>0) p.tip.forEach((v,i)=>eq(v,p.target[i]));
    joints(p,m);
    for (let v=0;v<data.length;v+=11) {
      const j=data[v+6]*16;
      const row=i=>m[i+12]+(m[i]*data[v]+m[i+4]*data[v+1]+m[i+8]*data[v+2])/4096;
      farthest=Math.max(farthest,Math.hypot(row(j),row(j+2)));
    }
  }
  assert.ok(farthest<=radius,'Crane exceeded the disk at '+farthest);
}
console.log('Field repair checks passed');
