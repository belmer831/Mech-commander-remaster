// Run from the repository root with node tests/bastion-combat.mjs.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim,DT,IW}=await load('sim');
const {friendlyRadius,firstInterceptor}=await load('combatRules');
const {screening,interceptionPlan}=await load('interceptionPlan');
const {interceptionStatus}=await load('commandStatus');
const {stateOf}=await load('enemyAwareness');
const {targetOf,fromPlan,copyForPlan}=await load('intent');
const place=(u,x,y,a=0)=>Object.assign(u,{x,px:x,y,py:y,face:a,pface:a,torso:a,ptorso:a});
function arena(width=20) {
  const w=26,h=width+2,n=w*h,blocked=new Uint8Array(n);
  for(let x=0;x<w;x++)blocked[x]=blocked[(h-1)*w+x]=1;
  const s=new Sim({w,h,ground:new Uint8Array(n),blocked,height:new Uint8Array(n),
    walls:[],buildings:[],props:[],rocks:[],sites:[],spawns:[],playerStart:{x:2.5,y:2.5}},[]);
  const y=h/2;
  const e=place(s.mech('Raider','enemy',4.5,y),4.5,y);
  const b=place(s.mech('Bastion','player',7.5,y),7.5,y,Math.PI);
  const k=place(s.mech('Kestrel','player',10.5,y),10.5,y,Math.PI);
  s.random=()=>.25;
  for (const u of [b,k])s.setHoldFire(u,true);
  s.updateVision();
  return {s,e,b,k,y};
}
{
  const {s,e,b,k}=arena();
  assert.deepEqual([e.radius,b.radius,k.radius],[.6,.8,.45]);
  assert.deepEqual([e,b,k].map(friendlyRadius),[.4,.45,.4]);
  const saved=JSON.parse(s.save());
  saved.units.forEach(u=>u.radius=.45);
  const gun=IW('lrm','t');gun.range=15;
  Object.assign(saved.units[1],{weapons:[gun],maxRange:15,engage:13.5});
  assert(s.load(JSON.stringify(saved)));
  const heavy=s.player[0];
  assert.deepEqual([heavy.radius,heavy.weapons[0].min,heavy.maxRange,heavy.engage],[.8,4,14,12.6]);
}
for (const [width,offset,pass] of [[3,0,false],[3,.5,true],[4,0,true]]) {
  const {s,e,b,k,y}=arena(width);
  e.alive=false;
  const j=place(s.mech('Jackal','enemy',4.5,y),4.5,y);
  place(b,7.5,y+offset);place(k,1.5,y);
  s.updateVision();
  for(const [u,goal,expected] of [[j,10.5,pass],[k,10.5,true]]) {
    const path=s.movePath(u,u.x,u.y,goal,y);
    assert.equal(path.at(-1)?.x===goal,expected,'Passage '+width+' / '+u.name);
  }
}
{
  const {s,e,b,k}=arena();
  const h=b.hp;
  s.fire(e,IW('las','la'),k.x,k.y,k);
  assert.equal(b.hp,h-15);
  assert.equal(k.hp,k.maxHp);
  assert.equal(s.events.find(a=>a.e==='fire').target,k);
  assert(s.events.find(a=>a.e==='beam').x2<b.x);
  s.fire(e,IW('pc14','t'),k.x,k.y,k);
  assert(b.overloadUntil>0 && !k.overloadUntil);
  assert.equal(s.hits.enemy,2);
}
// Stratify the existing location roll. An aligned shot lands exactly once,
// even for shells that spend multiple ticks inside the same hull.
const sizes=['Light','Medium','Heavy'];
const rates=[[.6,.35,.175],[.8,.6,.35],[1,.8,.6]];
for(const [i,front] of sizes.entries())for(const [j,rear] of sizes.entries()){
  const {s,e,b,k}=arena();
  b.cls=front;k.cls=rear;
  e.weapons=[IW('las','la')];e.target=k;
  const odds=rates[i][j],plan={sim:s,paused:true,fc:[],fcSpan:0,fcClock:0};
  assert.equal(interceptionPlan(plan).get(b.id)?.chance,odds);
  assert.equal(interceptionPlan({...plan,paused:false}).size,0);
  assert.equal(interceptionStatus(odds).text,'INTERCEPT '+(odds*100)+'%');
  for(const weapon of ['las','ac']){
    let caught=0;
    for(let n=0;n<80;n++){
      let count=0;
      const victims=[],roll=(n+.5)/80;
      s.events=[];s.projs=[];
      s.hurt=u=>victims.push(u.id);
      s.random=()=>++count===(weapon==='las'?1:3)?roll:.5;
      s.fire(e,IW(weapon,'la'),k.x,k.y,k);
      for(const p of s.projs){
        assert.ok(p.heightRoll>=0&&p.heightRoll<1);
        const atLaunch=count;
        while(!p.done)s.moveProj(p);
        assert.equal(count,atLaunch,'No per-tick rolls');
      }
      const events=s.events.filter(ev=>ev.e==='screened');
      assert.deepEqual(victims,[events.length?b.id:k.id]);
      if(events.length){
        assert.equal(events.length,1);
        assert.equal(events[0].u,b);
        assert.equal(events[0].protectedId,k.id);
        caught++;
      }
    }
    assert.equal(caught,odds*80,weapon+' '+front+' shielding '+rear);
  }
}
{
  const {s,e,b,k,y}=arena();
  const near=place(s.mech('Kestrel','player',6,y),6,y);
  e.weapons=[IW('las','la')];e.target=k;
  assert.equal(interceptionStatus().text,'INTERCEPTED');
  const screens=()=>screening(s,e,k,s.player);
  assert.equal(screens().get(near.id).chance,.6);
  assert.equal(screens().get(b.id).chance,.4);
  s.coverInfo=()=>({lvl:2,parts:['ll','rl','t']});
  assert(!screens().has(near.id));
  assert.equal(screens().get(b.id).chance,1);
  s.playerSees.delete(e);
  assert.equal(interceptionPlan({sim:s,paused:true,fc:[],fcSpan:0,fcClock:0}).size,0);
  e.weapons=[IW('lrm','t')];
  assert.equal(screens().size,0);
}
{
  const {s,e,b,k,y}=arena();
  place(b,k.x-.1,y);b.cls='Light';k.cls='Heavy';
  s.random=()=>.5;
  s.fire(e,IW('ac','la'),k.x,k.y,k);
  for(const p of s.projs)while(!p.done)s.moveProj(p);
  assert.equal(b.hp,b.maxHp);
  assert(k.hp<k.maxHp);
  assert(!s.events.some(v=>v.e==='screened'));
}
{
  const {s,e,b,k,y}=arena();
  const ally=place(s.mech('Raider','enemy',6,y),6,y);
  // Enemy mechs can protect one another under the same rule.
  place(b,7.5,y+2);
  s.random=()=>.05;
  s.fire(k,IW('las','la'),e.x,y,e);
  assert.equal(ally.hp,ally.maxHp-15);
  assert.equal(e.hp,e.maxHp);
}
for(const mode of ['stationary','enter','leave','behind','dead','airborne','edge']){
  const {s,e,b,k,y}=arena();
  if(mode==='enter')place(b,7.5,y+1);
  if(mode==='behind')place(b,12,y);
  if(mode==='dead')b.alive=false;
  if(mode==='airborne')b.jump={};
  if(mode==='edge')place(b,7.5,y+.65);
  const gun=IW('ac','ra');gun.dmg=15;
  s.random=()=>.5;
  s.fire(e,gun,k.x,k.y,k);
  const p=s.projs[0];
  s.moveProj(p);
  if(mode==='enter')place(b,7.5,y,Math.PI);
  if(mode==='leave')place(b,7.5,y+1);
  while(!p.done)s.moveProj(p);
  const stopped=mode==='stationary'||mode==='enter';
  assert.equal(s.events.find(v=>v.e==='impact').target,stopped?b:k,mode);
  assert.equal(s.shots.enemy,1);assert.equal(s.hits.enemy,1);
  assert.equal(k.maxHp-k.hp,stopped?0:15);
  assert.equal(b.maxHp-b.hp,stopped?15:0);
}
{
  const {s,e,b,k,y}=arena();
  // Between-tick motion and closest hull, independent of unit iteration order.
  const other=place(s.mech('Bastion','player',6,y),6,y);
  assert.equal(firstInterceptor(s.units,e.team,k,e.x,y,k.x,y,.9).unit,other);
  other.alive=false;
  b.py=y-1;b.y=y+1;
  assert.equal(firstInterceptor(s.units,e.team,k,7,y,8,y,.9,true).unit,b);
  place(b,7.5,y,Math.PI);k.evadeArmed=true;
  const gun=IW('ac','ra');gun.dmg=15;s.random=()=>.5;
  s.fire(e,gun,k.x,k.y,k);
  e.weapons=[];e.speed=0;
  for(let i=0;i<12;i++)s.step(false);
  assert(!k.slip && !k.abT && k.hp===k.maxHp);
  assert.equal(b.maxHp-b.hp,15);
}
{
  const {s,e,b,k}=arena();
  s.random=()=>.5;
  s.fire(e,IW('srm4','t'),k.x,k.y,k);
  for(const p of s.projs)while(!p.done)s.moveProj(p);
  assert.equal(b.hp,b.maxHp);
  assert.equal(k.hp,k.maxHp-24);
}
{
  const {s,e,b,k,y}=arena();
  place(k,9.5,y,Math.PI);place(b,11.5,y,Math.PI);
  s.updateVision();s.enemyAI(e,[k,b]);assert.equal(e.target,k);
  s.hurt(e,40,b.x,y,b.team,'t',b);
  assert.equal(s.pressure(e,b),4);
  s.enemyAI(e,[k,b]);assert.equal(e.target,b);
  s.time=3;assert.equal(s.pressure(e,b),2);
  s.time=6;assert.equal(s.pressure(e,b),0);
  // With pressure gone, a 2.5-tile advantage (1.25 points) used to pull the
  // lock back immediately. A 3.5-tile advantage still justifies switching.
  place(k,9,y,Math.PI);s.updateVision();s.enemyAI(e,[k,b]);
  assert.equal(e.target,b);
  place(k,8,y,Math.PI);s.updateVision();s.enemyAI(e,[k,b]);
  assert.equal(e.target,k);
}
{
  const {s,e,b,k,y}=arena();
  // Actual LRMs, no direct sight from the Raider to Bastion. Kestrel is spotting.
  place(e,14.5,y,Math.PI/2);place(k,14.5,y+4,-Math.PI/2);place(b,2.5,y,0);
  s.updateVision();s.enemyAI(e,[k]);assert.equal(e.target,k);
  assert(!s.hasContact(e,b));
  s.random=()=>.5;
  s.fire(b,IW('lrm','t'),e.x,e.y,e);
  const missiles=s.projs.splice(0);
  for (const [i,p] of missiles.entries()) {
    while(!p.done)s.moveProj(p);
    if(!i)assert.equal(stateOf(e),'engaged','One stray rocket must not divert a mech');
  }
  assert.equal(stateOf(e),'searching');
  const checkpoint=s.save();
  // Regaining sight lets normal damage weighting choose the newly visible shooter.
  const spotted=arena().s;assert(spotted.load(checkpoint));
  const [gunner,scout]=spotted.player,observer=spotted.enemies[0];
  spotted.step(false);
  place(gunner,observer.x-2,observer.y+3,Math.PI);
  spotted.updateVision();
  assert(spotted.hasContact(observer,gunner));
  spotted.enemyAI(observer,[scout,gunner]);
  assert.equal(stateOf(observer),'engaged');
  assert.equal(observer.target,gunner);
  assert(!observer.awareness.barrage);
  const copy=fromPlan(structuredClone(copyForPlan(s)));
  const restored=arena().s;assert(restored.load(checkpoint));
  for (const sim of [s,copy,restored]) {
    const [heavy,light]=sim.player,enemy=sim.enemies[0];
    // Moving the unseen launcher doesn't update the search bearing.
    place(heavy,25,y,Math.PI);sim.updateVision();
    enemy.weapons[0].t=0;sim.events.length=0;
    sim.step(false);
    assert.equal(stateOf(enemy),'searching');
    assert(enemy.path.length && enemy.path.at(-1).x<enemy.x);
    assert.equal(targetOf(sim,enemy),light);
    assert(sim.events.some(a=>a.e==='fire' && a.u===enemy && a.target===light));
    assert(!sim.hasContact(enemy,heavy));
    sim.time+=6;sim.step(false);
    assert.equal(stateOf(enemy),'engaged');
    assert.equal(enemy.target,light);
    assert.equal(sim.pressure(enemy,heavy),0);
  }
}
{
  // Two fights at once. Kestrel spots a distant sentry for Bastion while a
  // close Raider keeps firing at the wounded scout inside the LRM dead zone.
  const {s,e,b,k,y}=arena();
  place(e,15.5,y,Math.PI);place(b,12.5,y,1.1);place(k,10.5,y,.5);
  s.damage(k,45,'ll');
  const scoutHealth=k.hp;
  const far=place(s.mech('Raider','enemy',16.5,y+7.8),16.5,y+7.8);
  far.weapons=[];far.speed=0;
  e.weapons=[IW('ac','ra')];e.weapons[0].t=0;
  b.weapons=[IW('lrm','t')];b.weapons[0].t=0;b.maxRange=14;b.engage=12.6;
  s.random=()=>.5;
  s.setHoldFire(b,false);s.updateVision();
  assert(s.dist(b,e)<b.weapons[0].min && s.dist(b,far)>s.sight(b));
  assert(s.hasContact(b,far) && !s.hasContact(far,b));
  s.orderAttack(e,k);s.orderAttack(b,far);
  let aimed=0,blocked=0;
  for(let i=0;i<50;i++){
    s.events.length=0;s.step(false);
    for(const a of s.events) {
      if(a.e==='fire' && a.u===e && a.target===k)aimed++;
      if(a.e==='impact' && a.target===b)blocked++;
    }
  }
  assert(aimed>=3 && aimed===blocked);
  assert.equal(k.hp,scoutHealth);
  assert(b.hp<b.maxHp && far.hp===far.maxHp-40);
  assert.equal(stateOf(far),'searching');
}
console.log('Bastion combat passed at',1/DT,'Hz');
