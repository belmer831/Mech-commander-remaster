// node tests/checkpoint-response.mjs
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const load = async path => (await runnerImport('./src/'+path+'.ts',{configFile:false})).module;
const { Sim, DT, H1E } = await load('sim');
const { TUTS, tutSquad, setupTut, TUT_LIST } = await load('tutorials');
const { findPath } = await load('path');
const { warningSeconds, turnSeconds } = await load('checkpoint/alarm');
const { tankDelay } = await load('checkpoint/reinforcements');
const { advanceGate } = await load('fortress/gate');
const { observeContacts } = await load('tacticalPause');

const t = TUTS.checkpoint;
assert(!TUT_LIST.includes(t));
function deploy() {
  const s = new Sim(t.map(),tutSquad(t)), st = {};
  setupTut(s,t,st);
  const c = st.checkpoint, u = s.player[0];
  assert.equal(c.wire.state,'armed');
  assert.equal(c.lift,0);
  assert.equal(s.enemies.length,0);
  assert.ok(s.player.every(p=>!p.dest));
  assert.equal(c.padAt(c.bypass.pad),c.bypass);
  assert.equal(c.padAt(c.terminal.pad),c.terminal);
  const tick = () => {
    s.events.length = 0;
    s.step(false);
    t.track(s,st);
  };
  function until(condition,limit=25) {
    for (let n=0; n<limit/DT && !condition(); n++) tick();
    assert.ok(condition(),'Condition timed out at '+s.time);
  }
  const move = p => s.orderMove(u,p.x,p.y);
  return { s,c,u,tick,until,move };
}

// The sandbox uses squad vision while the separate wall viewer stays lit.
{
  const {s,c,u} = deploy(), g=c.gate;
  const tile = p => Math.floor(p.y)*s.map.w + Math.floor(p.x);
  assert(s.shroud && s.canPing());
  assert(TUTS.fortress.map().reveal);
  assert(s.vis[tile(c.bypass.pad)] && s.vis[tile(c.terminal.pad)]);
  assert(!s.explored[g.y*s.map.w+g.x]);

  // A contact straight across the bridge is in range, but behind the doors.
  const x=g.x+2.5;
  Object.assign(u,{x,px:x,y:g.y+2.5,py:g.y+2.5,torso:-Math.PI/2});
  const foe=s.spawn({type:'turret',group:'probe',x,y:g.y-1.5});
  s.updateVision();
  assert(s.usePing(foe.x,foe.y) && s.pips.has(foe.id));
  assert(!s.vis[tile(foe)] && !s.explored[tile(foe)]);
  assert(!s.canTarget(u,foe) && !s.lastSeen.has(foe.id));
  assert.equal(observeContacts(s),null);

  g.opening=true;
  advanceGate(s.map,g.travel);
  s.updateVision();
  assert(s.vis[tile(foe)] && s.teamSees('player',foe));
  assert.equal(observeContacts(s),foe);
  u.torso=Math.PI/2;
  s.updateVision();
  assert(!s.vis[tile(foe)] && s.explored[tile(foe)]);
  assert(!s.teamSees('player',foe) && s.lastSeen.get(foe.id)?.lostAt!==undefined);
  u.torso=-Math.PI/2;
  s.updateVision();
  assert.equal(observeContacts(s),null,'reacquisition is not a new discovery');
}

// Use normal movement orders, including interruption, completion and travel
// through the actual four-tile aperture. Neither pad requires a scripted order.
{
  const {s,c,u,move,until} = deploy();
  const g = c.gate, exit = {x:g.x+2,y:g.y-1.25};
  const route = () => findPath(s.map,u.x,u.y,exit.x,exit.y);
  assert.equal(route().length,0);
  move(c.bypass.pad);
  until(()=>c.bypass.fraction>.4);
  move({x:u.x+2,y:u.y});
  until(()=>!u.dest);
  assert.equal(c.bypass.fraction,0);
  assert.equal(c.wire.state,'armed');
  move(c.bypass.pad);
  until(()=>c.bypass.complete);
  assert.equal(c.wire.state,'disarmed');
  assert(!c.open);
  move(c.terminal.pad);
  until(()=>c.terminal.active);
  assert(!c.open);
  until(()=>g.opening);
  assert.equal(route().length,0);
  until(()=>g.progress===1);
  assert(route().length);
  move(exit);
  until(()=>u.y<g.y && !u.dest);
  until(()=>s.time>30);
  assert(!c.alarm);
  assert.equal(s.enemies.length,0);
  assert(c.bypass.complete && c.terminal.complete);
}

// Bypassing the wire and using the gate console must never cut laser power.
{
  const {c,u,until} = deploy();
  u.x=u.px=c.terminal.pad.x;
  u.y=u.py=c.terminal.pad.y;
  until(()=>c.lift===1);
  assert.equal(c.wire.state,'armed');
  assert(!c.alarm);
}

// Trigger the alarm using the direct route. The gate can still be opened
// during the response, without suppressing or duplicating the wave.
{
  const {s,c,tick,move,until} = deploy();
  move(c.terminal.pad);
  until(()=>!!c.alarm);
  const alarm=c.alarm, elapsed=()=>s.time-alarm.time;
  assert.equal(c.wire.state,'spent');
  assert.equal(c.padAt(c.bypass.pad),undefined);
  until(()=>elapsed()+1e-7>=warningSeconds-DT);
  assert(!c.hatches.some(h=>h.turningAt!==undefined));
  tick();
  assert(c.hatches.every(h=>h.turningAt!==undefined));
  assert.equal(s.enemies.length,0);
  until(()=>elapsed()+1e-7>=warningSeconds+turnSeconds);
  assert.equal(s.enemies.filter(e=>e.kind==='turret').length,2);
  assert.equal(c.lift,1);
  until(()=>elapsed()+1e-7>=tankDelay-DT);
  assert.equal(s.enemies.length,2);
  tick();
  const tanks=s.enemies.filter(e=>e.kind==='tank');
  assert.equal(tanks.length,2);
  assert(tanks[0].x<c.wire.source.x && tanks[1].x>c.wire.ray.x+c.wire.ray.length);
  assert(tanks.every(u=>u.cls==='Heavy' && u.weapons[0].painter && u.weapons[0].dmg===H1E.damage));
  const scans=new Set(), shots=new Set();
  for(let i=0;i<14/DT;i++) {
    tick();
    for(const u of tanks) if(u.weapons[0].painting) scans.add(u.id);
    for(const e of s.events) if(e.e==='fire' && tanks.includes(e.u)) shots.add(e.u.id);
  }
  assert.equal(scans.size,2);
  assert.equal(shots.size,2);
  assert.equal(c.alarm,alarm);
  assert.equal(s.enemies.length,4);
}

// A blocked street is independent. Keep the spawn pending while a mech
// occupies its cell and retry once the cell becomes free.
{
  const {s,c,u} = deploy();
  const [west,east]=c.entries;
  const old={x:u.x,y:u.y};
  Object.assign(u,west.point);
  for (const entry of c.entries) entry.step(s,tankDelay);
  assert(!west.tank && east.tank);
  Object.assign(u,old);
  for (const entry of c.entries) entry.step(s,tankDelay+DT);
  assert(west.tank);
  assert.equal(s.enemies.length,2);
}
console.log('Checkpoint routes, pad cancellation, gate collision, S3 timing and two H1E attacks passed.');
