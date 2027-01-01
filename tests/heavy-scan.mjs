// Run with node tests/heavy-scan.mjs
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim,DT,H1E,BASE_SPEED}=await load('sim');
const {deploy,drillMap,drillSquad,drillFromQuery}=await load('awareness');
const {copyForPlan,fromPlan}=await load('intent');
const {sweep,scanSignal}=await load('tankSight');
assert.equal(drillFromQuery(new URLSearchParams('sim=h1e'),false),'h1e');
const warning=H1E.search+H1E.scan;
assert(Math.abs(warning*DT/BASE_SPEED-2.25)<DT/BASE_SPEED);
assert.equal(sweep(H1E.search),0);
for(let i=1;i<=H1E.search;i++) assert(sweep(i)<=sweep(i-1));

// Both sound modes run until the same firing tick, independently of device rate.
for(const sampleRate of [44100,48000]){
  const ctx={sampleRate,createBuffer(channels,n,rate){
    assert.equal(channels,1);assert.equal(rate,sampleRate);
    const pcm=new Float32Array(n);
    return {getChannelData:()=>pcm};
  }};
  const acquire=scanSignal(ctx,false).getChannelData(0);
  const repeat=scanSignal(ctx,true).getChannelData(0);
  for(const pcm of [acquire,repeat]){
    assert.equal(pcm.length,Math.round(sampleRate*warning*DT/BASE_SPEED));
    assert(pcm.every(x=>Math.abs(x)<1));
    assert(pcm.slice(0,sampleRate*.2).some(x=>Math.abs(x)>.05));
    assert(pcm.slice(-sampleRate*.17).some(x=>Math.abs(x)>.1));
    assert(pcm.slice(-sampleRate*.01).every(x=>x===0),'silence before muzzle transient');
  }
  assert.notDeepEqual(acquire.subarray(0,5000),repeat.subarray(0,5000));
}
function setup(){
  const s=new Sim(drillMap('h1e'),drillSquad('h1e'));
  deploy(s,'h1e');
  const [k,w,b]=s.player, [e]=s.enemies, gun=e.weapons[0];
  assert(s.player.every(u=>u.holdFire && !s.map.blocked[Math.floor(u.y)*s.map.w+Math.floor(u.x)]));
  assert.equal(gun.kind,'ballistic');
  assert.equal(gun.dmg,45);
  for(let i=0;i<30&&!gun.painting;i++) s.step();
  assert.equal(gun.painting.target,k.id);
  return {s,k,w,b,e,gun};
}
function release(s){
  const gun=s.enemies[0].weapons[0], start=gun.painting.start;
  while(s.tick<start+warning){
    assert.equal(s.projs.length,0);
    assert.equal(gun.painting.start,start);
    s.step();
  }
  assert(!gun.painting);
  assert.equal(s.projs.length,1);
  const p=s.projs[0];
  assert.equal(p.kind,'ballistic');
  assert(p.heavyCannon);
  assert(Math.abs(Math.hypot(p.tx-p.sx,p.ty-p.sy)/p.dur-20)<1e-6);
  assert.equal(p.dmg,45);
  assert.equal(p.arc,0);
  assert(p.dur>DT);
  return p;
}
{
  const {s,k,e,gun}=setup();
  for(let i=0;i<24;i++) s.step();
  const forecast=fromPlan(structuredClone(copyForPlan(s)));
  const preview=release(forecast);
  const shot=release(s);
  assert.equal(preview.tgt,shot.tgt);
  assert.equal(shot.src,e.id);
  assert.equal(k.scannedAt,s.tick);
  assert.equal(k.hp,k.maxHp,'damage must wait for impact');
  assert.equal(H1E.reload,6);
  assert(gun.t>H1E.reload-.1);
  const firstShot=s.tick;
  for(let i=0;i<12;i++)s.step();
  assert.equal(k.maxHp-k.hp,45);
  assert(!gun.painting);
  // Stay pointed at the same mech between shots and through the next scan.
  for(let i=0;i<160 && !gun.painting;i++) {
    assert.equal(gun.tracking,k.id);
    s.step();
  }
  assert.equal(gun.painting?.target,k.id);
  assert.equal(gun.tracking,k.id);
  release(s);
  assert((s.tick-firstShot)*DT < 8,'shorter firing cycle even at low reload rate');
  assert.equal(gun.tracking,k.id);
  for(const y of [26,27])s.map.height[y*s.map.w+21]=3;
  s.updateVision();
  s.step();
  assert.equal(gun.tracking,undefined);
}
{
  const {s,k}=setup();
  k.evadeArmed=true;
  release(s);
  assert(k.slip);
  for(let i=0;i<12;i++)s.step();
  assert.equal(k.hp,k.maxHp);
}
{
  const {s,k,b}=setup();
  release(s);
  // Cross the flight path after launch. Only the ordinary shell can hit Bastion.
  b.x=b.px=21.5; b.y=b.py=27.21;
  for(let i=0;i<12;i++)s.step();
  assert.equal(k.hp,k.maxHp);
  assert.equal(b.maxHp-b.hp,45);
}
{
  const {s,k,gun}=setup();
  for(let i=0;i<warning-2;i++)s.step();
  for(const y of [26,27])s.map.height[y*s.map.w+21]=3;
  s.updateVision();
  s.step();
  assert(!gun.painting);
  for(let i=0;i<20;i++)s.step();
  assert.equal(s.projs.length,0);
  assert.equal(k.scannedAt,undefined);
}
{
  const {s,k,w,gun}=setup();
  for(let i=0;i<23;i++)s.step();
  w.x=w.px=21; w.y=w.py=27;
  k.x=k.px=26; k.y=k.py=36;
  s.updateVision();
  s.step();
  assert.equal(gun.painting.target,w.id);
  assert.equal(gun.painting.start,s.tick);
  release(s);
  assert.equal(w.scannedAt,s.tick);
}
{
  const {s,e,gun}=setup();
  s.kill(e);
  assert(!gun.painting);
  const light=s.spawn({type:'tank',x:16,y:26,tankClass:'Light'});
  assert(!light.weapons[0].painter);
  assert.equal(light.weapons[0].dmg,7);
  s.map.theme='desert';
  const heavy=s.spawn({type:'tank',x:16,y:26,tankClass:'Heavy'});
  assert(!heavy.weapons[0].painter);
  assert.equal(heavy.weapons[0].dmg,15);
}
console.log('Urban H1E scan, forecast, damage, cancellation, retarget, dodge and interception passed');
