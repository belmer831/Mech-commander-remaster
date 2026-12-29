// Deterministic regression: opposite approach lanes even when the Bastion
// occupies a position that previously forced the second tank south of the wall.
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const {Sim}= (await runnerImport('./src/sim.ts',{configFile:false})).module;
const {TUTS,tutSquad,setupTut}= (await runnerImport('./src/tutorials.ts',{configFile:false})).module;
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
