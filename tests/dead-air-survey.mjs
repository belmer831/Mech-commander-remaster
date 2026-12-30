import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runnerImport} from 'vite';
import {game} from './dead-air-world.mjs';
const read=async p=>(await runnerImport('./src/'+p+'.ts',{configFile:false})).module;
const {survey}=await read('ambush/dockyard');
const {boreFrame}=await read('pc14Charge');
const {cannonOutline}=await read('ambush/cannonCue');
const {shots,tourTime,surveyFrame,landmarks,approachTime}=await read('ambush/survey');
const {AirMission}=await read('ambush/mission');
const {toScreen}=await read('iso');
const {line}=await read('ambush/airText');
assert.equal(line('rearHit',{damage:75}),'Rear hit · 75 damage');
assert.equal(line('select',{unit:'Kestrel'}),'Tap Kestrel to select it.');
assert.deepEqual(shots.map(s=>s.focus),[2,0,1,2,3]);
assert.match(shots[1].speech,/no match.*Jackal out first/);
assert.equal(shots[2].speech,'Next, we’ll tackle the Raider.');
assert.equal(shots.at(-1).speech,'All right, you two. Let’s go to work.');
assert.doesNotMatch(shots.at(-1).speech,/Bastion|Kestrel|rocket|ambush/i);
assert.equal(surveyFrame(approachTime).i,0);
assert.equal(surveyFrame(approachTime).blend,0);
assert.deepEqual(landmarks.slice(0,3),[[6.5,19.5],[29.5,19],[16.5,8.5]]);
// A sign-off still on screen and any visible fog must be mutually exclusive.
let sweep=0,midSweep=false;
assert.equal(surveyFrame(approachTime+.95).cannon,1);
for(let t=0;t<=tourTime;t+=.02){
  const v=surveyFrame(t);
  assert(v.sweep>=sweep&&v.sweep<=1);
  assert(v.blend>=0&&v.blend<=1);
  if(v.i!==4||v.opacity>0)assert.equal(v.sweep,0);
  if(v.i===4){assert.equal(v.blend,0);assert.equal(v.to,v.from)}
  if(v.sweep>0 && v.sweep<1)midSweep=true;
  if(v.i!==0 || v.blend>0)assert.equal(v.cannon,0);
  assert(v.cannon>=0 && v.cannon<=1);
  sweep=v.sweep;
}
assert(midSweep && sweep>.999);
assert.equal(surveyFrame(tourTime).sweep,1);
assert.equal(surveyFrame(tourTime).blend,0);
// Phaser's real camera and bounds math, with no renderer or device probes.
globalThis.Image=class{};
globalThis.HTMLCanvasElement=class{};
globalThis.document={documentElement:{},createElement:()=>({getContext:()=>({
  fillRect(){},putImageData(){},getImageData:()=>({data:[0,0,0,0]})
})})};
const {default:BaseCamera}=await import('phaser/src/cameras/2d/BaseCamera.js');
const original=globalThis.performance;
const controls={small:{},strong:{},i:{style:{}},button:{},'.tour-heading':{style:{}}};
let now=0,tick,post,highlight;
globalThis.performance={now:()=>now};
globalThis.document={createElement:()=>({offsetWidth:390,querySelector:k=>controls[k],remove(){}}),body:{append(){}}};
const air=new AirMission(),sim=air.ex.s;
// The live Phaser camera mutates its midpoint on every centerOn.
const origin={x:1333.75,y:1040.5};
const boss=sim.enemies[2],body={visible:true,x:0,y:0};
const joint=new Float32Array(16);
function orient(yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  joint.set([c,0,s,0,0,1,0,0,-s,0,c,0,0,3.9,.32,1]);
  return boreFrame(joint,0);
}
for(let i=0;i<32;i++){
  const pose=orient(i*Math.PI/16);
  const loop=cannonOutline(pose,0,0);
  assert(loop.length>=6);
  const box=axis=>[Math.min(...loop.map(p=>p[axis])),Math.max(...loop.map(p=>p[axis]))];
  for(const axis of ['x','y']){
    const [a,b]=box(axis);
    assert(a<=pose.origin[axis]+.01 && b>=pose.origin[axis]-.01);
    assert(b-a>12 && b-a<46);
  }
}
const cam=new BaseCamera(0,0,1170,2532).setZoom(1.78).setBounds(-200,-100,4112,2272);
cam.centerOn(origin.x,origin.y);
Object.defineProperty(cam,'last',{get(){return [this.scrollX+this.width/2,this.scrollY+this.height/2]}});
const w={air,sim,views:[{u:boss,high:body,hunter:{cannonFrame:()=>boreFrame(joint,0)}}],
  zoom:.76, setZoom(){assert.fail('Flyover changed zoom')},
  cameras:{main:cam},
  events:{
    on(k,f){if(k==='preupdate')tick=f;else if(k==='postupdate')post=f},
    off(k){if(k==='postupdate')post=undefined},once(){}
  },
  add:{graphics:()=>({setDepth(){return this},clear(){highlight=undefined},lineStyle(width){assert(Number.isFinite(width))},
    fillStyle(){},fillPoints(pts){highlight=pts},strokePoints(){},destroy(){highlight=undefined}})}
};
const snapshot=()=>JSON.stringify([sim.tick,sim.time,sim.units,sim.ping,sim.events,sim.vis,sim.explored,sim.objectives]);
const initial=snapshot();
let starts=0;
survey(w,()=>starts++,.66);
const seen=new Set(),moving=shots.map(()=>new Set()),tour=air.survey;
assert.notEqual(tour.sim,sim);
const camera=w.cameras.main;
assert.deepEqual(camera.last,[origin.x,origin.y]);
const target=toScreen(...landmarks[2]);
target.y-=32;
let previous=camera.last;
const squad=sim.player.map(u=>toScreen(u.x,u.y));
const anchor=toScreen(18.5,35.5);
anchor.y-=32;
let panFrames=0,radioFrames=0,fogFrames=0,cueFrames=0;
for(;now<tourTime*1000;now+=16){
  tick();
  const state=surveyFrame(now/1000);
  const actor=tour.actors.get(boss.id);
  Object.assign(body,toScreen(actor.x,actor.y));
  const pose=orient(actor.torso);
  post();
  if(highlight){
    assert.equal(state.i,0);
    assert.equal(state.blend,0);
    assert.deepEqual(highlight,cannonOutline(pose,body.x,body.y));
    cueFrames++;
  }
  if(air.sweep>0){
    assert.equal(state.i,4);
    assert.equal(controls['.tour-heading'].style.opacity,'0');
  }
  // No jump at the start or as the first line comes up. The entire
  // path uses the same eased interpolation from the initial midpoint.
  if(now/1000<approachTime){
    assert.equal(controls.strong.textContent,undefined);
    assert.equal(controls['.tour-heading'].style.opacity,'0');
    assert.equal(state.sweep,0);
    const [x,y]=camera.last;
    assert(x>=previous[0]&&y<=previous[1]);
    assert(Math.hypot(x-previous[0],y-previous[1])<20);
    assert(Math.abs(x-(origin.x+state.blend*(target.x-origin.x)))<1e-6);
    assert(Math.abs(y-(origin.y+state.blend*(target.y-origin.y)))<1e-6);
    if(state.blend>0&&state.blend<1)panFrames++;
    previous=camera.last;
    continue;
  }
  if(!seen.size){
    assert(Math.hypot(previous[0]-target.x,previous[1]-target.y)<1);
    assert.equal(controls['.tour-heading'].style.opacity,'1');
    assert.deepEqual(camera.last,[target.x,target.y]);
  }
  seen.add(controls.strong.textContent);
  assert.equal(camera.useBounds,false);
  assert(tour.alpha>=0&&tour.alpha<=1);
  if(state.from===3){
    assert.deepEqual(camera.last,[anchor.x,anchor.y]);
    const opacity=Number(controls['.tour-heading'].style.opacity);
    if(opacity>0){
      assert.equal(fogFrames,0);
      assert.equal(controls.strong.textContent,shots.at(-1).speech);
      for(const u of squad){
        assert(Math.abs(u.x-camera.last[0])<=64 && Math.abs(u.y-32-camera.last[1])<=32);
      }
      radioFrames++;
    }
    if(state.sweep>0){assert.equal(opacity,0);fogFrames++}
    continue;
  }
  if(state.blend!==0)continue;
  const {i,from}=state;
  const pt=toScreen(...landmarks[from]);
  assert.deepEqual(camera.last,[pt.x,pt.y-32]);
  assert.equal(controls.strong.textContent,shots[i].speech);
  const enemy=tour.actors.get(sim.enemies[from].id);
  assert.notEqual(enemy,sim.enemies[from]);
  // Check the moving subject stays within a small portrait viewport
  // with space for the entire chassis, while the lens remains fixed.
  const p=toScreen(enemy.x,enemy.y);
  assert(Math.abs(p.x-pt.x)<212 && Math.abs(p.y-pt.y)<185);
  moving[i].add(enemy.stride);
}
tick();
assert.equal(starts,1);
assert(panFrames>100);
assert(cueFrames>110 && cueFrames<210);
assert.equal(post,undefined);
assert(radioFrames*16>=2300 && fogFrames*16>=1300);
assert.deepEqual([...seen],shots.map(s=>s.speech));
assert(moving.slice(0,4).every(s=>s.size>18));
assert(tour.sim.enemies.every(u=>u.stride>16&&u.patrolI>1));
assert.equal(air.survey,undefined);
assert.equal(camera.useBounds,true);
assert.equal(snapshot(),initial);
const end=camera.last;
assert.deepEqual(end,[anchor.x,anchor.y]);
survey(w,()=>starts++,.66);
for(let i=0;i<185;i++){now+=16;tick();post()}
assert(highlight);
assert.equal(air.sweep,0);
assert(air.survey.sim.tick>0);
controls.button.onclick();
controls.button.onclick();
assert.equal(starts,2);
assert.equal(post,undefined);
assert.equal(highlight,undefined);
assert.deepEqual(camera.last,end);
assert.equal(air.sweep,1);
assert.equal(air.survey,undefined);
assert.equal(camera.useBounds,true);
assert.equal(snapshot(),initial);
assert.doesNotMatch(readFileSync('src/world.ts','utf8'),/rearArcs|REAR_ARC|coach\?\.rear\b/);
survey(w,()=>starts++,.66);
for(let i=0;i<38;i++){now+=16;tick()}
assert.equal(controls['.tour-heading'].style.opacity,'0');
controls.button.onclick();
assert.equal(starts,3);
assert.deepEqual(camera.last,end);
assert.equal(snapshot(),initial);
// Mount the Plan tray, run the delayed lesson camera and arm Sat Ping.
// Exercise the short-screen tray correction and a tall, bounds-clamped view.
for(const [width,height] of [[320,568],[390,844],[430,932],[320,1100],[768,1024]]){
  Object.assign(window,{innerWidth:width,innerHeight:height});
  game.updateScale();
  const cam=new BaseCamera(0,0,width*game.RES,height*game.RES)
    .setZoom(.76*game.DPR).setBounds(-200,-100,4112,2272);
  const pans=[];
  cam.panEffect={isRunning:false};
  cam.pan=(x,y)=>{pans.push([x,y]);cam.centerOn(x,y)};
  const world=Object.assign(Object.create(game.World.prototype),{
    mission:'tutAir',tut:game.TUTS.tutAir,tst:{air},air,sim,selected:[],paused:true,
    cameras:{main:cam},zoom:.76,trayOffset:0,time:{now:0}
  });
  const ui={H:height/game.UIS,mode:'move',stackTop:(height-212)/game.UIS,
    portrait:{mapTop:100/game.UIS,coachBottom:()=>188}};
  Object.defineProperty(world,'ui',{value:ui});
  const last=game.squadView(world);
  cam.useBounds=false;
  cam.centerOn(last.x,last.y);
  const hold=[cam.scrollX,cam.scrollY,cam.zoom];
  cam.useBounds=true;
  cam.centerOn(last.x,last.y);
  world.updateCoach();
  world.frameTray();
  for(let n=0;n<90;n++){
    world.time.now+=16;world.updateCoach();
    assert.deepEqual([cam.scrollX,cam.scrollY,cam.zoom],hold);
    assert.equal(world.coach.btn,'ping');
  }
  assert.equal(pans.length,0);
  ui.mode='ping';
  for(let n=0;n<90;n++){world.time.now+=16;world.updateCoach()}
  assert.equal(pans.length,1);
  assert.deepEqual(world.coach.at,{x:7.5,y:19.5});
  const p=toScreen(world.coach.at.x,world.coach.at.y),o=world.toWorldPx(0,0);
  const x=(p.x-o.x)*world.zoom*game.UIS,y=(p.y-o.y)*world.zoom*game.UIS;
  assert(x>=32 && x<=width-32 && y>=188+56 && y<=height-212-40);
  assert.equal(snapshot(),initial);

  // Run actual frame updates at the handoff to the Warlord. The coach may
  // pan to the next order, but must keep the deployment scale throughout.
  for(const mode of ['lesson','demo','free']){
    const mission=new game.AirMission(mode);
    Object.assign(world,{air:mission,tst:{air:mission},sim:mission.ex.s,paused:false,
      speed:1,slow:1,acc:0,fxNow:0,saveT:5,render(){},updateReactors(){},simulationTick(){}});
    mission.lesson.beat='stage';
    mission.lesson.execute();
    mission.ex.phase=6;
    const fixed=cam.zoom;
    const frame=()=>{
      world.frame(world.time.now+=50,50);
      assert.equal(world.zoom,.76,mode+' changed gameplay scale at '+width+'px');
      assert.equal(cam.zoom,fixed);
    };
    for(let n=0;n<12;n++)frame();
    mission.lesson.beat='launch';
    mission.ex.phase=7;
    for(let n=0;n<12;n++)frame();
  }
}
console.log('PASS fixed gameplay scale through Warlord staging and contact in guided, demo and solo runs');
console.log('PASS no camera drift from the squad sign-off through fog and Plan, then one pan on arming Sat Ping at five viewport sizes');
globalThis.performance=original;
delete globalThis.document;
console.log('PASS continuous approach, delayed first line, patrols, landmark framing and shot order, fixed zoom, tracked PC-14 only on the first shot, fog after sign-off, full and skipped handoff, unchanged gameplay.');
