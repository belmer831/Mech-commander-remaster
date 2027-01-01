// Test the real World tick, rescue trigger and recovery flight without a canvas.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
globalThis.window={innerWidth:390,innerHeight:844,devicePixelRatio:2};
globalThis.document={hidden:false,createElement(){return {addEventListener(){},getContext(){return null;}};}};
globalThis.location={search:''};
const calls=[];
globalThis.testRadio=name=>calls.push(name);
const {module:game}=await runnerImport('./src/world.ts',{
  configFile:false,plugins:[{
    name:'headless-rescue',enforce:'pre',
    resolveId(id){
      if(id==='virtual:scene')return '\0scene';
      if(id.endsWith('.css'))return '\0style';
      if(id==='./sound')return '\0effects';
    },
    load(id){
      if(id==='\0scene')return 'export default { Scene:class{}, Renderer:{WebGL:{Pipelines:{SinglePipeline:class{}}}}, Math:{Clamp:(v,lo,hi)=>Math.max(lo,Math.min(hi,v))} }';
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
const {World,Sim,setupTut,tutSquad,TUTS,marks,RecoveryFlight,toScreen,UIS}=game;

// Play both sets of patrol orders. Count camera requests even if a second pan
// would finish at the same tile, and allow the coach panel to change height.
function patrolView(north,width,height,size,fast=false){
  Object.assign(window,{innerWidth:width,innerHeight:height});
  globalThis.localStorage={getItem:key=>key==='mech-ui-size'?String(size):null};
  game.updateScale();
  const tut=TUTS.tut1,sim=new Sim(tut.map(),tutSquad(tut)),tst={};
  setupTut(sim,tut,tst);
  tst.radio=false;
  const [k,b]=sim.player, pans=[];
  const start=north?28:5;
  const waypoints=north?{A:marks.northA,B:marks.northB}:marks;
  if(north){
    for(const enemy of sim.enemies){enemy.alive=false;enemy.hp=0;}
    Object.assign(k,marks.G);
    Object.assign(b,marks.F);
    tst.phase='crossing';
    tut.track(sim,tst);
    assert.equal(tst.phase,'rescue');
  }
  sim.plan(b,{k:'move',...(north?marks.D:marks.R)});
  const cam={width:width*game.RES,height:height*game.RES,scrollX:0,scrollY:0,panEffect:{isRunning:false},
    pan(x,y){pans.push({x,y});this.midPoint={x,y};this.scrollX=x-this.width/2;this.scrollY=y-this.height/2;}};
  const w=Object.assign(Object.create(World.prototype),{mission:'tut1',sim,tut,tst,selected:[k],
    paused:true,cameras:{main:cam},zoom:.76,time:{now:0},planned:new Set(),markers:[],contacts:{poseAt(){}},planner:{cancel(){}}});
  const ui={mode:'move',toast(){},stackTop:(height-200)/game.UIS,portrait:{coachBottom:()=>tst.part===start+1?197:180}};
  Object.defineProperty(w,'ui',{value:ui});
  function settle(){
    w.time.now+=110;
    w.updateCoach();
    w.updateCoach();
  }
  for(const [index,label] of ['A','B','A'].entries()){
    const part=start+index;
    w.updateCoach();
    if(!fast)settle();
    assert.equal(w.coach.part,part);
    assert.equal(w.coach.label,label);
    assert.deepEqual(w.coach.at,waypoints[label]);
    const p=toScreen(w.coach.at.x,w.coach.at.y),origin=w.toWorldPx(0,0);
    const x=(p.x-origin.x)*w.zoom*game.UIS,y=(p.y-origin.y)*w.zoom*game.UIS;
    if(!fast){
      assert.equal(pans.length,1,'keep the patrol view at step '+part);
      assert(x>=32 && x<=width-32 && y>=ui.portrait.coachBottom()+56 && y<=ui.stackTop*game.UIS-40,
        'waypoint '+label+' clears the HUD on '+width+'×'+height);
    }
    w.tap(x*game.RES,y*game.RES);
  }
  w.updateCoach();settle();
  assert.equal(w.coach.part,start+3);
  assert.equal(w.coach.btn,'mode');
  assert(k.loop);
  assert.equal(pans.length,1,'stay on the patrol when Execute appears');
  w.togglePause();
  w.updateCoach(); // The display updates before the first simulation tick.
  if(north){
    assert.equal(w.coach.step,'blockade');
    tut.track(sim,tst);
    assert.equal(tst.phase,'fight');
  }
  settle();
  assert.equal(w.coach.step,north?'blockade':'advance');
  assert.equal(pans.length,1,'one pan from the first waypoint through Execute');
  const a=toScreen(waypoints.A.x,waypoints.A.y);
  if(size===1)assert.equal(pans[0].x,a.x,'center A when both marks fit');
  if(north){
    w.setPaused(true);
    tst.pauseContact=sim.enemies.find(e=>e.group==='lead').id;
  }else sim.contactHistory.seen.push(sim.enemies[0].id);
  w.updateCoach();settle();
  assert.equal(pans.length,2,'the next contact resumes camera guidance');
}
for(const north of [false,true]){
  for(const size of [0.8,1,1.2])patrolView(north,390,844,size);
  patrolView(north,375,667,1);
  patrolView(north,320,568,1);
  patrolView(north,390,844,1,true);
}
delete globalThis.localStorage;
game.updateScale();
console.log('PASS  Both Kestrel patrols keep one view through Execute until the next contact');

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
