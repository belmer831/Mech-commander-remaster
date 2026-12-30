import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async f=>(await runnerImport('./src/'+f+'.ts',{configFile:false})).module;
const {cueBeat,selectCue,moveCue,salvageCue,salvageRadius}=await load('tutorialCue');
const {rimRadius}=await load('commandRing');

const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);
const foot={x:194,y:239};
const distance=p=>Math.hypot(p.x-foot.x,2*(p.y-foot.y));
const middle=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const gold=0xffd25d;
for(const px of [.5,1,1.8]) {
  const arcs=[],disks=[],waves=[],mint=[];
  const pen={
    fillStyle(c,a){this.color=c;this.opacity=a},
    fillPoints(points){
      if(this.color===gold && this.opacity===1)arcs.push(points);
      if(this.color===0x8fffd1)mint.push(points);
    },
    fillEllipse(x,y,w,h){disks.push({x,y,w,h})},
    lineStyle(){},strokeEllipse(x,y,w,h){waves.push({x,y,w,h})}
  };
  function projected(radius) {
    assert.equal(arcs.length,4);
    const quadrants=new Set();
    for(const path of arcs){
      const n=path.length/2;
      for(let i=0;i<n;i++) {
        const a=path[i],b=path.at(-1-i),p=middle(a,b);
        close(distance(p),radius);
        const axisX=(p.x-foot.x)/radius,axisY=2*(p.y-foot.y)/radius;
        const width=(distance(a)-distance(b))/Math.hypot(axisX,axisY*2);
        close(width,2.85*px);
      }
      const p=path[Math.floor(n/2)];
      quadrants.add([Math.sign(p.x-foot.x),Math.sign(p.y-foot.y)].join());
    }
    assert.equal(quadrants.size,4);
    arcs.length=0;
  }
  for(const ms of [0,450,890,1220,1600]){
    const beat=cueBeat(ms,false);
    for(const cls of ['Light','Medium','Heavy']) {
      const r=rimRadius({cls},px);
      selectCue(pen,foot,px,r,beat);
      projected(r+(6+10*beat.open)*px);
    }
    salvageCue(pen,foot,px,beat);
    projected(salvageRadius(px)+(6+10*beat.open)*px);
    assert.equal(mint.length,0);
    moveCue(pen,foot,px,beat);
    projected(Math.max(36,23*px)+8*beat.open*px);
    for (const e of [...disks,...waves]){
      close(e.x,foot.x);close(e.y,foot.y);close(e.w,2*e.h);
    }
    assert.equal(disks.at(-1).w,6.3*px);
    disks.length=waves.length=0;
    assert.deepEqual(cueBeat(ms,true),cueBeat(0,true));
  }
  salvageCue(pen,foot,px);
  assert.equal(arcs.length,0);
  assert.equal(mint.length,4);
  for(const path of mint)close(distance(middle(path[0],path.at(-1))),salvageRadius(px));
  moveCue(pen,foot,px,cueBeat(0,true),0x8bd8ff);
  assert.equal(disks.length,1,'lettered waypoints leave room for the glyph');
  moveCue(pen,foot,px,cueBeat(0,true));
  assert.equal(waves.length,0);
}
assert(cueBeat(0,false).open>cueBeat(450,false).open);
assert.deepEqual(cueBeat(0,false),cueBeat(1600,false));
console.log('PASS  Four ground sectors, chassis and zoom scaling, screen stroke width, stationary tap center and reduced motion');
