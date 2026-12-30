// Run from the project root with node tests/ambush-trial.mjs.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const {Exercise}=(await runnerImport('./src/ambush/rehearsal.ts',{configFile:false})).module;
const base=Math.random;
const trial=new Exercise(),s=trial.s,[w,k,b,j,r,h]=s.units;
assert.deepEqual(h.weapons.map(a=>a.itemId),['ac','ac','pc14']);
assert(!s.playerSees.size && !s.enemySees.size && !s.lastSeen.size);
assert(s.player.every(u=>u.holdFire) && s.enemies.every(u=>u.patrol.length===4));
trial.begin();
let landed=0,eastRear=0;
let pull=[],rear=[],blind=0,detected=false,jets=0;
for(let i=0;i<2300&&!s.result;i++){
  trial.tick(true);
  for(const e of s.enemies)if(e.spotted?.length&&!pull.includes(e.name))pull.push(e.name);
  if(j.alive)assert(!r.active&&!h.active);
  if(r.alive)assert(!h.active);
  if(h.spotted?.includes(k.id)&&!rear.length&&!k.flashUntil)detected=true;
  for(const ev of s.events){
    if(ev.e==='land'&&ev.u===k&&!r.alive)landed=s.time;
    if(ev.e==='rear'&&ev.u===r&&ev.src===k&&ev.ambush)eastRear+=ev.n;
    if(ev.e==='rear'&&ev.u===h&&ev.src===k&&ev.ambush)rear.push(ev.n);
    if(ev.e==='ability'&&ev.u===k&&ev.a==='jump')jets++;
    if(ev.e==='fire'&&ev.u===b&&ev.w.itemId==='lrm'&&ev.target===h&&!s.lof(b,b.x,b.y,h)){
      assert(s.playerSees.has(h) && s.dist(b,h)>=4 && s.dist(b,h)<=14);blind++;
    }
  }
}
console.log(s.result,s.time.toFixed(2),pull,rear,blind,jets,s.player.map(u=>u.hp),trial.phase);
assert.equal(base,Math.random);
assert.equal(eastRear,75);assert(landed>0&&s.time-landed<5);
assert.deepEqual(pull,['Jackal','Raider','Warlord']);
assert(s.result==='win' && s.player.every(u=>u.alive) && !detected);
assert(jets===2 && blind>=2 && trial.smoked && trial.escaped);
assert.deepEqual(rear,[37.5,37.5]);assert.equal(k.hp,k.maxHp);
// Same first two fights. Enter through the central road ahead of Warden.
const head=new Exercise(),a=head.s,[,light]=a.player,heavy=a.enemies[2];
head.begin();
while(head.phase<6 && a.time<70)head.tick(true,false);
assert.equal(head.phase,6);
a.player.forEach(u=>a.orderStop(u));
a.setHoldFire(light,false);
a.orderMove(light,18.5,13.5,[{x:18.5,y:30.5},{x:18.5,y:25.5}]);
let first,blast;
for(let i=0;i<1100 && light.alive;i++){
  if(a.playerSees.has(heavy) && light.order!=='attack')a.orderAttack(light,heavy);
  head.tick(false);
  if(heavy.spotted?.includes(light.id))first??=a.time;
  if(a.events.some(e=>e.e==='fire'&&e.w.itemId==='pc14'&&e.target===light))blast??=a.time;
}
console.log('Frontal approach',light.hp,blast&&Number((blast-first).toFixed(2)),Number((a.time-first).toFixed(2)),heavy.hp);
assert(!light.alive && blast && heavy.alive);
// The fast-forward skips rendering and must preserve all simulated outcomes.
const skip=new Exercise();
skip.begin();
while(skip.s.tick<69*20 && !skip.s.result)skip.tick(true,false);
skip.s.updateVision();
assert.equal(skip.phase,6);
assert.equal(skip.s.objectives.filter(o=>o.done).length,2);
assert(skip.s.player.every(u=>u.alive && u.holdFire));
while(skip.s.time<110 && !skip.s.result)skip.tick(true);
assert.equal(skip.s.result,'win');
assert.equal(skip.s.tick,s.tick);
assert.deepEqual(skip.s.player.map(u=>u.hp), s.player.map(u=>u.hp));
console.log('Ambush checkpoint and full rehearsal agree.');
// A player can sit in Plan for every prompt. Guidance issues orders through
// the same functions as rehearsal and never advances past an unanswered cue.
const {Guide}= (await runnerImport('./src/ambush/guide.ts',{configFile:false})).module;
for(const checkpoint of [false,true]){
  const ex=new Exercise();
  if(checkpoint)ex.checkpoint();
  const guide=new Guide(ex,checkpoint),prompts=[];
  for(let i=0;i<2300&&!ex.s.result;i++){
    if(guide.prompt){
      const p=guide.prompt,c=guide.card(),t=ex.s.tick;
      prompts.push(p);
      assert(c.body&&c.instruction);
      if(c.button&&c.mark){
        assert.equal(guide.input('map'),false);
        assert.equal(guide.prompt,p);
        assert(!guide.input('button')&&guide.aiming);
      }
      const run=guide.input(c.mark?'map':'button');
      assert.equal(ex.s.tick,t);
      assert.notEqual(guide.prompt,p);
      if(!run)continue;
    }
    ex.tick(true,false);
    guide.check();
  }
  console.log('Guided',prompts,ex.report);
  assert.deepEqual(prompts,[...(checkpoint?['resume']:['ping','west','start','screen','east','eastJump','eastFire','deploy','flank','bait','ready']),'launch','smoke','fire','jump','rally']);
  assert.equal(ex.s.result,'win');
  assert.equal(ex.s.tick,s.tick);
  assert.equal(ex.s.ping.left,1);
  assert(ex.report.smoke&&ex.report.jump&&ex.report.rear===75&&ex.report.hits===2);
  assert.equal(ex.report.fired,0);
  assert.equal(ex.report.damage,0);
  assert(ex.report.salvos>=2);
  assert(ex.s.player.every(u=>u.alive));
}
// Withholding the final smoke leaves the Warlord's gun live. A shot absorbed
// by the barricade must not be logged as a successful interruption.
const exposed=new Exercise();
exposed.checkpoint();
while(exposed.s.time<86.8&&!exposed.s.result){
  exposed.tick(exposed.decision()!=='smoke',false);
}
assert(!exposed.report.smoke && exposed.report.fired>0 && exposed.report.damage>0);
console.log('No screen',exposed.report.fired,exposed.report.damage);
// Simulate each native HUD interaction with pending ability events retained
// until the game presents them. Check the same player decisions as the map.
const {AirMission,deadAir}=(await runnerImport('./src/ambush/mission.ts',{configFile:false})).module;
const air=new AirMission(),field=air.ex.s;
const orders=[];
assert(field.shroud && !field.playerSees.size && !field.lastSeen.size);
while(field.tick<2100&&!field.result){
  if(air.guide.prompt){
    const c=air.coach();
    const cue=air.guide.prompt;
    assert(c.pause && (c.btn||c.at) && c.select.alive && c.text);
    orders.push(c.btn||cue);
    const running=air.guide.input(c.btn?'button':'map');
    if(!running)continue;
  }
  air.tick();
  field.events.length=0;
}
assert.equal(field.result,'win');
assert.equal(s.tick,field.tick);
assert.deepEqual(field.player.map(u=>u.hp),s.player.map(u=>u.hp));
assert.equal(deadAir.lessonVal(field,{air}).ok,true);
assert(orders.filter(x=>x==='pause').length===2);
console.log('Game controls',orders.join(' '));
const free=new AirMission();
free.guided=false;
for(let i=0;i<40;i++)free.tick();
assert(!free.ex.s.pings.length&&free.ex.s.player.every(u=>u.holdFire)&&free.coach().free);
assert.equal(air.ex.report.eastRear,75);
const finalOnly=new AirMission();
finalOnly.checkpoint();
assert.equal(finalOnly.guide.prompt,'resume');
assert.equal(finalOnly.ex.s.events.length,0);
assert(finalOnly.guide.input('button'));
while(finalOnly.ex.s.tick<2100&&!finalOnly.ex.s.result){
  const c=finalOnly.coach();
  if(finalOnly.guide.prompt&&!finalOnly.guide.input(c.btn?'button':'map'))continue;
  finalOnly.tick();
  finalOnly.ex.s.events.length=0;
}
assert.equal(finalOnly.ex.s.result,'win');
assert.equal(finalOnly.ex.s.tick,s.tick);
assert.equal(finalOnly.ex.report.damage,0);
console.log('Field checkpoint matches the full mission.');
