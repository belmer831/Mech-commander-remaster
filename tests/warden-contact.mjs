// Test the real World tick, rescue trigger and recovery flight without a canvas.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
globalThis.window={innerWidth:390,innerHeight:844,devicePixelRatio:2};
globalThis.document={hidden:false,createElement(){return {addEventListener(){},getContext(){return null;}};}};
globalThis.location={search:''};
const calls=[];
globalThis.testRadio=name=>calls.push(name);
const {module:{World,Sim,setupTut,tutSquad,TUTS,marks,RecoveryFlight,toScreen,UIS}}=await runnerImport('./src/world.ts',{
  configFile:false,plugins:[{
    name:'headless-rescue',enforce:'pre',
    resolveId(id){
      if(id==='virtual:scene')return '\0scene';
      if(id.endsWith('.css'))return '\0style';
      if(id==='./sound')return '\0effects';
    },
    load(id){
      if(id==='\0scene')return 'export default { Scene:class{} }';
      if(id==='\0style')return 'export default {}';
      if(id==='\0effects')return 'export const sfx={warden:globalThis.testRadio,play(){},flyby(){}}';
    },
    transform(code,id){
      code=code.replaceAll("'phaser'","'virtual:scene'");
      if(id.endsWith('/src/world.ts'))return code+'\nexport { Sim, setupTut, tutSquad, TUTS, marks, RecoveryFlight, toScreen };';
      return code;
    },
  }]
});
function scenario(){
  const tut=TUTS.tut1,sim=new Sim(tut.map(),tutSquad(tut)),tst={};
  setupTut(sim,tut,tst);
  for(const u of sim.enemies){u.alive=false;u.hp=0;}
  const w=Object.assign(Object.create(World.prototype),{
    mission:'tut1',sim,tut,tst,audio:{move(){}},handleEvents(){},tacticalPause:false,
  });
  tst.phase='crossing';
  return w;
}
// The blue marker accepts the same ground order as the waypoint. It
// supplies no living ally or enemy vision before the rescue.
{
  const map=scenario(),[scout,support]=map.sim.player;
  Object.assign(support,marks.F);
  const p=toScreen(marks.SOS.x,marks.SOS.y);
  Object.defineProperty(map,'ui',{value:{mode:'move'}});
  Object.assign(map,{briefing:false,paused:true,selected:[scout],planned:new Set(),zoom:.882,
    mark(){},contacts:{poseAt(){}},toWorldPx(){return {x:p.x,y:p.y-21/(this.zoom*UIS)}}});
  Object.assign(map.tst,{phase:'approach',radio:false});
  map.tap(0,0);
  assert.ok(map.sim.dist(scout.dest,marks.SOS)<.01);
  assert.equal(map.live()[0],scout);
  assert.equal(map.sim.player.length,2);
  assert.equal(map.tut.coach(map.sim,{paused:true,selected:[scout]},19,map.tst).part,20);
}
const w=scenario();
const [k,b]=w.sim.player;
Object.assign(b,marks.G);
w.simulationTick();
assert.equal(w.sim.player.length,2);
assert.deepEqual(calls,[],'Bastion arriving alone must stay quiet');
Object.assign(b,marks.F);Object.assign(k,marks.G);
w.simulationTick();
assert.equal(w.sim.player.length,3);
assert.equal(w.tst.phase,'rescue');
assert.deepEqual(calls,['ruins']);
// The radio reinforces just the last words of the written exchange.
const card=w.tut.coach(w.sim,{paused:false,selected:[k]},20,w.tst);
assert.equal(card.part,21);
assert.equal(card.description,'“Kestrel, is that you? Been holding this line since dawn. Lost my guns and a leg, but I can walk.”');
assert.equal(card.text,'Tap Warden to take command.');
for(let i=0;i<15;i++)w.simulationTick();
const skip=scenario();
Object.assign(skip.sim.player[0],marks.G);
skip.simulationTick(true);
assert.equal(skip.tst.phase,'rescue');
skip.simulationTick();
assert.deepEqual(calls,['ruins'],'review skipping and repeated frames never replay contact');
const ink=new Proxy({},{get:()=>()=>ink});
const cam={midPoint:{x:0,y:0},width:780,height:1688,panEffect:{reset(){}},centerOn(){}};
Object.defineProperty(w,"ui",{value:{clearAim(){}}});
Object.assign(w,{ground:ink,cameras:{main:cam},add:{graphics:()=>ink},setZoom(){},zoom:1,events:{once(){}},acc:0,
  views:[{u:w.sim.player[2],low:ink,high:ink,shadow:ink}]});
const lift=new RecoveryFlight(w);
const duration=w.sim.outro;
for(const elapsed of [0,1,1.46,1.46,2.95,3.5,5.6]){
  w.sim.outro=duration-elapsed;lift.draw(2);
  assert.equal(calls.length,1,'the pickup uses aircraft audio only');
}
assert.deepEqual(calls,['ruins']);
console.log('PASS  Bastion, Kestrel, repeated ticks, skipped review and no speech at pickup');
