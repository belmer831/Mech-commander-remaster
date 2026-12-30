// Run with node tests/cover-guide.mjs
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const load = async name => (await runnerImport('./src/' + name + '.ts', { configFile: false })).module;
const { Sim } = await load('sim');
const { coverSectors, CoverGuide } = await load('coverGuide');
const { ringWidth, rimRadius, rimLayout, sky } = await load('commandRing');
const { toWorld } = await load('iso');
const tau = 2*Math.PI;
const height = new Uint8Array(400);
const sim = Object.assign(Object.create(Sim.prototype), {
  map: { w:20, h:20, height }, time:1, explored:new Uint8Array(400), smokes:[], units:[], vis:new Uint8Array(400), playerSees:new Set()
});
const u = { x:10.5,y:10.5,kind:'mech',cls:'Medium',team:'player' };
const wall = 211;
assert.deepEqual(coverSectors(sim,u,3),[]);
height[wall]=1;
assert.deepEqual(coverSectors(sim,u,3),[{start:0,end:tau,level:0}]);
// Only shared edges count, even a hair away from the corner. A diagonal
// building can still physically block a shot via the independent LOS test.
height.fill(0);
height[231]=3;
assert.deepEqual(sim.sides(10,10,1),[0,0,0,0]);
assert.equal(sim.hasCover(u,1),false);
assert.equal(sim.coverInfo({...u,x:10.99,y:10.99},15,15),null);
assert.equal(sim.los(15,15,u.x,u.y,2,2,2),false);
assert.deepEqual(coverSectors(sim,u,2),[]);
height.fill(0);
assert.deepEqual(coverSectors(sim,{x:.5,y:.5},2),[]);
height[wall]=2;
assert.equal(sim.coverInfo(u,15,15).lvl,2);
assert.equal(sim.coverInfo(u,15,15.001),null);
assert.equal(sim.coverInfo(u,15,14.999).lvl,2);
height[230]=3;
assert.equal(sim.coverInfo(u,15,15).lvl,3);
assert.equal(sim.coverInfo(u,u.x,u.y),null);
height[230]=0;
for (const x of [9.99999,10,10.0001,10.5,10.9999]) {
  for (const y of [10,10.5,10.99999]) {
    const pos={...u,x,y};
    assert.equal(sim.coverInfo(pos,16,y)?.lvl ?? 0,x<10 ? 0 : 2);
    assert.equal(sim.hasCover(pos,2),x>=10);
  }
}
// Stopping tolerance previously ended this walk just outside the promised tile.
const {makeSandbox}=await load('map');
for (const [cls,grade] of [['Medium',2],['Light',3],['Heavy',1]]) {
  for (const y of [23.996,23.5,24.001]) {
    const arena=new Sim(makeSandbox()), mech=arena.player.find(m=>m.cls===cls);
    mech.x=mech.px=28.5; mech.y=mech.py=26.5; mech.face=-Math.PI/2;
    arena.orderMove(mech,28.5,y);
    const expected=y<24 ? grade : 0; // Sandbox wall occupies row 22
    assert.equal(arena.coverInfo(mech.dest,28.5,18.5,arena.size(mech))?.lvl ?? 0,expected);
    for (let n=0;n<350 && mech.path.length;n++) arena.step();
    assert.equal(mech.path.length,0);
    assert.equal(Math.floor(mech.y),Math.floor(y));
    assert.equal(arena.coverInfo(mech,28.5,18.5)?.lvl ?? 0,expected);
  }
}
for (const h of [1,2,3]) {
  for (const corner of [true,false]) {
    height.fill(0);
    height[wall]=h;
    if (corner) { height[191]=2; height[190]=1; height[229]=3; }
    for (const pos of [u,{x:10.96,y:10.31},{x:10.23,y:10.84}]) {
      for (const size of [1,2,3]) {
        const sectors=coverSectors(sim,pos,size);
        for (let i=0;i<720;i++) {
          const a=(i+.27)*tau/720;
          const matches=sectors.filter(s=>[a,a-tau].some(b=>b>=s.start && b<s.end));
          assert.equal(matches.length,1);
          const actual=sim.coverInfo(pos,pos.x+6*Math.cos(a),pos.y+6*Math.sin(a),size);
          const edge=Math.floor((a+Math.PI/4)/(Math.PI/2))%4;
          const expected=[h===3 ? 3 : Math.max(0,h+2-size),0,0,corner ? Math.max(0,3-size) : 0];
          const level=Math.min(3,expected[edge]);
          assert.equal(matches[0].level,level);
          assert.equal(actual?.lvl ?? 0,level);
        }
      }
    }
  }
}

height.fill(0);
height[wall]=2;
const guide=new CoverGuide();
// One footprint in both states. Heavy cover and full blocks have two green lines, never three.
function strokes(cls,px,preview) {
  let color,path,alpha,width;
  const result=[];
  const g={
    lineStyle(w,c,a) { color=c; alpha=a; width=w; }, beginPath() { path=[]; },
    moveTo(x,y) { path.push([x,y]); }, lineTo(x,y) { path.push([x,y]); },
    lineBetween() {assert.fail('no dashed edges on integrated rings')}, strokePath() {
      if (color!==0x142126) result.push({path,color,alpha,width});
    }
  };
  const mech={...u,cls},r=rimRadius(mech,px);
  const ring=rimLayout(r,px,[],undefined,sim.sides(10,10,sim.size(mech)));
  guide.draw(g,sim,mech,u,px,r,true,preview,undefined,u,undefined,preview?undefined:ring);
  return result;
}
assert.deepEqual(strokes("Light",1,true),[],"a preview on black ground must not disclose cover");
sim.explored.fill(1);
for (const px of [.5,1,1.8]) for (const cls of ['Light','Medium','Heavy']) {
  const live=strokes(cls,px,false), stop=strokes(cls,px,true);
  const future=stop.filter(s=>s.color===0x90ff79);
  assert.equal(stop.filter(s=>s.color===sky && s.width===ringWidth*px).length,1);
  assert.equal(live.length,cls==='Heavy' ? 1 : 2);
  assert.deepEqual(live.map(s=>s.path),future.map(s=>s.path));
  assert.ok(live.every((s,i)=>s.color===0x90ff79 && s.width===ringWidth*px && future[i].width===s.width && s.alpha>future[i].alpha));
}
const enemy=(id,x)=>({id,x,y:10.5,alive:true,team:'enemy',weapons:[{kind:'energy',range:7,min:0}]});
const right=enemy(1,16.5), left=enemy(2,4.5);
sim.units=[right,left];
function arrows(selected=true, occupied=true, cue) {
  let color,path;
  const result=[];
  const g={
    lineStyle(w,c) { color=c; }, beginPath() { path=[]; },
    moveTo(x,y) { path.push(toWorld(x,y)); }, lineTo(x,y) { path.push(toWorld(x,y)); },
    lineBetween() {}, strokePath() {
      if (path.length===3 && color!==0x142126) {
        const [a,tip,b]=path;
        assert.ok(sim.dist(tip,u)<sim.dist(a,u) && sim.dist(tip,u)<sim.dist(b,u));
        assert.ok(Math.abs(tip.y-u.y)<1e-6);
        result.push([Math.sign(tip.x-u.x),color]);
      }
    }
  };
  guide.draw(g,sim,u,u,1,37,selected,!occupied,undefined,u,cue);
  return result;
}
guide.fired(sim,left,u);
assert.deepEqual(arrows(),[]); // No fog leak
sim.playerSees=new Set(sim.enemies);
const guarded=[1,0x94e6bf], open=[-1,0xff886f];
assert.deepEqual(arrows(),[guarded,open]);
height[207]=3;
assert.deepEqual(arrows(),[guarded]); // unrelated building blocks the flanker
height[207]=0;
right.target=u;
assert.deepEqual(arrows(),[open], 'a lock is already marked by the red line and arc');
assert.deepEqual(arrows(true,false),[], 'no directional arrows on prospective stops');
delete right.target;
assert.deepEqual(arrows(true,true,{id:right.id,time:sim.time}),[open], 'review does not recreate a shot marker');
guide.fired(sim,right,u);
guide.fired(sim,left,u);
assert.deepEqual(arrows(false),[], 'no shot chevrons on unselected units');
assert.deepEqual(arrows(),[], 'no shot chevrons during crossfire');
assert.deepEqual(arrows(true,false),[]);
sim.time+=1.2;
assert.deepEqual(arrows(false),[]);
assert.deepEqual(arrows(),[guarded,open]);
right.weapons[0].kind='missile';
guide.fired(sim,right,u);
assert.deepEqual(arrows(false),[], 'no missile chevrons');
assert.deepEqual(arrows(),[open]);
// Production renderer routes strokes to their actual projected ground depth.
height.fill(0); height[wall]=2;
const depths=[];
const dummy={lineStyle(){},beginPath(){},moveTo(){},lineTo(){},strokePath(){},lineBetween(){}};
const centre= (await load('iso')).toScreen(u.x,u.y);
guide.draw(dummy,sim,u,u,1,37,true,false,y=>{depths.push(y);return dummy;});
assert.ok(depths.some(y=>y<centre.y-5) && depths.some(y=>y>centre.y+5));
console.log('PASS  38,880 cover bearings, edge crossings, no diagonal bonus, matching previews, flanks, crossfire, missiles, visibility and expiry');
