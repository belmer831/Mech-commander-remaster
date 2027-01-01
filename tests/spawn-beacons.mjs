// node tests/spawn-beacons.mjs
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const load = async name => (await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const { BeaconLayout, countdown, edgeHit } = await load('spawnBeacons');
const { toScreen } = await load('iso');
const { Sim } = await load('sim');
const { TUTS, tutSquad, setupTut } = await load('tutorials');

function drill(id) {
  const t=TUTS[id], s=new Sim(t.map(),tutSquad(t)), st={};
  setupTut(s,t,st);
  const tick=()=>{ s.events.length=0; s.step(false); t.track(s,st); };
  return {s,st,tick,read:()=>t.beacons(s,st)};
}

assert.deepEqual([45,10.01,9.999,9.9,1.01,.01,0,-2].map(countdown),
  ['45','11','10','9.9','1.1','0.1','HOLD','HOLD']);

const {s,st,tick,read}=drill('checkpoint'), c=st.checkpoint;
assert.deepEqual(read(),[]);
s.orderMove(s.player[0],c.terminal.pad.x,c.terminal.pad.y);
for(let i=0;i<200 && !c.alarm;i++)tick();
const events=read();
assert.deepEqual(events.map(p=>[p.kind,Math.round(p.due-s.time)]),
  [['turret',5],['turret',5],['tank',8],['tank',8]]);
assert.deepEqual(read(),events,'reading a paused clock must not consume events');

// Exercise the actual two hatches and both flanks. Each edge pin stays inside
// the unobstructed rectangle and is individually tappable, including at corners.
for(const [width,height,z] of [[320,158,.55],[390,450,.74],[740,38,.33],[844,139,.65],[1024,550,1.1]]) {
  const area={left:7,top:110,width,height}, layout=new BeaconLayout();
  const center=toScreen(events[0].x,events[0].y);
  const origin={x:center.x-(area.left+width/2)/z,y:center.y-(area.top+height/2)/z};
  const [first]=layout.place(events,area,origin,z,s.time);
  assert(first.floor && first.label==='5.0' && first.event.kind==='turret');
  assert.equal(edgeHit([first],first.x,first.y),undefined,'ground tiles accept map commands');
  for(let i=0;i<360;i++){
    const angle=i*Math.PI/180;
    const o={x:origin.x+width*Math.cos(angle)/z,y:origin.y+height*Math.sin(angle)/z};
    const pins=layout.place(events,area,o,z,s.time+1.65);
    assert.equal(pins.length,4);
    for(const p of pins){
      const r=p.floor?32*z:p.r,h=p.floor?Math.max(10,16*z):p.h;
      assert(p.x-r>=area.left-.001 && p.x+r<=area.left+width+.001);
      assert(p.y-h>=area.top-.001 && p.y+h<=area.top+height+.001);
      if(p.floor)continue;
      assert.equal(edgeHit(pins,p.x,p.y),p.event.id);
      for(const q of pins)if(q!==p){
        const dx=Math.abs(p.x-q.x),dy=Math.abs(p.y-q.y);
        assert(q.floor ? Math.max(0,dx-r)/(32*z)+Math.max(0,dy-h)/(16*z)>=1 : dx>=2*r || dy>=2*h);
      }
    }
  }
  assert.deepEqual(layout.place([],area,origin,z,s.time),[]);
}

// The first hatch and the west street are blocked. The other two alerts
// end independently at lift start and dispatch, even after the alarm expires.
const [a,b]=s.player;
for(const [u,point] of [[a,c.hatches[0]],[b,c.entries[0].point]]) {
  u.path=[]; u.dest=null; u.x=u.px=point.x; u.y=u.py=point.y;
}
for(let i=0;i<200 && s.time-c.alarm.time<8.1;i++)tick();
assert.deepEqual(read().map(q=>[q.id,countdown(q.due-s.time)]),[['hatch0','HOLD'],['west','HOLD']]);
for(const u of [a,b]){u.x=u.px=u.x+2; u.y=u.py=u.y+1;}
tick();
assert.deepEqual(read(),[]);
assert.equal(c.hatches[0].turningAt,s.time);
assert.ok(c.entries.every(e=>e.tank));

// The optional gate exercise uses the same approach cells for its two waves.
const gate=drill('gateDrill');
const armor=gate.read();
assert.deepEqual(armor.map(p=>[p.kind,p.due]),[['tank',45],['tank',45]]);
gate.st.eta=0;
assert.deepEqual(gate.read(),[]);
gate.tick();
assert.deepEqual(gate.read(),[]);
for(const u of gate.s.enemies)u.alive=false;
gate.tick();
const mechs=gate.read();
assert.deepEqual(mechs.map(p=>[p.kind,countdown(p.due-gate.s.time)]),[['mech','6.0'],['mech','6.0']]);
const cells=wave=>wave.map(p=>[p.x,p.y]);
assert.deepEqual(cells(mechs),cells(armor));
for(let i=0;i<140 && !gate.st.second;i++)gate.tick();
assert.deepEqual(gate.read(),[]);
assert.deepEqual(cells(gate.s.enemies.slice(-2)),cells(mechs));
console.log('Spawn beacons passed for both drills, occupied tiles, class, timing, pan and edge taps.');
