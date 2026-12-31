import type { World } from './world';
import type { Unit } from './sim';
import { linked, station } from './radar';
import { toScreen } from './iso';
import { rimRadius } from './commandRing';
import { hasAwarenessLabel, type StatusBox } from './commandStatus';
import './targetCards.css';
import { awarenessAt } from './intentOverlay';
import { stateNames } from './enemyAwareness';
import { DT } from './sim';

const width = 116;
type Box = { x: number; y: number; w: number; h: number };
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi,n));
const overlap = (a: Box,b: Box) => Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))
  * Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
const pct = (v:number) => Math.round(100*clamp(v,0,1))+'%';

// One current or upcoming explicit attack per friendly. Auto-fire never creates a card.
export function designated(players: Unit[]) {
  const targets = new Set<Unit>();
  for (const m of players) {
    if (!m.alive) continue;
    if (m.order==='attack' && !m.auto && m.target?.alive) targets.add(m.target);
    else for (const step of m.queue ?? []) {
      if (step.k==='attack' && step.t.alive) { targets.add(step.t); break; }
    }
  }
  return targets;
}

function makeCard() {
  const el=document.createElement('div');
  el.className='target-card';
  el.innerHTML='<header><strong></strong><b></b></header><div><i></i></div><small></small><footer></footer>';
  return el;
}

function paint(el:HTMLElement, w: World, u: Unit, label:string) {
  const armor=pct(u.hp/u.maxHp), aim=u.aim?.alive ? u.aim : u.target?.alive ? u.target : null;
  const states=u.weapons.map(gun=>{
    const blocked=!!aim && !gun.off && !gun.rest && w.sim.shotStatus(u,gun,aim)!=='ok';
    const state=gun.off?'off':gun.rest?'rest':blocked?'blocked':'';
    return {label:gun.short || gun.name, kind:gun.kind, state, fill:state?'0%':pct(1-gun.t/gun.cd)};
  });
  const assisted=linked(w.sim.units,u);
  const overload=u.overloadUntil ? ((u.overloadUntil-w.sim.tick)*DT).toFixed(1) : '';
  const key=JSON.stringify([u.name,armor,states,assisted,overload,label]);
  if (el.dataset.paint===key) return;
  el.dataset.paint=key;
  el.classList.toggle('assisted',assisted);
  el.classList.toggle('overload',!!overload);
  // Retain awareness for assistive technology. Only a lost contact needs
  // a separate card message, since it no longer has a visible badge.
  el.querySelector('small')!.textContent=label==='Out of sight' ? label : '';
  el.setAttribute('aria-label',u.name+' '+armor+(label?' · '+label:'')+(overload?' · System overload '+overload+'s':'')+(assisted?' · Radar linked':''));
  el.querySelector('strong')!.textContent=u.name;
  el.querySelector('b')!.textContent=armor;
  el.querySelector('i')!.style.width=armor;
  if (overload) {
    el.querySelector('footer')!.textContent='⚡ Overload '+overload+'s';
    return;
  }
  if (u.kind==='roost') { el.querySelector('footer')!.textContent='H3 launch facility'; return; }
  if (u.kind==='radar') {
    el.querySelector('footer')!.textContent='Aim boost · '+station(u).radius+' tiles';
    el.classList.add('relay');
    return;
  }
  el.querySelector('footer')!.replaceChildren(...states.map(gun=>{
    const slot=document.createElement('span');
    slot.className=gun.kind+' '+gun.state;
    slot.style.setProperty('--charge',gun.fill);
    slot.textContent=gun.label;
    return slot;
  }));
}

export class TargetCards {
  private nodes=new Map<Unit,HTMLElement>();
  clear() { for (const el of this.nodes.values()) el.remove(); this.nodes.clear(); }
  draw(w:World,alpha:number,uis:number,res:number,badges:StatusBox[]=[]) {
    const shown=new Set<Unit>();
    if (!w.paused || w.briefing || w.sim.result) { this.clear(); return shown; }
    const targets=designated(w.sim.player);
    if (!targets.size) { this.clear(); return shown; }
    const cam=w.cameras.main, scale=cam.zoom/res, ui=w.ui;
    const top=ui.portrait ? ui.portrait.lossNoticeTop()*uis : 98*uis;
    const bottom=ui.stackTop*uis-(ui.portrait?40:6), right=cam.width/res;
    const occupied:Box[]=badges.map(b=>({
      x:(b.x-cam.worldView.x)*scale-2,y:(b.y-cam.worldView.y)*scale-2,
      w:b.w*scale+4,h:b.h*scale+4
    })), units:Box[]=[];
    const points=new Map<Unit,{x:number;y:number;roof:number}>();
    for(const u of w.sim.units) {
      if(!u.alive || u.rise || !w.seen(u)) continue;
      const q=toScreen(u.px+(u.x-u.px)*alpha,u.py+(u.y-u.py)*alpha);
      const x=(q.x-cam.worldView.x)*scale, y=(q.y-cam.worldView.y)*scale;
      const roof=y-scale*(u.kind==='radar'&&!u.satelliteOf?84:u.kind!=='mech'?58:u.cls==='Heavy'?121:90);
      units.push({x:x-24,y:roof,w:48,h:y-roof+10});
      // A card clear of the sprite can still hide the facing or lock at its feet.
      const r=rimRadius(u,uis/scale)*scale+4;
      units.push({x:x-r,y:y-r/2,w:2*r,h:r});
      if(targets.has(u) && x>=0 && x<=right && y>=top && roof<bottom) points.set(u,{x,y,roof});
    }
    // Try above the hull, then alongside or below it. Displaced cards retain a short leader.
    for(const [u,{x,y,roof}] of [...points].sort((a,b)=>a[1].y-b[1].y)) {
      const tracks=u.kind!=='radar' && u.kind!=='roost' && !u.overloadUntil;
      const state=tracks ? awarenessAt(w,u) : null;
      const label=hasAwarenessLabel(state) ? stateNames[state] : tracks && state===null ? 'Out of sight' : '';
      const height=label==='Out of sight' ? 69 : 54;
      if(bottom-top<height || right<width+8) continue;
      let best:Box|undefined, cost=Infinity;
      const above=roof-height-9;
      for(const dy of [above,roof-8,y+16,above-height-6,y+height+22]){
        for(const dx of [0,-64,64,-84,84,-121,121,right/2-x]){
          const box={x:clamp(x-width/2+dx,4,right-width-4),y:clamp(dy,top,bottom-height),w:width,h:height};
          if(occupied.some(b=>overlap(b,box))) continue;
          const score=Math.hypot(box.x+width/2-x,box.y-above)+units.reduce((v,b)=>v+overlap(box,b)*4,0);
          if(score<cost){best=box;cost=score;}
        }
      }
      if(!best) continue;
      const {x:left,y:up}=best;
      occupied.push({x:left-3,y:up-3,w:width+6,h:height+6});
      shown.add(u);
      let el=this.nodes.get(u);
      if(!el){el=makeCard();document.body.appendChild(el);this.nodes.set(u,el);}
      paint(el,w,u,label);
      el.style.transform='translate('+Math.round(left)+'px,'+Math.round(up)+'px)';
      const ax=clamp(x,left+5,left+width-5), ay=clamp((roof+y)/2,up,up+height);
      const tx=clamp(ax,x-14,x+14), ty=clamp(ay,roof,y+2);
      el.style.setProperty('--x',ax-left+'px'); el.style.setProperty('--y',ay-up+'px');
      el.style.setProperty('--len',Math.hypot(tx-ax,ty-ay)+'px');
      el.style.setProperty('--angle',Math.atan2(ty-ay,tx-ax)+'rad');
    }
    for(const [u,el] of this.nodes) if(!shown.has(u)){el.remove();this.nodes.delete(u);}
    return shown;
  }
}
