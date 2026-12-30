import type { CoverPen } from './coverOverlay';
import type { CoverLvl, Unit } from './sim';
import { chassisScale, HH, HW, lerpAng } from './iso';

type Point = { x: number; y: number };
type Pen = Pick<CoverPen,'fillStyle'|'fillPoints'>;
export type Threat = {angles:number[]; alpha:number; flare?:number};
type Span = { start: number; end: number };
const quarter = Math.PI / 2, turn = 4 * quarter, slope = HH / HW;
const sky = 0x8bd8ff, ink = 0x0a1a25;
export const threatRed = 0xff514b;

export function rimRadius(u:Unit, px:number) {
  return Math.max(26*px, 43*chassisScale(u.cls));
}

export function legHeading(u:Unit, blend:number) {
  return lerpAng(u.pface,u.face,blend) + Math.PI/4;
}

// Both ends of a lock use the same bearing as the tether, in ground coordinates.
export function bearing(from:Point, to:Point) {
  return Math.atan2((to.y-from.y)/slope,to.x-from.x);
}

// Merge nearby locks, including across zero. Never leave tiny blue slivers
// between two overlapping enemy fields of fire.
export function threats(angles:readonly number[]):Span[] {
  const spans:Span[]=[];
  for (const angle of angles.map(a=>(a%turn+turn)%turn).sort((a,b)=>a-b)) {
    const last=spans[spans.length-1];
    if (last && angle-.36<=last.end+.15) last.end=angle+.36;
    else spans.push({start:angle-.36,end:angle+.36});
  }
  const first=spans[0], last=spans[spans.length-1];
  if (spans.length>1 && first.start+turn<=last.end+.15) {
    first.start=last.start-turn;
    spans.pop();
  }
  return spans;
}

// Trim in angle space. All seams are radial, including at the 0/2pi cut.
export function rimLayout(radius:number, px:number, incoming:readonly number[], heading?:number, sides:CoverLvl[]=[]) {
  const unit=px/radius, gap=Math.min(.235,7*unit);
  const cuts=threats(incoming);
  let pointer;
  if (heading!==undefined) {
    const half=Math.min(.31,10*unit);
    const aligned=incoming.some(a=>Math.cos(a-heading)>Math.cos(.36+half+gap));
    // Keep a head-on lock intact. Its blue pointer nests on the inner edge.
    pointer={heading,half,radius:aligned ? radius-10*px : radius};
    if (!aligned) {
      const angle=(heading%turn+turn)%turn;
      cuts.push({start:angle-half,end:angle+half});
    }
  }
  const segments:(Span & {level:CoverLvl})[]=[];
  for (let i=0;i<4;i++) {
    let pieces=[{start:i*quarter+gap/2,end:(i+1)*quarter-gap/2}];
    for (const cut of cuts) for (const offset of [-turn,0,turn]) {
      const lo=cut.start+offset-gap, hi=cut.end+offset+gap;
      if (lo>=(i+1)*quarter || hi<=i*quarter) continue;
      const next:Span[]=[];
      for (const {start,end} of pieces) {
        if (start<lo) next.push({start,end:Math.min(lo,end)});
        if (end>hi) next.push({start:Math.max(hi,start),end});
      }
      pieces=next;
    }
    for(const span of pieces) if(span.end-span.start>4*unit) segments.push({...span,level:sides[i]??0});
  }
  return {radius,segments,pointer};
}

export type Rim = ReturnType<typeof rimLayout>;

function point(c:Point,r:number,a:number) {
  return {x:c.x+Math.cos(a)*r,y:c.y+Math.sin(a)*r*slope};
}

// A filled annular strip has true radial end faces on both Canvas and WebGL.
// Keep the front and rear edges legible after the 2:1 projection.
function band(g:Pen,c:Point,r:number,span:Span,width:number,color:number,alpha:number) {
  const {start,end}=span, count=Math.max(2,Math.ceil((end-start)*12));
  const points:Point[]=[];
  for (const side of [1,-1]) for(let j=0;j<=count;j++) {
    const a=start+(end-start)*(side===1?j:count-j)/count;
    const w=width*.5*Math.hypot(Math.cos(a),Math.sin(a)/slope);
    points.push(point(c,r+side*w,a));
  }
  g.fillStyle(color,alpha);
  g.fillPoints(points,true);
}

export function drawThreat(g:Pen,c:Point,r:number,px:number,{angles,alpha,flare=0}:Threat,
                           layer?:(y:number)=>Pen) {
  for (const arc of threats(angles)) {
    const pen=layer?.(point(c,r,(arc.start+arc.end)/2).y) ?? g;
    band(pen,c,r,arc,5.8*px,ink,.94*alpha);
    band(pen,c,r,arc,3.5*px,threatRed,alpha);
    if (flare>0) band(pen,c,r,arc,3*px,0xffdfcb,alpha*flare);
  }
}

export function drawSelection(g:Pen,c:Point,rim:Rim,px:number) {
  for (const segment of rim.segments) {
    if (segment.level) continue; // Green sectors use the terrain-aware cover layer.
    band(g,c,rim.radius,segment,5.2*px,ink,.97);
    band(g,c,rim.radius,segment,2.9*px,sky,1);
  }
  if (!rim.pointer) return;
  const {radius,heading,half}=rim.pointer;
  // Cut the pointer from the same annulus. Its base follows the inner arc,
  // with two swept shoulders converging at the projected heading.
  for (const pad of [1.25,0]) {
    const w=half+pad*px/radius;
    const pts=[point(c,radius+(8+pad)*px,heading)];
    for (let i=0;i<=12;i++) pts.push(point(c,radius-(4+pad)*px,heading+w*(1-i/6)));
    g.fillStyle(pad ? ink : sky,1);
    g.fillPoints(pts,true);
  }
}
