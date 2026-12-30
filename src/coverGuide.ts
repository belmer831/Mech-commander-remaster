import type { CoverCue } from './tutorials';
import type { CoverPen } from './coverOverlay';
import type { Sim, Unit, CoverLvl } from './sim';
import { toScreen } from './iso';
import { coverRails, guideOutline, guideWidth, ink, railStep, ringWidth, rimLayout, sky, type Rim } from './commandRing';
import { planeArc, polar } from './ground';

type Point = { x: number; y: number };
type Graphics = CoverPen;
type DepthLayer = (y: number) => Graphics;
type Sector = { start: number; end: number; level: CoverLvl };
type Bearing = { angle: number; level: CoverLvl };
const tau = Math.PI*2, rotate = Math.PI/4;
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

function perimeter(g: Graphics, c: Point, sectors: Sector[], r: number, px: number, opacity: number, layer?: DepthLayer, emphasis=0, integrated=false) {
  for (const s of sectors) {
    const start=s.start+(integrated?0:rotate), end=s.end+(integrated?0:rotate);
    if (!s.level && !integrated) {
      // Keep the unprotected perimeter porous and visually subordinate.
      const n=Math.max(1,Math.round((end-start)*r/(10*px)));
      for (let i=0; i<n; i++) {
        const a=polar(c,r,start+(i+.3)*(end-start)/n);
        const b=polar(c,r,start+(i+.7)*(end-start)/n);
        const stroke=layer?.((a.y+b.y)/2) ?? g;
        stroke.lineStyle(ringWidth*px,0xffad92,.72*opacity);
        stroke.lineBetween(a.x,a.y,b.x,b.y);
      }
      continue;
    }
    // Additional protection gets a second concentric line of the same weight.
    const gap=integrated ? 0 : .033;
    const color=!s.level ? sky : emphasis>.7 ? 0xc7ffb7 : 0x90ff79;
    for (let i=0; i<(s.level ? coverRails(s.level) : 1); i++) {
      const radius=r+i*railStep*px;
      // A shallow arc still spans both near and far ground. Use short,
      // contiguous strokes so its depth follows the actual projected ground.
      const lo=start+gap, hi=end-gap, count=layer ? Math.ceil((hi-lo)/.18) : 1;
      for (let j=0;j<count;j++) {
        const a=lo+(hi-lo)*j/count, b=lo+(hi-lo)*(j+1)/count;
        const stroke=layer?.(polar(c,radius,(a+b)/2).y) ?? g;
        stroke.lineStyle(guideOutline*px,ink,.8*opacity);
        planeArc(stroke,c,radius,a,b);
        stroke.lineStyle(ringWidth*px,color,opacity);
        planeArc(stroke,c,radius,a,b);
      }
    }
  }
}

function coverHint(g: Graphics, c: Point, b: Bearing, r: number, px: number, opacity: number, layer?: DepthLayer) {
  const angle=b.angle+rotate;
  // A protected shot meets the obstacle. An exposed one passes the dashed edge.
  const at=r+(b.level ? coverRails(b.level)*railStep+1 : -5)*px;
  const edge=at+9*px, half=6.5*px/edge;
  const p=polar(c,at,angle), l=polar(c,edge,angle-half), h=polar(c,edge,angle+half);
  const stroke=layer?.((p.y+l.y+h.y)/3) ?? g;
  for (const [width,tint,a] of [[guideOutline,ink,.8],[guideWidth,colors[b.level],.92]]) {
    stroke.lineStyle(width*px,tint,a*opacity); stroke.beginPath();
    stroke.moveTo(l.x,l.y); stroke.lineTo(p.x,p.y); stroke.lineTo(h.x,h.y); stroke.strokePath();
  }
}

export class CoverGuide {
  private recent = new WeakMap<Unit,Map<number,number>>();

  // Keep cover visible briefly on unselected units without marking the shot.
  fired(sim: Sim, from: Unit, target: Unit | null) {
    if (!target || target.team !== 'player' || from.team !== 'enemy' || !sim.teamSees('player',from)) return;
    const shots=this.recent.get(target) ?? new Map<number,number>();
    shots.set(from.id,sim.time);
    this.recent.set(target,shots);
  }

  draw(g: Graphics, sim: Sim, u: Unit, pos: Point, px: number, hullRadius: number,
       selected: boolean, preview=false, layer?: DepthLayer, rendered: Point=pos, cue?: CoverCue, rim?: Rim): boolean {
    if(preview && sim.shroud && !sim.explored[Math.floor(pos.y)*sim.map.w+Math.floor(pos.x)])return false;
    const opacity=preview ? .86 : 1;
    const shots=!preview ? this.recent.get(u) : undefined;
    shots?.forEach((time,id)=>{ if (sim.time-time>1.15) shots.delete(id); });
    // Tutorial review skips combat effects but keeps the same cover timing.
    const focus=cue && cue!=='arc' ? cue : undefined;
    const recent=focus && sim.time-focus.time<=1.15;
    if (!selected && !rim && !shots?.size && !recent) return false;
    const size=sim.size(u);
    const sectors=coverSectors(sim,pos,size);
    if (!sectors.length) return false;
    const c=toScreen(rendered.x,rendered.y);
    if (preview) {
      // Use the same footprint and seams as the selected mech, including
      // the zoom floor. The floating touch copy has a fixed-size viewport.
      const future=rim??rimLayout(hullRadius,px,[],undefined,sectors.map(s=>s.level));
      perimeter(g,c,future.segments,future.radius,px,opacity,layer,0,true);
      return true;
    }
    const r=rim?.radius ?? hullRadius+11*px;
    const emphasis=cue==='arc' ? .74+.26*Math.cos(sim.time*6) : 0;
    if (rim) perimeter(g,c,rim.segments.filter(s=>s.level),r,px,opacity,layer,emphasis,true);
    else perimeter(g,c,sectors,r,px,opacity,layer,emphasis);
    const bearings: Bearing[]=[];
    // Reserve directional hints for potential threats at the current position.
    if (selected) for (const enemy of sim.enemies) {
      if (!enemy.alive || !sim.teamSees('player',enemy)) continue;
      if ((enemy.target??enemy.aim)===u || shots?.has(enemy.id) || (recent && enemy.id===focus.id)) continue;
      const d=sim.dist(pos,enemy);
      if (!enemy.weapons.some(w=>!w.off && !w.rest && w.kind!=='missile' && d<=w.range && d>=w.min)) continue;
      const local=sim.coverInfo(pos,enemy.x,enemy.y,size);
      if (local?.lvl!==3 && !sim.los(enemy.x,enemy.y,pos.x,pos.y,2,sim.size(enemy),size)) continue;
      const angle=Math.atan2(enemy.y-pos.y,enemy.x-pos.x), level=local?.lvl??0;
      if (!bearings.some(b=>b.level===level && Math.cos(angle-b.angle)>.974)) bearings.push({angle,level});
    }
    for (const b of bearings) coverHint(g,c,b,r,px,opacity,layer);
    return true;
  }
}
