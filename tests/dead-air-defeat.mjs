// Run the actual combat, lesson and effects clocks without a WebGL canvas.
import assert from 'node:assert/strict';
import {game} from './dead-air-world.mjs';
const {World,AirMission,CombatReactor,RUPTURE,profileFor,TUTS,toScreen}=game;
function play(index,speed,mode='lesson',offscreen=false,visible=true){
  const air=new AirMission(mode),s=air.ex.s,unit=s.enemies[index];
  for(const u of s.enemies.slice(0,index))s.kill(u);
  s.events.length=0;
  // Inject a fatal hit after vision updates, before objectives resolve.
  s.burnFires=()=>{
    if(!unit.alive)return;
    if(visible)s.playerSees.add(unit);
    s.kill(unit);
  };
  air.lesson.beat=['screenWest','withdraw','escape'][index];
  air.lesson.execute();
  const pans=[],blasts=[];
  const cam={panEffect:{reset(){}},pan(...p){pans.push(p)},width:390*game.RES,height:844*game.RES,
    worldView:{contains:()=>false}};
  const reactor=Object.assign(Object.create(CombatReactor.prototype),{profile:profileFor(unit),
    fx:{age:0,update(dt){this.age+=dt}}});
  const p=toScreen(unit.x,unit.y);
  const w=Object.assign(Object.create(World.prototype),{
    mission:'tutAir',sim:s,air,tut:TUTS.tutAir,tst:{air},selected:[s.player[0]],planned:new Set(),
    audio:{move(){},event(){},rupture(u){blasts.push(u.name)}},render(){},settle(){},
    zoom:.76,cameras:{main:cam},time:{now:0},tweens:{},toWorldPx:()=>({x:p.x-(offscreen?900:195)/(.76*game.UIS),y:p.y-340/(.76*game.UIS)}),
    views:[{u:unit,hunter:{},reactor}],reactorFlash:{clear(){}},lastImpulse:-1000,
    paused:false,fxNow:0,slow:1,slowT:0,acc:.05,saveT:10,speed
  });
  Object.defineProperty(w,'ui',{value:{mode:'move',toast(){},stackTop:620/game.UIS,portrait:{mapTop:100/game.UIS}}});
  const frame=(ms=25)=>w.frame(w.time.now+=ms,ms);
  frame();
  const tick=s.tick;
  if(index===2){
    assert.equal(s.result,'win');assert.equal(w.finale,true);
    assert.equal(air.defeat,undefined);assert.equal(pans.length,1);
    for(let i=0;i<600&&!s.over;i++){
      assert.equal(w.coach,null);
      frame();
    }
    assert(s.over && reactor.age>=RUPTURE+1.35);
    assert.deepEqual(blasts,['Warlord']);
    return;
  }
  if(mode==='free'){
    assert.equal(air.defeat,undefined);
    assert.equal(w.paused,mode==='lesson');
    return;
  }
  if(index===0 && mode==='lesson'){
    const start=w.time.now, raider=s.enemies[1], from=[raider.x,raider.y];
    let radio;
    while(!w.paused && w.time.now-start<12000){
      assert.equal(air.liveDefeat,unit);
      assert.equal(air.defeat,undefined);
      assert.equal(w.coach.part,1);
      assert(!w.coach.look && !w.coach.at && !w.coach.btn && !w.coach.next);
      if(w.coach.text){
        radio??=w.time.now;
        if(visible)assert(reactor.age>=RUPTURE+1.35,'let the chassis fall first');
        assert.equal(w.coach.text,'One down, two to go.');
        assert.equal(w.coach.title,'');
      }else assert.equal(radio,undefined);
      frame();
    }
    assert(w.paused && air.lesson.planning);
    assert.equal(air.liveDefeat,undefined);
    assert.equal(s.tick-tick,70);
    assert.notDeepEqual([raider.x,raider.y],from);
    assert(Math.abs((radio-start)*speed-2650)<100);
    assert(Math.abs((w.time.now-radio)*speed-2650)<100);
    assert.equal(pans.length,Number(visible && offscreen));
    if(visible)assert.deepEqual(blasts,['Jackal']);
    assert.equal(w.coach.part,2);
    assert.equal(w.coach.title,'The Raider is next up.');
    assert.match(w.coach.description,/Kestrel.*warehouse.*Warden/);
    assert.equal(w.coach.btn,'allbtn');
    console.log('Jackal down at',speed+'×',radio-start,'ms to radio,',w.time.now-radio,'ms to Plan');
    return;
  }
  assert.equal(air.defeat?.unit,unit);
  w.togglePause();
  for(let i=0;i<71;i++){
    assert.equal(w.coach.text,'');
    assert(!w.coach.look && !w.coach.at && !w.coach.btn && !w.paused);
    frame();
  }
  assert.equal(s.tick,tick);
  assert.equal(pans.length,Number(offscreen));
  assert.deepEqual(blasts,[unit.name]);
  assert(reactor.age>=RUPTURE+1.35,'chassis collapsed before the prompt');
  frame();
  assert.equal(air.defeat,undefined);
  assert(w.coach.text);
  if(mode==='lesson'){
    assert.equal(w.paused,true);
    assert.equal(w.coach.part,index+2);
    assert.equal(s.tick,tick);
  }else{
    assert.equal(w.paused,false);
    assert(w.coach.step.startsWith('demo-'));
  }
}
for(const speed of [.5,1,1.5])for(const index of [0,1,2])play(index,speed);
play(0,1,'lesson',true);
play(0,1,'lesson',true,false);
play(0,1,'free');
play(0,1,'demo');
console.log('PASS Dead Air kill framing, complete collapse, prompt timing, final outro and mode boundaries');
