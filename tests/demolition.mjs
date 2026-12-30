import assert from 'node:assert/strict';
import {runnerImport} from 'vite';

const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {DemolitionRange,origin}=await load('demolition/range');
const {Structure}=await load('demolition/fracture');
const {toScreen}=await load('iso');
const {crossing}=await load('crossing');

function target(name,x=0,y=-200,width=174,height=300,props={}){
  x+=origin.x;y+=origin.y;
  return new Structure({
    name,x,y,width,height,foot:{x:x+width/2,y:y+height},kind:'tower',
    contains:(i,j)=>i>=0&&j>=0&&i<width&&j<height,
    ...props
  });
}
const tick=(sim,n)=>{for(let i=0;i<n;i++)sim.step();};
const until=(sim,predicate,n=400)=>{
  while(n-->0 && !predicate())sim.step();
  assert.ok(predicate(),'order stalled or exceeded the exercise time limit');
};

// Impact location is a real input to the damage model, including on one
// facade with two simultaneous locks. Old holes stay open after retarget.
{
  const s=target('High rise'),a={x:25,y:40},b={x:135,y:210};
  const first=s.hit(a,'ballistic');
  assert(first.removed.length && !first.collapsed);
  assert(first.removed.every(p=>Math.hypot(p.x-a.x,p.y-a.y)<24));
  const old=s.integrity,second=s.hit(b,'missile');
  assert(second.removed.length>first.removed.length);
  assert(first.removed.every(p=>p.detached));
  assert(s.integrity<old && s.integrity>0);
  const high=target('Roof'),low=target('Foundation');
  high.hit({x:85,y:80},'energy');low.hit({x:85,y:260},'energy');
  assert(low.integrity<high.integrity);
  const narrow=target('Needle',0,-200,75,290);
  narrow.hit({x:18,y:143},'missile');
  const split=narrow.hit({x:57,y:143},'missile');
  assert(split.unsupported>10,'unanchored storeys must come off');
  assert(narrow.panels.every(p=>p.y>117 || p.detached));
}

{
  const sim=new DemolitionRange(),[k,w,b]=sim.units;
  assert.deepEqual(sim.units.map(u=>u.name),['Kestrel','Warden','Bastion']);
  assert(!sim.shroud && !sim.enemies.length);
  const s=target('Tower 01'),far=target('West district',-1130,118);
  const a={x:37,y:80},c={x:118,y:231};
  const impacts=[],launches=[];
  sim.onLaunch=r=>launches.push(r);
  sim.onImpact=r=>impacts.push(r);
  sim.assign([k],s,a);sim.assign([w],s,c);sim.assign([b],far,a);
  until(sim,()=>sim.units.every(u=>impacts.some(r=>r.owner===u)));
  assert.deepEqual(launches.find(r=>r.owner===k).point,a);
  assert.deepEqual(launches.find(r=>r.owner===w).point,c);
  assert.deepEqual(launches.find(r=>r.owner===b).point,a);
  assert(new Set(launches.filter(r=>r.owner===b).map(r=>r.point.x)).size>=4);
  assert(launches.every(r=>r.target===(r.owner===b?far:s)));
  const kHits=impacts.filter(r=>r.owner===k).length;
  sim.orderStop(k);
  until(sim,()=>!s.standing&&!far.standing);
  assert.equal(impacts.filter(r=>r.owner===k).length,kHits);
  assert.equal(sim.locks.size,0);assert.equal(sim.cleared,2);
  tick(sim,60);assert(!sim.rounds.length && !sim.result);
  assert.deepEqual(sim.map.blocked,crossing.map().blocked,'outside destruction must never open the map edge');
}

// Reassign a firing rack. No port that hasn't actually launched can still
// hit the old tower, and no projectile can teleport onto the new one.
{
  const sim=new DemolitionRange(),b=sim.units[2];
  const left=target('Left',-350),right=target('Right',450);
  const p={x:50,y:109},hits=[];
  sim.onImpact=r=>hits.push(r.target);
  sim.assign([b],left,p);until(sim,()=>sim.rounds.some(r=>r.launched));
  assert.equal(sim.rounds.filter(r=>r.launched).length,1);
  sim.assign([b],right,p);
  until(sim,()=>!right.standing);
  assert.equal(hits.filter(t=>t===left).length,1);
  assert(left.standing && left.integrity<1);
}

// Reuse the real Warden street, including every blocking footprint. Only
// lethal damage releases pathfinding and cover. A reset is a fresh map.
{
  const sim=new DemolitionRange();
  for(const b of sim.map.buildings){
    const foot=toScreen(b.x+b.w,b.y+b.d);
    const block=target('Street',foot.x-origin.x-45,foot.y-origin.y-124,90,124,
      {kind:'block',building:b,foot});
    const cells=[];
    for(let y=b.y;y<b.y+b.d;y++)for(let x=b.x;x<b.x+b.w;x++)cells.push(y*sim.map.w+x);
    sim.assign(sim.units,block,{x:58,y:61});
    until(sim,()=>b.hp<b.maxHp);
    assert(b.alive && cells.every(i=>sim.map.blocked[i]===1));
    until(sim,()=>!b.alive);assert.equal(b.hp,0);
    assert(cells.every(i=>!sim.map.blocked[i]&&!sim.map.height[i]));
    assert(!sim.locks.size);
  }
  const w=sim.map.walls[0],foot=toScreen(w.x+1,w.y+1);
  const cover=target('Barrier',foot.x-origin.x-32,foot.y-origin.y-80,64,80,{kind:'cover',foot});
  sim.assign(sim.units,cover,{x:30,y:42});
  until(sim,()=>!cover.standing);
  assert.equal(sim.map.blocked[w.y*sim.map.w+w.x],0);
  assert.equal(sim.map.height[w.y*sim.map.w+w.x],0);
  const b=sim.map.buildings[0];
  sim.move([sim.units[0]],{x:b.x+.5,y:b.y+.5});
  until(sim,()=>!sim.units[0].path.length);
  assert(sim.dist(sim.units[0],{x:b.x+.5,y:b.y+.5})<.4);
  const reset=new DemolitionRange();
  assert.deepEqual(reset.map.blocked,crossing.map().blocked);
  assert(reset.map.buildings.every(b=>b.alive && b.hp===b.maxHp));
  assert.equal(reset.cleared,0);
}
console.log('Demolition: separate aim points, support loss, retargeting, collision, navigation and reset passed.');
