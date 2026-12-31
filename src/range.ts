// Only the exercise recipe belongs to the player. The simulated squad is disposable.
import { campaign, maxArmor, type RosterMech } from './campaign';
import { BASTION_START, HARDPOINTS, PC14 } from './items';
import { MW, MH } from './iso';
import type { GameMap, Spawn } from './map';
import { RELAY } from './radar';
import { CHASSIS, REAR, type Sim } from './sim';

export const courses = {
  range: { name: 'Gunnery', title:'Gunnery range', target:'turret', live:false },
  cover: { name: 'Cover', title:'Cover drill', target:'tank', live:true },
  flank: { name: 'Flank', title:'Flank drill', target:'Warlord', live:true },
} as const;
export const targetNames = { roost:'Roost', turret:'Turret', tank:'Light tank', heavy:'Heavy tank', Jackal:'Jackal', Raider:'Raider', Warlord:'Warlord', radar:RELAY.name } as const;
export type Target = keyof typeof targetNames;
export const targetIds=Object.keys(targetNames).filter(id=>id!=='roost') as Target[];
export const MAX_ENEMIES=8;
type Course = keyof typeof courses;
type Scenario = { name:string; course:Course; tip:string; waves:Target[][] };
export const scenarios = {
  sentry: {name:'Sentry Line', course:'range', tip:'Cut down the light tank, then close on the two turrets from one side.',
    waves:[['tank','turret','turret']]},
  radar: {name:'Cut the Signal', course:'range', tip:'Turrets on striped tiles aim better. Destroy a post to cut one link or the dish to cut both.',
    waves:[['radar','turret','turret']]},
  column: {name:'Armor Column', course:'cover', tip:'Break the first pair behind cover. Save a flanking route for the heavy tanks.',
    waves:[['tank','tank'],['tank','heavy','heavy']]},
  last: {name:'Last Stand', course:'flank', tip:'Protect your flank against the Jackals. Keep enough armor to face the Warlord.',
    waves:[['tank','Jackal','Jackal'],['heavy','Raider'],['Warlord','Jackal']]},
  roost: {name:'The Roost', course:'range', tip:'Destroy the Roost to stop launches. Use lasers or autocannons to intercept H3s.',
    waves:[['roost']]},
} satisfies Record<string,Scenario>;
export type ScenarioId = keyof typeof scenarios;
export const scenarioIds=Object.keys(scenarios) as ScenarioId[];
// Fixed simulator builds stay available independently of inventory and research.
export const roostBuilds = {
  kestrel:{chassis:'Kestrel', label:'Kestrel', weapons:'Twin lasers', loadout:HARDPOINTS.Kestrel.stock},
  warden:{chassis:'Warden', label:'Warden', weapons:'Laser, autocannon & SRM', loadout:HARDPOINTS.Warden.stock},
  bastion:{chassis:'Bastion', label:'Bastion AC', weapons:'Twin autocannons & LRM', loadout:['ac','ac','lrm']},
  missiles:{chassis:'Bastion', label:'Bastion LRM', weapons:'Long-range missiles only', loadout:BASTION_START},
} as const;
export type RoostBuild=keyof typeof roostBuilds;
export const roostIds=Object.keys(roostBuilds) as RoostBuild[];
export type Exercise = { solo?:RoostBuild; course:Course; targets:Target[]; live:boolean; trial:boolean; fog:boolean; waves?:number; mission?:ScenarioId; watch?:boolean; rings?:boolean; fieldTest?:boolean };
export function missionExercise(mission:ScenarioId):Exercise {
  const {course,waves}=scenarios[mission];
  return {mission, course, targets:[...waves[0]], live:true, trial:!canFieldSquad(), fog:false};
}
export function opposition(c:Exercise):Target[][] {
  return c.mission ? scenarios[c.mission].waves :
    Array.from({length:c.waves??1},()=>[...c.targets]);
}
export function waveNames(wave:Target[]) {
  return [...new Set(wave)].map(id=>{
    const n=wave.filter(t=>t===id).length;
    return (n>1?n+'× ':'')+targetNames[id];
  }).join('  ·  ');
}
export function rangeName(c:Exercise) {
  return c.mission ? scenarios[c.mission].name : courses[c.course].title;
}
let selected:Exercise | undefined;
export function canFieldSquad() { return campaign().roster.some(m=>m.loadout.some(Boolean)); }
export function fieldTest():Exercise|undefined {
  if(!campaign().roster.some(m=>m.chassis==='Bastion' && m.loadout[2]===PC14.id))return;
  return {course:'range', targets:['Warlord'], trial:false, live:true, fog:false, fieldTest:true};
}
export function defaultExercise():Exercise {
  const course = campaign().roster.length===3 ? 'flank' : 'range';
  const { target,live }=courses[course];
  return { course, targets:[target], live, trial:!canFieldSquad(), fog:false };
}
export function exercise():Exercise {
  const config = selected ?? defaultExercise();
  return canFieldSquad() ? config : {...config, trial:true};
}
// Edits stay in the dialog until Start. Cancelling must not change the active formation.
export function practiceDraft(resume:boolean):Exercise {
  if(resume || (selected&&!selected.mission)){
    const c=exercise();
    // Keep a training squad for retries, but use the latest garage on a fresh visit.
    if(!c.mission)return {...c,trial:resume?c.trial:!canFieldSquad(),fieldTest:undefined,rings:undefined,targets:[...c.targets]};
  }
  return {...defaultExercise(),targets:[],live:true};
}
export function selectExercise(config?: Exercise) {
  selected=config && {...config,targets:[...config.targets]};
}

export function practiceSquad(config=exercise()):RosterMech[] {
  if(config.mission==='roost' && config.solo){
    const {chassis,loadout}=roostBuilds[config.solo];
    return [{chassis,loadout:[...loadout],armor:{...CHASSIS[chassis].parts}}];
  }
  // Watch needs one repeatable moving target. Fight on the same map uses the garage.
  if (config.trial || (config.mission==='radar' && config.watch)) return (config.mission==='radar' ? ['Warden'] as const : ['Warden','Kestrel','Bastion'] as const).map(chassis=>({
    chassis, loadout:[...HARDPOINTS[chassis].stock], armor:{...CHASSIS[chassis].parts},
  }));
  // Copy combat data only. Depot repair flags would keep an owned mech off the field.
  return campaign().roster.map(m=>({chassis:m.chassis, loadout:[...m.loadout], beh:m.beh && {...m.beh}, armor:{...maxArmor(m)}}));
}

// The review opens in Plan with real contacts and a standing order.
// Let the ordinary AI pick locks so the target card and the tether agree.
export function stageRingReview(sim:Sim) {
  const [lead,scout,heavy]=sim.player;
  const [raider,tank]=sim.enemies;
  for (const [u,x,y] of [[lead,30.5,30.5],[scout,30.5,33.5],[heavy,33.5,30.5]] as const) {
    u.x=u.px=x; u.y=u.py=y;
  }
  lead.face=lead.pface=-.27;
  lead.torso=lead.ptorso=Math.atan2(raider.y-lead.y,raider.x-lead.x);
  for (const enemy of [raider,tank]) {
    enemy.active=true;
    enemy.face=enemy.pface=enemy.torso=enemy.ptorso=Math.atan2(lead.y-enemy.y,lead.x-enemy.x);
  }
  sim.updateVision();
  lead.post={x:lead.x,y:lead.y};
  sim.orderAttack(lead,raider);
  for (const enemy of [raider,tank]) {
    sim.enemyAI(enemy,sim.player.filter(u=>sim.hasContact(enemy,u)));
  }
}

export function instructions(c:Exercise) {
  if(c.mission==='roost' && c.solo==='missiles')return 'Missiles can’t hit H3s. Target the Roost to stop launches.';
  if(c.fieldTest) return 'Tap Execute. Bastion will close in and charge the PC‑14.';
  if(c.rings) return 'Tap the tank to switch targets. Hold Fire stops your blue line.';
  if(c.watch) return 'Stripes boost enemy aim. Tap a station to toggle it.';
  if(c.mission) return scenarios[c.mission].tip;
  if(c.live && c.targets.includes('radar')) return 'Enemies on striped tiles lead moving targets and shoot more accurately.';
  if(c.fog) return 'Scout ahead or ping the far camp to locate the enemy.';
  if(!c.live) return 'Targets hold fire. Tap one to plan your approach, then Execute.';
  if(c.course==='cover') return 'Use the barriers to approach. The enemy holds until contact.';
  if(c.course==='flank' && c.targets.some(t=>t!=='turret')) return `Use the side lanes. Rear hits on tanks and mechs deal ${REAR}× damage.`;
  return 'Plan your approach. The enemy holds until they spot you or take a hit.';
}

export const MIN = 18, MAX = 39;
// Two extra rows on each side keep the entire hub footprint on the platform.
export const rangeBounds=(c:Exercise)=>c.mission==='radar'
  ? {min:MIN-2, limit:MAX+2} : {min:MIN, limit:MAX};
export function makeRange(c:Exercise):GameMap {
  const w=MW, h=MH, n=w*h;
  const ground = new Uint8Array(n), blocked=new Uint8Array(n).fill(1), height=new Uint8Array(n), island=new Uint8Array(n);
  const walls:GameMap['walls']=[];
  // A cut-corner platform. The edges in the hologram are the actual movement limits.
  const {min,limit}=rangeBounds(c), center=(min+limit-1)/2;
  for(let y=min;y<limit;y++) for(let x=min;x<limit;x++) {
    if (Math.abs(x-center)+Math.abs(y-center)>limit-min-5) continue;
    blocked[y*w+x]=0;
    island[y*w+x]=1;
  }
  function wall(x:number,y:number,h:1|2) {
    if(blocked[y*w+x]) return;
    blocked[y*w+x]=1; height[y*w+x]=h;
    walls.push({x,y,h});
  }
  function pair(x:number,y:number,h:1|2) {
    wall(x,y,h); wall(y,x,h);
  }
  const flank=c.course==='flank', cover=c.course==='cover', custom=!c.mission;
  const relay=c.mission==='radar', roost=c.mission==='roost';
  if(c.rings) {
    wall(29,30,2);
    pair(31,25,2); pair(32,25,2);
    pair(34,28,1);
  } else if(roost){
    pair(27,23,1); pair(28,23,1); pair(29,23,2);
    pair(32,27,1); pair(33,27,1); pair(34,27,2);
  } else if(flank) {
    for(let i=custom?26:24;i<=29;i++) pair(i,22,2);
    for(let i=28;i<=32;i++) pair(i,26,2);
    pair(29,28,1); pair(30,28,1); if(custom)pair(25,24,1);else pair(24,23,1);
  } else if(cover) {
    pair(29,28,1); pair(30,28,1); pair(30,27,1);
    pair(28,25,2); pair(29,25,2); pair(30,25,2);
    pair(26,23,1); pair(27,23,1); pair(33,29,2);
  } else if(!relay) {
    pair(29,24,1); pair(30,24,1); pair(31,24,2);
    pair(32,26,1); pair(33,26,1);
  }
  // Scored maps keep their starting positions. In practice the closest starting lanes are
  // over 15 tiles apart, beyond every gun, missile and automatic attack radius.
  const offset=(flank||cover)?0:1;
  const a=flank?32.5:31.5, b=flank||cover?25.5:26.5;
  const playerStart=c.rings?{x:30.5,y:30.5}:roost?{x:31.5,y:31.5}:relay?{x:37.5,y:37.5}:custom?{x:34.5,y:34.5}:{x:a-offset,y:a+offset};
  const practiceCamp=c.rings?{x:26,y:26}:custom?{x:23.5,y:23.5}:undefined;
  const {x,y}=practiceCamp??(roost?{x:25.5,y:25.5}:relay?{x:24.5,y:24.5}:{x:b+offset,y:b-offset});
  const rangeWaves=opposition(c).map((wave,n)=>wave.map((target,i):Spawn=>{
    // Five front positions and three more in a second rank. Keep clear of
    // the side barriers on all three terrains, even for a full formation.
    const lane=custom ? (wave.length===2 ? (i===0?-.9:.9) : [0,-1.5,1.5,-3,3,0,-2,2][i]) : [0,-1,1][i];
    const back=custom&&i>=5?2:0;
    const tankClass=target==='tank'?'Light':target==='heavy'?'Heavy':undefined;
    // Each sentry only receives its own post’s signal.
    const [dx,dy]=relay ? [[0,0],[8,10],[10,8]][i] : [lane-back,-lane-back];
    const at=c.rings ? (i===0 ? {x:27.5,y:24.5} : {x:24.5,y:27.5}) : {x:x+dx,y:y+dy};
    return {type:target==='heavy'?'tank':target,tankClass,...at,group:'target',contactWave:'range-'+n};
  }));
  const spawns=[...rangeWaves[0]], need=rangeWaves.flat().length;
  if(relay) {
    const network='r1';
    spawns[0].network=network;
    for(const [dx,dy] of [[5,10],[10,5]]) {
      spawns.push({type:'radar',satelliteOf:network,group:'support',x:x+dx,y:y+dy});
    }
  }
  const name=relay?'Destroy the dish and both turrets':need===1?'Destroy the '+targetNames[c.targets[0]]:'Destroy all enemies';
  const sites:GameMap['sites']=[{id:'T',name,kind:'kill',x,y,r:1,optional:false,blds:[],need,grp:'target'}];
  return { w,h,ground,blocked,height,island,walls,playerStart,spawns,sites,buildings:[],rocks:[],props:[],
    theme:roost?'desert':'range',
    desert:roost?{key:'roost-09c',lanes:[[19,32,37,32],[32,20,32,38]],aprons:[{x,y,radius:3.2}],
      dressing:[{x:22,y:27,style:1},{x:27,y:22,style:0},{x:28,y:34,style:2}],
      scrub:[{x:23,y:28},{x:30,y:24},{x:29,y:31},{x:26,y:20}]}:undefined,
    watchRadar:relay && !!c.watch, rangeWaves, practiceCamp, reveal:!c.fog, lockOn:true, passive:!c.live };
}
