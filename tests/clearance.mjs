// Run with node tests/clearance.mjs
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const read=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim}=await read('sim');
const {terrainStep,tooNarrow,walkMap}=await read('clearance');
const {field}=await read('ambush/field');

function corridor(name,width,depth,dir,a,b) {
  const w=15,h=15,n=w*h,blocked=new Uint8Array(n),height=new Uint8Array(n);
  const point=(x,y)=>[{x,y},{x:y,y:x},{x:w-x,y},{x:y,y:h-x}][dir];
  for(let x=7-(depth-1)/2;x<=7+(depth-1)/2;x++)for(let y=0;y<h;y++){
    if(y>=7 && y<7+width)continue;
    const p=point(x+.5,y+.5),i=Math.floor(p.y)*w+Math.floor(p.x);
    blocked[i]=1;height[i]=y<7?a:b;
  }
  // Approach the left half of a two-tile street to exercise alignment.
  const from=point(2.5,7.5),to=point(12.5,7.5);
  const s=new Sim({w,h,ground:new Uint8Array(n),blocked,height,walls:[],buildings:[],
    props:[],rocks:[],sites:[],spawns:[],playerStart:from},[]);
  const u=['Warden','Kestrel','Bastion'].includes(name) ? s.mech(name,'player',from.x,from.y)
    : s.spawn({...from,group:'test',...(name.endsWith('tank') ?
      {type:'tank',tankClass:name==='tank'?undefined:name.split(' ')[0]}:{type:name})});
  u.face=u.pface=u.torso=u.ptorso=dir*Math.PI/2;
  return {s,u,from,to};
}

let cases=0;
for(const [name,size] of [['Kestrel',1],['Jackal',1],['Light tank',1],['tank',1],
  ['Warden',2],['Raider',2],['Bastion',3],['Warlord',3],['Heavy tank',3]]){
  for(const [gap,a,b] of [[0,3,3],[1,3,3],[1,1,1],[1,1,2],[1,3,1],[1,2,2],[1,0,0],[2,3,3],[2,1,1]]){
    for(const len of [1,5])for(let dir=0;dir<4;dir++){
      const id=[name,gap,a,b,len,dir].join('/'),{s,u,to}=corridor(name,gap,len,dir,a,b);
      const pass=gap===2 || (gap===1 && (size===1 || (size===2 && a===1 && b===1)));
      s.orderMove(u,to.x,to.y);
      assert.equal(!!u.path.length,pass,'plan '+id);
      let middle=Infinity;
      for(let i=0;i<500&&u.path.length;i++){
        s.walk(u);
        assert(!tooNarrow(s.map,u,u.x,u.y),'step '+id);
        if(Math.abs((dir%2?u.y:u.x)-7.5)<.25)middle=Math.min(middle,Math.abs((dir%2?u.x:u.y)-8));
      }
      assert.equal(s.dist(u,to)<.081,pass,'execute '+id);
      if(gap===2 && (size===3 || (size===2 && a===3)))assert(middle<.15,'center '+id+' '+middle);
      cases++;
    }
  }
}
console.log('Passed',cases,'directional clearance checks');

const {s,u,to}=corridor('Bastion',1,1,0,3,3);
const m=s.map,mid=7*m.w+7;
assert(!terrainStep(m,u,6.5,7.5,8.5,7.5)); // crossed without ending inside
assert(!terrainStep(m,u,6.5,7.5,7.5,8.5));
assert(!tooNarrow(m,u,6.5,6.5)); // hugging one wall is legal
assert.equal(m.blocked[mid],0);
assert.equal(walkMap(m,u).blocked[mid],1);
s.plan(u,{k:'move',x:7.5,y:7.5});
assert(!u.path.length && !u.queue?.length);
// Open an alternative two-tile street without advancing the clock.
for(const row of [3,4])m.blocked[row*m.w+7]=0;
s.orderAttackMove(u,to.x,to.y);
assert(u.path.some(p=>p.y<5));
const order=JSON.stringify(u.path);
s.orderMove(u,7.5,7.5);
assert.equal(u.order,'attackmove');
s.plan(u,{k:'move',x:7.5,y:7.5});
assert.equal(JSON.stringify(u.path),order);
for(let i=0;i<500&&u.path.length;i++)s.walk(u);
assert(s.dist(u,to)<.081);
const medium={kind:'mech',cls:'Medium'};
assert.equal(walkMap(m,medium).blocked[mid],1);
m.height[mid+m.w]=m.height[mid-m.w]=1;
assert.equal(walkMap(m,medium).blocked[mid],0);
assert.equal(walkMap(m,u).blocked[mid],1);
m.blocked[mid+m.w]=0;
assert.equal(walkMap(m,u).blocked[mid],0);
assert.equal(m.height[mid],0);
const docks=field();
assert(!tooNarrow(docks,u,18.5,27.5) && !tooNarrow(docks,u,19.5,28.5));
assert(tooNarrow(docks,u,22.5,14.5) && tooNarrow(docks,medium,22.5,14.5));
assert(!tooNarrow(docks,{kind:'mech',cls:'Light'},22.5,14.5));
console.log('Passed detours, queue, dynamic terrain and dockyard checks');

// A planned route and its worker copy must use the same detour. Simulate
// an old save containing the straight route that was legal before clearance.
{
  const {s,u,to}=corridor('Bastion',1,1,0,3,3);
  const {forecastAll}=await read('forecast');
  const {fromPlan,copyForPlan}=await read('intent');
  for(const row of [3,4])s.map.blocked[row*s.map.w+7]=0;
  s.mech('Kestrel','player',2.5,2.5);
  s.mech('Warden','player',2.5,12.5);
  s.orderMove(u,to.x,to.y);
  const workers=forecastAll(fromPlan(structuredClone(copyForPlan(s))));
  assert(workers[0].segs.some(p=>p.by<5));
  for(const p of workers[0].segs)assert(terrainStep(s.map,u,p.ax,p.ay,p.bx,p.by));
  const save=JSON.parse(s.save());
  save.units[0].path=[to];
  save.units[0].queue=[{k:'move',x:7.5,y:7.5}];
  assert(s.load(JSON.stringify(save)));
  const loaded=s.player[0];
  assert(!loaded.queue.length && loaded.path.some(p=>p.y<5));
  for(let i=0;i<500&&loaded.path.length;i++)s.walk(loaded);
  assert(s.dist(loaded,to)<.081);
  Object.assign(save.units[0],{x:7.5,y:7.5});
  assert(s.load(JSON.stringify(save)));
  const restored=s.player[0];
  assert(!tooNarrow(s.map,restored,restored.x,restored.y));
  assert.equal(restored.px,restored.x);
}
// The same restriction applies to retreats, live terrain edits, and pushes.
{
  const {s,u,to}=corridor('Warlord',1,1,0,3,3);
  const {S,ox,oy,cost}=s.flood(u,11,[]);
  assert.equal(cost[(7-oy)*S+12-ox],Infinity);
  s.map.blocked[mid-m.w]=0;
  s.orderMove(u,to.x,to.y);
  assert(u.path.length);
  s.map.blocked[mid-m.w]=1;
  for(let i=0;i<500&&u.path.length;i++)s.walk(u);
  assert(u.x<7 && !u.path.length);
  u.x=6.99;u.y=7.5;
  s.mech('Jackal','enemy',6.8,7.5);
  s.separate();
  assert(u.x<7);
}
// Exercise the actual tap handler. An invalid tap keeps an existing route,
// including in a mixed selection where only the scout can take the opening.
{
  const {game}=await import('./dead-air-world.mjs');
  const s=new game.AirMission().ex.s,[warden,scout,heavy]=s.player;
  const messages=[];
  const w=Object.assign(Object.create(game.World.prototype),{
    sim:s,selected:[heavy],paused:true,planned:new Set(),markers:[]
  });
  Object.defineProperty(w,'ui',{value:{toast:text=>messages.push(text)}});
  const gap={x:22.5,y:14.5};
  w.command('move',{x:19.5,y:25.5});
  const route=structuredClone(heavy.path);
  assert(route.some(p=>Math.abs(p.x-19)<.01 && p.y>=27 && p.y<29));
  w.command('move',gap);
  assert.deepEqual(heavy.path,route);
  assert.equal(messages.at(-1),'Too narrow for Bastion');
  assert.equal(w.markers.at(-1).c,0xff5a36);
  w.selected=[warden];w.command('attackmove',gap);
  assert(!warden.path.length && !w.planned.has(warden));
  w.selected=[heavy,scout];w.command('move',gap);
  assert.deepEqual(scout.dest,gap);
  assert.deepEqual(heavy.path,route);
}
console.log('Passed forecast, save, retreat, push, live obstruction and mixed-selection checks');
