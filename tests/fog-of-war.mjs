import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const load=async n=>(await runnerImport('./src/'+n+'.ts',{configFile:false})).module;
const {Sim,CONTACT_MEMORY,RISE,DT}=await load('sim');
const {TUT_LIST,setupTut,tutSquad}=await load('tutorials');
const {MISSIONS}=await load('map');
const {outlineAt,reportAt,footprint}=await load('recon');
const {toScreen}=await load('iso');

for(const t of TUT_LIST) {
  const s=new Sim(t.map(),tutSquad(t));
  setupTut(s,t,{});
  assert.equal(s.shroud,t.n>=3,t.title);
  if(s.shroud)assert(s.explored.includes(0)&&s.vis.includes(1),t.title);
  if(t.id==='tut2') {
    const st={}, m=s.player[0];
    assert(s.canPing());
    m.torso=Math.PI/2;
    s.updateVision();
    for(const e of s.enemies.slice(1))e.alive=false;
    t.track(s,st);
    assert(!st.cycles,'a hidden turret cannot count against weapon use');
    m.torso=-Math.PI/2;s.updateVision();
    t.track(s,st);
    assert(st.cycles>0,'visible turret in range counts toward weapon use');
  }
  // Exercise the shared sighting lifecycle on every tutorial map, including
  // ones where all authored contacts arrive later as reinforcements.
  const scout=s.player[0];
  const probe=s.mech('Raider','enemy',scout.x+.5,scout.y);
  s.updateVision();
  assert(s.playerSees.has(probe),t.title);
  assert.equal(s.lastSeen.has(probe.id),t.n>=3,t.title);
  const observers=s.player.filter(u=>u.alive);
  for(const u of observers)u.alive=false;
  s.updateVision();
  assert.equal(s.lastSeen.get(probe.id)?.lostAt!==undefined,t.n>=3,t.title);
  for(const u of observers)u.alive=true;
  s.updateVision();
  assert.equal(s.lastSeen.get(probe.id)?.lostAt,undefined,t.title);
}
// First Contact's lift opens the view from Bastion's position before it
// joins the squad. Use the normal reinforcement order at the lookout.
{
  const t=TUT_LIST.find(t=>t.id==='tut0'), s=new Sim(t.map(),tutSquad(t)), st={};
  setupTut(s,t,st);
  const [k]=s.player, [gun,tank]=s.enemies;
  gun.alive=false;
  Object.assign(k,{x:18.5,y:24.2,face:-Math.PI/2,torso:-Math.PI/2});
  s.updateVision();
  const {x,y}=s.map.hatch, index=(dx,dy)=>(y+dy)*s.map.w+x+dx;
  assert(!s.vis[index(0,0)] && s.teamSees('player',tank));
  t.coach(s,{paused:true,selected:[k]},4,st).next.go();
  const b=s.units.find(u=>u.rise);
  const probe=s.mech('Raider','enemy',x+5.5,y-2.5);
  probe.held=true;
  // Put a tall obstruction in one of the lanes the scout cannot see.
  s.map.height[index(1,-3)]=3;
  const advance=seconds=>{
    while(s.tick<Math.round(seconds/DT)) s.step();
    assert(s.teamSees('player',tank),'scout keeps spotting');
    assert.deepEqual(s.player,[k]);
    assert(!s.teamSees('player',probe) && !s.teamSees('enemy',b));
    assert(!s.events.some(ev=>ev.e==='risen'));
  };
  advance(RISE.open+.25);
  assert(s.vis[index(0,0)] && !s.vis[index(4,-2)],'only the hatch is lit at first');
  advance(RISE.open+RISE.lift*.55);
  assert(s.vis[index(3,-3)] && !s.vis[index(7,-2)],'vision grows during ascent');
  advance(RISE.open+RISE.lift+.3);
  assert(s.vis[index(7,-2)] && s.explored[index(7,-2)]);
  assert(!s.vis[index(0,3)] && !s.vis[index(9,-2)],'normal rear and range limits');
  assert(!s.vis[index(2,-5)],'the building blocks the forward view');
  const locked=s.vis.slice();
  while(b.rise && s.tick<Math.ceil(RISE.secs/DT)+2) s.step();
  assert.equal(s.player[1],b);
  assert.equal(s.events.filter(ev=>ev.e==='risen').length,1);
  assert.deepEqual(s.vis,locked,'no last-frame fog change on handoff');
  assert(s.teamSees('player',probe),'normal contacts begin once online');
}
console.log('PASS First Contact lift reveals terrain before combat activation');

const make=()=>new Sim(MISSIONS.dustline());
const s=make(), k=s.player.find(u=>u.name==='Kestrel');
s.units=[k];s.map.blocked.fill(0);s.map.height.fill(0);
const place=(u,x,y,a=0)=>Object.assign(u,{x,px:x,y,py:y,face:a,pface:a,torso:a,ptorso:a});
const e=place(s.mech('Warlord','enemy',24.5,20.5),24.5,20.5);
e.group='patrol';
const goal={kind:'kill',grp:e.group,x:e.x,y:e.y};
place(k,20.5,20.5,Math.PI);s.updateVision();
const cell=20*s.map.w+24;
assert(s.shroud);assert.equal(s.explored[cell],0);
assert.equal(s.objectivePoint(goal),undefined);
assert.equal(s.lastSeen.size,0);
assert(s.usePing(e.x,e.y));
assert(s.pips.has(e.id));assert.equal(s.lastSeen.size,0);
assert(!s.explored[cell]&&!s.vis[cell]&&!s.teamSees('player',e));
k.torso=0;s.updateVision();
assert(s.vis[cell]&&s.explored[cell]);assert.equal(s.objectivePoint(goal),e);
assert.equal(s.lastSeen.get(e.id).lostAt,undefined);
const other=place(s.mech('Warden','player',22,20.5),22,20.5);
k.torso=Math.PI;s.updateVision();
assert.equal(s.lastSeen.get(e.id).lostAt,undefined,'overlapping observer');
other.torso=Math.PI;s.updateVision(false);
assert(outlineAt(s.lastSeen.get(e.id),s.time),'no stale tile acting as visual confirmation');
s.updateVision();assert(!s.vis[cell]&&s.explored[cell]);
const report=s.lastSeen.get(e.id);
assert.equal(s.objectivePoint(goal),undefined);
assert(!s.teamSees('player',e));assert(!('u' in report));
const snapshot=structuredClone(report);
place(e,32,24);s.updateVision();assert.deepEqual(report,snapshot);
for(let i=0;i<50;i++)s.updateVision();
assert.deepEqual(report,snapshot);
s.time=3;assert(!outlineAt(report,s.time));
s.time=CONTACT_MEMORY+9;s.updateVision();assert(!s.known.has(e.id));assert(s.lastSeen.has(e.id));
for(const zoom of [.46,.76,1,1.5]) {
  const p=toScreen(report.x,report.y);
  const hit=reportAt(s.lastSeen,{x:p.x,y:p.y-21/zoom},zoom);
  assert.equal(hit,report);
  s.orderMove(k,hit.x,hit.y);
  assert.equal(k.order,'move');assert.equal(k.target,null);
  assert.equal(reportAt(s.lastSeen,{x:p.x+55/zoom,y:p.y},zoom),undefined);
}
const loaded=make();assert(loaded.load(s.save()));
assert.deepEqual(loaded.lastSeen.get(e.id),snapshot);assert(!loaded.vis[cell]&&loaded.explored[cell]);
const old=JSON.parse(s.save());delete old.lastSeen;delete old.observedHP;
assert(make().load(JSON.stringify(old)));
k.torso=0;s.updateVision();assert(!s.lastSeen.has(e.id),'clear on rescout');
place(e,25,20.5);s.updateVision();assert.equal(s.lastSeen.get(e.id).lostAt,undefined);
k.torso=Math.PI;s.updateVision();s.kill(e);s.updateVision();
assert(s.lastSeen.has(e.id),'unobserved kill');
k.torso=0;s.updateVision();assert(!s.lastSeen.has(e.id),'observed wreck');
const fresh=make(), b=fresh.map.buildings[0], hero=fresh.player[0];
fresh.units=[hero,...fresh.enemies];fresh.map.height.fill(0);
place(hero,b.x-4,b.y+.5);fresh.updateVision();
assert.equal(footprint(fresh,b),2);assert.equal(fresh.observedHP[0],b.hp);
hero.torso=Math.PI;fresh.updateVision();assert.equal(footprint(fresh,b),1);
const hp=b.hp;
fresh.hitBuilding(b.x+.5,b.y+.5,hp+1,'player');fresh.updateVision();
assert.equal(fresh.observedHP[0],hp);assert(!b.alive);
const restart=make();assert(restart.load(fresh.save()));assert.equal(restart.observedHP[0],hp);
hero.torso=0;fresh.updateVision();assert.equal(fresh.observedHP[0],0);
console.log('PASS mission boundaries, sensor overlap, ping isolation, marker timing, move orders, camera, reseen cells, kills, building memory and resume');
