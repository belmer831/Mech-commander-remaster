import { DT, Sim, type Unit, type WKind } from './sim';

type Point={x:number;y:number};
export type Intent={ t:number; enemy:number; target:number; from:Point; to:Point; why:string };
export type Window={ t:number; actor:number; enemy:number; from:Point; to:Point; held:boolean };
export type Salvo={ t:number; actor:number; target:number|null; kind:WKind; from:Point; to:Point };
export type Outlook={ shifts:Intent[]; openings:Window[]; salvos:Salvo[]; end:number };
const pos=(u:Point)=>({x:u.x,y:u.y});

export function targetOf(s:Sim,e:Unit) {
  const t=e.target??e.aim;
  return e.alive && !e.rise && s.playerSees.has(e) && t?.alive && s.enemySees.has(t) ? t : undefined;
}
export function reason(s:Sim,e:Unit,t:Unit) {
  const others=[...s.enemySees].filter(u=>u.alive && u!==t && s.dist(e,u)<e.maxRange+3);
  if (!others.length) return 'Only contact in reach';
  const alt=others.sort((a,b)=>s.targetScore(e,a)-s.targetScore(e,b))[0];
  const best=[
    [s.pressure(e,t)-s.pressure(e,alt),'Recent damage'],
    [6*(alt.hp/alt.maxHp-t.hp/t.maxHp),'Weaker armor'],
    [s.dist(e,alt)-s.dist(e,t),'Closer target'],
    [t===e.target?1.5:0,'Already engaged'],
  ] as const;
  return [...best].sort((a,b)=>b[0]-a[0])[0][1];
}

// Use the real tick and shot checks on an isolated copy. Only project contacts
// that are visible at plan time. Reinforcements and unknown observers stay secret.
export function project(s:Sim):Outlook {
  const visible=s.enemies.filter(e=>s.playerSees.has(e) && e.alive);
  const observed=new Map(visible.map(e=>[e.id,pos(e)]));
  s.units=s.units.filter(u=>u.team==='player' || visible.includes(u));
  s.battle=undefined; s.scars=[]; s.events=[]; s.log=[];
  // No off-screen wave spawns, hidden units or stale observer sets in the forecast.
  s.map.rangeWaves=undefined;
  s.reinforced=true;
  s.updateVision(false);
  const shifts:Intent[]=[], openings:Window[]=[], salvos:Salvo[]=[];
  const lastShot=new Map<number,Salvo>();
  const previous=new Map<number,number>();
  let t=0;
  function sample() {
    for (const e of visible) {
      const f=targetOf(s,e), id=f?.id??0;
      if (previous.get(e.id)!==id && (id || previous.get(e.id))) {
        shifts.push({enemy:e.id,target:id,t,from:pos(e),to:pos(f??e),why:f?reason(s,e,f):'Lost contact'});
      }
      previous.set(e.id,id);
    }
  }
  sample();
  s.onOpening=(u,e)=>{
    if (u.team==='player' && !openings.some(a=>a.actor===u.id))
      openings.push({t,actor:u.id,enemy:e.id,from:pos(u),to:pos(e),held:!!u.holdFire});
  };
  for (let i=1;i<=Math.round(10/DT) && !s.result && visible.length;i++) {
    t=i*DT;
    s.step(false);
    // Use trigger events, never hits or individual missile impacts. Group
    // staggered barrels of the same kind, keeping separate targets distinct.
    for (const ev of s.events) {
      if (ev.e!=='fire' || ev.u.team!=='player') continue;
      const actor=ev.u.id, target=ev.target?.id??null, kind=ev.w.kind;
      const to=target===null ? ev.u.fire && pos(ev.u.fire) : observed.get(target);
      if (!to) continue;
      const last=lastShot.get(actor);
      if (last && last.target===target && last.kind===kind && t-last.t<=.22) continue;
      const salvo={t,actor,target,kind,from:pos(ev.u),to};
      salvos.push(salvo);
      lastShot.set(actor,salvo);
    }
    s.events.length=0;
    sample();
  }
  return {shifts,openings,salvos,end:t};
}

export function copyForPlan(s:Sim) {
  const {onHurt,onOpening,battle,events,scars,...data}=s;
  // Mission and test hooks belong to the live instance. The worker and the
  // synchronous fallback both restore methods from the Sim prototype.
  for (const [key,value] of Object.entries(data))
    if (typeof value==='function') Reflect.deleteProperty(data,key);
  return data;
}
export function fromPlan(data:ReturnType<typeof copyForPlan>):Sim {
  return Object.assign(Object.create(Sim.prototype),data,{events:[],scars:[]});
}
