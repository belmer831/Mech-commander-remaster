// Run with node tests/ground-guides.mjs. Check real draw calls at several
// bearings and zooms against the same tile coordinates used by combat.
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const load = async name => (await runnerImport('./src/' + name + '.ts', { configFile: false })).module;
const { GroundGuides } = await load('ground');
const { guideWidth } = await load('commandRing');
const { Routes } = await load('routes');
const { toScreen, toWorld } = await load('iso');
const close = (a, b) => assert.ok(Math.abs(a-b) < 1e-6, a + ' != ' + b);
const distance = (p,q) => Math.hypot(p.x-q.x, p.y-q.y);

function capture() {
  let line, path;
  const paths = [], ticks = [], polygons = [], ellipses = [];
  return {
    paths, ticks, polygons, ellipses,
    setDepth() { return this; },
    lineStyle(width, color, alpha) { line = { width, color, alpha }; },
    beginPath() { path = []; },
    moveTo(x,y) { path.push(toWorld(x,y)); },
    lineTo(x,y) { path.push(toWorld(x,y)); },
    strokePath() { paths.push({ ...line, path }); },
    lineBetween(x,y,u,v) { ticks.push([toWorld(x,y),toWorld(u,v)]); },
    fillStyle() {}, strokeTriangle() {}, fillEllipse() {}, fillPoints(pts) { polygons.push(pts.map(p=>toWorld(p.x,p.y))); },
    fillTriangle() {},
    strokeEllipse(x,y,w,h) { ellipses.push([w,h]); },
  };
}

const origin = {x:13,y:22};
const gun = {kind:'missile', min:2.5, range:9, arc:25*Math.PI/180, t:0};
const guides = new GroundGuides();
function render(face, weapons, px=1, inspect=false, torso=face, previous=torso, blend=1) {
  const g = capture();
  const u = {...origin, px:origin.x, py:origin.y, face, pface:face, torso, ptorso:previous, weapons};
  guides.draw(g,u,blend,.3,px,inspect,false);
  return g;
}

function tickTip(g) {
  const [,l,r]=g.polygons.at(-1);
  return {x:(l.x+r.x)/2,y:(l.y+r.y)/2};
}
for (const face of [0,Math.PI/4,-Math.PI/2,2.97]) {
  const base = render(face,[]);
  const tip = tickTip(base);
  close(Math.atan2(tip.y-origin.y,tip.x-origin.x),face);
  for (const px of [.5,1,1.8]) {
    const g = render(face,[gun,{...gun},{...gun,off:true,range:11},{...gun,rest:true,min:0}],px);
    assert.equal(g.paths.length, base.paths.length + 2);
    assert.equal(g.ticks.length,6);
    const edges = g.ticks.filter(([a,b]) => distance(a,b) > 2);
    assert.equal(edges.length,2);
    for (const [a,b] of edges) {
      close(distance(a,origin),gun.min);
      close(distance(b,origin),gun.range);
      close(distance(a,b),gun.range-gun.min);
    }
    assert.equal(render(face,[{...gun,min:0}],px).ticks.length,2);
    for (const [i,r] of [gun.range,gun.min].entries()) {
      const { path, width } = g.paths[i];
      close(width/px,guideWidth);
      for (const p of path) close(distance(p,origin),r);
      for (const sign of [-1,1]) {
        const p = sign < 0 ? path[0] : path.at(-1);
        close(p.x-origin.x, r*Math.cos(face+sign*gun.arc));
        close(p.y-origin.y, r*Math.sin(face+sign*gun.arc));
      }
    }
    const inspected = render(face,[gun],px,true);
    assert.equal(inspected.ticks.length,6);
    for (const arc of inspected.paths) close(arc.width/px,guideWidth);
    for (const tick of inspected.ticks) {
      for (const p of tick) assert.ok(distance(origin,p) >= gun.min-1e-6);
    }
  }
}
// Independent aiming: the hull pointer stays forward while the arcs turn with
// the interpolated torso, including across the +/- pi seam.
for (const [previous,torso,blend,heading] of [[0,Math.PI/2,.5,Math.PI/4],[3,-3,.5,Math.PI]]) {
  const g=render(0,[gun],1,false,torso,previous,blend);
  close(tickTip(g).y,origin.y);
  for (const [i,r] of [gun.range,gun.min].entries()) {
    const path=g.paths[i].path;
    for (const sign of [-1,1]) {
      const p=sign<0 ? path[0] : path.at(-1);
      close(p.x-origin.x,r*Math.cos(heading+sign*gun.arc));
      close(p.y-origin.y,r*Math.sin(heading+sign*gun.arc));
    }
  }
}
const full = render(0,[{...gun,arc:Math.PI,min:0}]);
assert.equal(full.ticks.length,0);
close(full.paths[0].width,guideWidth);
close(distance(full.paths[0].path[0],full.paths[0].path.at(-1)),0);
const before = render(0,[gun]).paths[0];
gun.t = 3;
const fired = render(0,[gun]).paths[0];
assert.ok(fired.alpha > before.alpha);
close(fired.width,guideWidth);
assert.deepEqual(fired.path,before.path);
assert.equal(render(0,[gun]).paths[0].alpha,before.alpha);

const g = capture();
const route = new Routes({add:{graphics:()=>g},fcClock:0});
route.waypoint(origin,0xffffff);
close(g.ellipses[0][0],2*g.ellipses[0][1]);
const q = toScreen(origin.x,origin.y);
route.stop(q,0xffffff,true);
for (const {path:[a,b,c]} of g.paths) {
  close((a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y),0);
  close((a.x-b.x)*(a.y-b.y),0);
}
for (const [dx,dy] of [[1,0],[0,-1],[2,3],[-4,2]]) {
  route.crossing(q,{segs:[{ax:0,ay:0,bx:dx,by:dy,t1:1}]},.5,false);
  const [a,b] = g.ticks.at(-1);
  close((b.x-a.x)*dx+(b.y-a.y)*dy,0);
}
console.log('PASS  World-aligned stops, waypoints, range ticks, hull facing, weapon limits, duplicate guns and firing feedback');
