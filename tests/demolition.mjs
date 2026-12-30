import assert from 'node:assert/strict';
import {runnerImport} from 'vite';

const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {DemolitionRange,origin}=await load('demolition/range');
const {Structure}=await load('demolition/fracture');
const {Debris,fragmentPose,splitPanel}=await load('demolition/debris');
const {HotEdges}=await load('demolition/heat');
const {FacadeFires}=await load('demolition/fire');
const {sections,project,rotations}=await load('demolition/collapse');
const {dustWave,rollDust,startDust}=await load('demolition/dust');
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
const until=(sim,predicate,n=1600)=>{
  while(n-->0 && !predicate())sim.step();
  assert.ok(predicate(),'order stalled or exceeded the exercise time limit');
};

// Even three entire Bastion racks concentrated on the same panel can
// only crack the surface. Shooting low must not skip those early stages.
for(const kind of ['block','rail','tower']){
  for(const [weapon,shots] of [['energy',12],['ballistic',20],['missile',18]]){
    const s=target('Wall',0,-200,160,300,{kind}),p={x:89,y:275};
    const stages=new Set();
    let paints=0;
    for(let i=0;i<shots;i++){
      const old=s.integrity,hit=s.hit(p,weapon);
      assert(!hit.removed.length && !hit.collapsed && !hit.unsupported);
      assert(s.standing && !s.breached && s.integrity<old);
      if(hit.repaint)paints++;
      stages.add(s.inspect(p).stage);
    }
    assert.deepEqual([...stages],['Cracked','Fractured','Chipped']);
    assert(paints>=6 && paints<shots,'grow fissures without uploading every impact');
    assert.deepEqual(s.panels.filter(p=>p.strike).map(p=>p.strike),[p]);
    const burns=s.panels.flatMap(p=>p.scorches??[]);
    assert.equal(burns.length,1);
    assert.equal(burns[0].hits,3,'a repeated hit darkens one mark up to saturation');
    let n=0;
    while(!s.breached && n++<12)s.hit(p,weapon);
    assert(s.breached && s.standing);
    const hole=s.panels.filter(p=>p.detached);
    assert.equal(hole.length,1);
    assert(!hole[0].scorches,'detached cladding cannot keep a floating scorch');
    assert(Math.hypot(hole[0].x-p.x,hole[0].y-p.y)<16);
    const fresh={x:31,y:27};
    assert(!s.hit(fresh,'missile').removed.length);
    assert(hole[0].detached && s.panels.find(p=>p.strike?.y===fresh.y).wear<.06);
  }
}

// A rack fans out around a single fracture. Each impact has its own burn
// or darkens a nearby one, even if the crack hasn't grown.
{
  const sim=new DemolitionRange(),b=sim.units[2],s=target('Facade');
  const a={x:80,y:66},c={x:76,y:231},impacts=[];
  sim.onImpact=r=>impacts.push(r.point);
  sim.assign([b],s,a);
  until(sim,()=>impacts.length===18);
  assert(!s.breached && new Set(impacts.map(p=>p.x)).size>5);
  assert.deepEqual(s.panels.filter(p=>p.strike).map(p=>p.strike),[a]);
  const burns=s.panels.flatMap(p=>p.scorches??[]);
  assert(burns.length>5 && burns.length<=impacts.length);
  for(const p of impacts)assert(burns.some(b=>Math.hypot(p.x-b.x,p.y-b.y)<b.radius*.66));
  sim.assign([b],s,c);
  until(sim,()=>impacts.length===24);
  assert.equal(s.panels.filter(p=>p.strike).length,2);
}

// Fire is cosmetic, rolls only on a fresh breach and needs a surviving sill.
{
  let pixels,updates=0;
  const images=[],scene={events:{once(){}},textures:{createCanvas(key){
    return {key,setFilter(){},refresh(){updates++},context:{
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData(frame){pixels=frame.data.slice()}
    }};
  }},add:{image(x,y,key){
    const image=sprite(x,y,key);
    images.push(image);return image;
  }}};
  let chance=.99,rolls=0;
  const fire=new FacadeFires(scene,()=>{rolls++;return chance});
  const wall={depth:20,result:{alpha:.36}};
  function open(s,p){
    for(let i=0;i<22;i++){
      const d=s.hit(p,'energy');
      fire.breach(s,wall,d.removed);
      if(d.removed.length)return d.removed[0];
    }
    assert.fail('panel never opened');
  }
  const p={x:72,y:136};
  open(target('Cold'),p);
  fire.update(1);
  assert(!fire.active && rolls===1 && !images.length);
  chance=0;
  const s=target('Hot'),edge=s.exposedEdge(open(s,p)),img=images[0],afterIgnition=rolls;
  assert(fire.active && edge.support.rim.includes(edge.at) && edge.at.y>p.y);
  assert.equal(img.x,s.site.x+edge.at.x);
  assert.equal(img.y,s.site.y+edge.at.y);
  for(let i=0;i<36;i++)fire.update(1/60);
  assert(img.visible && img.alpha===wall.result.alpha);
  assert.equal(img.scale*24,s.pitch);
  const frame=pixels,n=updates;
  assert(frame.some(v=>v>200));
  fire.update(0);assert.equal(updates,n);
  for(let i=0;i<60;i++)fire.update(1/60);
  assert(updates-n<=20 && updates-n>=15);
  assert(pixels.some((v,i)=>v!==frame[i]),'heat should rise inside the opening');
  assert.equal(rolls,afterIgnition,'the plume should have its own random sequence');
  chance=.99;
  const burning=fire.live[0],expiry=burning.life-burning.age;
  open(s,edge.support);
  assert(fire.active && img.visible && !burning.support.detached && burning.support!==edge.support);
  assert.equal(burning.life-burning.age,expiry);
  fire.update(expiry+.01);assert(!fire.active && !img.visible);
  chance=0;
  open(target('Cooling'),p);
  fire.update(.6);assert(img.visible && images.length===1);
  fire.update(9);assert(fire.active && img.visible);
  fire.update(1);assert(!fire.active && !img.visible);
  const final=updates;
  fire.update(10);assert.equal(updates,final);
  // A simultaneous barrage spreads uploads across frames, without showing
  // the last occupant of a recycled texture or starving an older flame.
  for(let i=0;i<9;i++){
    chance=.02*i;
    open(target('Group '+i),p);
  }
  assert.equal(images.length,6);
  assert(images.every(img=>!img.visible));
  for(let i=0;i<3;i++){
    fire.update(i===0?.6:1/60);
    assert.equal(updates-final,2*(i+1));
  }
  assert(images.every(img=>img.visible));
  fire.update(16);assert(!fire.active);
}

// The two halves cover the exact missing panel. Heat traces only surviving
// sides of the opening, cools with the simulation and never outlives a wall.
function sprite(x,y,key,name){
  return {x,y,key,visible:true,frame:{name},setVisible(v){this.visible=v;return this},
    setOrigin(){return this},setDepth(d){this.depth=d;return this},setRotation(a){this.angle=a;return this},
    setPosition(x,y){this.x=x;this.y=y;return this},setScale(n){this.scale=n;return this},setDisplaySize(){return this},
    setAlpha(a){this.alpha=a;return this},setFrame(n){this.frame.name=n;return this}};
}
{
  const edges=new HotEdges({textures:{exists:()=>true},add:{image:sprite}});
  const s=target('Rim',0,-200,160,300,{kind:'block'}),wall={depth:12};
  function strike(p){
    const d=s.hit(p,'energy');
    edges.breach(s,wall,d.removed);
    return d.removed[0];
  }
  const p={x:72,y:136};
  strike(p);assert(!edges.active);
  let panel;
  for(let i=0;i<22 && !panel;i++)panel=strike(p);
  const area=rim=>rim.reduce((sum,a,i)=>{
    const b=rim[(i+1)%rim.length];return sum+a.x*b.y-a.y*b.x;
  },0);
  for(let side=0;side<8;side++){
    const [a,b]=splitPanel(panel,side);
    assert(Math.abs(area(a)+area(b)-area(panel.rim))<1e-7);
  }
  assert.equal(edges.live.length,4);
  for(const {a,at,b,support} of s.exposedEdges(panel))
    assert([a,at,b].every(v=>support.rim.includes(v)));
  const {support,pair}=edges.live[0],img=pair[0],start=img.frame.name;
  edges.update(0);assert.equal(img.frame.name,start);
  edges.update(.9);assert.notEqual(img.frame.name,start);
  edges.update(.9);assert(img.alpha>0 && img.alpha<1);
  for(let i=0;i<22 && !support.detached;i++)strike(support);
  assert(support.detached && edges.live.every(e=>!e.support.detached));
  assert.equal(s.exposedEdges(panel).length,3);
  edges.update(4);assert(!edges.active && !img.visible);
  for(let i=0;i<120 && s.standing;i++)strike(s.aim(p));
  assert(!s.standing && !edges.active);
}

// Settling uses the same captured texture and final pose as the falling
// sprite. A missed frame or pause cannot duplicate a landing.
{
  const images=[],map=crossing.map(),before=map.blocked.slice(),blits=[];
  const scene={events:{once(){}},textures:{exists:()=>true,createCanvas(key,width,height){
    const canvas={key,width,height};
    const context=new Proxy({drawImage(src){if(src!==canvas)blits.push({src,canvas});}},
      {get:(o,k)=>o[k]??(()=>{})});
    return {key,canvas,context,setFilter(){},refresh(){}};
  }},add:{image(...args){const img=sprite(...args);images.push(img);return img}}};
  const debris=new Debris(scene,map),s=target('Street',0,-200,128,170,{kind:'block'});
  const source={},paint=c=>c.drawImage(source);
  const p={x:20,y:35};
  for(let i=0;i<18 && !debris.falling;i++){
    const d=s.hit(p,'energy');
    debris.hit(s.site,d,200,paint);
    assert.equal(debris.falling,!!d.chip);
  }
  assert(debris.falling && !s.breached);
  const {flight:f,slot,pile}=debris.live[0];
  assert.equal(blits[0].src,source);
  assert.equal(blits[0].canvas,slot.tex.canvas);
  assert(Math.hypot(f.from.x-s.site.x-p.x,f.from.y-s.site.y-p.y)<1);
  const at=t=>fragmentPose(f,t);
  assert.equal(at(0).y,f.from.y);
  assert(at(.04).y<f.from.y);
  assert.equal(at(f.duration).y,f.contact.y);
  assert(at(f.duration+f.bounce*.3).y<at(f.duration+f.bounce*.3).ground);
  const rest=at(6);
  assert.equal(rest.x,f.rest.x);assert.equal(rest.y,f.rest.y);
  assert.deepEqual(at(6),at(600));
  debris.update(.05);const prev=slot.image.y;
  debris.update(0);assert.equal(slot.image.y,prev);assert(!pile.tex);
  debris.update(2);
  assert(!slot.image.visible && !debris.falling && pile.tex);
  assert.equal(blits[1].src,slot.tex.canvas);assert.equal(blits[1].canvas,pile.tex.canvas);
  assert(images.some(i=>i.key===pile.tex.key && i.x<s.site.foot.x && i.depth>200));
  const drop=(target,x,n)=>{
    const piece=target.panels.find(p=>Math.abs(p.x-x)<9 && p.y<65);
    debris.hit(target.site,{removed:Array(n).fill(piece),collapsed:false},200,paint);
  };
  drop(s,19,1);
  const pieces=debris.live.length;
  assert(pieces===1 || pieces===2);assert.equal(debris.live[0].slot,slot);
  debris.update(2);assert.equal(blits.filter(b=>b.canvas===pile.tex.canvas).length,1+pieces);
  for(let i=0;i<100;i++)drop(s,113,4);
  assert(debris.live.length<=22);
  debris.update(2);
  assert(images.some(i=>i.visible && i.x>s.site.foot.x && i.depth>200));
  // Repeated fire creates overlapping courses of slabs, with lighter
  // chips spilling away from the line of the curb.
  const heights=[],depths=[];
  for(let i=0;i<34;i++){
    drop(s,19,1);
    for(const {flight:f,pile:p} of debris.live){
      const ground=f.rest.y+f.lift+f.thickness*.57;
      heights.push(f.lift);
      depths.push(ground-s.site.foot.y+Math.abs(f.rest.x-s.site.foot.x)*.5);
      assert(Math.abs(f.rest.x-p.x)<30 && Math.abs(f.rest.y-p.y)<33);
    }
    debris.update(2);
  }
  assert(heights.length>34 && heights.length<60,'some panels shed a second fragment');
  assert(Math.max(...heights)>5 && Math.max(...heights)<=19);
  assert(Math.max(...depths)-Math.min(...depths)>18);
  assert.equal(debris.fronts.get(s.site).length,2);
  debris.hit(s.site,{removed:[s.panels[0]],collapsed:true},200,paint);
  debris.update(2);
  assert(pile.image.depth<-30,'settled heaps must not cover the collapsing roof');
  const tower=target('District',130,-300,160,300);
  drop(tower,20,1);assert(debris.falling);
  assert(debris.live[0].pile.y>tower.site.y+100);debris.update(3);
  const settled=blits.length;
  debris.update(600);
  assert(!debris.falling && blits.length===settled);
  assert.deepEqual(map.blocked,before);
}

// A severed row drops unsupported upper floors only on freestanding blocks.
// Attacks at the foot of an already breached block accelerate failure.
{
  const s=target('Needle',0,-200,75,290,{kind:'block'});
  const row=s.panels.filter(p=>Math.abs(p.y-145)<5);
  let loose=0;
  for(const p of row){
    for(let i=0;!p.detached && i<20;i++)loose+=s.hit(p,'energy').unsupported;
  }
  assert(loose>10 && s.standing,'severed storeys must fall away');
  const high=target('Roof',0,-200,174,300,{kind:'block'});
  const low=target('Foot',0,-200,174,300,{kind:'block'});
  for(let i=0;i<22;i++){
    high.hit(high.aim({x:85,y:80}),'energy');
    low.hit(low.aim({x:85,y:260}),'energy');
  }
  assert(low.integrity<high.integrity);
}

// When another gun lands the last hit on the opposite side, the damaged
// support still determines where the structure begins to give way.
for(const [kind,w,h] of [['cover',64,86],['block',128,170]]){
  for(const side of [-1,1]){
    const fire=(stray=Infinity)=>{
      const s=target('Corner',0,-200,w,h,{kind});
      for(let i=0;i<150;i++){
        const aim={x:w*(.5+(i>=stray?-1:1)*.36*side),y:h*.46};
        const hit=s.hit(s.aim(aim),'energy',aim);
        if(hit.collapsed)return {at:i,weak:hit.failure};
        assert(!hit.failure);
      }
      assert.fail('expected a collapse');
    };
    const first=fire(),last=fire(first.at);
    assert(last.at>=first.at && last.at<=first.at+1);
    assert((last.weak.x-w/2)*side>0);
  }
}

// A rigid face starts exactly on the source art. Rotation and scale in the
// Phaser batch must produce the same pose as the final canvas impression.
for(const [kind,w,h,corner] of [['cover',64,68,32],['cover',64,86,32],
    ['block',64,114,32],['block',96,130,32],['block',128,146,32],['block',128,170,64]]){
  const {site}=target('Collapse',0,-200,w,h,{kind});
  site.foot.x=site.x+corner;
  for(const side of [-1,1]){
    const weak={x:side<0?8:w-8,y:h*.68};
    const plan=sections(site,weak);
    assert.deepEqual(plan,sections(site,weak));
    assert(plan.length>=3 && plan.length<=20);
    const first=plan.reduce((a,b)=>a.delay<b.delay?a:b);
    assert.equal(first.face,'wall');
    assert.equal(first.dir,side);
    const contact=p=>p.delay+p.duration;
    const last=Math.max(...plan.map(contact));
    assert(plan.some(p=>p.face==='roof' && contact(p)===last));
    assert(last<(kind==='cover'?.76:1.1));
    for(const p of plan){
      const start=project(p,0);
      assert.equal(start.x,p.pivot.x);assert.equal(start.y,p.pivot.y);
      assert(Math.abs(start.a-1)+Math.abs(start.d-1)+Math.abs(start.c)+Math.abs(start.b)<1e-6);
      for(const t of [p.delay,contact(p)*.7,contact(p),contact(p)+.05,1.5]){
        const pose=project(p,t),{inner,outer,sx,sy}=rotations(pose);
        const ci=Math.cos(inner),co=Math.cos(outer),si=Math.sin(inner),so=Math.sin(outer);
        assert(Math.abs(pose.a-(co*sx*ci-so*sy*si))<1e-6);
        assert(Math.abs(pose.b-(so*sx*ci+co*sy*si))<1e-6);
        assert(Math.abs(pose.c-(-co*sx*si-so*sy*ci))<1e-6);
        assert(Math.abs(pose.d-(-so*sx*si+co*sy*ci))<1e-6);
      }
      assert.deepEqual(project(p,1.5),project(p,600));
    }
  }
}

// Dust fans out from the walls in the projected street plane, including on
// the asymmetric depot footprint. Lower detail keeps the same perspective.
for(const [kind,width,corner] of [['cover',64,32],['block',128,32],['block',128,64]]){
  const {site}=target('Street',0,-200,width,150,{kind});
  site.foot.x=site.x+corner;
  for(const light of [false,true]){
    const wave=dustWave(site,20,light,false);
    assert(wave.length<=(light?6:kind==='cover'?8:14));
    assert(wave.some(p=>p.dy>0) && wave.some(p=>p.dy<0));
    assert(wave.some(p=>p.dx>0) && wave.some(p=>p.dx<0));
    const sprite={
      frame:{},setFrame(name){this.frame.name=name;return this},setOrigin(){return this},
      setRotation(){return this},setFlipX(){return this},setDepth(z){this.depth=z;return this},
      setVisible(){return this},setPosition(x,y){this.x=x;this.y=y;return this},
      setScale(){return this},setAlpha(a){this.alpha=a;return this}
    };
    for(const p of wave){
      startDust(sprite,p);rollDust(sprite,p,0);
      assert.equal(sprite.alpha,0);
      assert(p.delay+p.life<2.5);
      if(p.dy){
        const rear=p.dy<0,hinge=rear?width-corner:corner;
        const off=p.x-site.x-hinge;
        const edge=rear?width-Math.abs(off):Math.abs(off);
        assert(Math.abs(p.y-(site.foot.y-edge*.5))<1e-6);
        assert(p.dx*off>=0);
        if(rear)assert(sprite.depth>-39 && sprite.depth<-30);
        else assert(sprite.depth>p.y && sprite.depth<site.foot.y+2);
      }
      rollDust(sprite,p,.5);
      const x=sprite.x,y=sprite.y;
      assert(sprite.alpha>0);
      rollDust(sprite,p,.5);
      assert.equal(sprite.x,x);assert.equal(sprite.y,y);
      rollDust(sprite,p,1);
      assert.equal(sprite.alpha,0);
      assert(Math.hypot(x-p.x,y-p.y)>=Math.hypot(x-sprite.x,y-sprite.y));
      assert(Math.abs(sprite.x-p.x-p.dx)+Math.abs(sprite.y-p.y-p.dy)<1e-6);
    }
    const reduced=dustWave(site,20,light,true);
    assert(reduced.every((p,i)=>p.opacity<wave[i].opacity && Math.abs(p.dx)<=Math.abs(wave[i].dx)));
  }
}

// A lock ends at the exposed frame. It cannot walk up the face and
// silently destroy the next floor. A second order can target that floor.
for(const kind of ['tower','rail']){
  const sim=new DemolitionRange(),s=target('Perimeter',0,-200,160,300,{kind});
  const roof={x:80,y:20},base={x:80,y:273},strikes=[];
  sim.onImpact=(r,d)=>{
    assert(!d.collapsed && !d.unsupported && d.removed.length<=1);
    strikes.push(r);
  };
  assert(sim.assign(sim.units,s,roof));
  until(sim,()=>!sim.locks.size);
  assert(s.standing && s.breached && s.integrity>0);
  assert.equal(s.inspect(roof).integrity,0);
  assert.equal(s.inspect(base).integrity,1);
  assert(s.panels.filter(p=>p.detached).every(p=>Math.hypot(p.x-roof.x,p.y-roof.y)<=56));
  assert(!sim.assign(sim.units,s,roof));
  assert(!sim.units.some(u=>u.fire));
  const last=strikes.length;
  tick(sim,40);
  assert.equal(strikes.length,last);
  assert(!sim.rounds.length && sim.assign(sim.units,s,base));
  until(sim,()=>!sim.locks.size);
  assert(s.standing && !s.aim(roof) && !s.aim(base));
  assert.equal(sim.breaches,1);
  assert.deepEqual(sim.map.blocked,crossing.map().blocked);

  // Even stripping the last bit of cladding leaves a solid core.
  for(const p of s.panels){
    for(let i=0;!p.detached && i<20;i++){
      const d=s.hit(p,'energy');
      assert(!d.collapsed && !d.unsupported);
    }
  }
  assert.equal(s.integrity,0);
  assert(s.standing && !s.aim({x:80,y:140}));
}

// Completing one section of a building shouldn't interrupt a teammate
// targeting a different floor, or count the building twice.
{
  const sim=new DemolitionRange(),[k,w,b]=sim.units,s=target('Shared tower');
  const a={x:24,y:16},c={x:88,y:212};
  sim.assign([k,b],s,a);sim.assign([w],s,c);
  until(sim,()=>!sim.locks.has(k));
  assert(!sim.locks.has(b) && sim.locks.has(w));
  assert(!s.aim(a) && s.aim(c));
  until(sim,()=>!sim.locks.size);
  assert(!s.aim(c) && s.standing && sim.breaches===1);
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
  until(sim,()=>!sim.locks.size);
  assert(s.standing && far.standing && !s.aim(c) && !far.aim(a));
  assert.equal(impacts.filter(r=>r.owner===k).length,kHits);
  assert.equal(sim.locks.size,0);assert.equal(sim.breaches,2);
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
  until(sim,()=>!sim.locks.size);
  assert(right.standing && !right.aim(p));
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
  assert.equal(reset.breaches,0);
}
console.log('Demolition: focused scars, scorch marks, cooling edges, procedural fires, stacked fragments, standing frames, separate aim, directional collapse, resting poses, retargeting, collision and reset passed.');
