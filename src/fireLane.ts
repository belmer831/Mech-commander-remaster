import { guideOutline, guideWidth, ink } from './commandRing';
import type { CoverPen } from './coverOverlay';
import { HH, HW } from './iso';
import type { Unit } from './sim';

type Point = { x:number; y:number };
export type Anchor = Point & { radius:number };
type Lane = { start:Point; end:Point; x:number; y:number; length:number };
export type AttackLanes = Map<Unit,{enemy:Unit; lane:Lane}>;
type Pen = Pick<CoverPen,'lineStyle'|'lineBetween'>;

// Offset the centerline in screen space, then intersect it with the two
// projected footprints. Reversing the direction reverses the normal too.
export function fireLane(from:Anchor,to:Anchor,px:number,paired:boolean):Lane|undefined {
  const dx=to.x-from.x, dy=to.y-from.y, distance=Math.hypot(dx,dy);
  if (distance<1e-6) return;
  const x=dx/distance, y=dy/distance;
  const offset=paired ? 2.7*px : 0;
  const ox=-y*offset, oy=x*offset;
  // Solve (ox + t*x)^2 + (oy + t*y)^2 / slope^2 = radius^2.
  const scale=(HW/HH)**2;
  const a=x*x+y*y*scale, b=ox*x+oy*y*scale, c=ox*ox+oy*oy*scale;
  const reach=(r:number)=>Math.sqrt(Math.max(0,b*b-a*(c-r*r)));
  const entry=(reach(from.radius)-b)/a, exit=(reach(to.radius)+b)/a;
  // Let the shaft enter touching footprints just enough to remain legible.
  const minimum=Math.min(12*px,distance*.5);
  const trim=Math.min(1,(distance-minimum)/(entry+exit));
  const start={x:from.x+ox+x*entry*trim,y:from.y+oy+y*entry*trim};
  const end={x:to.x+ox-x*exit*trim,y:to.y+oy-y*exit*trim};
  return {start,end,x,y,length:distance-(entry+exit)*trim};
}

export function drawLane(g:Pen,lane:Lane,px:number,color:number,alpha:number) {
  const {start,end,x,y,length}=lane;
  const size=Math.min(4.5*px,length*.2);
  // Keep the two direction marks apart and clear of the mech silhouettes.
  const back=Math.min(length*.3,36*px);
  const tip={x:end.x-x*back,y:end.y-y*back};
  for (const outline of [true,false]) {
    g.lineStyle((outline ? guideOutline : guideWidth)*px,outline ? ink : color,outline ? .8*alpha : alpha);
    g.lineBetween(start.x,start.y,end.x,end.y);
    for (const sign of [-1,1]) {
      const side=sign*size*.55;
      g.lineBetween(tip.x,tip.y,tip.x-x*size-y*side,tip.y-y*size+x*side);
    }
  }
}

// Handoffs and forecast salvos brighten the existing lane without widening it.
export function highlightLane(g:Pen,lane:Lane,px:number,phase:number,color:number,alpha:number) {
  const {start,x,y,length}=lane;
  const size=Math.min(length*.38,24*px);
  const tip=phase*(length+size);
  const front=Math.min(length,tip), back=Math.max(0,tip-size);
  g.lineStyle(guideWidth*px,color,alpha);
  g.lineBetween(start.x+x*back,start.y+y*back,start.x+x*front,start.y+y*front);
}
