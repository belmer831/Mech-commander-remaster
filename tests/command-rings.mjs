import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const load = async name => (await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {bearing,drawSelection,legHeading,rimLayout,threats,threatRed}=await load('commandRing');
const {drawIntent}=await load('intentOverlay');
const {commandStatus}=await load('commandStatus');
const {toScreen}=await load('iso');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const tau=2*Math.PI;

// Sweep the enemy's live arc across all four seams, including zero. No
// selected color may remain inside a threat or touch its cut edges.
for(const px of [.5,1,1.8]) for(let deg=0;deg<360;deg++) {
  const a=deg*tau/360, r=Math.max(43,26*px);
  const layout=rimLayout(r,px,[a]);
  assert(!layout.pointer);
  assert(layout.segments.length>=3);
  for(const seg of layout.segments) {
    assert(seg.start<seg.end);
    for(const b of [a-tau,a,a+tau]) assert(seg.end<b-.36 || seg.start>b+.36);
  }
  const angle=bearing({x:0,y:0},{x:r*Math.cos(a),y:r*.5*Math.sin(a)});
  close(Math.cos(angle-a),1);
}
assert.equal(threats([-.01,.02,.17]).length,1);
assert.equal(threats([0,Math.PI]).length,2);
assert.equal(rimLayout(43,1,[]).segments.length,4);
const mixed=rimLayout(43,1,[Math.PI],Math.PI,[1,0,2,3]);
assert(mixed.pointer.radius<43);
assert.deepEqual(mixed.segments.map(s=>s.level),[1,0,2,3]);
const heading=legHeading({pface:3,face:-3,torso:0},.5);
close(heading,Math.PI+Math.PI/4);
const fills=[];
const pen={
  fillStyle(tint){this.tint=tint;return this},
  fillPoints(points){fills.push({tint:this.tint,points})},
  lineStyle(){return this},lineBetween(){},fillTriangle(){}
};
drawSelection(pen,{x:0,y:0},rimLayout(43,1,[],heading),1);
const [tip,...base]=fills.at(-1).points;
close(Math.cos(Math.atan2(2*tip.y,tip.x)-heading),1);
assert(base.length>3);
for(const point of base) close(Math.hypot(point.x,2*point.y),39);

// A selected target can simultaneously attack, retarget, or lose contact.
// The forecast endpoint moves to the ghost without moving the live selection.
const unit=(x,y,id)=>({id,x,y,px:x,py:y,alive:true,cls:'Medium'});
const e=unit(4,5,1),u=unit(7,7,2),v=unit(2,6,3);
e.target=u;
const sim={enemies:[e],units:[e,u,v],playerSees:new Set([e]),hasContact:()=>true};
const view={sim,ground:pen,paused:false,alpha:1,fcClock:0,fcSpan:1,fcHold:true};
fills.length=0;
const live=drawIntent(view,1);
assert.equal(fills.filter(f=>f.tint===threatRed).length,2);
close(live.get(e).angles[0],bearing(toScreen(4,5),toScreen(7,7)));
e.target=v;
const swap=drawIntent(view,1);
assert(!swap.has(u) && swap.has(v));
close(swap.get(e).angles[0],bearing(toScreen(4,5),toScreen(2,6)));
view.paused=true;
view.outlook={shifts:[{t:0,enemy:e.id,target:u.id}],end:1};
view.fc=[{u,end:1,segs:[{ax:12,ay:6,bx:13,by:7,t0:0,t1:1}]}];
const projected=drawIntent(view,1);
assert(!projected.has(u));
close(projected.get(e).angles[0],bearing(toScreen(4,5),toScreen(12,6)));
sim.playerSees.clear();
assert.equal(drawIntent(view,1).size,0);
const held={holdFire:true,shutdown:1.2,ventFrom:80};
assert.equal(commandStatus(held).text,'VENT 2s');
held.shutdown=0;
assert.equal(commandStatus(held).text,'HOLD FIRE');
held.holdFire=false;
assert.equal(commandStatus(held),undefined);
console.log('PASS  1,080 rim cuts, overlapping threats, curved heading, handoff, ghost, fog and cooling');
