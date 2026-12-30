import type { Sim } from './sim';
import { TICK } from './sim';
import { type ScenarioId, type Exercise, type RoostBuild, courses, rangeName, waveNames, opposition } from './range';

// A separate key keeps bests independent of the rolling run history and garage data.
// Bump the version if fixed deployments or the scoring rules change.
const bestKey=(id:ScenarioId,solo?:RoostBuild)=>'mech-sandbox-runs-best-'+(id==='radar'?'v2-':'v1-')+id+(solo?'-'+solo:'');
export const points=new Intl.NumberFormat('en-US').format;
export function bestScore(id:ScenarioId,solo?:RoostBuild) {
  try {
    const n=Number(localStorage.getItem(bestKey(id,solo)));
    return Number.isSafeInteger(n)&&n>0 ? n : 0;
  } catch { return 0; }
}
export function scoreParts(s:Sim) {
  const kills=s.enemies.filter(u=>!u.alive && !u.satelliteOf).length;
  const won=s.result==='win';
  const hp=s.player.reduce((a,u)=>a+(u.alive?u.hp:0),0);
  const full=s.player.reduce((a,u)=>a+u.maxHp,0);
  const armor=won&&full ? Math.round(1000*hp/full) : 0;
  const speed=won ? Math.max(0,1500-Math.round(10*s.endTime)) : 0;
  const combat=kills*1000;
  return {combat,armor,speed,total:combat+armor+speed};
}
export function finishScore(s:Sim, c:Exercise) {
  if(!s.result||!c.mission||c.watch)return;
  const score=scoreParts(s);
  const previous=bestScore(c.mission,c.solo);
  const best=Math.max(previous,score.total);
  const improved=best>previous;
  let saved=true;
  if(improved) {
    try {localStorage.setItem(bestKey(c.mission,c.solo),String(best));}
    catch {saved=false;}
  }
  return {...score,best,previous,improved,saved};
}

export function rangeHeading(c:Exercise) {
  if(c.watch)return 'Hits / shots';
  return c.mission?rangeName(c):courses[c.course].name+' · '+(c.live?'Live fire':'Passive');
}
export function waveStatus(s:Sim) {
  if(s.rangeCountdown) return `Wave ${s.rangeWave+1} in ${Math.ceil(s.rangeCountdown/TICK)}s`;
  return `Wave ${s.rangeWave}/${s.map.rangeWaves!.length}`;
}
export function rangeReadout(s:Sim, c:Exercise, clock:string) {
  if(c.watch) {
    const {hits,shots}=s.radarFire;
    return 'Linked '+hits+'/'+shots+' · Normal '+(s.hits.enemy-hits)+'/'+(s.shots.enemy-shots);
  }
  if(c.mission==='roost'){
    const count=s.wing?.drones.filter(d=>d.alive).length??0;
    const state=s.enemies[0]?.launchAt!==undefined?'Launching':count?count+' airborne':'Destroy the bay';
    return state+' · '+clock;
  }
  if(c.mission)return `${waveStatus(s)} · ${points(s.objectives[0].prog*1000)} pts · ${clock}`;
  if(s.objectives[0].need>1) return `${waveStatus(s)} · ${s.objectives[0].prog}/${s.objectives[0].need} down`;
  return `${clock} · Dealt ${Math.round(s.dealt)} · Taken ${Math.round(s.taken)}`;
}
export function waveNotice(s:Sim, c:Exercise) {
  if(!s.rangeCountdown)return '';
  const wave=opposition(c)[s.rangeWave];
  return waveStatus(s)+'  ·  '+(new Set(wave).size>3?wave.length+' enemies':waveNames(wave));
}
