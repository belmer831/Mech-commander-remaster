import type { CoverPen } from './coverOverlay';
import type { Lane } from './fireLane';
import type { CoverLvl, Unit } from './sim';
import { chassisScale, HH, HW, lerpAng } from './iso';

type Point = { x: number; y: number };
type Pen = Pick<CoverPen,'fillStyle'|'fillPoints'>;
export type Threat = {
  angles:number[]; alpha:number; flare?:number; split?:{red:Point;blue:Point};
  sides?:CoverLvl[]; stops?:Lane[];
};
type Span = { start: number; end: number };
const quarter = Math.PI / 2, turn = 4 * quarter, slope = HH / HW;
export const sky = 0x8bd8ff, ink = 0x142126;
// Unit rings carry more weight than weapon arcs, tethers and facing ticks.
export const guideWidth = 1.42, ringWidth = 2, guideOutline = 2.7, railStep = 6;
export const coverRails = (level:CoverLvl) => level>=2 ? 2 : level ? 1 : 0;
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

const wrap=(a:number)=>(a%turn+turn)%turn;
const arcGap=(a:number,r:number,px:number)=>2.45*px/(r*Math.hypot(Math.sin(a),slope*Math.cos(a)));

// At an exact corner the game credits the taller adjacent edge.
export function coverAt(a:number,sides:readonly CoverLvl[]):CoverLvl {
  const index=(angle:number)=>Math.floor(wrap(angle)/quarter)%4;
  return Math.max(sides[index(a-1e-8)]??0,sides[index(a+1e-8)]??0) as CoverLvl;
}

// A covered shot ends at the rail. A neighboring exposed shot can still
// paint a red sector, clipped before the edge of any green segment.
export function exposedThreats(radius:number,px:number,angles:readonly number[],sides:readonly CoverLvl[]=[]) {
  if(!sides.some(Boolean))return threats(angles);
  const visible:Span[]=[];
  for(const {start,end} of threats(angles.filter(a=>!coverAt(a,sides)))) {
    let cursor=start;
    // Include the neighboring quadrant if a red tip falls inside its gap.
    for(let i=Math.floor(start/quarter)-1;i*quarter<end+quarter;i++) {
      if(!sides[(i%4+4)%4])continue;
      const edge=i*quarter, next=edge+quarter, cut=edge-arcGap(edge,radius,px);
      if(cut>=end)break;
      if(cut>cursor)visible.push({start:cursor,end:cut});
      cursor=Math.max(cursor,next+arcGap(next,radius,px));
    }
    if(cursor<end)visible.push({start:cursor,end});
  }
  return visible;
}

// Trim in angle space. All seams are radial, including at the 0/2pi cut.
type Piece = Span & {level:CoverLvl};
export type Rim = {radius:number;segments:Piece[];pointer?:{heading:number;radius:number}};
export function rimLayout(radius:number,px:number,incoming:readonly number[],heading?:number,sides:CoverLvl[]=[]):Rim {
  const red=exposedThreats(radius,px,incoming,sides);
  const underFire=(a:number)=>red.some(s=>wrap(a-s.start)<=s.end-s.start);
  const grade=(a:number)=>sides[Math.floor(wrap(a)/quarter)%4]??0;
  const region=(a:number)=>grade(a)||(underFire(a)?-1:0);
  // Each cut belongs to a real transition. Join equal neighbors, including
  // the two sides of the 0/360 seam, before trimming a single pixel.
  const stops=[0,quarter,2*quarter,3*quarter,...red.flatMap(s=>[wrap(s.start),wrap(s.end)])]
    .sort((a,b)=>a-b).filter((a,i,array)=>!i||a-array[i-1]>1e-8);
  const changes=stops.filter(a=>region(a-1e-7)!==region(a+1e-7));
  if(!changes.length)changes.push(0);
  const segments:Piece[]=[];
  // Use the projected arc length so even near the shallow ends of the
  // ellipse the visible gap stays about two layout pixels wide.
  const space=(a:number)=>arcGap(a,radius,px);
  for(let i=0;i<changes.length;i++){
    const a=changes[i], b=changes[i+1]??changes[0]+turn;
    if(region((a+b)/2)<0)continue;
    const level=grade((a+b)/2);
    const trim=(angle:number,neighbor:number)=>!level && neighbor!==0 ? space(angle)
      : level && neighbor>0 && neighbor!==level ? space(angle)*.5 : 0;
    const start=a+trim(a,region(a-1e-7)),end=b-trim(b,region(b+1e-7));
    if(end-start>1.5*px/radius)segments.push({start,end,level});
  }
  // A tick continues the rim outwards. Where the heading meets a colored
  // span, start at the far side of that span so the status stays intact.
  const level=heading===undefined?0:region(heading);
  const offset=level>=2 ? railStep*px : 0;
  const pointer=heading===undefined?undefined:{heading,radius:radius+offset};
  return {radius,segments,pointer};
}

function tick(g:Pen,c:Point,r:number,a:number,px:number) {
  const x=Math.cos(a),y=slope*Math.sin(a),len=Math.hypot(x,y);
  const dx=x*px/len,dy=y*px/len;
  const p=point(c,r,a), v=(s:number,t:number)=>({x:p.x+s*dx-t*dy,y:p.y+s*dy+t*dx});
  for (const width of [guideOutline,guideWidth]) {
    const w=width/2, end=7.5;
    g.fillStyle(width===guideWidth ? sky : ink,width===guideWidth ? 1 : .8);
    g.fillPoints([v(0,-w),v(end,-w),v(end,w),v(0,w)],true);
  }
}

function point(c:Point,r:number,a:number) {
  return {x:c.x+Math.cos(a)*r,y:c.y+Math.sin(a)*r*slope};
}

// A filled annular strip has true radial end faces on both Canvas and WebGL.
// Keep the front and rear edges legible after the 2:1 projection.
export function band(g:Pen,c:Point,r:number,span:Span,width:number,color:number,alpha:number) {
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

// Increasing angles run clockwise in screen space. At the enemy, the
// outgoing (red) lane is clockwise of the returning (blue) lane. Work
// relative to the same bearing across the 0/2π seam.
export function splitSector(c:Point,r:number,px:number,arc:Span,split:NonNullable<Threat['split']>) {
  const middle=(arc.start+arc.end)/2;
  const angle=(p:Point)=>{
    const d=bearing(c,p)-middle;
    return middle+Math.atan2(Math.sin(d),Math.cos(d));
  };
  // Keep the shaft on the paint, with ~2.5 screen pixels clear between
  // the two ends. The projected arc length varies with the bearing.
  const inset=1.25*px/(r*Math.hypot(Math.sin(middle),slope*Math.cos(middle)));
  return {
    blue:{start:arc.start,end:Math.max(angle(split.blue),middle-inset)},
    red:{start:Math.min(angle(split.red),middle+inset),end:arc.end}
  };
}

export function drawThreat(g:Pen,c:Point,r:number,px:number,{angles,alpha,flare=0,split,sides}:Threat,
                           layer?:(y:number)=>Pen) {
  for (const arc of exposedThreats(r,px,angles,sides)) {
    const pen=layer?.(point(c,r,(arc.start+arc.end)/2).y) ?? g;
    const pair=split && splitSector(c,r,px,arc,split);
    if(pair) {
      band(pen,c,r,pair.blue,guideOutline*px,ink,.8*alpha);
      band(pen,c,r,pair.blue,ringWidth*px,sky,alpha);
    }
    const red=pair?.red??arc;
    band(pen,c,r,red,guideOutline*px,ink,.8*alpha);
    band(pen,c,r,red,ringWidth*px,threatRed,alpha);
    if (flare>0) band(pen,c,r,red,ringWidth*px,0xffdfcb,alpha*flare);
  }
}

export function drawSelection(g:Pen,c:Point,rim:Rim,px:number) {
  for (const segment of rim.segments) {
    if (segment.level) continue; // Green sectors use the terrain-aware cover layer.
    band(g,c,rim.radius,segment,guideOutline*px,ink,.8);
    band(g,c,rim.radius,segment,ringWidth*px,sky,1);
  }
  if (rim.pointer) tick(g,c,rim.pointer.radius,rim.pointer.heading,px);
}
