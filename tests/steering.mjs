// Run with node tests/steering.mjs
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const load = async name => (await runnerImport('./src/'+name+'.ts', {configFile:false})).module;
const { Sim, DT } = await load('sim');
const { makeDrill } = await load('map');
const { angDiff } = await load('iso');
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
    assert.ok(Math.abs(angDiff(u.face,u.torso))<=u.arc+1e-6);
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
// The weapon arc follows a twisted torso, not the direction of the legs.
{
  const {s,u}=setup();
  u.face=0; u.torso=Math.PI/2;
  const gun=u.weapons[0];
  assert.equal(s.shotStatus(u,gun,{x:u.x,y:u.y+3,b:null}),'ok');
  assert.equal(s.shotStatus(u,gun,{x:u.x+3,y:u.y,b:null}),'arc');
}
console.log('Steering checks passed');
