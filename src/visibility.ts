import type { CoverPen } from './coverOverlay';
import type { Sim, Unit } from './sim';

type Point = { x: number; y: number };

// A plan may use only observers the squad can currently see. Don't query
// last-known positions, radar contacts or the team's live detection set.
export function exposedAt(sim: Sim, p: Point) {
  if (sim.solid(Math.floor(p.x),Math.floor(p.y))) return false;
  return sim.enemies.some(e => e.alive && sim.teamSees('player',e) && sim.enemyCanSee(e,p));
}

export function detection(sim: Sim, u: Unit) {
  return {
    seen: sim.teamSees('enemy',u),
    locked: sim.enemies.some(e => e.alive && e.active && sim.teamSees('enemy',u) && (e.target??e.aim)?.id===u.id && sim.teamSees('player',e)),
  };
}

// An upright status glyph like the adjacent health bar. The dark keyline
// follows the eyelids, leaving the inside transparent over the terrain.
export function drawEye(g: CoverPen, x: number, y: number, px: number, forecast=false) {
  const alpha=forecast ? .63 : 1;
  const amber=0xffcd79;
  for (const [width,color,opacity] of [[3.3,0x151c1c,.78],[1.45,amber,1]]) {
    g.lineStyle(width*px,color,opacity*alpha);
    g.beginPath();
    g.moveTo(x-7.7*px,y);
    for (const side of [-1,1]) {
      for (let i=1;i<=12;i++) {
        const t=i/6-1;
        g.lineTo(x-side*7.7*t*px,y+side*4.25*(1-t*t)*px);
      }
    }
    g.closePath(); g.strokePath();
  }
  g.fillStyle(0x151c1c,.9*alpha); g.fillCircle(x,y,2.55*px);
  g.fillStyle(amber,alpha); g.fillCircle(x,y,1.8*px);
}
