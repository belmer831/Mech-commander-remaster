// Use the same entry point as the review link, plus isolated weapon checks.
import { runnerImport } from 'vite';
import assert from 'node:assert/strict';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim,DT}=await load('sim');
const {setupTut,tutSquad}=await load('tutorials');
const {crossing:t,marks}=await load('crossing');
const {toScreen}=await load('iso');
const {observeContacts}=await load('tacticalPause');
const {stageSwitchReview}=await load('reviewSteps');
const {FLIGHT,raidCountdown,airDistance,airContact,intercept,flightLift,beginRun,shootAir,inLane,bombPosition,
  fallProfile,wreckPose,wreckDuration,landingSite}=await load('airRaid');
const {SwitchCrash}=await load('switchCrash');
const {rng:visualRng}=await load('map');
const {SwitchView}=await load('switchView');
function stage(){
  const s=new Sim(t.map(),tutSquad(t)),st={};
  setupTut(s,t,st);
  stageSwitchReview(s,st);
  const [k,b,w]=s.player;
  assert.equal(st.phase,'air');
  assert.equal(s.raid.drones.length,3);
  assert.equal(t.coach(s,{paused:true,selected:[]},0,st).btn,'card2');
  assert.equal(t.coach(s,{paused:true,selected:[w]},0,st).at,marks.H);
  assert(inLane(s.raid,w)&&!inLane(s.raid,marks.H));
  return {s,st,k,b,w,r:s.raid};
}
const rng=Math.random;
try{
  Math.random=()=>.5;
  {
    const {s,k,r}=stage(),laser=k.weapons[0],d=r.drones[0];
    assert.equal(FLIGHT.altitude,3.5);
    assert.equal(airDistance(k,k),3.5);
    d.entered=true;d.y=k.y;
    const edge=Math.sqrt(laser.range**2-3.5**2);
    d.x=k.x+edge+.001;
    assert(s.dist(k,d)<laser.range);
    assert.equal(s.weaponStatus(k,laser,d),'far');
    r.locks[k.id]=d.id;
    assert.equal(s.shotStatus(k,laser,d),'far');
    d.x=k.x+edge-.001;
    assert.equal(s.shotStatus(k,laser,d),'ok');
    assert.equal(s.weaponStatus(k,laser,{x:k.x+5.5,y:k.y,b:null}),'ok');
    delete r.locks[k.id];
    s.player.slice(1).forEach(u=>u.alive=false);
    d.x=k.x+s.sight(k)-.1;
    assert.equal(airContact(s),undefined);
    assert.equal(intercept(s,k),undefined);
    d.x=k.x+Math.sqrt(s.sight(k)**2-3.5**2)-.01;
    assert.equal(airContact(s),d);
    assert.equal(intercept(s,k),d);
    assert.equal(observeContacts(s),null);
    assert.equal(s.contactHistory.last,undefined);
    const tank=s.spawn({group:'rear',type:'tank',x:k.x+1,y:k.y});
    s.updateVision();
    assert.equal(observeContacts(s),tank);
    const notice=t.coach(s,{paused:true,selected:[]},0,{phase:'air',pauseContact:tank.id});
    assert.equal(notice.title,'Clear the Pad');
    assert.equal(notice.look,tank);
    assert.match(notice.description,/southwest tank/);
    tank.group='east';
    assert.equal(t.coach(s,{paused:true,selected:[]},0,{phase:'air',pauseContact:tank.id}).title,'Tank Spotted');
    assert.equal(observeContacts(s),null);
  }
  const {s,st,k,w,b,r}=stage();
  assert.equal(observeContacts(s),null);
  assert(b.weapons.every(g=>g.kind==='missile'));
  assert.equal(w.weapons.length,0);
  k.held=true;
  s.orderMove(w,marks.H.x,marks.H.y);
  let timerVisible=false,timerText='',arrows=[];
  const g=new Proxy({}, {get(_,key){return (...args)=>{
    if(key==='setVisible')timerVisible=args[0];
    if(key==='setText')timerText=args[0];
    if(key==='fillPoints'&&args[0].length===6)arrows.push(args[0][0]);
    for(const arg of args)if(typeof arg==='number')assert(Number.isFinite(arg));
    return g;
  }}});
  const world={sim:s,paused:true,reviewHeld:false,fxNow:0,alpha:.4,live:()=>[k],add:{graphics:()=>g,text:()=>g}};
  const display=new SwitchView(world);
  const draw=()=>display.draw(world,g,.66,1);
  world.fxNow=700;draw();
  const arrow=arrows[0];arrows=[];
  world.fxNow=950;draw();
  assert.equal(timerText,'7s');
  assert(timerVisible);
  assert(arrow.x<arrows[0].x && arrow.y<arrows[0].y);
  assert.equal(arrows[0].x-arrow.x,2*(arrows[0].y-arrow.y));
  assert.equal(raidCountdown(r,s.time,.33),14);
  assert.equal(raidCountdown(r,s.time,.99),5);
  assert.equal(raidCountdown(r,r.start,.66),0);
  world.paused=false;
  let contacts=0;
  for(let i=0;i<260&&!r.ended;i++){
    s.step();t.track(s,st);draw();
    assert.equal(timerVisible,s.time<r.start-1e-8);
    assert.equal(observeContacts(s),null);
    if(airContact(s)&&!contacts){
      contacts++;assert(s.time>=r.start);assert(!inLane(r,w));
      const cue=t.coach(s,{paused:false,selected:[w]},0,st);
      assert.equal(cue.part,64);
      assert(cue.combatTip&&!cue.btn&&!cue.pause);
      assert.doesNotMatch(cue.text,/pause|execute/i);
      const manual=t.coach(s,{paused:true,selected:[w]},0,st);
      assert.equal(manual.btn,'mode');
      assert(!manual.description.includes('Tactical pause'));
      const center=toScreen(cue.look.x,cue.look.y),d=r.drones[0],q=toScreen(d.x,d.y);
      assert(Math.abs(q.x-center.x)*.76+24<160);
      assert(Math.abs(q.y-flightLift-center.y)*.76+18<160);
      assert.equal(display.pick({x:q.x,y:q.y-flightLift},22),d);
    }
    if(i===111){
      const restored=stage().s;
      assert(restored.load(s.save()));
      assert.deepEqual(restored.raid,r);
      assert(r.bombs.length>0 && r.bombs.some(b=>!b.landed));
    }
  }
  assert.equal(contacts,1);
  assert.equal(st.phase,'pad');
  assert.equal(w.hp,38);
  assert.equal(s.shots.player,0);
  assert.equal(r.bombs.length,24);
  assert(r.bombs.every(b=>b.landed&&inLane(r,b)));
  assert(r.drones.every(d=>d.drops===8));
  for(const bomb of r.bombs){
    const a=bombPosition(bomb,bomb.start),m=bombPosition(bomb,bomb.start+FLIGHT.fall/2);
    const end=bombPosition(bomb,bomb.start+FLIGHT.fall);
    assert.equal(a.height,1);
    assert(Math.abs(m.height-.75)<1e-9);
    assert(Math.abs(m.x-(a.x+end.x)/2)<1e-9);
    assert(Math.abs(end.x-a.x-FLIGHT.speed*FLIGHT.fall)<1e-9);
    assert.deepEqual(end,{x:bomb.x,y:bomb.y,height:0});
  }
  // An unprotected Warden takes real component damage. No friendly fire or ghost shots.
  const stationary=stage();
  stationary.k.held=true;
  const armor=[stationary.w.hp];
  for(let i=0;i<215&&!stationary.s.result;i++){
    stationary.s.step();t.track(stationary.s,stationary.st);
    if(stationary.w.hp!==armor.at(-1))armor.push(stationary.w.hp);
  }
  assert.deepEqual(armor.map(n=>Math.round(100*n/stationary.w.maxHp)),[10,6,2,0]);
  assert(!stationary.w.alive);
  assert.equal(stationary.s.log.filter(h=>h.how==='air').reduce((sum,h)=>sum+h.n,0),38);
  assert(stationary.s.log.some(h=>h.by.name==='D7 Switch'));
  const active=stage();
  active.s.orderMove(active.w,marks.H.x,marks.H.y);
  while(active.s.time<11){
    active.s.step();t.track(active.s,active.st);world.sim=active.s;draw();
  }
  assert(active.r.ended);
  assert.equal(active.r.drones.filter(d=>!d.alive).length,2);
  assert.equal(active.r.wrecks.length,2);
  assert(active.r.wrecks.every(site=>site.sounded));
  assert.equal(active.s.events.filter(e=>e.e==='air'&&e.cue==='crash').length,2);
  assert(active.r.bombs.length<24);
  assert.equal(active.w.hp,38);
  console.log('Kestrel at depot',active.s.hits.player,'interceptions,',active.r.bombs.length,'bombs dropped');
  const ex=stage(),d=ex.r.drones[0];ex.k.held=true;
  while(d.drops===0)ex.s.step();
  const bomb=ex.r.bombs[0];
  assert(!bomb.landed);
  assert(Math.abs(bombPosition(bomb,ex.s.time).x-d.x)<1e-6);
  shootAir(ex.s,ex.k,ex.b.weapons[0],d);
  assert(d.alive);
  shootAir(ex.s,ex.k,ex.k.weapons[0],d);
  assert(!d.alive);
  assert(d.fall);
  const groundSite=landingSite({hgt:()=>0},d),roof=landingSite({hgt:()=>3},d);
  const endPose=wreckPose(d,wreckDuration(d));
  assert.equal(groundSite.x,endPose.x);
  assert.equal(groundSite.y,endPose.y);
  assert.equal(groundSite.top,0);
  assert(roof.time<groundSite.time && Math.abs(roof.top-103)<.01);
  assert(roof.x>d.x && roof.x<groundSite.x);
  const site=ex.r.wrecks[0];
  assert.deepEqual(site,landingSite(ex.s,d));
  assert(!site.sounded);
  let fragments=0;
  const base=new Proxy({}, {get(_,key){return ()=>{
    if(key==='clear')fragments=0;
    if(key==='fillPoints')fragments++;
    return base;
  }}});
  const crash=new SwitchCrash(base,g);
  crash.draw(site,site.time-.01);assert.equal(fragments,0);
  crash.draw(site,site.time+1);assert(fragments>0);
  crash.draw(site,site.time+30);assert(fragments>0);
  crash.draw(undefined,0);assert.equal(fragments,0);
  const saved=stage().s;
  assert(saved.load(ex.s.save()));
  assert.deepEqual(wreckPose(saved.raid.drones[0],.48),wreckPose(d,.48));
  assert.deepEqual(saved.raid.wrecks,ex.r.wrecks);
  const random=visualRng(319),sides=new Set(),landings=[];
  for(let i=0;i<100;i++){
    const wreck={...d,fall:fallProfile(random)},duration=wreckDuration(wreck);
    const pose=age=>wreckPose(wreck,age);
    const hit=pose(0),mid=pose(duration/2),end=pose(duration);
    assert.equal(hit.x,d.x);assert.equal(hit.y,d.y);
    assert(Math.abs((pose(.0001).x-hit.x)/.0001-FLIGHT.speed)<.001);
    assert(Math.abs(mid.height-hit.height*.75)<1e-8);
    assert.equal(end.height,0);
    assert.deepEqual(end,pose(duration+1));
    assert(mid.x>hit.x && end.x>mid.x);
    assert((end.y-hit.y)*end.bank<0);
    sides.add(Math.sign(end.y-hit.y));landings.push(end.x-hit.x);
  }
  assert.equal(sides.size,2);
  assert(Math.min(...landings)>3.5 && Math.max(...landings)<4.9);
  console.log('100 wrecks, forward travel in tiles',Math.min(...landings).toFixed(2),Math.max(...landings).toFixed(2));
  for(let i=0;i<122;i++){ex.s.step();t.track(ex.s,ex.st);}
  assert.equal(d.drops,1);
  assert(bomb.landed);
  assert.equal(ex.r.bombs.length,17);
  ex.s.time=ex.r.ended+FLIGHT.returnAfter+.1;t.track(ex.s,ex.st);
  assert.equal(ex.s.raid.pass,2);
  assert.deepEqual(ex.s.raid.wrecks,[site]);
  assert(site.sounded);
  assert(saved.load(ex.s.save()));
  assert.deepEqual(saved.raid.wrecks,[site]);
  assert.deepEqual(ex.s.raid.drones.map(d=>d.slot),[1,2]);
  world.sim=ex.s;draw();
  assert(timerVisible && timerText==='8s');
  while(ex.s.time<ex.s.raid.start+1){
    ex.s.step();
    assert.equal(observeContacts(ex.s),null);
  }
  // The returning flight comes from the west. It first crosses the rear blind spot.
  assert(!airContact(ex.s));
  for (const observer of ex.s.player) observer.torso=Math.PI;
  assert(airContact(ex.s));
  assert.equal(ex.s.events.filter(e=>e.e==='air'&&e.cue==='crash').length,1);
  draw();assert(!timerVisible);
  // An autocannon round must spend time in flight. A crossing shot at long
  // range can miss; closer shots intercept. No heat or aim effects on ground fire.
  for(const dist of [3,7]){
    const {s,k}=stage();k.held=true;
    const ac=s.mech('Warden','player',14,30).weapons.find(w=>w.kind==='ballistic');
    s.raid=beginRun(s,14,29,34,0);
    const target=s.raid.drones[0];target.entered=true;
    const shooter={...k,x:target.x,y:34-dist};
    shootAir(s,shooter,ac,target);
    const a=s.raid.rounds[0];
    assert.equal(a.duration,Math.hypot(a.x-shooter.x,dist,3.5)/15);
    assert(target.alive);
    for(let i=0;i<.6/DT;i++)s.step();
    assert.equal(target.alive,dist===7);
  }
  console.log('Flight, telegraph, 24 impacts, movement, contact, intercepts, return, save/load and render checks passed.');
}finally{Math.random=rng}
