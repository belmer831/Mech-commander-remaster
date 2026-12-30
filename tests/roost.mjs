// node tests/roost.mjs
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async n=>(await runnerImport('./src/'+n+'.ts',{configFile:false})).module;
const {Sim,DT}=await load('sim');
const {makeRange,practiceSquad,missionExercise}=await load('range');
const {ROOST,doorPose}=await load('roost');
const c=missionExercise('roost');
function setup(hold=true,trial=false){
  const s=new Sim(makeRange(c),practiceSquad({...c,trial}));
  for(const u of s.player){
    u.face=u.torso=-Math.PI*.75;
    u.holdFire=hold;
  }
  s.updateVision();
  return s;
}
function run(s,seconds){
  for(let i=0;i<Math.round(seconds/DT);i++)s.step();
}
assert.deepEqual(doorPose(0),{drop:0,slide:0,lift:0});
assert.deepEqual(doorPose(.5),{drop:1,slide:0,lift:0});
assert.deepEqual(doorPose(1.8),{drop:1,slide:1,lift:0});
assert.deepEqual(doorPose(3.5),{drop:1,slide:1,lift:1});
assert.deepEqual(doorPose(5.18),{drop:1,slide:0,lift:1});
assert.deepEqual(doorPose(ROOST.seal),{drop:0,slide:0,lift:1});

const s=setup(),u=s.player[0];
run(s,3.3);
assert.equal(s.wing.serial,0);
run(s,.3);
assert.equal(s.wing.serial,1);
const d=s.wing.drones[0], w=u.weapons[0];
const near={...d,x:u.x-3,y:u.y-3};
assert.equal(s.weaponStatus(u,w,near),'ok');
assert.equal(s.weaponStatus(u,{...w,kind:'missile'},near),'blocked');
assert.equal(s.weaponStatus(u,{...w,range:4.3},near),'far','height counts toward range');
run(s,2.5);
assert.equal(s.shots.enemy,4,'two staggered pairs');
assert.equal(s.hits.enemy,4);
assert.equal(s.shots.player,0);
// A held-fire target should see a full orbit, with a wider and faster leg
// between volleys. Measure the actual track, independent of the H3's yaw.
let angle=0,inner=Infinity,outer=0,fastest=0;
for(let i=0;i<7/DT;i++){
  const a=Math.atan2(d.y-u.y,d.x-u.x);
  s.step();
  const da=Math.atan2(d.y-u.y,d.x-u.x)-a;
  angle+=Math.atan2(Math.sin(da),Math.cos(da));
  const radius=s.dist(d,u);
  inner=Math.min(inner,radius);outer=Math.max(outer,radius);
  fastest=Math.max(fastest,Math.hypot(d.vx,d.vy));
  assert.equal(d.focus,u.id);
}
assert.ok(Math.abs(angle)>2*Math.PI);
assert.ok(outer-inner>.75 && inner>3 && outer<5.4 && fastest>5);
run(s,13);
assert.equal(s.wing.serial,2,'no more than two H3s per Roost');
assert.equal(d.hand,-s.wing.drones[1].hand);

const edge=setup();
run(edge,6);
const flyer=edge.wing.drones[0], hand=flyer.hand;
edge.player[0].x=37.5;
let reversed=false;
for(let i=0;i<10/DT;i++){
  edge.step();
  reversed ||= flyer.hand!==hand;
  assert.ok(edge.map.island[Math.floor(flyer.y)*edge.map.w+Math.floor(flyer.x)]);
}
assert.ok(reversed,'turn back before leaving the island');
s.enemies[0].alive=false;
s.wing.drones.length=0;
run(s,12);
assert.equal(s.wing.serial,2);

const passive=setup();
passive.map.passive=true;
run(passive,5);
assert.equal(passive.wing.serial,0);
assert.equal(passive.enemies[0].launchAt,undefined);
const interrupted=setup();
run(interrupted,2);
interrupted.enemies[0].alive=false;
run(interrupted,5);
assert.equal(interrupted.wing.serial,0);

const aa=setup(false);
run(aa,7);
assert.equal(aa.wing.serial,1);
assert.ok(aa.losses.some(l=>l.name==='H3 Hummingbird'));
assert.equal(aa.hits.player,2);
const full=setup(true,true);
run(full,4);
const resumed=setup(true,true);
assert.ok(resumed.load(full.save()));
assert.deepEqual(resumed.wing,full.wing);
const leader=resumed.wing.drones[0];
const original=leader.focus;
const other=resumed.player.find(m=>m.id!==original);
other.x=leader.x+1;other.y=leader.y;
resumed.step();
assert.equal(leader.focus,original,'passing another mech should not move the orbit');
resumed.player.find(m=>m.id===original).alive=false;
resumed.step();
assert.equal(leader.focus,other.id,'switch when the original target is lost');
run(resumed,2.5);
assert.ok(resumed.shots.enemy>0);
console.log('Roost doors, launch, orbit, map edges, retargeting, AA, burst, cap, interruption and restore passed');

// Exercise the actual wing renderer with a recording HUD and no WebGL dependency.
const {WingView}=await load('roostView');
const scene=setup();
run(scene,3.6);
const bird=scene.wing.drones[0],pilot=scene.player[0];
Object.assign(bird,{x:pilot.x-3,y:pilot.y-3});
const noop=new Proxy({},{get:()=>()=>noop});
const origin={x:14.3,y:1.2},zoom=1.17;
const world={sim:scene,acc:0,time:{now:0},toWorldPx:()=>origin,cameras:{main:{zoom}},
  live:()=>[pilot],seen:()=>false,events:noop,add:noop,
  textures:{createCanvas:()=>({context:noop,refresh(){}})}};
const view=new WingView(world);
function barAt(now){
  world.time.now=now;
  let alpha,bar;
  const hud={fillStyle(_,a){alpha=a;return this},fillRect(x,y,width,height){bar={x,y,width,height,alpha}}};
  view.draw(world,noop,hud,2);
  return bar;
}
const first=barAt(100);
assert.ok(first.alpha>0 && first.alpha<1);
const steady=barAt(220);
assert.equal(steady.alpha,1);
for(const n of [steady.height,steady.width,steady.x-origin.x,steady.y-origin.y])
  assert.ok(Math.abs(n*zoom-Math.round(n*zoom))<1e-6,'bar edges align to device pixels');
assert.equal(view.pick(steady,100),bird);
pilot.torso=Math.PI/4;
bird.x-=1;bird.hp/=2;
assert.deepEqual(barAt(240),steady,'brief loss must not flash or reveal movement or damage');
assert.equal(view.pick(steady,100),undefined,'a fading contact cannot be targeted');
pilot.torso=-Math.PI*.75;
assert.equal(barAt(260).alpha,1,'no second pop on reacquisition');
assert.ok(barAt(380).width<steady.width);
pilot.torso=Math.PI/4;
const fading=barAt(500);
assert.ok(fading.alpha>0 && fading.alpha<1);
assert.equal(barAt(600),undefined);
console.log('Roost health bars, fractional zoom, lost contact and reacquisition passed');
