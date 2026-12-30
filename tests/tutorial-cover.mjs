// Deterministic regression: opposite approach lanes even when the Bastion
// occupies a position that previously forced the second tank south of the wall.
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const {Sim}= (await runnerImport('./src/sim.ts',{configFile:false})).module;
const {TUTS,tutSquad,setupTut}= (await runnerImport('./src/tutorials.ts',{configFile:false})).module;
const {observeContacts}= (await runnerImport('./src/tacticalPause.ts',{configFile:false})).module;

// Play from the wall through the first cover tips with real missiles and discovery.
for (const automatic of [true,false]) {
  let seed=automatic ? 944 : 23;
  Math.random=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0) / 2**32;
  const t=TUTS.tut0, s=new Sim(t.map(),tutSquad(t)), st={};
  setupTut(s,t,st);
  const [k]=s.player, [gun,tank]=s.enemies, view={paused:false,selected:[k]};
  const tick=()=>{
    s.step(false); t.track(s,st);
    const contact=observeContacts(s);
    if (automatic && contact) { st.pauseContact=contact.id; view.paused=true; }
    s.events.length=0;
  };
  gun.alive=false;
  Object.assign(k,{x:18.5,y:24.2,face:-Math.PI/2,torso:-Math.PI/2});
  s.updateVision(); observeContacts(s);
  const post={x:tank.x,y:tank.y};
  t.coach(s,view,4,st).next.go();
  for (let i=0;i<160;i++) tick();
  const b=s.player[1];
  assert.equal(s.dist(tank,post),0);
  s.orderAttack(b,tank); tank.active=true;
  for (let i=0;i<160 && tank.hp===tank.maxHp;i++) tick();
  assert.equal(tank.awareness?.state,'alert');
  assert.ok(!tank.target && !tank.awareness.lead.id,'impact gives a direction, not a lock');
  for (let i=0;i<100 && tank.awareness.state==='alert';i++) tick();
  assert.equal(tank.awareness.state,'searching');
  // A salvo can start the search on impact, before the first movement tick.
  for (let i=0;i<60 && tank.alive && s.dist(tank,post)<=1;i++) tick();
  assert.ok(s.dist(tank,post)>1 && s.dist(tank,b)<s.dist(post,b),'tank advances toward the launch bearing');
  for (let i=0;i<1600 && tank.alive;i++) tick();
  assert.equal(st.prize?.sourceId,tank.id);
  assert.ok(s.dist(st.prize,post)>1 && s.dist(st.prize,s.objectives[2])<.01);
  s.orderMove(k,st.prize.x,st.prize.y);
  for (let i=0;i<500 && !st.one;i++) tick();
  const coach=()=>t.coach(s,view,7,st);
  for (let i=0;i<80 && !coach().text;i++) tick();
  const cover=coach();
  assert.ok(cover.coverMark);
  s.orderMove(k,cover.at.x,cover.at.y);
  for (let i=0;i<500 && !s.contactHistory.seen.includes(st.one.id);i++) {
    s.contactHistory.last=s.time; // even inside the previous encounter's quiet period
    tick();
  }
  assert.equal(view.paused,automatic);
  if (automatic) {
    const c=coach();
    assert.equal(c.description,'Kestrel spotted a new tank, triggering a tactical pause.');
    assert.equal(c.btn,'mode');
    assert.equal(c.coverCue,undefined);
    assert.equal(st.observations?.covered,undefined);
    view.paused=false; delete st.pauseContact;
  }
  const tip=coach();
  assert.equal(tip.coverCue,'arc');
  assert.match(tip.text,/green arc.*legs and torso/);
  assert.doesNotMatch(tip.text,/tactical pause/);
  for (let i=0;i<101;i++) tick();
  assert.equal(coach().title,'Incoming Fire');
  assert.match(coach().text,/red line.*green arcs/i);
  assert.doesNotMatch(coach().text,/arrow/i);
}
console.log('PASS  mobile heavy tank, salvage and separate discovery and cover tips');

for (const spot of [[23.5,19.5],[19.5,19.5],[14.5,16.5],[24.5,24.5]]) {
  const t=TUTS.tut0, s=new Sim(t.map(),tutSquad(t)), st={};
  setupTut(s,t,st);
  const k=s.player[0];
  Object.assign(k,{x:23.5,y:19.5,px:23.5,py:19.5});
  const b=s.mech('Bastion','player',...spot);
  for (const x of s.enemies) x.alive=false;
  st.called=true; s.objectives[2].done=true;
  t.track(s,st);
  assert.ok(st.one.x>24.5 && st.one.y<23);
  assert.equal(b.guard,0.4);
  st.wait1=16; t.track(s,st);
  assert.ok(st.two.x<24.5 && st.two.y<23);
  assert.equal(st.two.held,true);
  assert.deepEqual(st.two.approach,{x:21.5,y:19.5});
  st.one.alive=false; st.lull=1.5; t.track(s,st);
  assert.equal(st.two.held,false);
  for(let i=0;i<140;i++) {
    s.updateVision(false);
    s.think(st.two);
    assert.ok(st.two.x<24.5 && st.two.y<23);
  }
  assert.ok(st.two.x>18,'tank approaches from the west');
  assert.equal(s.coverInfo(k,st.two.x,st.two.y,s.size(k))?.lvl ?? 0,0);
  Object.assign(k,{x:25.5,y:19.5});
  assert.ok(s.coverInfo(k,st.two.x,st.two.y,s.size(k))?.lvl);
  // Stop clears patrol and all pending orders; Wait preserves them.
  s.orderMove(k,27.5,19.5); s.appendMove(k,29.5,19.5);
  s.loopHere(k); s.plan(k,{k:'ability',x:30.5,y:19.5});
  s.setHeld(k,true); assert.ok(k.path.length && k.loop?.length && k.queue?.length);
  s.orderStop(k);
  assert.equal(k.held,false); assert.equal(k.loop,null);
  assert.deepEqual(k.path,[]); assert.deepEqual(k.wps,[]); assert.deepEqual(k.queue,[]);
  assert.equal(k.target,null); assert.equal(k.dest,null); assert.equal(k.order,'idle');
}
console.log('PASS  directional tutorial approach and Stop/Wait commands');
