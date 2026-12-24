// Run with node tests/cover-guide.mjs
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const load = async name => (await runnerImport('./src/' + name + '.ts', { configFile: false })).module;
const { Sim } = await load('sim');
const { coverSectors, CoverGuide } = await load('coverGuide');
const { toWorld } = await load('iso');
const tau = 2*Math.PI;
const height = new Uint8Array(400);
const sim = Object.assign(Object.create(Sim.prototype), {
  map: { w:20, h:20, height }, time:1, smokes:[], units:[], vis:new Uint8Array(400), playerSees:new Set()
});
const u = { x:10.5,y:10.5,kind:'mech',cls:'Medium',team:'player' };
const wall = 211;
assert.deepEqual(coverSectors(sim,u,3),[]);
height[wall]=1;
assert.deepEqual(coverSectors(sim,u,3),[{start:0,end:tau,level:0}]);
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
          assert.equal(matches[0].level,actual?.lvl ?? 0);
        }
      }
    }
  }
}

height.fill(0);
height[wall]=2;
const guide=new CoverGuide();
const enemy=(id,x)=>({id,x,y:10.5,alive:true,team:'enemy',weapons:[{kind:'energy',range:7,min:0}]});
const right=enemy(1,16.5), left=enemy(2,4.5);
sim.units=[right,left];
function arrows(selected=true, occupied=true) {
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
  guide.draw(g,sim,u,u,1,occupied ? 37 : 0,selected);
  return result;
}
guide.fired(sim,left,u,false);
assert.deepEqual(arrows(),[]); // No fog leak
sim.playerSees=new Set(sim.enemies);
const guarded=[1,0x94e6bf], open=[-1,0xff886f];
assert.deepEqual(arrows(),[guarded,open]);
height[207]=3;
assert.deepEqual(arrows(),[guarded]); // unrelated building blocks the flanker
height[207]=0;
guide.fired(sim,right,u,false);
guide.fired(sim,left,u,false);
assert.deepEqual(arrows(false),[guarded,guarded,open,open]);
assert.deepEqual(arrows(true,false),[guarded,open]); // no incoming shots drawn at the future destination
sim.time+=1.2;
assert.deepEqual(arrows(false),[]);
guide.fired(sim,right,u,true);
assert.deepEqual(arrows(false),[[1,0xff9ebd],[1,0xff9ebd]]);
console.log('PASS  38,880 cover bearings, corners, low barriers, flanks, crossfire, missiles, visibility and expiry');
