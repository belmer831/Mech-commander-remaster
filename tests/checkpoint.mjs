import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const game = async name => (await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const { Sim, DT, BASE_SPEED } = await game('sim');
const { TUTS, TUT_LIST, tutSquad, setupTut } = await game('tutorials');
const { floorMask, floorAlpha, turnSeconds, warningSeconds } = await game('checkpoint/alarm');
const { toWorld } = await game('iso');
const { G } = await game('map');
const t = TUTS.checkpoint;
assert.ok(!TUT_LIST.includes(t));

function start() {
  const s = new Sim(t.map(),tutSquad(t)), st = {};
  setupTut(s,t,st);
  const c = st.checkpoint, [u] = s.player, pad = c.terminal.pad;
  const run = seconds => {
    for (let i=0;i<Math.round(seconds/DT);i++) {
      s.step(false);
      t.track(s,st);
      s.events.length = 0;
    }
  };
  assert.equal(c.wire.state,'armed');
  assert.equal(s.enemies.length,0);
  assert.ok(s.player.every(u=>!u.dest));
  return {s,c,u,pad,run};
}

{
  const {s,c,u,pad,run} = start(), m = s.map;
  const tiles = new Set();
  for (const [first,,last] of floorMask(m,c.gate.y)) {
    const a=toWorld(first.x,first.y), b=toWorld(last.x,last.y);
    assert.ok(a.y>c.gate.y && b.y===a.y+1);
    for (let x=a.x;x<b.x;x++) {
      const i=a.y*m.w+x;
      assert.ok(!tiles.has(i) && !m.blocked[i] && !m.height[i]);
      assert.ok(m.ground[i]!==G.Water && m.ground[i]!==G.Void);
      tiles.add(i);
    }
  }
  assert.ok(tiles.has(Math.floor(pad.y)*m.w+Math.floor(pad.x)));
  let pulses=0, lit=false;
  for(let i=0;i<500;i++) {
    const alpha=floorAlpha(i/100*BASE_SPEED);
    if (!lit && alpha>0) pulses++;
    lit=alpha>0;
  }
  assert.equal(pulses,6);
  assert.equal(floorAlpha(1.9*BASE_SPEED),0);
  assert.equal(floorAlpha(1,true),floorAlpha(2,true));
  assert.equal(floorAlpha(warningSeconds,true),0);
  s.orderMove(u,pad.x,pad.y);
  run(2);
  assert.equal(c.wire.state,'spent');
  assert.equal(c.alarm.unitId,u.id);
  assert.ok(c.terminal.active);
  const trigger=c.alarm.time;
  run(warningSeconds+trigger-s.time-DT);
  assert.ok(c.open && c.hatches.every(h=>h.turningAt===undefined));
  run(DT);
  assert.ok(c.hatches.every(h=>Math.abs(h.turningAt-trigger-warningSeconds)<1e-6));
  run((Math.ceil(turnSeconds/DT)-1)*DT);
  assert.equal(s.enemies.length,0);
  run(DT);
  assert.ok(c.hatches.every(h=>s.enemies.some(e=>e.id===h.deployed && e.active)));
  assert.equal(c.gate.progress,1);
  run(2);
  assert.equal(s.enemies.filter(u=>u.kind==='turret').length,2);
  assert.equal(c.alarm.time,trigger);
}
{
  const {s,c,u,pad,run} = start();
  assert.ok(s.useAbility(u,pad.x,pad.y));
  run(7);
  assert.equal(c.wire.state,'armed');
  assert.equal(c.gate.progress,1);
  s.orderMove(u,pad.x,pad.y+5);
  run(7);
  assert.ok(c.terminal.complete && c.alarm);
  assert.equal(c.wire.state,'spent');
}
{
  const {s,c,u,pad,run} = start();
  s.orderMove(u,pad.x,pad.y);
  run(2);
  const [h,other]=c.hatches;
  s.orderMove(u,h.x,h.y);
  run(6);
  assert.ok(!c.open && h.turningAt===undefined && other.deployed);
  s.orderMove(u,pad.x,pad.y);
  run(4);
  assert.ok(h.deployed && s.enemies.filter(e=>e.kind==='turret').length===2);
}
console.log('Checkpoint floor, six pulses, alarm, gate, jump bypass and occupied hatches passed');
