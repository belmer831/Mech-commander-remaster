// Give each individual order from the HUD, including squad controls.
// The coach may observe the result but must never move, cast, or unpause.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
import {game} from './dead-air-world.mjs';
const read=async p=>(await runnerImport('./src/'+p+'.ts',{configFile:false})).module;
const {AirMission,deadAir}=await read('ambush/mission');
const {PING,TICK}=await read('sim');
const {smokeAim,coversCaster}=await read('smokeAim');
const caster={x:2,y:3,ability:'smoke'},body={x:1,y:2},raised={x:0,y:1};
assert.deepEqual(smokeAim(caster,body,true,raised),{x:2,y:3});
assert.deepEqual(smokeAim(caster,{x:1.9,y:3},false),{x:2,y:3});
assert.equal(smokeAim(caster,body,false),body);
assert.equal(smokeAim(caster,body,false,raised),raised);
assert(coversCaster(caster,caster,2.3));
assert(!coversCaster(caster,raised,2.3));
const idle=new AirMission();
for(let i=0;i<50;i++)idle.tick();
assert(!idle.ex.s.pings.length && idle.ex.s.player.every(u=>!u.path.length && !u.holdFire && !u.abT));
// Let the Jackal patrol in the fog. Timing the ring alone would miss a
// diamond that stopped updating halfway through the extended scan.
{
  const air=new AirMission(),s=air.ex.s,j=s.enemies[0];
  const view={paused:true,selected:[],armed:null,scanning:true};
  const target=air.coach(view).at;
  assert(s.usePing(target.x,target.y));
  view.scanning=false;
  assert.match(air.coach(view).text,/8 seconds/);
  air.coach(view).next.go();
  assert.equal(air.coach(view).btn,'allbtn');
  assert.match(PING.desc,/8s/);
  assert.equal(PING.r,6);
  assert.equal(s.ping.left,1);
  const step=()=>{air.tick();s.events.length=0};
  for(let n=1;n<8*TICK;n++){
    step();
    const pip=s.pips.get(j.id);
    assert.equal(s.pings.length,1);
    assert(pip && s.pipState(pip).live && pip.t===s.time);
    assert(!s.playerSees.has(j) && !s.known.has(j.id));
  }
  const last=s.pips.get(j.id);
  step();
  assert.equal(s.pings.length,0);
  while(s.tick<9*TICK)step();
  assert(!s.pipState(last).live);
  assert.equal(s.pips.get(j.id),last);
  while(s.tick<30*TICK-1)step();
  assert(!s.canPing());
  step();
  assert(s.canPing() && s.pips.has(j.id));
  while(s.tick<32*TICK)step();
  assert(!s.pips.has(j.id));
  assert(s.usePing(target.x,target.y) && s.ping.left===0);
  console.log('PASS eight-second scan, live Jackal tracking, independent marker fade, recharge and charges');
}
const state=s=>JSON.stringify([s.tick,s.pings,s.smokes,...s.player.map(u=>[u.x,u.y,u.dest,u.path,u.queue,u.holdFire,u.abT,u.jump,u.over])]);
// Exercise the actual HUD acknowledgment. A forecast must not replace
// the sighting with a future lock while the player studies the scene.
function readPause(air,v,c){
  const sim=air.ex.s, pans=[];
  const camera={height:844*game.RES,width:390*game.RES,panEffect:{isRunning:false},
    pan(x,y){pans.push([x,y])}};
  const w=Object.assign(Object.create(game.World.prototype),{
    mission:'tutAir',tut:game.TUTS.tutAir,tst:{air},air,sim,selected:v.selected,paused:true,
    zoom:.76,cameras:{main:camera},time:{now:0},outlook:{shifts:[]},fcKey:'old',fcClock:1,
    planner:{cancel(){},request(){assert.fail('forecast over a live observation')}}
  });
  const ui={world:w,mode:'move',btns:[],stackTop:606/game.UIS};
  ui.portrait=Object.assign(Object.create(game.Portrait.prototype),{ui,open(){},coachBottom:()=>225});
  Object.defineProperty(w,'ui',{value:ui});
  w.updateCoach();
  w.togglePause();
  for(const t of [100,1200,30000]){
    w.time.now=t;
    w.updateCoach();
    w.updateForecast(.05);
    assert(w.paused && w.coach.step===c.step && !w.outlook);
  }
  const pair={screenWest:[0,0],withdraw:[1,1],launch:[2,0],escape:[2,1]}[air.lesson.beat];
  if(pair){
    const [e,p]=pair;
    assert.equal(game.lockAt(w,sim.enemies[e]),sim.player[p]);
    assert.equal(pans.length,1);
    for(const unit of [sim.enemies[e],sim.player[p]]){
      const point=game.toScreen(unit.x,unit.y);
      assert(Math.abs(point.x-pans[0][0])*w.zoom*game.UIS<160);
      const y=422+(point.y-pans[0][1])*w.zoom*game.UIS;
      assert(y>225+70 && y<606-24);
    }
  }
  ui.portrait.action('coachnext');
  assert(w.paused && !w.coach.pauseLesson && w.coach.step!==c.step);
}
function play(checkpoint=false){
  const air=new AirMission();
  if(checkpoint){
    const before=air.ex.s;
    air.checkpoint(checkpoint);
    assert.equal(air.ex.s,before);
    if(checkpoint==='smoke')assert.equal(before.enemies[2].weapons[2].charge.target,before.player[0].id);
  }
  const {s}=air.ex;
  const v={paused:true,selected:[],armed:null,scanning:false};
  const commands=[],pauses=[],observations=[],planned=new Set();
  const w=Object.assign(Object.create(game.World.prototype),{
    sim:s,planned,paused:true,mark(){},selectSquad(units){v.selected=units},live(){return v.selected}
  });
  const ui=Object.assign(Object.create(game.UI.prototype),{mode:'move',toast(){}});
  Object.defineProperty(ui,'world',{value:w});
  Object.defineProperty(w,'selected',{get:()=>v.selected});
  Object.defineProperty(w,'ui',{value:ui});
  function plan(){
    const before=state(s);
    const c=air.coach(v);
    assert.deepEqual(air.coach(v),c);
    assert.equal(state(s),before);
    assert.doesNotMatch([c.text,c.title,c.description].join(' '),/still has orders|\{[a-z]+\}/i);
    if(c.next){
      const beat=air.lesson.beat,[w,k]=s.player,[j,r,h]=s.enemies;
      assert(!c.btn&&!c.at&&c.pauseLesson&&v.paused);
      assert(!observations.includes(beat));
      if(beat==='screenWest'){
        assert(s.playerSees.has(j)&&s.hasContact(j,w));
        assert.equal(j.target??j.aim,w);
        assert.equal(w.path.length,0);
        assert.equal(s.coverInfo(w,j.x,j.y)?.lvl,2);
        assert.match(c.text,/red line.*Warden.*smoke/i);
        assert.equal(s.smokes.length,0);
      }
      if(beat==='land')assert(s.playerSees.has(r)&&!s.enemySees.has(k)&&r.y>26.5);
      if(beat==='withdraw')assert(air.ex.report.eastRear>0&&s.hasContact(r,k));
      if(beat==='launch'){
        assert.equal(h.weapons[2].charge.target,w.id);
        if(!checkpoint){
          assert(scanStart && s.tick-scanStart>=7*TICK);
          assert(s.pips.get(h.id).y>scanY+8);
        }
      }
      if(beat==='escape')assert(air.ex.report.rear>0&&h.weapons[2].charge.target===k.id);
      observations.push(beat);
      console.log('Observe',s.tick,beat,c.title,c.next.label);
      readPause(air,v,c);
      assert.equal(state(s),before);
      assert.equal(air.lesson.beat,beat);
      assert(!air.coach(v).next);
      return;
    }
    const id=c.btn,u=v.selected[0],p=c.at;
    commands.push(id??'map');
    if(commands.length>135)throw Error('stuck '+air.lesson.beat+' '+c.title+' '+commands.slice(-12));
    if(id==='mode'){
      const [warden,kestrel,bastion]=s.player;
      if(air.lesson.beat==='screenEast'){
        const raider=s.enemies[1];
        assert.equal(warden.path.length,0);
        assert.equal(s.coverInfo(warden,raider.x,raider.y)?.lvl,2);
        assert(s.player.every(u=>u.holdFire));
      }
      if(air.lesson.beat==='land'){
        assert(kestrel.jump && bastion.over>0 && s.player.every(u=>!u.holdFire));
        assert.equal(air.ex.report.eastRear,0);
      }
      if(air.lesson.beat==='screen'){
        assert(kestrel.path.length && !kestrel.holdFire);
        assert(s.smokes.some(p=>s.dist(warden,p)<p.r));
      }
      pauses.push(air.lesson.beat);
      console.log(air.lesson.beat,s.tick,commands.length,s.player.map(u=>u.hp),air.ex.report.rear);
      air.lesson.execute();
      v.paused=false;
    }else if(id?.startsWith('card'))ui.onCard(Number(id[4]));
    else if(id==='allbtn')w.selectSquad(s.player.filter(u=>u.alive));
    else if(id==='ping')v.scanning=true;
    else if(id==='stop')assert.fail('The guided route should never need Stop');
    else if(id==='pause')ui.cmd('pause');
    else if(id?.startsWith('ab')){
      const i=Number(id[2]);
      assert(v.selected.includes(s.player[i]));
      ui.onAbility(i);
      v.armed=ui.mode==='ability'?ui.abUnit:null;
    }
    else if(p && v.scanning){assert(s.usePing(p.x,p.y));v.scanning=false}
    else if(p && v.armed){
      assert(w.castAt(v.armed,p.x,p.y));
      ui.clearAim();
      v.armed=null;
    }else if(p){
      assert.equal(v.selected.length,1);
      assert.equal(s.routePts(u).length,0,'one destination per move');
      if(planned.has(u))s.plan(u,{k:'move',x:p.x,y:p.y});
      else s.orderMove(u,p.x,p.y);
      planned.add(u);
    }else throw Error(air.lesson.beat+' '+c.title+' '+c.text);
    s.spread();
  }
  let down,radio,raiderPlan,escapeLanding,scanStart,scanY;
  while(s.tick<2350&&!s.result){
    if(v.paused){plan();continue}
    if(air.tick()){
      v.paused=true;
      if(air.lesson.beat==='east'){
        raiderPlan=s.tick;
        assert.equal(air.coach(v).title,'The Raider is next up.');
      }
      planned.clear();
      for(const u of s.player)if(u.path.length||u.queue?.length||u.jump)planned.add(u);
    }
    // The second scan is a live order. Follow it on the full run and let
    // it pass on the ambush checkpoint to check both paths to the lock.
    if(air.lesson.beat==='stage'){
      const h=s.enemies[2],c=air.coach(v);
      if(c.btn==='ping'){
        assert(s.canPing() && !s.playerSees.has(h));
        assert(s.player.every(u=>!s.busy(u) && u.holdFire));
        assert.match(c.description,/Warlord.*runway/);
        if(!checkpoint){
          ui.onPing();
          v.scanning=ui.mode==='ping';
          const aim=air.coach(v);
          assert(aim.at && aim.groundMark && !aim.pause && !aim.next);
          assert(w.castPing(aim.at.x,aim.at.y));
          commands.push('ping','map');
          ui.clearAim();
          v.scanning=false;
          scanStart=s.tick;
          scanY=h.y;
          assert.match(air.coach(v).text,/red diamond/);
        }
      }
      if(scanStart){
        const pip=s.pips.get(h.id);
        assert(pip && s.pipState(pip).live && pip.t===s.time);
        // The live scan runs before movement in each simulation tick.
        assert(pip.y===h.y || pip.y===h.py);
        assert(!s.playerSees.has(h) && !v.paused);
      }
    }
    if(air.lesson.beat==='land' && s.player[1].jump)assert.equal(air.ex.report.eastRear,0);
    if(air.ex.report.jump && s.events.some(e=>e.e==='land'&&e.u===s.player[1]))escapeLanding=s.time;
    if(air.liveDefeat){
      down??=s.tick;
      const c=air.coach(v);
      assert(!v.paused && !c.next && !c.btn && !c.at && c.part===1);
      if(c.text){
        radio??=s.tick;
        assert.equal(c.text,'One down, two to go.');
      }
    }
    s.events.length=0;
  }
  const taps=commands.length+observations.length;
  console.log('Guided input',taps,'taps including',pauses.length,'Execute');
  console.log(s.result,s.tick,s.player.map(u=>u.hp),air.ex.report);
  assert.equal(s.result,'win');
  assert(s.player.every(u=>u.alive));
  assert.equal(s.player[1].hp,s.player[1].maxHp);
  assert(escapeLanding && s.time-escapeLanding<5);
  assert.equal(air.ex.report.rear,75);
  assert.equal(air.ex.report.fired,0);
  assert(air.ex.report.damage<=10);
  if(!checkpoint){
    assert(radio>down && raiderPlan>radio);
    assert.deepEqual(observations,['west','screenWest','land','withdraw','launch','escape']);
    assert.equal(air.ex.report.eastRear,75);
    assert.equal(s.player[2].hp,s.player[2].maxHp);
    assert(air.ex.report.smoke && air.ex.report.jump);
    assert.deepEqual(pauses,['west','screenWest','east','screenEast','land','withdraw','stage','launch','screen','escape']);
    assert(taps<=69,'two live scan taps and no additional planning step');
    assert.equal(s.ping.left,0);
  }
  assert(deadAir.lessonVal(s,{air}).ok);
}
play();
play('ambush');
play('charge');
play('smoke');
const demo=new AirMission('demo');
while(!demo.ex.s.result && demo.ex.s.tick<2050){demo.tick();demo.ex.s.events.length=0}
assert.equal(demo.ex.s.result,'win');
assert(demo.ex.report.smoke && demo.ex.report.jump);
console.log('PASS manual Dead Air, self smoke, checkpoint and demonstration');
