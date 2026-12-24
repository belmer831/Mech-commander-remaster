import type Phaser from 'phaser';
import { COVER_REACH, type Sim, type Unit, type CoverLvl } from './sim';
import { toScreen } from './iso';
import { planeArc, polar } from './ground';

type Point = { x: number; y: number };
type Graphics = Phaser.GameObjects.Graphics;
type Sector = { start: number; end: number; level: CoverLvl };
type Bearing = { angle: number; level: CoverLvl; live: boolean; missile: boolean };
type Shot = { source: Point; time: number; missile: boolean };
const tau = Math.PI*2, rotate = Math.PI/4, ink = 0x142126;
const colors = [0xff886f,0xffcf7e,0x94e6bf,0xe3fff2];

// The simulation samples a point 0.8 tiles towards the shooter. Split the
// bearing wherever that point crosses a grid edge. Equal 45-degree slices
// would misstate protection near corners and at off-centre destinations.
export function coverSectors(sim: Sim, p: Point, size: number): Sector[] {
  const x = Math.floor(p.x), y = Math.floor(p.y);
  // A low barricade still warrants an exposed outline for a Heavy.
  // Size 1 detects any adjacent obstacle, even one that protects no parts.
  if (sim.solid(x,y) || !sim.sides(x,y,1).some(Boolean)) return [];
  const cuts = [0,tau];
  for (const [offset,axis] of [[x-p.x,0],[y-p.y,Math.PI/2]]) {
    for (const d of [offset,offset+1]) {
      if (Math.abs(d) >= COVER_REACH) continue;
      const a = Math.acos(d/COVER_REACH);
      cuts.push((axis+a+tau)%tau,(axis-a+tau)%tau);
    }
  }
  cuts.sort((a,b) => a-b);
  const groups: Sector[] = [];
  for (let i=1; i<cuts.length; i++) {
    const start=cuts[i-1],end=cuts[i], mid=(start+end)/2;
    if (end-start < 1e-7) continue;
    const level=sim.coverInfo(p,p.x+Math.cos(mid),p.y+Math.sin(mid),size)?.lvl ?? 0;
    const last=groups[groups.length-1];
    if (last && last.level === level) last.end=end;
    else groups.push({start,end,level});
  }
  if (groups.length>1 && groups[0].level === groups[groups.length-1].level) {
    groups[0].start=groups.pop()!.start-tau;
  }
  return groups;
}

function perimeter(g: Graphics, c: Point, sectors: Sector[], r: number, px: number, opacity: number) {
  for (const s of sectors) {
    const start=s.start+rotate, end=s.end+rotate;
    if (!s.level) {
      // Keep the unprotected perimeter porous and visually subordinate.
      const n=Math.max(1,Math.round((end-start)*r/(10*px)));
      g.lineStyle(1.25*px,0xffad92,.72*opacity);
      for (let i=0; i<n; i++) {
        const a=polar(c,r,start+(i+.3)*(end-start)/n);
        const b=polar(c,r,start+(i+.7)*(end-start)/n);
        g.lineBetween(a.x,a.y,b.x,b.y);
      }
      continue;
    }
    const gap=Math.min(.035,(end-start)*.1);
    // Countable rails stay legible without color. The third is a white cap.
    for (let i=0; i<s.level; i++) {
      const radius=r+i*4*px;
      g.lineStyle(3.4*px,ink,.66*opacity);
      planeArc(g,c,radius,start+gap,end-gap);
      g.lineStyle(1.65*px,i===2 ? colors[3] : colors[Math.min(s.level,2)],opacity);
      planeArc(g,c,radius,start+gap,end-gap);
    }
  }
}

function arrow(g: Graphics, c: Point, b: Bearing, r: number, px: number) {
  const angle=b.angle+rotate;
  const color=b.missile ? 0xff9ebd : colors[b.level];
  // A protected shot meets the obstacle. An exposed one passes the dashed edge.
  const tip=r+(b.level && !b.missile ? b.level*4+1 : -5)*px;
  for (let i=0;i<(b.live ? 2 : 1);i++) {
    const at=tip+i*8*px;
    const p=polar(c,at,angle), l=polar(c,at+9*px,angle-6.5*px/(at+9*px));
    const h=polar(c,at+9*px,angle+6.5*px/(at+9*px));
    for (const [width,tint,a] of [[3.7,ink,.72],[b.live ? 2 : 1.4,color,b.live ? 1 : .92]]) {
      g.lineStyle(width*px,tint,a); g.beginPath();
      g.moveTo(l.x,l.y); g.lineTo(p.x,p.y); g.lineTo(h.x,h.y); g.strokePath();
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

  draw(g: Graphics, sim: Sim, u: Unit, pos: Point, px: number, occupiedRadius: number,
       selected: boolean, opacity=1) {
    const shots=occupiedRadius ? this.recent.get(u) : undefined;
    shots?.forEach((s,id)=>{ if (sim.time-s.time>1.15) shots.delete(id); });
    if (!selected && !shots?.size) return;
    const size=sim.size(u);
    const sectors=coverSectors(sim,pos,size);
    if (!sectors.length && !shots?.size) return;
    const c=toScreen(pos.x,pos.y);
    const r=occupiedRadius ? occupiedRadius+11*px : Math.max(22*px, Math.min(27,31*px));
    perimeter(g,c,sectors,r,px,opacity);
    const bearings: Bearing[]=[];
    const add = (source: Point, live: boolean, missile: boolean) => {
      const angle=Math.atan2(source.y-pos.y,source.x-pos.x);
      const level=sim.coverInfo(pos,source.x,source.y,size)?.lvl ?? 0;
      if (!bearings.some(b=>b.level===level && b.missile===missile && Math.cos(angle-b.angle)>.974)) {
        bearings.push({angle,level,live,missile});
      }
    };
    shots?.forEach(s=>add(s.source,true,s.missile));
    // A single chevron is potential fire at this position, never a lock.
    // Limit it to visible direct-fire weapons in reach. A shooter blocked
    // elsewhere on the map doesn't create an exposed-flank warning here.
    if (selected && sectors.length) for (const enemy of sim.enemies) {
      if (!enemy.alive || !sim.teamSees('player',enemy) || shots?.has(enemy.id)) continue;
      const d=sim.dist(pos,enemy);
      if (!enemy.weapons.some(w=>!w.off && !w.rest && w.kind!=='missile' && d<=w.range && d>=w.min)) continue;
      const local=sim.coverInfo(pos,enemy.x,enemy.y,size);
      if (local?.lvl!==3 && !sim.los(enemy.x,enemy.y,pos.x,pos.y,2,sim.size(enemy),size)) continue;
      add(enemy,false,false);
    }
    for (const b of bearings) arrow(g,c,b,r,px);
  }
}
