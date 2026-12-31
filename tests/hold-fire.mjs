// node tests/hold-fire.mjs
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim,firePending,IW}=await load('sim');
const {makeDrill}=await load('map');
const {commandStatus}=await load('commandStatus');
const {Planner}=await load('planner');
const {newWing}=await load('roost');

function field() {
  const s=new Sim(makeDrill('Warlord'),[]);
  s.units=[]; s.map.blocked.fill(0); s.map.height.fill(0); s.map.passive=true;
  const add=(name,team,x,y)=>Object.assign(s.mech(name,team,x,y),{face:0,torso:0,pface:0,ptorso:0,active:true});
  const k=add('Kestrel','player',20.5,20.5);
  const e=add('Warlord','enemy',24.5,20.5);
  const other=add('Raider','enemy',23.5,22.5);
  s.setHoldFire(k,true);
  for(const w of k.weapons)w.t=0;
  s.updateVision();
  assert(s.hasContact(k,e));
  return {s,k,e,other};
}
const label=u=>commandStatus(u)?.text;
const shots=s=>s.events.filter(ev=>ev.e==='fire');
{
  const {s,k,e}=field();
  s.designate(k,e);
  assert.equal(label(k),'FIRE WHEN CLEAR');
  assert(k.holdFire);
  const planner=new Planner(),before=s.save();
  let forecast;
  planner.request(s,(_,view)=>{forecast=view});
  assert.equal(forecast.salvos[0]?.target,e.id);
  assert.equal(s.save(),before,'planning cannot release the live guns');
  planner.destroy();
  s.think(k);
  assert.equal(k.holdFire,false);
  assert.equal(label(k),undefined);
  assert.equal(shots(s)[0]?.target,e);
}
{
  // The selected enemy starts outside a short weapon's range. The other
  // enemy can be shot immediately, and must not trip the release.
  const {s,k,e,other}=field();
  other.x=k.x+2; other.y=k.y;
  k.maxRange=3; k.engage=2.7;
  for(const w of k.weapons)w.range=3;
  s.updateVision();
  assert(s.canShoot(k,other) && !s.canShoot(k,e));
  s.designate(k,e);
  for(let i=0;i<100 && k.holdFire;i++) {
    s.think(k);
    if(k.holdFire)assert.equal(shots(s).length,0);
  }
  assert(k.x>20.5 && s.dist(k,e)<=3);
  assert.equal(shots(s)[0]?.target,e);
}
{
  const {s,k,e}=field();
  s.designate(k,e);
  const original=s.lof;
  s.lof=()=>false;
  s.think(k);
  assert(k.holdFire && !shots(s).length);
  s.lof=original;
  for(const w of k.weapons)w.t=1;
  s.think(k);
  assert(k.holdFire && !shots(s).length);
  for(const w of k.weapons){w.t=0;w.rest=true}
  s.think(k);
  assert(k.holdFire && !shots(s).length);
  for(const w of k.weapons)w.rest=false;
  k.torso=Math.PI;
  s.think(k);
  assert(k.holdFire && !shots(s).length);
  k.torso=0; s.think(k);
  assert(!k.holdFire && shots(s).length);
}
{
  const {s,k,e}=field();
  k.weapons=[IW('lrm','t')];k.weapons[0].t=0;
  e.x=k.x+2;
  s.designate(k,e);s.think(k);
  assert(k.holdFire && !shots(s).length,'missile minimum range');
  e.x=k.x+6;k.torso=0;s.think(k);
  assert(!k.holdFire && shots(s).length);
}
for(const cancel of ['stop','move','lost','dead','manual','auto','script','ground']){
  const {s,k,e}=field();
  s.designate(k,e);
  if(cancel==='stop')s.orderStop(k);
  if(cancel==='move')s.orderMove(k,21.5,20.5);
  if(cancel==='lost')s.playerSees.delete(e);
  if(cancel==='dead')e.alive=false;
  if(cancel==='manual')s.setHoldFire(k,true);
  if(cancel==='auto')s.orderAttack(k,e,true);
  if(cancel==='script')s.orderAttack(k,e);
  if(cancel==='ground')s.orderFire(k,e.x,e.y);
  s.think(k);
  assert(k.holdFire && !firePending(k) && !shots(s).length,cancel);
  assert.equal(label(k),'HOLD FIRE',cancel);
}
for(const cancel of [true,false]) {
  const {s,k,e}=field();
  s.orderMove(k,21.5,20.5);
  s.designate(k,e,true);
  assert(firePending(k) && !k.releaseOn);
  if(cancel)s.setHoldFire(k,true);
  assert(s.load(s.save()));
  const actor=s.player[0];
  s.think(actor);
  assert(actor.holdFire && !shots(s).length,'finish the route before firing');
  assert.equal(firePending(actor),!cancel);
  for(let i=0;i<100 && actor.holdFire;i++)s.think(actor);
  assert.equal(actor.holdFire,cancel);
  assert.equal(shots(s)[0]?.target?.id,cancel?undefined:e.id);
}
{
  const {s,k,e,other}=field();
  s.orderMove(k,21.5,20.5);
  s.designate(k,other,true);
  s.setHoldFire(k,true);
  s.designate(k,e,true);
  assert.equal(k.queue.length,1);
  assert.equal(k.queue[0].t,e);
  s.think(k);
  assert(k.holdFire && k.path.length);
  for(let i=0;i<100 && k.holdFire;i++)s.think(k);
  assert.equal(shots(s)[0]?.target,e);
}
{
  const {s,k,e,other}=field();
  s.designate(k,e);s.setHoldFire(k,true);
  s.designate(k,other,true);
  assert.equal(k.target,other,'a fresh tap must not wait behind a held attack');
  s.designate(k,e);
  assert(s.load(s.save()));
  const unit=s.player[0];
  s.think(unit);
  assert.equal(shots(s)[0]?.target?.id,e.id);
  assert(!unit.holdFire);
}
{
  const {s,k,e}=field();
  const second=s.mech('Kestrel','player',20.5,22.5);
  s.setHoldFire(second,true);
  s.designate(k,e);s.designate(second,e);
  for(const w of second.weapons)w.t=3;
  s.think(k);s.think(second);
  assert(!k.holdFire && second.holdFire && firePending(second));
}
{
  const {s,k}=field();
  s.wing=newWing();
  const d={group:'h3',entered:true,id:-101,alive:true,x:k.x+3,y:k.y,vx:0,vy:0,altitude:1,hp:100};
  s.wing.drones.push(d);
  s.designate(k,d);s.think(k);
  assert(!k.holdFire && s.events.some(e=>e.e==='intercept'));
}
console.log('PASS explicit attacks, range, sight, aim, reload, fallback fire, cancellations, queued saves, squad timing, air orders and forecast');
