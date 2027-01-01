import type { GameMap } from './map';
import type { Unit } from './sim';

type Mover = Pick<Unit,'kind'|'cls'>;
type Point = {x:number;y:number};

// Navigation only. Shots, visibility, fire, and cover always use the original map.
// Unclassified tanks use the L1A hull. Combat height deliberately treats both
// tanks as short, so it cannot determine their walking clearance.
// 0 can use any open tile, 1 can overhang low cover, 2 needs two tiles.
function clearanceClass(u:Mover) {
  if (u.kind!=='tank' && u.kind!=='mech') return 0;
  if (u.cls==='Heavy') return 2;
  return u.kind==='mech' && u.cls==='Medium' ? 1 : 0;
}

// Outside the playable area, water, and untyped blocking terrain have no
// overhang allowance. Only a pair of actual height-one obstacles grants it.
function flank(m:GameMap,x:number,y:number) {
  if(x<0 || y<0 || x>=m.w || y>=m.h) return 2;
  const i=y*m.w+x;
  return m.blocked[i] ? (m.height[i]===1 ? 1 : 2) : 0;
}
const tight=(size:number,a:number,b:number)=>a>0 && b>0 && (size===2 || a===2 || b===2);

function pinched(m:GameMap,size:number,x:number,y:number) {
  return tight(size,flank(m,x-1,y),flank(m,x+1,y)) ||
         tight(size,flank(m,x,y-1),flank(m,x,y+1));
}

export function tooNarrow(m:GameMap,u:Mover,x:number,y:number) {
  const size=clearanceClass(u), col=Math.floor(x), row=Math.floor(y);
  return size!==0 && flank(m,col,row)===0 && pinched(m,size,col,row);
}

// The arrays are private to navigation and never serialized in a forecast
// or save. Compare the actual terrain bytes so gate, demolition, load and
// scripted changes take effect even when they happen in the same tick.
export type WalkMap = GameMap & { lanes?: Int8Array };
type Layer = { blocked:Uint8Array; lanes:Int8Array };
type Cache = { solids:Uint8Array; heights:Uint8Array; layers:Layer[] };
const cache=new WeakMap<GameMap,Cache>();
function current(m:GameMap,c:Cache) {
  for(let i=0;i<m.blocked.length;i++)
    if(m.blocked[i]!==c.solids[i] || m.height[i]!==c.heights[i])return false;
  return true;
}

function build(m:GameMap,size:number):Layer {
  const blocked=m.blocked.slice(), lanes=new Int8Array(blocked.length);
  for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++){
    const i=y*m.w+x;
    if(blocked[i])continue;
    // Always read the physical flanks. A forbidden tile must never itself
    // become a wall and close the street beside it.
    if(pinched(m,size,x,y)){blocked[i]=1;continue}
    // Encode the half-cell shift to the seam of a two-cell throat.
    // X uses +/-1, Y uses +/-3. No shift along a lone wall.
    for(const sign of [-1,1]){
      if(!flank(m,x+sign,y) && tight(size,flank(m,x-sign,y),flank(m,x+2*sign,y)))lanes[i]+=sign;
      if(!flank(m,x,y+sign) && tight(size,flank(m,x,y-sign),flank(m,x,y+2*sign)))lanes[i]+=3*sign;
    }
  }
  return {blocked,lanes};
}

export function walkMap(m:GameMap,u:Mover):WalkMap {
  const size=clearanceClass(u);
  if(!size)return m;
  let c=cache.get(m);
  if(!c || !current(m,c)){
    c={solids:m.blocked.slice(),heights:m.height.slice(),layers:[]};
    cache.set(m,c);
  }
  return {...m,...(c.layers[size]??=build(m,size))};
}

export function lanePoint(m:WalkMap,x:number,y:number):Point {
  const col=Math.floor(x),row=Math.floor(y),k=m.lanes?.[row*m.w+col];
  if(!k)return {x,y};
  const dy=Math.round(k/3), dx=k-3*dy;
  // Stay on the original side of the seam for tile ownership and cover.
  const half=.4999;
  return {x:dx ? col+.5+dx*half : x,y:dy ? row+.5+dy*half : y};
}

// During path smoothing, retain the alignment waypoint inside a narrow lane.
export function aligned(m:WalkMap,x:number,y:number) {
  if(!m.lanes?.[Math.floor(y)*m.w+Math.floor(x)])return true;
  const p=lanePoint(m,x,y);
  return Math.abs(x-p.x)<=.2 && Math.abs(y-p.y)<=.2;
}

// A tick can clip the corner of a forbidden tile without ending inside it.
// Walk the crossed grid edges, checking both sides of simultaneous crossings.
// This also protects separation pushes, vehicle steering and pre-rule saves.
export function terrainStep(m:GameMap,u:Mover,ax:number,ay:number,bx:number,by:number) {
  let x=Math.floor(ax),y=Math.floor(ay);
  const endX=Math.floor(bx),endY=Math.floor(by);
  if(!Number.isFinite(ax+ay+bx+by))return false;
  if(x===endX && y===endY)return true;
  const size=clearanceClass(u), dx=bx-ax,dy=by-ay,sx=Math.sign(dx),sy=Math.sign(dy);
  const free=(i:number,j:number)=>!flank(m,i,j) && (!size || !pinched(m,size,i,j));
  while(x!==endX || y!==endY){
    const tx=x===endX?Infinity:(x+(sx>0?1:0)-ax)/dx;
    const ty=y===endY?Infinity:(y+(sy>0?1:0)-ay)/dy;
    if(tx===ty && (!free(x+sx,y)||!free(x,y+sy)))return false;
    if(tx<=ty)x+=sx;
    if(ty<=tx)y+=sy;
    if(!free(x,y))return false;
  }
  return true;
}
