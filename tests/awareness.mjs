// Run with node tests/awareness.mjs. No DOM, save slot or live campaign required.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { runnerImport } from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim, DT, REAR, AMBUSH}=await load('sim');
const {makeRange}=await load('range');
const {deploy,recipe,drillMap,lab,drillFromQuery,drillSquad}=await load('awareness');
assert.equal(drillFromQuery(new URLSearchParams(),true),'maneuver');
assert.equal(drillFromQuery(new URLSearchParams('sim=rescue'),false),'rescue');
for (const query of ['', 'compare=1', 'sim=setup', 'sim=practice', 'sim=radar', 'sim=sentry', 'sim=maneuver&training=crossing']) {
  assert.equal(drillFromQuery(new URLSearchParams(query),false),undefined,'Preserve ordinary launches and campaign links');
}
const {project,fromPlan,copyForPlan,targetOf}=await load('intent');
const {drawIntent,lockAt,Handoffs}=await load('intentOverlay');
const {forecastAll,forecastTime,forecastOpacity,FORECAST_REST,REWIND,posAt,rewindProgress}=await load('forecast');
const {drawForecastFire,shotStyles,shotTicks}=await load('forecastFire');
const {Routes}=await load('routes');
const {toScreen,chassisScale}=await load('iso');
function setup(d='ambush') {
  const s=new Sim(drillMap(d),drillSquad(d));
  deploy(s,d);
  return {s,k:s.player[0],b:s.player[1],e:s.enemies[0],r:s.enemies[1]};
}
const forecast=s=>project(fromPlan(structuredClone(copyForPlan(s))));
// Check the projected center line of each painted annular sector. Inner
// vertices are emitted in reverse order, paired with the outer vertices.
function arcRadius(points,center) {
  const radii=points.slice(0,points.length/2).map(({x,y},i)=>{
    const other=points.at(-1-i);
    return Math.hypot((x+other.x)/2-center.x,y+other.y-2*center.y);
  });
  return radii;
}
function captureThreats(view,pixel=1) {
  const tips=[],lines=[],arcs=[],strokes=[],lanes=new Map();
  const ground={
    lineStyle(w,c){this.red=c===0xff514b;return this},
    lineBetween(x,y,tx,ty){if(this.red)strokes.push({x,y,tx,ty})},
    fillStyle(c){this.red=c===0xff514b;return this},
    fillPoints(points){if(this.red)arcs.push(points)},
  };
  drawIntent({alpha:1,...view,ground,top:new Proxy({},{get(){assert.fail('Threats must not draw over units')}})},pixel,undefined,0,[],lanes);
  const locked=view.sim.enemies.map(e=>[e,lockAt(view,e)]).filter(([,u])=>u);
  const targets=[...new Set(locked.map(([,u])=>u))];
  const ordered=[...locked.map(([e])=>e),...targets];
  const rings=ordered.map(u=>{
    const a=view.alpha??1;
    const route=view.paused&&view.outlook&&view.fc.find(f=>f.u===u);
    const pos=route?posAt(route,Math.min(view.fcClock,view.fcSpan,route.end)):
      {x:u.px+(u.x-u.px)*a,y:u.py+(u.y-u.py)*a};
    const c=toScreen(pos.x,pos.y);
    const radius=Math.max(26*pixel,43*chassisScale(u.cls));
    return {x:c.x,y:c.y-(pos.air??0)*40,w:2*radius,h:radius};
  });
  const onRim=(points,c)=>arcRadius(points,c).every(r=>Math.abs(r-c.h)<1e-6);
  for(const c of rings)assert.ok(arcs.some(p=>onRim(p,c)),'Every locked unit has a sector on its own rim');
  for(const arc of arcs)assert.ok(rings.some(c=>onRim(arc,c)),'No stray lock sectors');
  for(const [i,[enemy,unit]] of locked.entries()){
    const source=rings[i],target=rings[locked.length+targets.indexOf(unit)];
    const dx=target.x-source.x,dy=target.y-source.y,distance=Math.hypot(dx,dy);
    if(distance<1e-6)continue;
    const [line,left,right]=strokes.splice(0,3);
    const {x,y,tx,ty}=line;
    lines.push(line);
    assert.equal(left.x,right.x);assert.equal(left.y,right.y);
    tips.push({x:left.x,y:left.y});
    const length=Math.hypot(tx-x,ty-y),minimum=Math.min(12*pixel,distance*.5);
    assert.ok(length>=minimum-1e-6);
    const radial=(c,a,b)=>Math.hypot(a-c.x,2*(b-c.y))/c.h;
    for(const r of [radial(source,x,y),radial(target,tx,ty)]){
      if(length>minimum+1e-6)assert.ok(Math.abs(r-1)<1e-6,'Clear tethers meet the rims');
      else assert.ok(r<=1+1e-6,'Short tethers can enter overlapping footprints');
    }
    const offset=(a,b)=>((b-source.y)*dx-(a-source.x)*dy)/distance;
    const shift=lanes.get(unit)?.enemy===enemy?2.7*pixel:0;
    for(const d of [offset(x,y),offset(tx,ty),offset(left.x,left.y)])assert.ok(Math.abs(d-shift)<1e-6);
    assert.ok((tx-x)*dx+(ty-y)*dy>0,'The shaft must point toward the target');
  }
  assert.equal(strokes.length,0);
  return {tips,rings,lines};
}
// The H1E's spotter is separate from the normal enemy-to-target HUD line.
{
  const {s,e}=setup('h1e'), gun=e.weapons[0];
  let scanned=false, reloaded=false, repeated=false;
  for(let tick=0;tick<220 && !repeated;tick++){
    s.step();
    const view={sim:s,paused:false};
    assert.equal(captureThreats(view).lines.length,1,'H1E line missing at tick '+s.tick);
    if(gun.painting && gun.tracking===undefined) scanned=true;
    if(scanned && gun.tracking!==undefined && !gun.painting) reloaded=true;
    if(reloaded && gun.painting) repeated=true;
  }
  assert(repeated,'Checked the initial sweep, reload and next scan');
}
const redTips=(view,pixel)=>captureThreats(view,pixel).tips;
const centers=view=>captureThreats(view).rings.map(({x,y})=>({x,y}));
{
  const {s,k,e}=setup('maneuver'),fc=forecastAll(s),outlook=forecast(s);
  const view={sim:s,paused:true,outlook,fc,fcSpan:outlook.end,fcHold:false,fcClock:0};
  const frame=(clock,style)=>{
    const lines=[];
    const ground={
      lineStyle(w,c,a){this.alpha=a;return this},
      lineBetween(x,y,tx,ty){lines.push({x,y,tx,ty,alpha:this.alpha})},
    };
    const top=new Proxy({},{get(){assert.fail('Forecast fire cannot draw on a chassis')}});
    drawForecastFire({...view,top,ground,fcClock:clock,alpha:1},1,style);
    return lines;
  };
  const shot=outlook.salvos[0];
  assert.equal(shot.actor,k.id);
  assert.equal(shot.t,outlook.shifts[1].t);
  assert.deepEqual(frame(.69),[]);
  const pos=posAt(fc.find(f=>f.u===k),shot.t),start=toScreen(pos.x,pos.y);
  const to=toScreen(e.x,e.y);
  const progress=({tx,ty})=>{
    const dx=to.x-start.x,dy=to.y-start.y;
    const along=(tx-start.x)/dx;
    assert.ok(Math.abs(ty-start.y-dy*along)<1e-6,'Chevron tip stays on the footprint axis');
    return along;
  };
  assert.equal(lab.shotStyle,'C');
  assert.deepEqual(frame(.84),frame(.84,'C'),'Default fire preview is the diamond');
  const diamondTip=dt=>frame(shot.t+dt).at(-1);
  const arrival=diamondTip(.21),fading=diamondTip(.24);
  assert.ok(arrival.alpha>.999 && Math.abs(fading.alpha-.5)<1e-6);
  assert.deepEqual([arrival.tx,arrival.ty],[fading.tx,fading.ty],'Diamond stops before fading');
  assert.notDeepEqual(diamondTip(.10),arrival);
  assert.deepEqual(frame(shot.t+.27),[],'The entire diamond cue clears in 270 ms of plan time');
  assert.ok(frame(shot.t+.27,'D').length,'Comparison styles retain their timing');
  const first=progress(frame(shot.t,'A').at(-4));
  const middle=frame(.84), mid=progress(frame(.84,'A').at(-4)), end=progress(frame(1.02,'A').at(-4));
  assert.ok(first>0 && first<mid && mid<end && end<1,'Chevrons stop outside the target');
  assert.deepEqual(frame(1.10),[]);
  assert.deepEqual(frame(.84),middle,'No stale strokes across a loop');
  view.fcHold=true;
  assert.deepEqual(frame(.84),middle,'Paused and playing use identical ground strokes');
  const kind=shot.kind;
  const studies=new Set();
  for (const style of Object.keys(shotStyles)) {
    const sample=frame(.84,style);
    assert.ok(sample.length && sample.every(line=>Object.values(line).every(Number.isFinite)));
    assert.notDeepEqual(sample,frame(.77,style),'Each style shows progress along the ground');
    studies.add(JSON.stringify(sample));
    for (const family of ['missile','ballistic','energy']) {
      shot.kind=family;
      assert.deepEqual(frame(.84,style),sample,'Each shot style is shared across weapons');
    }
    view.fcHold=false;
    assert.deepEqual(frame(.84,style),sample,'Playback and scrub use the same drawing');
    view.fcHold=true;
    k.holdFire=true;
    assert.deepEqual(frame(.84,style),[]);
    k.holdFire=false;
  }
  assert.equal(studies.size,4);
  shot.kind=kind;
  const missile=outlook.salvos.find(s=>s.kind==='missile');
  const both=frame(missile.t);
  view.outlook={...outlook,salvos:[missile]};
  assert.deepEqual(frame(missile.t),both,'Old shot clears at next launch on the same target');
  view.outlook=outlook;
  s.playerSees.delete(e);
  assert.deepEqual(frame(.84),[]);
  s.playerSees.add(e);
  view.paused=false;
  assert.deepEqual(frame(.84),[]);
  view.paused=true;
  view.fcClock=view.fcSpan+FORECAST_REST-REWIND/2;
  assert.equal(rewindProgress(view),0,'Scrubbing cannot trigger a return');
  view.fcHold=false;
  assert.ok(Math.abs(rewindProgress(view)-.5)<1e-6);
  assert.equal(forecastOpacity(view),0);
  assert.deepEqual(frame(view.fcClock),[]);
  let previous=view.fcSpan;
  for (let i=0;i<=100;i++) {
    const fcClock=view.fcSpan+FORECAST_REST*i/100;
    const t=forecastTime({...view,fcClock});
    assert.ok(t>=0 && t<=previous);
    assert.equal(forecastTime({...view,fcClock,fcHold:true}),view.fcSpan);
    previous=t;
  }
  assert.equal(previous,0,'The playhead settles at zero before the next loop');
  assert.equal(rewindProgress({...view,fcClock:view.fcSpan}),0);
  console.log('Ground fire, release, scrub, sight, execution and reverse playback passed');
}
{
  const {s,k,b}=setup('maneuver');
  const plan=forecast(s), before=structuredClone(plan);
  for(const u of [k,b]) {
    const all=plan.salvos.filter(a=>a.actor===u.id);
    assert.deepEqual(shotTicks(plan,u.id,'All'),all);
    assert.deepEqual(shotTicks(plan,u.id,'Off'),[]);
    assert.deepEqual(shotTicks(plan,u.id,'Key'),[all[0]]);
  }
  assert.deepEqual(plan,before,'Display density cannot change the firing forecast');
  const example={salvos:[[.1,1],[.25,1],[.4,2],[.6,2],[.8,2],[3.8,2],[4,1]].map(([t,target])=>({t,target,actor:7})),
    openings:[{actor:7,t:.6,held:false}]};
  assert.deepEqual(shotTicks(example,7,'Key').map(s=>s.t),[.1,.4,.6,3.8,4]);
  console.log('All, key, and hidden shot ticks including retargets, pauses and ambushes passed');
}
{
  const {s,k}=setup();
  s.orderFire(k,28.5,27.5);
  const ground=forecast(s).salvos.find(cue=>cue.actor===k.id);
  assert.equal(ground.target,null);
  assert.deepEqual(ground.to,{x:28.5,y:27.5});
}
{
  const {s,k,b,e}=setup('maneuver'),outlook=forecast(s),fc=forecastAll(s);
  const view={sim:s,paused:true,outlook,fc,fcSpan:outlook.end,fcHold:false,fcClock:0,alpha:1};
  const changes=new Handoffs();
  function sample(clock,dt=.016) {
    view.fcClock=clock;
    const rings=[],streaks=[],ground={
      lineStyle(w,c,a){this.color=c;this.a=a;return this},
      fillPoints(points){
        if(this.color!==0xff514b && this.color!==0xffdfcb)return;
        const units=[e,k,b];
        const unit=units.find(u=>{
          const f=fc.find(route=>route.u===u);
          const pos=f ? posAt(f,Math.min(clock,f.end,view.fcSpan)) : u;
          const center=toScreen(pos.x,pos.y);
          center.y-=(pos.air??0)*40;
          return arcRadius(points,center).every(r=>Math.abs(r-43*chassisScale(u.cls))<1e-6);
        });
        assert.ok(unit,'Handoff flare stays on a chassis rim');
        rings.push({w:86*chassisScale(unit.cls),color:this.color,alpha:this.a});
      },
      lineBetween(x,y,tx,ty){if(this.color===0xffebdf)streaks.push({x,y,tx,ty})},
      fillStyle(c,a){this.color=c;this.a=a;return this},
    };
    drawIntent({...view,ground},1,changes,dt);
    return {rings,streaks};
  }
  const before=sample(.68);
  assert.equal(before.streaks.length,0);
  const flash=sample(.7);
  assert.equal(lockAt(view,e),k);
  assert.ok(flash.rings.some(c=>c.color===0xff514b && c.alpha<1),'Previous lock fades');
  assert.equal(flash.rings[1].w,before.rings.at(-1).w,'Fading target keeps its diameter');
  const tail=sample(.75,.08).streaks[0];
  assert.ok(tail.tx>flash.streaks[0].tx,'Pulse travels toward Kestrel');
  const flare=sample(.8,.08).rings.find(c=>c.color===0xffdfcb && c.alpha>.85);
  assert.ok(flare,'Target rim flares');
  assert.equal(flare.w,flash.rings.at(-1).w,'A lock highlight never scales the ring');
  assert.equal(sample(.86,.09).rings.length,2);
  view.fcHold=true;
  assert.equal(sample(4.9).streaks.length,0);
  assert.equal(lockAt(view,e),b);
  view.fcHold=false;
  assert.equal(sample(4.91).streaks.length,0);
  // With the longer memory the lock stays on Bastion. Scrub back before
  // the handoff and replay the same transition to test forward animation.
  view.fcHold=true; sample(4.7); view.fcHold=false;
  assert.equal(sample(4.71).streaks.length,0);
  assert.equal(sample(4.85).streaks.length,1);
  assert.equal(sample(.01).streaks.length,0,'Rewind is not a new lock');
  assert.equal(sample(.71).streaks.length,1);
  s.playerSees.delete(e);
  assert.deepEqual(sample(.75),{rings:[],streaks:[]});
  s.playerSees.add(e);
  assert.equal(sample(.79).streaks.length,0);
  view.outlook=forecast(s);
  assert.equal(sample(4.9).streaks.length,0,'Edited orders clear old pulses');
  for(const [t,a] of [[0,0],[.14,1],[view.fcSpan,1],[view.fcSpan+FORECAST_REST,0]]) {
    assert.equal(forecastOpacity({...view,fcClock:t}),a);
    assert.equal(forecastOpacity({...view,fcClock:t,fcHold:true}),1);
  }
  const dots=[],trail=[];
  const pen=new Proxy({}, {get(obj,key) {
    return (...v)=>{
      if (key==='fillEllipse' && (v[2]===7 || v[2]===9) && v[3]===v[2]) dots.push(v.slice(0,2));
      if (key==='lineStyle') obj.white=v[1]===0xffffff && v[0]>=1;
      if (key==='lineBetween' && obj.white) trail.push(v);
      return pen;
    };
  }});
  const text=()=>({
    style:{},displayWidth:24,
    setOrigin(){return this},setDepth(){return this},setVisible(){return this},
    setFontStyle(font){this.style.fontStyle=font;return this},
    setText(t){this.text=t;return this},setAlpha(){return this},
    setScale(){return this},setColor(){return this},
    setPosition(x,y){this.x=x;this.y=y;return this},
  });
  Object.assign(view,{fcTxt:[],live:()=>[k],zoom:1,ui:{stackTop:4000},add:{graphics:()=>pen,text},
    cameras:{main:{worldView:{top:0,left:0,right:4000,centerX:1856}}}});
  const routes=new Routes(view);
  function render(t) {
    dots.length=trail.length=0;
    view.fcClock=t;
    routes.draw(1);
    assert.deepEqual(dots,fc.map(f=>{const p=posAt(f,Math.min(forecastTime(view),f.end));return Object.values(toScreen(p.x,p.y))}));
    assert.deepEqual(view.fcTxt.map(o=>o.text),['KST','BST']);
    return [...trail];
  }
  const atOne=render(1);
  assert.ok(atOne.length>0);
  assert.equal(render(6).length,0,'Trail fades at destination');
  assert.deepEqual(render(1),atOne,'Scrubbing reconstructs the same motion');
  const back=view.fcSpan+FORECAST_REST-.33;
  render(back);
  assert.ok(dots.every(([x,y],i)=>x!==toScreen(fc[i].u.x,fc[i].u.y).x || y!==toScreen(fc[i].u.x,fc[i].u.y).y));
  render(view.fcSpan+FORECAST_REST-.01);
  assert.deepEqual(dots,fc.map(f=>Object.values(toScreen(f.u.x,f.u.y))));
  assert.equal(render(0).length,0,'No trail across rewind');
  console.log('Named projections, trail, loop, scrub and lock transitions passed');
}
{
  const {s,k,b,e}=setup();
  const outlook=forecast(s);
  const view={sim:s,paused:true,outlook,fcSpan:outlook.end,fc:[]};
  const screen=u=>toScreen(u.x,u.y);
  const check=(clock,who)=>{
    const playback={...view,fcClock:clock,fcHold:false};
    const result=captureThreats(playback),{tips}=result;
    assert.deepEqual(result,captureThreats({...playback,fcHold:true}));
    assert.deepEqual(centers(playback),[screen(e),screen(who)]);
    assert.equal(tips.length,1);
    const p=screen(who);
    const from=screen(e), tip=tips[0], dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    assert.ok(dist(tip,p)<dist(from,p) && dist(tip,from)<dist(from,p));
    if (who.id) assert.equal(lockAt({...view,fcClock:clock},e),who);
    else assert.equal(result.rings[1].w,86*chassisScale(k.cls),'Projected Kestrel keeps its footprint');
  };
  for(const [clock,who] of [[0,b],[.69,b],[.7,k],[2.79,k],[2.8,b],[7.59,b],[0,b]])check(clock,who);
  assert.deepEqual(redTips({...view,fcClock:10.9}),[],'Rewind suppresses end-state threats');
  assert.equal(lockAt({...view,fcHold:true,fcClock:7.59},e),b);
  assert.equal(lockAt({...view,fcHold:true,fcClock:10.9},e),undefined,'Contact was lost before the end');
  // A moving contact follows the same playhead as its route ghost.
  view.fc=[{u:k,end:3,segs:[{ax:k.x,ay:k.y,bx:k.x+3,by:k.y,t0:0,t1:3}]}];
  check(1,{x:k.x+1,y:k.y});check(2,{x:k.x+2,y:k.y});
  assert.deepEqual(redTips({...view,fcClock:2,paused:false}),redTips({...view,fcClock:0}));
  assert.deepEqual(captureThreats({...view,fcClock:7.6}),{tips:[],rings:[],lines:[]});
  check(1,{x:k.x+1,y:k.y});
  console.log('Automatic and scrubbed targeting, moving ghosts, looping and lost contact passed');
}
for (const d of ['maneuver','ambush','rescue','crossfire']) {
  const {s,e}=setup(d),outlook=forecast(s);
  const view={sim:s,paused:true,outlook,fcSpan:outlook.end,fc:[],fcClock:0};
  for (const pixel of [.7,1,2]) {
    for (const time of [0,.7,3.3,3.8,6]) {
      view.fcClock=time;
      const tips=redTips(view,pixel);
      assert.equal(tips.length,s.enemies.filter(e=>lockAt(view,e)).length);
      for(const p of tips) assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));
    }
    assert.deepEqual(redTips({...view,fcClock:0},pixel),redTips({...view,paused:false},pixel));
    assert.deepEqual(redTips({...view,fcSpan:20,fcClock:11},pixel),[]);
  }
  s.playerSees.delete(e);
  assert.equal(lockAt(view,e),undefined);
  assert.equal(redTips(view).length,d==='crossfire'?1:0);
}
{
  const {s,k,b,e,r}=setup('crossfire');
  const view={sim:s,paused:true,outlook:forecast(s),fc:[],fcSpan:10,fcClock:0};
  const screen=u=>toScreen(u.x,u.y);
  assert.deepEqual(centers(view),[e,r,b,k].map(screen));
  view.outlook.shifts.push({t:1,enemy:r.id,target:b.id});
  view.fcClock=1;
  const both=captureThreats(view);
  assert.equal(both.lines.length,2);
  assert.deepEqual(centers(view),[e,r,b].map(screen),'Focus fire shares one target ring');
  r.x=r.px=b.x+1;r.y=r.py=b.y;
  const close=captureThreats(view);
  assert.deepEqual(close.rings.at(-1),both.rings.at(-1),'An approaching attacker cannot resize the shared target');
  assert.deepEqual(close.lines[0],both.lines[0],'The other attacker keeps its original line');
  s.playerSees.delete(r);
  assert.deepEqual(centers(view),[e,b].map(screen));
  e.px=e.x-1;b.py=b.y+1;
  assert.deepEqual(centers({...view,paused:false,alpha:.5}),[toScreen(e.x-.5,e.y),toScreen(b.x,b.y+.5)]);
  view.fc=[{u:b,end:2,segs:[{ax:b.x,ay:b.y,bx:b.x+2,by:b.y,t0:0,t1:2,arc:true}]}];
  const air=toScreen(b.x+1,b.y);air.y-=40;
  assert.deepEqual(centers(view),[screen(e),air]);
  console.log('Paired rings, shared targets, loss of sight, walking and jumps passed');
}
// At the end of Rear Ambush the Warlord can close to one tile of Bastion.
{
  const {s,b,e}=setup();
  const view={sim:s,paused:false};
  for (const [dx,dy] of [[1,0],[0,-1],[.8,.8],[-.8,.8],[-1,-1],[1.6,-.3],[-.5,-4],[3,3],[3,-3]]) {
    b.x=b.px=e.x+dx;b.y=b.py=e.y+dy;
    for(const pixel of [.7,1,2.2]) {
      const {lines}=captureThreats(view,pixel);
      assert.equal(lines.length,1);
      const [{x,y,tx,ty}]=lines, a=toScreen(e.x,e.y), z=toScreen(b.x,b.y);
      assert.ok((tx-x)*(z.x-a.x)+(ty-y)*(z.y-a.y)>0,'A close lock must still point toward the target');
    }
  }
  b.x=b.px=e.x; b.y=b.py=e.y;
  const same=captureThreats(view);
  assert.equal(same.lines.length,0,'Coincident centers have no direction');
  assert.ok(same.rings.every(c=>c.w>0 && c.h>0));
  console.log('Fixed chassis rings, centered rim intersections and overlapping footprints passed');
}
// Run the actual range painter. A live grid needs neither gauges nor labels.
{
  const {installRange}=await load('rangeArt');
  const ctx=new Proxy({}, {get(_,key){
    if (['arc','ellipse','fillText','setLineDash'].includes(key)) assert.fail('Extra range marking: '+key);
    if (key==='createRadialGradient'||key==='createLinearGradient') return ()=>({addColorStop(){}});
    return ()=>{};
  }});
  const loaded=new Set();
  const scene={events:new EventEmitter(),textures:{exists:key=>loaded.has(key),remove:key=>loaded.delete(key),
    createCanvas:key=>{loaded.add(key);return {context:ctx,refresh(){},setFilter(){}}}},
    add:{image:()=>({setOrigin(){return this},setDepth(){}})}};
  for (const d of ['maneuver','ambush','rescue','crossfire']) installRange(scene,drillMap(d),recipe(d));
  installRange(scene,makeRange(recipe('ambush')),recipe('ambush'));
  const floors=()=>[...loaded].filter(key=>key.startsWith('sim-surface-'));
  assert.equal(floors().length,5);
  scene.events.emit('shutdown');
    assert.equal(floors().length,5,'Keep the floor through display list cleanup');
    installRange(scene,makeRange(recipe('ambush')),recipe('ambush'));
    await Promise.resolve();
    assert.equal(floors().length,1,'An immediate retry retains only its own floor');
    scene.events.emit('shutdown');
  await Promise.resolve();
  assert.equal(floors().length,0);
    assert.deepEqual([...loaded].sort(),['sim-barrier-1','sim-barrier-2'],'Reusable wall sprites stay resident');
  console.log('Ground arrows, lock counts, visibility and clean simulator floors passed');
}
const ticks=(s,n)=>{for(let i=0;i<n;i++)s.step()};
{
  const {s,k,e,b}=setup();
  assert.equal(targetOf(s,e),b);
  assert.ok(s.canAmbush(k,e));
  assert.ok(!s.canAmbush(b,e));
  for (const u of [k,e]) {
    u.torso=0; u.face=Math.PI;
    assert.ok(s.observes(u,{x:u.x,y:u.y+4}));
    assert.ok(s.observes(u,{x:u.x-2,y:u.y}));
    assert.ok(!s.observes(u,{x:u.x-2.01,y:u.y}));
    assert.ok(!s.observes(u,{x:u.x-.1,y:u.y+4}));
    assert.ok(!s.observes(u,{x:u.x+s.sight(u)+.1,y:u.y}));
    s.map.height[Math.floor(u.y)*s.map.w+Math.floor(u.x)+1]=3;
    assert.ok(!s.observes(u,{x:u.x+4,y:u.y}));
  }
}
for(const d of ['maneuver','ambush','rescue','crossfire']) {
  const {s,e,k}=setup(d);
  const before=s.save(), plan=forecast(s);
  assert.equal(s.save(),before);
  assert.deepEqual(forecast(s),plan);
  const changes=[], ambushes=[], fired=[];
  const observed=new Map(s.enemies.map(u=>[u.id,{x:u.x,y:u.y}]));
  const ids=new Map();
  for(let i=0;i<=200;i++) {
    for(const foe of s.enemies) {
      const id=targetOf(s,foe)?.id??0;
      if(ids.get(foe.id)!==id&&(id||ids.get(foe.id)))changes.push([i,foe.id,id]);
      ids.set(foe.id,id);
    }
    for(const m of s.events) if(m.e==='rear'&&m.ambush)ambushes.push([i,m.u.id,m.n]);
    for(const m of s.events) if(m.e==='fire'&&m.u.team==='player')
      fired.push({t:i*DT,actor:m.u.id,target:m.target.id,kind:m.w.kind});
    s.events.length=0;
    if (s.result||i===200)break;
    s.step();
  }
  assert.deepEqual(changes,plan.shifts.map(a=>[Math.round(a.t/DT),a.enemy,a.target]));
  const same=(a,b)=>a.actor===b.actor && a.target===b.target && a.kind===b.kind;
  for(const cue of plan.salvos) {
    assert.ok(fired.some(f=>same(f,cue)&&f.t===cue.t),'Every cue matches a real discharge');
    assert.deepEqual(cue.to,observed.get(cue.target),'No future enemy position in a shot');
  }
  for (const f of fired) assert.ok(plan.salvos.some(c=>same(c,f)&&f.t>=c.t&&f.t-c.t<=.22));
  assert.ok(plan.salvos.length<fired.length && plan.salvos.length>0,'Paired barrels combine');
  console.log(d,fired.length,'discharges represented by',plan.salvos.length,'salvos');
  if (d==='ambush'||d==='maneuver') {
    assert.equal(plan.openings[0].actor,k.id);
    assert.equal(plan.openings[0].enemy,e.id);
    assert.equal(ambushes[0][0],Math.round(plan.openings[0].t/DT));
    assert.deepEqual(ambushes.map(a=>a[2]),[15*AMBUSH,15*AMBUSH]);
    assert.deepEqual(changes.slice(0,2),[[0,3,2],[14,3,1]]);
  } else if(d==='rescue') assert.deepEqual(changes.slice(0,2),[[0,3,1],[27,3,2]]);
  else assert.equal(plan.openings.length,0);
  console.log(d, 'forecast matched execution',JSON.stringify(changes),JSON.stringify(ambushes));
}
{
  const {s,e,k,b}=setup();
  k.holdFire=b.holdFire=true;
  assert.ok(forecast(s).openings[0].held);
  assert.deepEqual(forecast(s).salvos,[],'Conditional ambush never creates a shot');
  s.orderMove(k,25.5,23.5); const {x,y}=k;
  ticks(s,22);
  assert.ok(Math.hypot(k.x-x,k.y-y)>.2);
  assert.equal(s.shots.player,0);
  assert.ok(!s.enemySees.has(k));
  s.orderMove(k,20.5,21.5);k.queue=[{k:'attack',t:e}];
  s.orderStop(k);
  assert.equal(k.holdFire,true);
  const at=[k.x,k.y];
  ticks(s,90);
  assert.deepEqual([k.x,k.y],at);
  assert.deepEqual([k.path.length,k.queue.length,k.loop,k.dest],[0,0,null,null]);
  assert.equal(s.shots.player,0);
  k.holdFire=false;ticks(s,12);
  assert.ok(s.shots.player>0);
}
{
  const {s,e,b,k}=setup();
  // A miss burns surprise and cannot grant the same barrel a second opener.
  s.random=()=>.99;
  s.fire(k,k.weapons[0],e.x,e.y,e);
  assert.equal(e.hp,e.maxHp);
  assert.ok(!s.canAmbush(k,e)&&s.enemySees.has(k));
  s.random=()=>.1;
  s.fire(k,k.weapons[0],e.x,e.y,e);
  assert.equal(e.maxHp-e.hp,REAR*15);
  assert.equal(s.pressure(e,b),0);
  s.time=1.1;
  s.updateVision();
  assert.ok(!s.enemySees.has(k)&&s.remembered(k));
  s.time=5.1;
  s.updateVision();
  assert.ok(s.canAmbush(k,e));
}
{
  const {s,e,k,b}=setup();
  const start=b.contact;
  b.x=21;b.y=21;
  s.updateVision();
  s.think(e);
  assert.equal(e.target,null);
  assert.equal(e.aim,null);
  assert.equal(e.awareness.state,'searching');
  const point=()=>[e.awareness.lead.x,e.awareness.lead.y];
  assert.deepEqual(point(),[start.x,start.y]);
  b.x=20;s.time=4.95;s.updateVision();s.think(e);
  assert.deepEqual(point(),[start.x,start.y]);
  s.time=5.1;s.updateVision();s.think(e);
  assert.ok(!s.remembered(b) && !s.canTarget(e,b));
  assert.equal(e.awareness.state,'searching');
  assert.deepEqual(point(),[start.x,start.y]);
  assert.ok(!s.canTarget(e,k));
  s.time=20.1;s.updateVision();s.think(e);
  assert.equal(e.awareness.state,'unaware');
  assert.equal(e.awareness.lead,undefined);
  assert.equal(e.fp,null);
}
{
  const {s,e,k,b}=setup();
  s.hurt(e,120,b.x,b.y,b.team,'t',b);
  for(const [cap,expected] of [[3,3],[8,8],[Infinity,12]]) {
    s.pressureCap=cap;assert.equal(s.pressure(e,b),expected);
  }
  assert.equal(s.pressure(e,k),0);
  s.time=3;assert.equal(s.pressure(e,b),6);
  s.time=6;assert.equal(s.pressure(e,b),0);
}
{
  const {s,e,k,b}=setup();
  s.fire(k,b.weapons[0],e.x,e.y,e);
  const shell=s.projs[0];assert.ok(shell.ambush);
  e.torso+=Math.PI;
  for(let i=0;i<40&&!shell.done;i++)s.moveProj(shell);
  assert.equal(e.maxHp-e.hp,AMBUSH*b.weapons[0].dmg);
  const alt=setup();
  alt.s.fire(alt.k,alt.b.weapons[2],alt.e.x,alt.e.y,alt.e);
  assert.ok(alt.s.projs.every(a=>!a.ambush));
  assert.ok(alt.s.enemySees.has(alt.k));
}
{
  const s=new Sim(makeRange({...recipe('ambush'),fog:false}));
  s.updateVision();
  assert.equal(s.map.awareness,undefined);
  assert.ok(s.vis.every(v=>v===1));
  assert.ok(!s.teamSees('player',s.enemies[0]),'Revealing the terrain must not grant distant contacts');
  s.setHeld(s.player[0],true);assert.ok(s.player[0].held);
}
{
  const {s,b}=setup('rescue');
  for(const [cap,at] of [[2,undefined],[8,1.35],[Infinity,1.35]]) {
    s.pressureCap=cap;
    const shift=forecast(s).shifts.find(a=>a.target===b.id);
    assert.equal(shift && Number(shift.t.toFixed(2)),at);
  }
}
{
  const {s,k,e}=setup();
  s.smokes.push({x:27.5,y:26.5,r:.9,t:3});
  assert.ok(!s.observes(k,e));
  assert.ok(forecast(s).openings[0].t>=3); // first opportunity after smoke clears
  s.smokes[0].t=12;assert.equal(forecast(s).openings.length,0);
  s.smokes=[]; k.weapons.forEach(w=>{w.rest=true;});
  assert.equal(forecast(s).openings.length,0);
}
{
  // Load a separate garage with a damaged, refitted Bastion listed first.
  const {fresh}=await load('campaign'), {PC14}=await load('items');
  const garage=fresh(), previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  garage.roster.unshift({chassis:'Bastion',loadout:[null,null,PC14.id],armor:{t:1}});
  garage.experimentalWeapons=true;
  garage.researched=[PC14.id];
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>key==='mech-proto-campaign-v1'?JSON.stringify(garage):null
  }});
  try {
    const refit=await load('awareness');
    const roster=refit.drillSquad('maneuver');
    assert.deepEqual(roster.map(m=>m.chassis),['Kestrel','Bastion']);
    const s=new Sim(drillMap('maneuver'),roster);
    deploy(s,'maneuver');
    const b=s.player[1],w=b.weapons[0];
    assert.equal(w.itemId,PC14.id);
    assert.equal(b.hp,b.maxHp);
    const first=forecast(s).salvos.find(v=>v.actor===b.id);
    let start,fire;
    for(let i=1;i<=200 && !fire;i++) {
      s.step();
      if(w.charge) start??=i;
      if(s.events.some(ev=>ev.e==='fire' && ev.u===b)) fire=i;
      s.events.length=0;
    }
    assert.equal((fire-start)*DT,PC14.charge);
    assert.equal(first.t,fire*DT,'PC-14 diamond coincides with discharge');
    roster[1].loadout[2]=null;
    assert.equal(refit.drillSquad('maneuver')[1].loadout[2],PC14.id);
    console.log('Refitted Bastion, PC-14 forecast timing and garage isolation passed');
  } finally {
    if(previous)Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  }
}
console.log('Awareness, ambush, threat, memory, hold, stop and ordinary simulator checks passed');
