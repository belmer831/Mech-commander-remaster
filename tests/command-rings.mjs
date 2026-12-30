import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
const load = async name => (await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {bearing,drawSelection,drawThreat,legHeading,rimLayout,threats,threatRed,guideWidth,ringWidth,sky,railStep}=await load('commandRing');
const {drawIntent}=await load('intentOverlay');
const {fireLane,stopAtCover,drawCoverStop}=await load('fireLane');
const {splitSector,coverAt,exposedThreats,ink}=await load('commandRing');
const {drawForecastFire}=await load('forecastFire');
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
  assert.equal(layout.segments.length,1);
  for(const seg of layout.segments) {
    assert(seg.start<seg.end);
    for(const b of [a-tau,a,a+tau,a+2*tau]) assert(seg.end<b-.36 || seg.start>b+.36);
  }
  const angle=bearing({x:0,y:0},{x:r*Math.cos(a),y:r*.5*Math.sin(a)});
  close(Math.cos(angle-a),1);
}
assert.equal(threats([-.01,.02,.17]).length,1);
assert.equal(threats([0,Math.PI]).length,2);
assert.equal(rimLayout(43,1,[]).segments.length,1);
const mixed=rimLayout(43,1,[Math.PI],Math.PI,[1,0,2,3]);
assert.equal(mixed.pointer.radius,43+railStep);
assert.equal(coverAt(0,[1,0,0,2]),2);
assert.equal(coverAt(Math.PI,[0,1,2,0]),2);
// Crossfire never shortens green, even if an exposed red span straddles
// a seam or merges with another lock around the 0/360 boundary.
for(const px of [.5,1,1.8]) for(let deg=0;deg<360;deg++) {
  const a=deg*tau/360,r=Math.max(43,26*px),incoming=[a,a+.46,a+1.8];
  for (const sides of [[2,0,1,0],[0,1,0,0],[1,1,2,2]]) {
    const green=shots=>rimLayout(r,px,shots,undefined,sides).segments.filter(s=>s.level);
    assert.deepEqual(green(incoming),green([]));
    if(coverAt(a,sides))assert.deepEqual(exposedThreats(r,px,[a],sides),[]);
    for(const arc of exposedThreats(r,px,incoming,sides)) {
      for(const t of [0,.25,.5,.75,1])assert.equal(coverAt(arc.start+t*(arc.end-arc.start),sides),0);
    }
  }
}
assert.equal(rimLayout(43,1,[],.3,[2]).pointer.radius,43+railStep);
assert.equal(rimLayout(43,1,[],.3,[1]).pointer.radius,43);
assert.equal(rimLayout(43,1,[],.3,[1,0,0,1]).segments.length,2);
assert.deepEqual(mixed.segments.map(s=>s.level),[1,0,2,3]);
const heading=legHeading({pface:3,face:-3,torso:0},.5);
close(heading,Math.PI+Math.PI/4);
const fills=[],lines=[];
const pen={
  fillStyle(tint){this.tint=tint;return this},
  fillPoints(points){fills.push({tint:this.tint,points})},
  lineStyle(width,tint,alpha){this.line={width,tint,alpha};return this},
  lineBetween(x,y,ex,ey){lines.push({...this.line,x,y,ex,ey})}
};
// At the rightmost point the projected radial width equals the screen width.
close(guideWidth,1.42);
close(ringWidth,2);
for (const px of [.5,1,1.8]) {
  fills.length=0;
  drawSelection(pen,{x:0,y:0},rimLayout(43,px,[]),px);
  drawThreat(pen,{x:0,y:0},43,px,{angles:[.36],alpha:1,flare:1});
  for (const tint of [sky,threatRed,0xffdfcb]) {
    const {points}=fills.find(f=>f.tint===tint);
    close(points[0].x-points.at(-1).x,ringWidth*px);
  }
}
fills.length=0;
drawSelection(pen,{x:0,y:0},rimLayout(43,1,[],heading),1);
const [l,a,b,r]=fills.at(-1).points;
const tip={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
close(Math.cos(Math.atan2(2*tip.y,tip.x)-heading),1);
close(Math.hypot((l.x+r.x)/2,l.y+r.y),43);
close(Math.hypot(a.x-b.x,a.y-b.y),guideWidth);

// Unequal radii and oblique shots exercise both quadratic intersections.
for (const px of [.5,1,1.8]) for (let deg=0;deg<360;deg++) {
  const angle=deg*tau/360, x=Math.cos(angle), y=Math.sin(angle);
  const from={x:3,y:-7,radius:40}, to={x:3+200*x,y:-7+200*y,radius:51};
  const offset=p=>(p.y-from.y)*x-(p.x-from.x)*y;
  const red=fireLane(from,to,px,true).start,blue=fireLane(to,from,px,true).end;
  const [arc]=threats([bearing(from,to)]);
  const split=splitSector(from,from.radius,px,arc,{red,blue});
  const relative=p=>arc.start+(bearing(from,p)-arc.start+2*tau)%tau;
  assert(split.blue.start===arc.start && split.red.end===arc.end);
  assert(split.blue.start<relative(blue) && relative(blue)<=split.blue.end+1e-6);
  assert(split.red.end>relative(red) && relative(red)>=split.red.start-1e-6);
  const {end:a}=split.blue, {start:b}=split.red;
  assert(b>a);
  const seam=from.radius*Math.hypot(Math.cos(b)-Math.cos(a),.5*(Math.sin(b)-Math.sin(a)))/px;
  assert(seam>2.4 && seam<2.6);
  for (const paired of [true,false]) for (const [p,q,sign] of [[from,to,1],[to,from,-1]]) {
    const {start,end}=fireLane(p,q,px,paired);
    close(offset(start),paired?sign*2.7*px:0);
    close(offset(end),offset(start));
    close(Math.hypot(start.x-p.x,2*(start.y-p.y)),p.radius);
    close(Math.hypot(end.x-q.x,2*(end.y-q.y)),q.radius);
    for(const level of [1,2]) {
      const stop=stopAtCover(fireLane(p,q,px,paired),q,px,level);
      close(offset(stop.end),offset(start));
      close(Math.hypot(start.x-stop.end.x,start.y-stop.end.y),stop.length);
      lines.length=0;
      drawCoverStop(pen,stop,px,1);
      const cap=lines.at(-1);
      assert.equal(cap.tint,threatRed);
      close(cap.width,guideWidth*px);
      close((cap.ex-cap.x)*stop.x+(cap.ey-cap.y)*stop.y,0);
      close(Math.hypot(cap.ex-cap.x,cap.ey-cap.y),6.4*px);
      for(const [cx,cy] of [[cap.x,cap.y],[cap.ex,cap.ey]]) {
        const clearance=Math.hypot(cx-q.x,2*(cy-q.y))-q.radius-(level===2?railStep*px:0);
        assert(clearance>2.6*px && clearance<24*px);
      }
    }
  }
}
const origin={x:0,y:0,radius:44};
assert.equal(fireLane(origin,origin,1,true),undefined);
assert(fireLane(origin,{...origin,x:45},1,true).length>0);

// A selected target can simultaneously attack, retarget, or lose contact.
// The forecast endpoint moves to the ghost without moving the live selection.
const unit=(x,y,id)=>({id,x,y,px:x,py:y,alive:true,cls:'Medium'});
const e=unit(4,5,1),u=unit(7,7,2),v=unit(2,6,3);
e.target=u;
u.order='attack';u.target=e;
u.weapons=[{}];
const sim={player:[u,v],weaponStatus:()=>'ok',enemies:[e],units:[e,u,v],playerSees:new Set([e]),hasContact:()=>true};
const view={sim,ground:pen,paused:false,alpha:1,fcClock:0,fcSpan:1,fcHold:true};
fills.length=0;
const lanes=new Map();
const coveredView={...view,sim:{...sim,solid:()=>false,size:()=>2,sides:()=>[0,0,2,0]}};
const covered=drawIntent(coveredView,1,undefined,0,[u],lanes);
assert.equal(covered.get(u).stops.length,1);
assert(covered.get(e).split);
fills.length=0;
drawThreat(pen,toScreen(7,7),43,1,covered.get(u));
assert.equal(fills.length,0);
const sample=()=>{lines.length=0;return drawIntent(view,1,undefined,0,[],lanes)};
const live=sample();
assert(live.get(e).split && !live.get(u).split);
assert.equal(fills.filter(f=>f.tint===sky).length,1);
assert.equal(fills.filter(f=>f.tint===threatRed).length,2);
const shafts=()=>lines.filter(l=>[sky,threatRed].includes(l.tint) && Math.hypot(l.x-l.ex,l.y-l.ey)>10);
const gap=(l,p,q)=>((l.x-p.x)*(q.y-p.y)-(l.y-p.y)*(q.x-p.x))/Math.hypot(q.x-p.x,q.y-p.y);
const src=toScreen(4,5), dst=toScreen(7,7);
assert.deepEqual(shafts().map(l=>l.tint),[threatRed,sky]);
assert(shafts().every(l=>l.width===guideWidth));
close(gap(shafts()[0],src,dst),-2.7);
close(gap(shafts()[1],src,dst),2.7);
for (const flag of ['holdFire','held','shutdown','overloadUntil','rise','jump']) {
  u[flag]=1; assert(!sample().get(e).split);
  assert.equal(lanes.size,0);
  assert.deepEqual(shafts().map(l=>l.tint),[threatRed]);
  close(gap(shafts()[0],src,dst),0);
  delete u[flag];
}
close(live.get(e).angles[0],bearing(toScreen(4,5),toScreen(7,7)));
e.target=v;
const swap=sample();
assert(!swap.get(e).split);
close(gap(shafts()[0],src,toScreen(2,6)),0);
close(gap(shafts()[1],src,dst),0);
assert(!swap.has(u) && swap.has(v));
close(swap.get(e).angles[0],bearing(toScreen(4,5),toScreen(2,6)));
view.paused=true;
view.outlook={shifts:[{t:0,enemy:e.id,target:u.id}],end:1,salvos:[]};
view.fc=[{u,end:1,segs:[{ax:12,ay:6,bx:13,by:7,t0:0,t1:1}]}];
const projected=sample();
assert(projected.get(e).split);
close(gap(shafts()[0],src,toScreen(12,6)),-2.7);
close(gap(shafts()[1],src,toScreen(12,6)),2.7);
assert(!projected.has(u));
close(projected.get(e).angles[0],bearing(toScreen(4,5),toScreen(12,6)));
// Planned cover belongs to the endpoint alone. A projected lock cannot
// uncover terrain or change the ring at the live unit.
const planView={...view,sim:coveredView.sim};
const forecastTo=at=>{
  const goal={at,route:true};
  const cuts=drawIntent(planView,1,undefined,0,[u],lanes,new Map([[u,goal]]));
  assert(!cuts.has(u));
  return goal.threat;
};
assert(!forecastTo({x:13,y:7}));
assert.equal(forecastTo({x:12,y:6}).stops.length,1);
planView.sim.shroud=true;planView.sim.map={w:20};planView.sim.explored=[];
assert(!forecastTo({x:12,y:6}));
sim.weaponStatus=()=>'far';
sample();
assert.equal(lanes.size,0);
view.fcClock=.5;
view.outlook.salvos.push({t:.4,actor:u.id,target:e.id});
sample();
assert.equal(lanes.get(u).enemy,e);
lines.length=0;
drawForecastFire(view,1,undefined,lanes);
assert.equal(lines.length,1);
close(lines[0].width,guideWidth);
close(gap(lines[0],src,toScreen(12.5,6.5)),2.7);
sim.weaponStatus=()=>'ok';
view.fc=[];view.fcHold=false;view.fcClock=1.6;
sample();
assert(shafts().length===2 && shafts().every(l=>l.alpha===1));
sim.playerSees.clear();
assert.equal(sample().size,0);
assert.equal(lanes.size,0);
assert.equal(lines.length,0);
// The only red sectors belong to the lock. Turning a hull or turret must
// never reveal a rear sector, even on a paused, visible tank.
sim.playerSees.add(e);
view.fcClock=0;
view.fcHold=true;
u.order='idle'; u.target=null;
view.outlook.salvos=[];
for(const kind of ['tank','mech']) {
  e.kind=kind;
  view.outlook.shifts=[{t:0,enemy:e.id,target:u.id}];
  const sectors=()=>{
    fills.length=0;
    sample();
    return fills.slice();
  };
  const locked=sectors();
  assert.deepEqual(locked.map(f=>f.tint).filter(color=>color!==ink),[threatRed,threatRed]);
  for(let i=0;i<8;i++) {
    e.face=i*tau/8; e.torso=-e.face;
    assert.deepEqual(sectors(),locked);
  }
  view.outlook.shifts=[];
  assert.deepEqual(sectors(),[]);
}
const held={holdFire:true,shutdown:1.2,ventFrom:80};
assert.equal(commandStatus(held).text,'VENT 2s');
held.shutdown=0;
assert.equal(commandStatus(held).text,'HOLD FIRE');
held.holdFire=false;
assert.equal(commandStatus(held),undefined);
console.log('PASS  1,080 rim cuts, overlapping threats, leg tick, 4,320 lane intersections, cutoff states, handoff, ghost, fog and cooling');
