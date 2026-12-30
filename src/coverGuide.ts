import type { CoverCue } from './tutorials';
import type { CoverPen } from './coverOverlay';
import type { Sim, Unit, CoverLvl } from './sim';
import { toScreen } from './iso';
import type { Rim } from './commandRing';
import { planeArc, polar } from './ground';

type Point = { x: number; y: number };
type Graphics = CoverPen;
type DepthLayer = (y: number) => Graphics;
type Sector = { start: number; end: number; level: CoverLvl };
type Bearing = { angle: number; level: CoverLvl; live: boolean; missile: boolean; highlight: boolean };
type Shot = { source: Point; time: number; missile: boolean };
const tau = Math.PI*2, rotate = Math.PI/4, ink = 0x142126;
const colors = [0xff886f,0xffcf7e,0x94e6bf,0x94e6bf];

// One 90-degree sector per shared edge. Preserve a fully dashed
// outline for a chassis too tall to benefit from a low barricade.
export function coverSectors(sim: Sim, p: Point, size: number): Sector[] {
  const x=Math.floor(p.x), y=Math.floor(p.y);
  if (sim.solid(x,y)) return [];
  const sides=sim.sides(x,y,size);
  if (!sides.some(Boolean)) {
    return size===3 && sim.sides(x,y,1).some(Boolean) ? [{start:0,end:tau,level:0}] : [];
  }
  return sides.map((level,i)=>({start:i*tau/4-rotate,end:(i+1)*tau/4-rotate,level}));
}

const rails = (level: CoverLvl) => level===3 ? 2 : level ? 1 : 0;

function perimeter(g: Graphics, c: Point, sectors: Sector[], r: number, px: number, opacity: number, layer?: DepthLayer, emphasis=0, integrated=false) {
  for (const s of sectors) {
    const start=s.start+(integrated?0:rotate), end=s.end+(integrated?0:rotate);
    if (!s.level) {
      // Keep the unprotected perimeter porous and visually subordinate.
      const n=Math.max(1,Math.round((end-start)*r/(10*px)));
      for (let i=0; i<n; i++) {
        const a=polar(c,r,start+(i+.3)*(end-start)/n);
        const b=polar(c,r,start+(i+.7)*(end-start)/n);
        const stroke=layer?.((a.y+b.y)/2) ?? g;
        stroke.lineStyle(1.25*px,0xffad92,.72*opacity);
        stroke.lineBetween(a.x,a.y,b.x,b.y);
      }
      continue;
    }
    // On the live ring, weight distinguishes partial cover, and only a
    // full block earns two rails. The common layout already made the cuts.
    const gap=integrated ? 0 : .033;
    const width=(integrated ? [0,1.65,3.35,2.35][s.level] : s.level===2 ? 2.45 : 1.7)+emphasis*2;
    const color=integrated ? 0x90ff79 : colors[s.level];
    for (let i=0; i<rails(s.level); i++) {
      const radius=r+i*5*px;
      // A shallow arc still spans both near and far ground. Use short,
      // contiguous strokes so its depth follows the actual projected ground.
      const lo=start+gap, hi=end-gap, count=layer ? Math.ceil((hi-lo)/.18) : 1;
      for (let j=0;j<count;j++) {
        const a=lo+(hi-lo)*j/count, b=lo+(hi-lo)*(j+1)/count;
        const stroke=layer?.(polar(c,radius,(a+b)/2).y) ?? g;
        stroke.lineStyle((width+1.8)*px,ink,.67*opacity);
        planeArc(stroke,c,radius,a,b);
        stroke.lineStyle(width*px,color,opacity);
        planeArc(stroke,c,radius,a,b);
      }
    }
  }
}

function arrow(g: Graphics, c: Point, b: Bearing, r: number, px: number, opacity: number, layer?: DepthLayer) {
  const angle=b.angle+rotate;
  const scale=b.highlight ? 1.55 : 1;
  const color=b.missile ? 0xff9ebd : colors[b.level];
  // A protected shot meets the obstacle. An exposed one passes the dashed edge.
  const tip=r+(b.level && !b.missile ? rails(b.level)*5+1 : -5)*px;
  for (let i=0;i<(b.live ? 2 : 1);i++) {
    const at=tip+i*8*px*scale;
    const p=polar(c,at,angle), l=polar(c,at+9*px*scale,angle-6.5*px*scale/(at+9*px*scale));
    const h=polar(c,at+9*px*scale,angle+6.5*px*scale/(at+9*px*scale));
    for (const [width,tint,a] of [[3.7,ink,.72],[b.live ? 2 : 1.4,color,b.live ? 1 : .92]]) {
      const stroke=layer?.((p.y+l.y+h.y)/3) ?? g;
      stroke.lineStyle(width*px*scale,tint,a*opacity); stroke.beginPath();
      stroke.moveTo(l.x,l.y); stroke.lineTo(p.x,p.y); stroke.lineTo(h.x,h.y); stroke.strokePath();
    }
  }
}

export class CoverGuide {
  private recent = new WeakMap<Unit,Map<number,Shot>>();

  // Record the firing position, never track an unseen enemy after the shot.
  fired(sim: Sim, from: Unit, target: Unit | null, missile: boolean) {
    if (!target || target.team !== 'player' || from.team !== 'enemy' || !sim.teamSees('player',from)) return;
    const shots=this.recent.get(target) ?? new Map<number,Shot>();
    shots.set(from.id,{source:{x:from.x,y:from.y}, time:sim.time, missile});
    this.recent.set(target,shots);
  }

  draw(g: Graphics, sim: Sim, u: Unit, pos: Point, px: number, hullRadius: number,
       selected: boolean, preview=false, layer?: DepthLayer, rendered: Point=pos, cue?: CoverCue, rim?: Rim): boolean {
    if(preview && sim.shroud && !sim.explored[Math.floor(pos.y)*sim.map.w+Math.floor(pos.x)])return false;
    const opacity=preview ? .66 : 1;
    const shots=!preview ? this.recent.get(u) : undefined;
    shots?.forEach((s,id)=>{ if (sim.time-s.time>1.15) shots.delete(id); });
    // Review skips combat effects. Reconstruct only the same recent bearing
    // recorded by the coach, with the same lifetime as the normal double arrow.
    const focus=cue && cue!=='arc' ? cue : undefined;
    const recent=focus && sim.time-focus.time<=1.15;
    if (!selected && !shots?.size && !recent) return false;
    const size=sim.size(u);
    const sectors=coverSectors(sim,pos,size);
    if (!sectors.length && !shots?.size && !recent) return false;
    const c=toScreen(rendered.x,rendered.y);
    const r=rim?.radius ?? hullRadius+11*px;
    const emphasis=cue==='arc' ? .74+.26*Math.cos(sim.time*6) : 0;
    if (rim) perimeter(g,c,rim.segments.filter(s=>s.level),r,px,opacity,layer,emphasis,true);
    else perimeter(g,c,sectors,r,px,opacity,layer,emphasis);
    const bearings: Bearing[]=[];
    const add = (source: Point, live: boolean, missile: boolean, id: number) => {
      const angle=Math.atan2(source.y-pos.y,source.x-pos.x);
      const level=sim.coverInfo(pos,source.x,source.y,size)?.lvl ?? 0;
      if (!bearings.some(b=>b.level===level && b.missile===missile && Math.cos(angle-b.angle)>.974)) {
        bearings.push({angle,level,live,missile,highlight:id===focus?.id});
      }
    };
    if (recent) add(focus,true,false,focus.id);
    shots?.forEach((s,id)=>add(s.source,true,s.missile,id));
    // A single chevron is potential fire at this position, never a lock.
    // Limit it to visible direct-fire weapons in reach. A shooter blocked
    // elsewhere on the map doesn't create an exposed-flank warning here.
    if (selected && sectors.length) for (const enemy of sim.enemies) {
      if (!enemy.alive || !sim.teamSees('player',enemy) || shots?.has(enemy.id) || (recent && enemy.id===focus.id)) continue;
      const d=sim.dist(pos,enemy);
      if (!enemy.weapons.some(w=>!w.off && !w.rest && w.kind!=='missile' && d<=w.range && d>=w.min)) continue;
      const local=sim.coverInfo(pos,enemy.x,enemy.y,size);
      if (local?.lvl!==3 && !sim.los(enemy.x,enemy.y,pos.x,pos.y,2,sim.size(enemy),size)) continue;
      add(enemy,false,false,enemy.id);
    }
    for (const b of bearings) arrow(g,c,b,r,px,opacity,layer);
    return sectors.length>0;
  }
}
