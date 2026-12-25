const assert = (ok: unknown, message = 'gameplay assertion failed') => { if (!ok) throw new Error(message); };
import { Sim, DT, OVERHEAT } from '../src/sim';
import type { GameMap } from '../src/map';
const point=(x:number,y:number)=>({x,y});
function fresh(kind:'tank'|'Raider'='tank') {
  const w=18,h=12, map:GameMap={w,h,ground:new Uint8Array(w*h),blocked:new Uint8Array(w*h),height:new Uint8Array(w*h),walls:[],buildings:[],props:[],rocks:[],playerStart:point(3.5,5.5),spawns:[{type:kind,x:8.5,y:5.5,group:'test'}],sites:[],reveal:true};
  const sim=new Sim(map), u=sim.player[0], enemy=sim.enemies[0];
  for(const o of sim.player.slice(1)) o.alive=false;
  for(const o of sim.units) { o.weapons=[]; o.beh=null; o.watch=null; }
  return {sim,u,enemy,map};
}
function walk(sim:Sim,u:ReturnType<typeof fresh>['u'],e:ReturnType<typeof fresh>['enemy'],ticks:number) {
  for(let i=0;i<ticks;i++) {
    if(u.path.length) sim.walk(u);
    else if(u.loop?.length) sim.lap(u);
    sim.separate();
    assert(sim.dist(u,e)>=u.radius+e.radius-1e-5,'no hostile overlap');
  }
}
for(const kind of ['tank','Raider'] as const) {
  // Direct move orders stop on approach side and do not displace the enemy.
  {const {sim,u,enemy}=fresh(kind); sim.orderMove(u,enemy.x,enemy.y);walk(sim,u,enemy,300);
   assert(u.x>3.5 && u.x<enemy.x && sim.dist(u,enemy)<1.7);assert(enemy.x === 8.5 && enemy.y === 5.5, 'enemy displaced');}
  // The path detours around enemies and reaches a point beyond them.
  {const {sim,u,enemy}=fresh(kind); sim.orderMove(u,13.5,5.5);walk(sim,u,enemy,500);
   assert(sim.dist(u,point(13.5,5.5))<.1,'detour reaches goal');assert(enemy.x === 8.5 && enemy.y === 5.5, 'enemy displaced');}
  // A patrol planned before contact will re-route when a unit enters its path.
  {const {sim,u,enemy}=fresh(kind);enemy.y=9.5;sim.orderMove(u,13.5,5.5);sim.loopFrom(u,0);enemy.y=5.5;
   let furthest=u.x;for(let i=0;i<700;i++){walk(sim,u,enemy,1);furthest=Math.max(furthest,u.x);}
   assert(furthest>13.3 && u.loop?.length,'patrol detours and remains active');assert(enemy.x === 8.5 && enemy.y === 5.5, 'enemy displaced');}
  // A solid one-tile passage with an enemy in the way cannot be forced open.
  {const {sim,u,enemy,map}=fresh(kind);for(let x=0;x<map.w;x++)for(let y=0;y<map.h;y++)if(y!==5)map.blocked[y*map.w+x]=1;
   sim.orderMove(u,13.5,5.5);walk(sim,u,enemy,500);assert(u.x<enemy.x && u.x>6);assert(enemy.x === 8.5 && enemy.y === 5.5, 'enemy displaced');}
}

// Exercise the full tick loop with an enemy entering an existing patrol.
// Keep its position fixed after entry to isolate collision from AI pursuit.
for (const kind of ['tank', 'Raider'] as const) {
  const {sim, u, enemy} = fresh(kind);
  enemy.y = 9.5;
  enemy.active = true;
  enemy.held = true;
  sim.enemyAI = () => {}; // freeze pursuit and retargeting for this fixture
  sim.orderMove(u, 13.5, 5.5);
  sim.loopFrom(u, 0);
  enemy.x = 8.25;
  enemy.y = 5.5;
  let crossed = false, returned = false;
  for (let tick = 0; tick < 500; tick++) {
    sim.step();
    if (u.x > 13.3) crossed = true;
    if (crossed && u.x < 3.7) returned = true;
    assert(sim.dist(u, enemy) >= u.radius + enemy.radius - 1e-6, 'patrol contact');
    assert(enemy.x === 8.25 && enemy.y === 5.5, 'patrol displaced opponent');
  }
  assert(returned && u.loop?.length, 'patrol must complete both legs');
}
{
  const {sim,u,enemy} = fresh();
  enemy.alive = false;
  sim.orderMove(u, enemy.x, enemy.y);
  for (let t=0; t<120; t++) sim.step();
  assert(sim.dist(u,enemy) < .1, 'destroyed enemy still blocks movement');
}
for (const torso of [1, .5]) {
  const {sim,u,enemy} = fresh();
  enemy.alive = false;
  u.parts!.t.hp *= torso;
  sim.orderMove(u, 12.5, 5.5);
  for (const [heat, eligible] of [[69,false],[70,true],[91.9,true],[92,false]] as const) {
    u.heat = heat;
    assert(sim.canVent(u) === eligible, 'vent window changed');
  }
  u.heat = 81;
  assert(sim.ventHeat(u), 'vent failed to activate');
  const duration = u.shutdown;
  const startX = u.x;
  assert(Math.abs(duration - OVERHEAT.ventSecs * u.sink / sim.cooling(u)) < 1e-6, 'vent duration');
  for (let tick=0; tick<200 && u.shutdown>0; tick++) {
    const before = u.heat;
    sim.step();
    assert(u.x === startX && u.heat <= before && u.heat >= 0, 'vent motion or heat');
  }
  assert(u.heat === 0 && u.shutdown === 0 && !u.hot && u.ventFrom === undefined, 'vent did not clear');
  sim.step();
  assert(u.x > startX && u.ventCD! > 0, 'resume or cooldown');
  u.heat = 80;
  assert(!sim.ventHeat(u), 'vent ignored cooldown');
  u.heat = 100;
  sim.step();
  const stoppedAt = u.x;
  const expected = OVERHEAT.secs * u.sink / sim.cooling(u);
  assert(u.heat === 100 && u.ventFrom === undefined && Math.abs(u.shutdown - expected) < 1e-6, 'forced shutdown duration');
  const ticks = Math.ceil(expected / DT - 1e-9);
  for (let tick = 0; tick < ticks; tick++) {
    const before = u.heat;
    sim.step();
    assert(u.x === stoppedAt && u.heat < before && u.heat >= 0, 'shutdown motion or heat');
    if (tick + 1 < ticks) assert(u.shutdown > 0 && u.heat > 0, 'shutdown ended early');
  }
  assert(u.heat === 0 && u.shutdown === 0 && !u.hot, 'forced shutdown did not clear heat');
  sim.step();
  assert(u.x > stoppedAt, 'movement did not resume after shutdown');
}

// Use actual projectile impacts and a repeatable stream of complete salvos.
{
  const {sim,u,enemy} = fresh();
  const weapon = sim.mech('Bastion','player',1.5,1.5).weapons.find(w=>w.kind==='missile')!;
  const old = Math.random;
  const results: number[] = [];
  try {
    for (const frac of [0,.5,1]) {
      let seed = 123;
      Math.random = () => ((seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296);
      enemy.x = u.x + weapon.min + frac*(weapon.range-weapon.min);
      enemy.hp = enemy.maxHp = 1e8;
      sim.updateVision();
      assert(sim.weaponStatus(u,weapon,enemy)==='ok','legal range rejected');
      let hits = 0, shots = 0, wild = 0;
      for (let i=0; i<2000; i++) {
        sim.fire(u,weapon,enemy.x,enemy.y,enemy);
        assert(sim.projs.filter(p=>p.sidewinder).length <= 1,'multiple outliers');
        for (const p of sim.projs) {
          const hp = enemy.hp;
          p.t=p.dur; p.delay=0;
          sim.moveProj(p);
          if (p.sidewinder) { wild++; continue; }
          shots++;
          if (enemy.hp < hp) hits++;
        }
        sim.projs=[]; sim.events=[];
      }
      assert(wild>540 && wild<820,'unexpected Sidewinder frequency');
      results.push(hits/shots);
    }
  } finally { Math.random=old; }
  console.log('SRM6 ordinary hit rates (%)',results.map(rate=>(rate*100).toFixed(2)));
  assert(results[0]>.9 && results[0]+.01<results[1] && results[1]+.01<results[2], 'range must affect hits');
}
console.log('PASS: direct orders, detours, patrol laps, corridor, wrecks, vent, restart, shutdown, missile hits.');
