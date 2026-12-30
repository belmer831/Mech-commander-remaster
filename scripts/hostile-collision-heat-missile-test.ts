const assert = (ok: unknown, message = 'gameplay assertion failed') => { if (!ok) throw new Error(message); };
import { Sim, DT, OVERHEAT, CHASSIS, ABILITY } from '../src/sim';
import { forecast } from '../src/forecast';
import type { GameMap } from '../src/map';
const point=(x:number,y:number)=>({x,y});
function fresh(kind:'tank'|'Raider'='tank') {
  const w=18,h=12, map:GameMap={w,h,ground:new Uint8Array(w*h),blocked:new Uint8Array(w*h),height:new Uint8Array(w*h),walls:[],buildings:[],props:[],rocks:[],playerStart:point(3.5,5.5),spawns:[{type:kind,x:8.5,y:5.5,group:'test'}],sites:[],reveal:true};
  const sim=new Sim(map), u=sim.player[0], enemy=sim.enemies[0];
  for(const o of sim.player.slice(1)) o.alive=false;
  for(const o of sim.units) { o.weapons=[]; o.beh=null; o.watch=null; }
  sim.updateVision();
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
  for (const [heat, eligible] of [[69,false],[70,true],[92,true],[100,true],[119.9,true],[120,false]] as const) {
    u.heat = heat;
    assert(sim.canVent(u) === eligible, 'vent window changed');
  }
  // Wait still silences weapons, but grants no extra cooling.
  u.heat = 110;
  sim.setHeld(u, true);
  sim.step();
  assert(u.hot && sim.canVent(u) && Math.abs(u.heat - (110 - sim.cooling(u)*DT*OVERHEAT.passive)) < 1e-6, 'held overfill');
  sim.setHeld(u, false);
  u.heat = 119;
  assert(sim.ventHeat(u), 'vent failed to activate');
  const duration = u.shutdown;
  const startX = u.x;
  if (torso === 1) assert(Math.abs(duration - 3) < 1e-6, 'undamaged vent should last three seconds');
  assert(Math.abs(duration - OVERHEAT.ventSecs * u.sink / sim.cooling(u)) < 1e-6, 'vent duration');
  const ventTicks = Math.ceil(duration / DT - 1e-9);
  for (let tick=0; tick<ventTicks; tick++) {
    const before = u.heat;
    assert(u.shutdown > 0, 'vent ended early');
    sim.step();
    assert(u.x === startX && u.heat <= before && u.heat >= 0, 'vent motion or heat');
  }
  assert(u.heat === 0 && u.shutdown === 0 && !u.hot && u.ventFrom === undefined, 'vent did not clear');
  sim.step();
  assert(u.x > startX && u.ventCD! > 0, 'resume or cooldown');
  u.heat = 80;
  assert(!sim.ventHeat(u), 'vent ignored cooldown');
  u.heat = 120;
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
  const spotter=sim.mech('Bastion','player',1.5,1.5);
  const weapon=spotter.weapons.find(w=>w.kind==='missile')!;
  const old = Math.random;
  const results: number[] = [];
  try {
    for (const frac of [0,.5,1]) {
      let seed = 123;
      Math.random = () => ((seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296);
      enemy.x = u.x + weapon.min + frac*(weapon.range-weapon.min);
      enemy.hp = enemy.maxHp = 1e8;
      // The missile's maximum range exceeds the shooter's sight.
      spotter.x=enemy.x-1; spotter.y=enemy.y-2;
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

// Direct, clamped and queued jumps use the same radius as the Plan ring.
const reach = ABILITY.jump.range;
assert(reach === 8 && ABILITY.jump.desc.includes('8 tiles'), 'Kestrel jump range and tooltip');
function jumpTest() {
  const {sim, enemy, map} = fresh();
  const u = sim.player[1];
  sim.player[0].alive = false;
  u.alive = true;
  u.x = 3.5; u.y = 5.5;
  enemy.x = 16.5; enemy.y = 10.5;
  sim.enemyAI = () => {};
  return {sim, u, map, enemy};
}
{
  const {sim,u} = jumpTest();
  u.heat = OVERHEAT.full;
  assert(!sim.checkHeat(u) && sim.canVent(u), 'full bar must still allow Vent');
  assert(sim.useAbility(u, 8.5, 5.5), 'jump at full heat');
  for (let i=0; i<40 && !u.shutdown; i++) sim.step();
  assert(!u.jump && u.shutdown > 0 && !sim.canVent(u), 'jump should exhaust the margin on landing');
}
{
  const {sim, u, map, enemy} = jumpTest();
  enemy.alive = false; // keep the full circle clear for the bearing sweep
  map.h = map.w;
  map.blocked = new Uint8Array(map.w * map.h);
  u.x = 8.37; u.y = 8.64;
  for (let degree = 0; degree < 360; degree++) {
    const a = degree * Math.PI / 180;
    const edge = point(u.x + reach * Math.cos(a), u.y + reach * Math.sin(a));
    const pad = sim.abilityTarget(u, u.x + 10 * Math.cos(a), u.y + 10 * Math.sin(a));
    assert(pad.ok && sim.dist(pad, edge) < 1e-6, 'ring drift at ' + degree);
  }
}
for (const [dx, dy] of [[reach, 0], [reach * Math.SQRT1_2, reach * Math.SQRT1_2], [7.5, 0], [2.35, -1.1], [9, -3]]) {
  const {sim, u} = jumpTest();
  const scale = Math.min(1, reach / Math.hypot(dx, dy));
  const want = point(u.x + dx * scale, u.y + dy * scale);
  const target = sim.abilityTarget(u, u.x + dx, u.y + dy);
  assert(target.ok && sim.dist(target, want) < 1e-6, 'jump preview drift');
  assert(sim.useAbility(u, u.x + dx, u.y + dy));
  for (let i = 0; i < 30 && u.jump; i++) sim.step();
  assert(!u.jump && sim.dist(u, want) < 1e-6, 'jump landing drift');
}
for (const obstacle of ['wall', 'enemy', 'ally', 'midair']) {
  const {sim, u, enemy, map} = jumpTest();
  const start = point(u.x, u.y);
  const edge = point(u.x + reach, u.y);
  if (obstacle === 'wall') map.blocked[Math.floor(edge.y) * map.w + Math.floor(edge.x)] = 1;
  if (obstacle === 'enemy') Object.assign(enemy, edge);
  if (obstacle === 'ally') {
    const ally = sim.player[0]; ally.alive = true;
    sim.orderMove(ally, edge.x, edge.y);
  }
  const pad = sim.abilityTarget(u, edge.x, edge.y);
  assert(pad.ok && sim.useAbility(u, edge.x, edge.y));
  if (obstacle === 'midair') Object.assign(enemy, edge);
  for (let i = 0; i < 30 && u.jump; i++) sim.step();
  assert(!u.jump && sim.dist(u, start) <= reach + 1e-6, 'fallback exceeds jump ring');
  assert(sim.dist(u, edge) >= .9, 'occupied pad');
  if (obstacle !== 'midair') assert(sim.dist(u, pad) < 1e-6, 'fallback drift');
}
{
  const {sim, u, map} = jumpTest();
  map.blocked.fill(1);
  map.blocked[5 * map.w + 3] = 0;
  assert(!sim.useAbility(u, 10.5, 5.5) && !u.abT && !u.heat, 'spent jets on invalid target');
}
{
  const {sim, u} = jumpTest();
  sim.orderMove(u, 6.5, 5.5);
  sim.plan(u, {k:'ability', x:14.5, y:5.5});
  const arc = forecast(sim, u).segs.find(seg => seg.arc);
  assert(arc && Math.abs(arc.bx - 14.5) < .08, 'Plan forecast missed the eighth tile');
  for (let i = 0; i < 100 && !u.jump; i++) sim.step();
  assert(u.jump && Math.abs(u.jump.tx - 14.5) < .08, 'queued jump used wrong takeoff point');
}
{
  const {sim, enemy} = fresh();
  const b = sim.player[2]; b.alive = true;
  enemy.alive = false;
  const gun = CHASSIS.Bastion.weapons()[0];
  b.weapons = [gun]; gun.t = 20; gun.rate = 1;
  assert(sim.useAbility(b) && b.over === 8 && b.abT === 26, 'Overcharge settings');
  for (let tick = 0; tick < 8 / DT - 1; tick++) sim.step();
  assert(b.over === DT, 'Overcharge ended early');
  sim.step();
  assert(!b.over && Math.abs(gun.t - 4) < 1e-6, 'expected eight seconds of double reload');
  sim.step();
  assert(Math.abs(gun.t - (4 - DT)) < 1e-6, 'normal reload did not resume');
}
console.log('PASS: exact jump targets, range, obstacles, reservations, queued jump and eight-second Overcharge.');

// The pickup has a radius. Feedback belongs at the gear, even for a mech
// collecting several different drops in a single tick.
{
  const {sim,u} = fresh();
  sim.crates = [
    { id: 41, x: u.x + 1, y: u.y, v: 10 },
    { id: 42, x: u.x, y: u.y - 1, v: 25 },
  ];
  sim.updateMission();
  sim.updateMission();
  const events = sim.events.filter(e => e.e === 'salvage');
  assert(events.length === 2 && sim.salvage === 35 && sim.crates.length === 0, 'award each pickup once');
  assert(events[0].x === u.x + 1 && events[0].y === u.y && events[0].v === 10, 'first pickup location and value');
  assert(events[1].x === u.x && events[1].y === u.y - 1 && events[1].v === 25, 'second pickup location and value');
}
