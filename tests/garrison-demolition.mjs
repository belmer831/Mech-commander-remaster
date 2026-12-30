import assert from 'node:assert/strict';
import {runnerImport} from 'vite';

const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim}=await load('sim');
const {TUTS,tutSquad,setupTut}=await load('tutorials');
const {copyForPlan,fromPlan}=await load('intent');
const {Structure}=await load('demolition/fracture');
const {FacadeCombat}=await load('demolition/combat');
const {toScreen}=await load('iso');

// Start in the actual rescue, using normal loadouts, cooldowns and ranges.
// Each test surface replaces only the pixel mask with a solid rectangle.
function rescue(save){
  const t=TUTS.tut1,s=new Sim(t.map(),tutSquad(t)),st={};
  setupTut(s,t,st);
  if(save)assert(s.load(save));
  const [k,b]=s.player;
  const structure=(name,kind,foot,width,height,building)=>new Structure({name,kind,foot,building,
    x:foot.x-width/2,y:foot.y-height,width,height,contains:(x,y)=>x>=0&&y>=0&&x<width&&y<height});
  const building=s.map.buildings[5];
  const block=structure('Block 06','block',toScreen(building.x+building.w,building.y+building.d),128,146,building);
  const barrier=structure('Barrier','cover',toScreen(13,44),64,86);
  const tower=structure('Tower','tower',toScreen(6,41),180,280);
  const impacts=[];
  const find=key=>[block,barrier,tower].find(t=>key===t.site.name);
  const combat=s.facades=new FacadeCombat(s,find,(hit,d)=>impacts.push({...hit,d}));
  if(s.savedDistrict)combat.restore(s.savedDistrict,()=>{});
  const run=(until,limit=900)=>{
    while(!until() && limit-->0){s.step();s.events.length=0;}
    assert(until(),'no progress in '+s.time.toFixed(1)+'s');
  };
  return {s,k,b,block,building,barrier,tower,combat,impacts,run};
}
const at={x:64,y:48};
{
  const {s,k,b,combat,block,building,impacts,run}=rescue();
  assert(combat.assign([k],block,at));
  assert.equal(k.fire.b,building);
  const prompt=TUTS.tut1.coach(s,{paused:true,selected:[k]},3,{part:3,phase:'approach'});
  assert.equal(prompt.btn,'mode','an explicit wall order must allow Execute during the guided rescue');
  assert.equal(prompt.step,'structure');
  assert.equal(k.fire.y,42.5,'aim at the near cell of the long building');
  assert.equal(k.fire.surface.marker.y,block.site.y+at.y);
  k.holdFire=true;
  for(let i=0;i<30;i++)s.step();
  assert(!impacts.length);
  k.holdFire=false;
  run(()=>impacts.length>=2);
  assert(k.heat>0 && k.weapons.some(w=>w.t>0));
  assert.equal(impacts[0].kind,'energy');
  assert.deepEqual(impacts[0].point,at);
  assert.notDeepEqual(impacts[1].point,at);
  assert(building.hp<building.maxHp && !block.breached);
  const hp=building.hp;
  const plan=fromPlan(structuredClone(copyForPlan(s)));
  for(let i=0;i<50;i++)plan.step();
  assert.equal(building.hp,hp);
  const restored=rescue(s.save());
  assert.equal(restored.block.integrity,block.integrity);
  assert.deepEqual(restored.k.fire.surface,k.fire.surface);
  assert.equal(restored.k.fire.b,restored.building);
  assert.deepEqual(restored.block.save(),block.save());
  assert(!restored.impacts.length);
  restored.run(()=>restored.impacts.length>0);

  assert(combat.assign([b],block,{x:90,y:90}));
  run(()=>s.projs.some(p=>p.surface));
  const rack=s.projs.filter(p=>p.surface);
  assert(rack.length>1 && rack.some(p=>p.delay>0));
  assert.equal(new Set(rack.map(p=>p.surface.end.x)).size,rack.length);
  s.orderStop(b);
  run(()=>impacts.some(p=>p.kind==='missile'));
  assert(!b.fire,'a launched projectile should not restore its old order');
  run(()=>!building.alive,2600);
  assert(!block.standing && !k.fire && !s.map.blocked[42*s.map.w+13]);
  assert.equal(impacts.filter(h=>h.d.collapsed).length,1);
  const after=rescue(s.save());
  assert(!after.block.standing && !after.building.alive);
}
{
  const {s,k,b,barrier,tower,combat,run,impacts}=rescue();
  const cell=43*s.map.w+12;
  assert(s.map.height[cell]>0);
  assert(combat.assign([k],barrier,{x:30,y:31}));
  run(()=>!barrier.standing);
  assert(!s.map.height[cell] && !s.map.blocked[cell] && !k.fire);
  const next=rescue(s.save());
  assert(!next.s.map.blocked[cell] && !next.barrier.standing);
  const grid=s.map.blocked.slice();
  assert(combat.assign([b],tower,at));
  assert.equal(b.fire.b,null);
  run(()=>impacts.some(i=>i.target===tower),800);
  assert.deepEqual(s.map.blocked,grid);
  s.orderMove(b,22,43);
  assert(!b.fire);
}
{
  // Even with the facade renderer attached, ordinary building damage,
  // blast chains and shots aimed at coordinates cannot start demolition.
  const {s,k,b,block,combat,building,impacts}=rescue();
  assert(!combat.assign([s.enemies[0]],block,at));
  assert(!combat.assign([],block,at));
  assert(s.hitBuilding(13.5,41.5,7,'enemy'));
  assert.equal(building.hp,building.maxHp-7);
  s.explode(building.x+building.w/2,building.y+building.d/2,1,5,'player');
  assert.equal(building.hp,building.maxHp-12);
  assert(combat.assign([k],block,at));
  s.orderStop(k);
  assert(!k.fire);
  assert(combat.assign([k],block,at));
  s.orderFire(k,17.5,41.5);
  assert(!k.fire.surface && !k.fire.b);
  s.fire(k,k.weapons.find(w=>w.kind==='energy'),k.fire.x,k.fire.y,null);
  assert(s.events.some(e=>e.e==='beam' && !e.surface));
  s.orderFire(b,13.5,41.5);
  assert.equal(b.fire.b,building);
  s.fire(b,b.weapons.find(w=>w.kind==='missile'),b.fire.x,b.fire.y,null);
  assert(s.projs.length && s.projs.every(p=>!p.surface));
  assert(s.hitBuilding(13.5,41.5,building.hp,'enemy'));
  assert(!building.alive && !combat.assign([k],block,at));
  assert.equal(impacts.length,0);
  assert.equal(block.integrity,1);
  assert.equal(combat.save(),undefined);
  assert(!('district' in JSON.parse(s.save())));
}
{
  // A previously targeted facade does not subscribe to later hits.
  const {s,k,block,combat,impacts,run}=rescue();
  assert(combat.assign([k],block,at));
  run(()=>impacts.length>0);
  const before=block.save(), count=impacts.length;
  const enemy=s.enemies[0];
  s.orderAttack(k,enemy);
  assert(!k.fire);
  s.fire(k,k.weapons.find(w=>w.kind==='energy'),enemy.x,enemy.y,enemy);
  assert(!s.events.some(e=>e.e==='beam' && e.surface));
  assert(s.hitBuilding(13.5,41.5,5,'player'));
  assert(s.hitBuilding(13.5,41.5,5,'enemy'));
  assert.equal(impacts.length,count);
  assert.deepEqual(block.save(),before);
}
console.log('Garrison rescue: explicit targeting, ordinary orders, crossfire, heat, saves, movement, terrain and forecasts passed.');
