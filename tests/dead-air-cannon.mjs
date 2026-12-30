// Follow the real Dead Air lock with the deployed rig. Stand in for Phaser
// images and the GPU upload, retaining the pose, socket and particle math.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {game} from './dead-air-world.mjs';

const key='warlord/pc14',bytes=gunzipSync(readFileSync('public/'+key+'.bin'));
const end=4+bytes.readUInt32LE(0),layout=JSON.parse(bytes.toString('utf8',4,end));
const id=Object.fromEntries(layout.names.map((n,i)=>[n,i]));
const samples=new Int16Array(bytes.buffer,bytes.byteOffset+end+layout.vertices*16+layout.indices*2);
const phases=[],sound={};
game.sfx.syncPhase=(cue,offset,rate)=>sound[cue]={offset,rate};
game.models.set(key,{layout,id,samples,draw:()=>true,drawCharge(matrix,frame,p){
  let streaks=0,extent=0;
  game.chargeParticles(frame,p,(a,b,width,color,alpha)=>{
    if(a!==b && alpha>.05){streaks++;extent=Math.max(extent,Math.hypot(a.x,a.y))}
  });
  phases.push({p,streaks,extent});
  return true;
}});
const textures=new Map();
function image(){return {
  x:190,y:320,depth:20,scaleX:1,visible:true,
  setTexture(k){this.texture=textures.get(k);return this},
  setVisible(v){this.visible=v;return this},setScale(){return this},
  setDepth(d){this.depth=d;return this},setPosition(x,y){this.x=x;this.y=y;return this}
}}
const scene={events:{once(){}},game:{renderer:{type:1},canvas:{addEventListener(){}}},
  add:{image},textures:{createCanvas(key,width){
    const tex={key,source:[{width}],setFilter(){}};
    textures.set(key,tex);return tex;
  }}};
const high=image(),hunter=new game.Hunter(scene,image(),high,false,key);
const air=new game.AirMission(),s=air.ex.s,[warden,,bastion]=s.player,boss=s.enemies[2],gun=boss.weapons[2];
air.checkpoint('charge');
assert.equal(s.tick,gun.charge.start);

assert.equal(air.lesson.beat,'launch');
assert.equal(gun.charge.target,warden.id);
assert(s.playerSees.has(boss));
const view={u:boss,high,hunter};
let fallback;
const world=Object.assign(Object.create(game.World.prototype),{sim:s,air,views:[view],speed:1,slow:1,
  fields:{finish(){},spriteCharge(body,heading,p){fallback=p}}});
function draw(paused=false){
  world.paused=paused;
  hunter.battle(s,boss,paused?0:.05,boss.face,boss.torso,0,1,0);
  world.drawParticleFields(0);
  const ring=hunter.intake.image;
  assert.equal(ring.visible,!!gun.charge);
  assert.equal(fallback,undefined);
  if(!gun.charge){assert.equal(sound.pc_charge.offset,undefined);return}
  const m=hunter.muzzle('energy',2),age=s.tick-gun.charge.start;
  assert(Math.hypot(ring.x-high.x-m.x,ring.y-high.y-m.y)<.001);
  assert(ring.depth>high.depth);
  assert(Math.abs(phases.at(-1).p-age/30)<1e-6);
  assert.equal(sound.pc_charge.offset,age*.05);
  assert.equal(sound.pc_charge.rate,paused?0:game.BASE_SPEED);
}
draw(true);
s.setHoldFire(warden,false);s.setHoldFire(bastion,false);s.useAbility(bastion);
s.orderMove(bastion,18.5,24.5,[{x:18.5,y:29.5},{x:18.5,y:25.5}]);
air.lesson.execute();
const start=gun.charge.start;
for(let n=1;n<=30;n++){
  s.events.length=0;
  const prompt=air.tick();
  draw(prompt);
  assert.equal(s.events.some(e=>e.particle),n===30);
  if(n===15){
    assert(phases.at(-1).streaks>100);
    // Fog skips the pose pass, so leaveVision must hide the separate field.
    s.playerSees.delete(boss);hunter.leaveVision();world.drawParticleFields(0);
    assert(!hunter.intake.image.visible && sound.pc_charge.offset===undefined);
    s.playerSees.add(boss);draw();
    view.hunter=undefined;world.drawParticleFields(0);
    assert.equal(fallback,.5);
    view.hunter=hunter;fallback=undefined;
  }
  if(prompt){
    assert.equal(n,23);
    assert.equal(air.lesson.beat,'screen');
    const snapshot=phases.length;
    draw(true);draw(true);
    assert.equal(phases.length,snapshot);
    // Deliberately ignore the smoke order to test an uninterrupted shot.
    air.lesson.execute();
  }
}
assert(phases.at(-1).extent<phases[15].extent);
assert.equal(s.tick-start,30);
assert.equal(gun.t,4.5);
assert.equal(warden.overloadUntil,s.tick+40);
console.log('PASS Warlord muzzle, swirl, charge audio timing, pause, fog, fallback, 30-tick discharge and two-second overload');
const smoke=new game.AirMission();
smoke.checkpoint('smoke');
const sim=smoke.ex.s,w=sim.player[0],h=sim.enemies[2];
view.u=h;world.sim=sim;world.air=smoke;
hunter.battle(sim,h,0,h.face,h.torso,0,1,0);
world.paused=true;world.drawParticleFields(0);
assert(hunter.intake.image.visible);
assert(sim.useAbility(w,w.x,w.y));
smoke.lesson.execute();smoke.tick();
hunter.battle(sim,h,.05,h.face,h.torso,0,1,0);
world.paused=false;world.drawParticleFields(0);
assert(!h.weapons[2].charge && !hunter.intake.image.visible && sound.pc_charge.offset===undefined);
assert.equal(h.weapons[2].t,0);
assert(!sim.events.some(e=>e.particle));
console.log('PASS self-smoke cancels the active field and sound without firing or reloading');
