// Run with node tests/steering.mjs
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const load = async name => (await runnerImport('./src/'+name+'.ts', {configFile:false})).module;
const { Sim, DT, CHASSIS } = await load('sim');
const { TUTS, tutSquad, setupTut } = await load('tutorials');
const { makeDrill } = await load('map');
const { angDiff } = await load('iso');
const { forecast } = await load('forecast');
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-6, a+' != '+b);
const drill = (kind='Warlord') => new Sim(makeDrill(kind));
const setup = () => {
  const s=drill(), u=s.player[1];
  Object.assign(u,{x:14.5,y:28.5,face:0,torso:0,beh:null});
  return {s,u};
};

for (const side of [-1,1]) {
  const {s,u}=setup();
  s.orderMove(u,u.x,u.y+side*4);
  for(let i=1;i<=4;i++) {
    s.think(u);
    close(u.face,side*i*DT*3.4);
    close(u.torso,2*u.face);
    assert.equal(u.moving,false);
  }
  s.think(u);
  assert.ok(u.moving);
  assert.ok(Math.abs(angDiff(u.torso,side*Math.PI/2))<.02);
  assert.ok(Math.abs(angDiff(u.face,u.torso))>.6);
}

{
  const {s,u}=setup();
  s.orderMove(u,17.5,28.5);
  s.appendMove(u,17.5,31.5);
  let ahead=false;
  for(let i=0;i<65;i++) {
    const prev=u.torso;
    s.think(u);
    if(u.face===0 && u.torso>.3 && u.x<17.5) ahead=true;
    assert.ok(Math.abs(angDiff(prev,u.torso))<=u.torsoTurn*DT+1e-6);
  }
  assert.ok(ahead,'look into the bend before the legs pivot');
  assert.ok(u.y>31);
}

{
  const {s,u}=setup(), enemy=s.enemies[0];
  Object.assign(enemy,{x:u.x,y:u.y-4});
  s.updateVision();
  s.orderMove(u,u.x+4,u.y);
  s.think(u);
  assert.equal(u.aim,enemy);
  close(u.face,0);
  close(u.torso,-u.torsoTurn*DT);
  assert.ok(u.moving);
  const gun = u.weapons[0];
  const behind={x:u.x-3,y:u.y,b:null};
  assert.equal(s.shotStatus(u,gun,behind),'arc');
  assert.equal(s.shotStatus(u,gun,{x:u.x+3,y:u.y,b:null}),'aim');
}

{
  const {s,u}=setup();
  s.orderMove(u,u.x,u.y+3);
  u.held=true;
  s.think(u);
  close(u.torso,0);
  u.held=false;
  u.shutdown=1;
  s.think(u);
  close(u.torso,0);
  const save=JSON.parse(s.save());
  for(const v of save.units) v.torsoTurn=v.turn*1.5;
  const resumed=drill();
  assert.ok(resumed.load(JSON.stringify(save)));
  for(const v of resumed.units) close(v.torsoTurn,2*v.turn);
}

{
  const s=drill('tank'), tank=s.enemies[0];
  tank.face=0; tank.torso=Math.PI-.05;
  s.turnTorso(tank,-Math.PI+.05);
  close(tank.torso,Math.PI+.05);
  close(tank.torsoTurn,2*tank.turn);
  close(drill('turret').enemies[0].torsoTurn,1.6);
}

{
  const s=drill(), enemy=s.enemies[0];
  enemy.path=[{x:enemy.x,y:enemy.y+3}];
  s.think(enemy);
  assert.equal(enemy.active,false);
  close(angDiff(Math.PI,enemy.torso),-2*enemy.turn*DT);
}
// A patrol acquiring a target gets just one traverse step during the alert tick.
{
  const {s,u}=setup(), enemy=s.enemies[0];
  Object.assign(enemy,{x:u.x,y:u.y-4,face:0,torso:0,path:[{x:u.x,y:u.y-2}]});
  s.updateVision();
  s.think(enemy);
  assert.equal(enemy.active,true);
  assert.equal(enemy.aim,u);
  close(enemy.torso,enemy.torsoTurn*DT);
}

// First Contact: retarget across the back while the legs recenter the other way.
for (const side of [-1,1]) {
  const t=TUTS.tut0, s=new Sim(t.map(),tutSquad(t));
  setupTut(s,t,{});
  const u=s.player[0], start=side*100*Math.PI/180;
  u.beh=null; u.face=0; u.torso=start;
  u.fp={x:u.x+3*Math.cos(-start),y:u.y+3*Math.sin(-start)};
  const distance=160*Math.PI/180, step=u.torsoTurn*DT;
  for(let i=1;i<=Math.ceil(distance/step)+1;i++) {
    s.think(u);
    close(angDiff(start,u.torso),side*Math.min(i*step,distance));
    assert.ok(side*u.face<0);
  }
}

// Keep backpedaling while tracking across the world angle boundary.
for(const side of [-1,1]) {
  const {s,u}=setup(), x=u.x;
  s.orderMove(u,x+4,u.y);
  u.face=Math.PI; u.torso=side*(Math.PI-.05);
  u.fp={x:x-3,y:u.y-side*.15};
  s.think(u);
  assert.ok(u.moving && u.x>x);
  close(u.face,Math.PI);
  close(angDiff(u.torso,Math.atan2(u.fp.y-u.y,u.fp.x-u.x)),0);
}

// All chassis can track through the rear in either direction, including after
// several revolutions. A new order can reverse the turn on the very next tick.
{
  const s=drill();
  for(const name of Object.keys(CHASSIS)) {
    const u=s.mech(name,'enemy',10,10), step=u.torsoTurn*DT;
    for(const side of [-1,1]) {
      u.face=0; u.torso=side*(5*Math.PI-.05);
      s.turnTorso(u,side*(-Math.PI+.05));
      close(u.torso,side*(5*Math.PI+.05));
      s.turnTorso(u,side*(-Math.PI+1));
      close(u.torso,side*(5*Math.PI+.05+step));
      s.turnTorso(u,side*(Math.PI-.05));
      close(u.torso,side*(5*Math.PI+.05));
    }
  }
}

// Cut back 150 degrees toward the tank while firing. The first tick used
// to choose a 30-degree turn away from it and move immediately in reverse.
for (const side of [-1,1]) {
  const {s,u}=setup(), enemy=s.enemies[0];
  Object.assign(enemy,{x:u.x,y:u.y+side*4});
  u.torso=side*Math.PI/2;
  s.updateVision();
  s.engage(u,enemy);
  s.orderMove(u,u.x+4,u.y);
  s.think(u);
  assert.ok(u.moving && u.aim===enemy);
  const {x,y}=u, heading=side*5*Math.PI/6;
  s.orderMove(u,x+3*Math.cos(heading),y+3*Math.sin(heading));
  const pivot=forecast(s,u).segs[0];
  for(let tick=1;tick<=12;tick++) {
    s.think(u);
    assert.equal(u.moving,false);
    close(u.x,x);
    close(u.y,y);
    close(u.face,side*tick*u.turn*DT);
  }
  close(pivot.t1-pivot.t0,12*DT);
  s.think(u);
  assert.ok(u.moving && u.x<x && side*(u.y-y)>0);
}

// A tank crossing behind a straight run only changes the aim, never the gait.
for (const side of [-1, 1]) {
  const s=drill('tank'), u=s.player[1], tank=s.enemies[0];
  assert.equal(u.name,'Kestrel');
  Object.assign(u,{x:14.5,y:28.5,face:0,torso:0,beh:null,evadeArmed:side>0});
  Object.assign(tank,{x:16.5,y:u.y+side*3});
  s.updateVision();
  s.engage(u,tank);
  s.orderMove(u,20.5,u.y);
  const plan=forecast(s,u);
  assert.ok(plan.segs.every(seg=>seg.ax!==seg.bx),'no phantom pivot in Plan');
  for(let i=0;i<42;i++) {
    const {x,y}=u;
    s.think(u);
    assert.equal(u.aim,tank);
    assert.ok(u.moving);
    close(u.x-x,u.speed*DT);
    close(u.y,y); close(u.face,0);
  }
  assert.ok(side*u.torso>Math.PI/2);
  close(u.abT,0);
}

// A reversal while walking costs a full pivot. A deliberate retreat from
// rest can still backpedal at 80%, even after saving and changing aim.
{
  const {s,u}=setup(), e=s.enemies[0];
  Object.assign(e,{x:u.x+4,y:u.y});
  s.updateVision(); s.engage(u,e);
  s.orderMove(u,u.x+2,u.y); s.think(u);
  const x=u.x;
  s.orderMove(u,x-3,u.y);
  for(let i=0;i<15;i++) {
    s.think(u);
    close(u.x,x);
    assert.ok(!u.moving);
  }
  s.think(u);
  assert.ok(u.x<x);
  s.orderStop(u);
  u.face=0; s.engage(u,e);
  s.orderMove(u,u.x-3,u.y);
  const start=u.x;
  s.think(u);
  close(start-u.x,u.speed*DT*.8);
  const resumed=drill();
  assert.ok(resumed.load(s.save()));
  const k=resumed.player[1], target=resumed.enemies[0];
  Object.assign(target,{x:k.x-4,y:k.y+1});
  resumed.updateVision();
  const plan=forecast(resumed,k);
  assert.ok(plan.segs.every(seg=>seg.bx<seg.ax));
  const before=k.x;
  resumed.think(k);
  close(before-k.x,k.speed*DT*.8);
  close(k.face,0);
}

// The legs should turn once per circuit, including the join between laps.
for(const n of [4,6,12]) for(const side of [-1,1]) {
  const s=drill('turret'), k=s.player[1], t=s.enemies[0];
  s.map.blocked.fill(0); s.map.height.fill(0);
  const pts=Array.from({length:n},(_,i)=>{
    const a=.35+side*2*Math.PI*i/n;
    return {x:t.x+5.5*Math.cos(a),y:t.y+5.5*Math.sin(a)};
  });
  const bearing=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
  Object.assign(k,pts[0],{face:bearing(pts[0],pts[1]),torso:bearing(pts[0],t)});
  for(const w of k.weapons) w.t=100;
  s.updateVision(); s.engage(k,t);
  s.orderMove(k,pts[n-1].x,pts[n-1].y,pts.slice(1,-1));
  s.loopHere(k);
  let travel=0, corners=0, planted=0;
  for(let i=0;i<1000 && corners<2*n;i++){
    const prev=k.face, wp=k.path[0];
    s.think(k);
    const delta=angDiff(prev,k.face);
    assert.ok(Math.abs(delta)<=k.turn*DT+1e-6);
    travel+=Math.abs(delta);
    if(!k.moving && Math.abs(delta)>1e-6) planted++;
    if(wp && k.path[0]!==wp) corners++;
  }
  assert.equal(corners,2*n);
  // The final incoming side ends just before the last corner.
  assert.ok(Math.abs(travel-(corners-1)*2*Math.PI/n)<.05, n+' points, turned '+travel);
  if(n<=6) assert.ok(planted>=corners-1,'sharp corners still require a pivot');
}

// Take the shortest turn to the selected stance even after many laps.
{
  const s=drill();
  for(const u of s.player) {
    for(const o of s.units) o.alive=o===u;
    for(const side of [-1,1]) {
      const start=side*(5*Math.PI-.04), heading=side*(-Math.PI+.04);
      Object.assign(u,{x:14.5,y:28.5,face:start,watch:null,walkBack:undefined,
        path:[{x:14.5+3*Math.cos(heading),y:28.5+3*Math.sin(heading)}]});
      s.walk(u);
      close(u.face-start,side*.08);
      for(const reverse of [false,true]) {
        const axis=reverse ? Math.PI : 0;
        Object.assign(u,{x:14.5,y:28.5,face:axis+side*.45,walkBack:undefined,path:[{x:18.5,y:28.5}]});
        for(let i=0;i<12;i++) {
          // A target near broadside must not flip the stance on every tick.
          u.watch=Math.PI/2+(i%2 ? .1 : -.1);
          s.walk(u);
          close(u.face,axis+side*Math.max(0,.45-(i+1)*u.turn*DT));
        }
        assert.ok(u.x>14.5);
      }
      // A half-tile move used to arc past the intended bearing by up to 50°.
      Object.assign(u,{x:14.5,y:28.5,face:side*.7,watch:null,walkBack:undefined,path:[{x:15,y:28.5}]});
      for(let i=0;i<30 && u.path.length;i++) {
        const prev=u.face;
        s.walk(u);
        close(u.y,28.5);
        assert.ok(side*u.face>=-1e-6 && Math.abs(u.face)<=Math.abs(prev)+1e-6);
      }
      assert.equal(u.path.length,0);
    }
  }
}

// The weapon arc follows a twisted torso, not the direction of the legs.
{
  const {s,u}=setup();
  u.face=0; u.torso=Math.PI/2;
  const gun=u.weapons[0];
  assert.equal(s.shotStatus(u,gun,{x:u.x,y:u.y+3,b:null}),'ok');
  assert.equal(s.shotStatus(u,gun,{x:u.x+3,y:u.y,b:null}),'arc');
}
console.log('Steering checks passed');
