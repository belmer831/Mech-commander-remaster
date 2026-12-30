import { guideOutline, guideWidth, ink, railStep, threatRed } from './commandRing';
import type { CoverPen } from './coverOverlay';
import { HH, HW } from './iso';
import type { Unit } from './sim';

type Point = { x:number; y:number };
export type Anchor = Point & { radius:number };
export type Lane = { start:Point; end:Point; x:number; y:number; length:number };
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

const capHalf=3.2;
// Intersect the actual offset shaft with the outermost cover ellipse.
// Keep the cap just outside the rail, even for short or oblique lanes.
export function stopAtCover(lane:Lane,to:Anchor,px:number,level:number):Lane {
  const {x,y,end}=lane, dx=end.x-to.x, dy=end.y-to.y;
  const r=to.radius+(level>=2 ? railStep*px : 0), scale=(HW/HH)**2;
  const a=x*x+y*y*scale, b=dx*x+dy*y*scale, c=dx*dx+dy*dy*scale-r*r;
  const hit=(b+Math.sqrt(Math.max(0,b*b-a*c)))/a;
  // At an oblique angle one end of the T sits closer to the rail.
  // Leave both tips outside its tangent, including the ink outline.
  const nx=dx-hit*x, ny=(dy-hit*y)*scale;
  const clearance=(2.7*Math.hypot(nx,ny)+capHalf*Math.abs(nx*y-ny*x))/Math.abs(nx*x+ny*y);
  const back=hit+clearance*px;
  const point={x:end.x-x*back,y:end.y-y*back};
  const length=Math.max(0,lane.length-back);
  return {...lane,start:length ? lane.start : point,end:point,length};
}

// A small crossbar marks the cover contact. Draw the last few pixels on
// the cover layer so the wall itself cannot obscure the terminus.
export function drawCoverStop(g:Pen,lane:Lane,px:number,alpha:number) {
  const {x,y,end,length}=lane, stem=Math.min(9*px,length), half=capHalf*px;
  for(const outline of [true,false]) {
    g.lineStyle((outline ? guideOutline : guideWidth)*px,outline ? ink : threatRed,outline ? .8*alpha : alpha);
    g.lineBetween(end.x-x*stem,end.y-y*stem,end.x,end.y);
    g.lineBetween(end.x-y*half,end.y+x*half,end.x+y*half,end.y-x*half);
  }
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
