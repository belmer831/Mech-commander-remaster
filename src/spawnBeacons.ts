import { HW, HH, toScreen } from './iso';

// Announce a scheduled arrival. The mission owns cancellation, occupied cells
// and deployment. Never use a spawned unit's location as a warning.
type Point = { x: number; y: number };
export type SpawnBeacon = Point & {
  id: string;
  kind: 'tank' | 'mech' | 'turret';
  due: number; // absolute battle time in simulation seconds
};
export type Viewport = { left: number; top: number; width: number; height: number };
export type Pin = Point & {
  event: SpawnBeacon;
  tile: Point;
  floor: boolean;
  s: number;
  label: string;
  r: number;
  h: number;
};

const pi=Math.PI, mod=(n:number,m:number)=>((n%m)+m)%m;
const distance=(p:Point,q:Point)=>Math.hypot(p.x-q.x,p.y-q.y);

// Clockwise perimeter, starting just after the upper left bend. Use arc length
// for spacing so a pair straddling the corner behaves like a pair on one edge.
function track({left,top,width,height}:Viewport,inset:number,radius:number,yInset:number) {
  const cx=left+width/2,cy=top+height/2,
    a=width/2-inset,b=height/2-yInset,r=Math.min(a,b,radius),
    u=a-r,v=b-r,h=2*u,k=2*v,c=pi*r/2,half=h+k+2*c,L=2*half;
  function at(s:number) {
    s=mod(s,L);
    const sign=s>=half?-1:1;
    if(sign===-1)s-=half;
    function pt(x:number,y:number){return {x:cx+x*sign,y:cy+y*sign}}
    if(s<=h)return pt(s-u,-b);
    if((s-=h)<c) return pt(u+r*Math.sin(s/r),-v-r*Math.cos(s/r));
    if((s-=c)<k) return pt(a,s-v);
    const th=(s-k)/r;
    return pt(u+r*Math.cos(th),v+r*Math.sin(th));
  }
  // Ray/rounded-box intersection. Aiming with the viewport center keeps
  // direction independent of unit selection, map axes and camera zoom.
  function hit(dx:number,dy:number) {
    const ax=Math.abs(dx),ay=Math.abs(dy);
    if(ax+ay===0)return 0;
    let s;
    if(ax*b<=ay*u){
      const x=dx*b/ay;
      s=dy<0?u+x:half+u-x;
    }else if(ay*a<=ax*v){
      const y=dy*a/ax;
      s=dx>=0?h+c+v+y:half+h+c+v-y;
    }else{
      const len=Math.hypot(ax,ay),X=ax/len,Y=ay/len;
      const proj=X*u+Y*v,cross=X*v-Y*u;
      const d=proj+Math.sqrt(Math.max(0,r*r-cross*cross));
      const arc=Math.atan2(Math.max(0,Y*d-v),Math.max(0,X*d-u))*r;
      s=dy<0?(dx>=0?h+c-arc:L-c+arc):(dx>=0?h+c+k+arc:half+h+c-arc);
    }
    return mod(s,L);
  }
  return {cx,cy,at,hit,L};
}
export function countdown(remaining:number) {
  const tenths=Math.ceil(remaining*10-1e-7);
  return tenths<=0 ? 'HOLD' : tenths>=100 ? String(Math.ceil(tenths/10)) : (tenths/10).toFixed(1);
}

// Gameplay supplies tile coordinates. Layout, spacing and hit testing use CSS pixels.
export class BeaconLayout {
  private orders = new Map<string,number>();
  private previous = new Map<string,Point>();

  place(events:readonly SpawnBeacon[],rect:Viewport,origin:Point,z:number,now:number):Pin[] {
    const {left,top,width,height}=rect;
    const r=Math.round(Math.min(29,Math.max(24,Math.min(width,height)*.065)));
    const h=Math.round(r*.44);
    if(!events.length || width<2*r+16 || height<2*h+2) {
      this.orders.clear();
      this.previous.clear();
      return [];
    }
    const rim=track(rect,r,5,h),{cx,cy,L}=rim;
    const pins:Pin[]=[];
    const right=left+width,bottom=top+height;
    for(const event of events) {
      const world=toScreen(event.x,event.y);
      const tile={x:(world.x-origin.x)*z,y:(world.y-origin.y)*z};
      // On a very short screen the upright label can be taller than the tile.
      const floor=Math.min(tile.x-left,right-tile.x)>=HW*z &&
        Math.min(tile.y-top,bottom-tile.y)>=Math.max(10,HH*z);
      const s=rim.hit(tile.x-cx,tile.y-cy);
      const pos=floor?tile:rim.at(s);
      pins.push({...pos,event,tile,s,floor,r,h,label:countdown(event.due-now)});
    }
    // Move a nearby pair along the edge. Keep their order as the camera
    // swings past a shared bearing. Ground timers stay on their precise tile.
    const edge=pins.filter(p=>!p.floor);
    const crowded = new Set<string>();
    for(let i=0;i<edge.length;i++)for(let j=i+1;j<edge.length;j++){
      const a=edge[i],b=edge[j];
      const ds=mod(b.s-a.s+L/2,L)-L/2;
      if(Math.abs(ds)>2*(r+h)+12)continue;
      const mid=a.s+ds*.5;
      const before=rim.at(mid-1),after=rim.at(mid+1);
      const dist=Math.max(.001,distance(before,after));
      const dx=(after.x-before.x)/dist,dy=(after.y-before.y)/dist;
      let order=Math.sign(ds)||1;
      // Two entries on one street must stay separately tappable, including
      // when their centers project to the same point on the edge.
      const gapX=2*r+5,gapY=2*h+5;
      const apart=(u:Point,v:Point)=>Math.abs(u.x-v.x)>=gapX-.001||Math.abs(u.y-v.y)>=gapY-.001;
      if(apart(a,b))continue;
      const side=(b.tile.x-a.tile.x)*dx+(b.tile.y-a.tile.y)*dy;
      const pair=a.event.id+'|'+b.event.id;
      crowded.add(pair);
      order=this.orders.get(pair)??(Math.abs(ds)>1?order:(Math.sign(side)||order));
      this.orders.set(pair,order);
      let lo=0,hi=gapX+gapY;
      for(let n=0;n<10;n++){
        let m=(lo+hi)/2;
        if(apart(rim.at(mid-m),rim.at(mid+m)))hi=m;else lo=m;
      }
      a.s=mid-hi*order;b.s=mid+hi*order;
      Object.assign(a,rim.at(a.s));Object.assign(b,rim.at(b.s));
    }
    // Avoid keeping the crowded order when the bearings separate.
    for(const pair of this.orders.keys()) if(!crowded.has(pair)) this.orders.delete(pair);
    // A tile on the road always wins its position. Reserve space around
    // it for any remaining edge labels as the camera crosses that road.
    const placed=pins.filter(p=>p.floor);
    for(const pin of edge){
      const clear=(pos:Point)=>placed.every(other=>{
        const x=Math.abs(pos.x-other.x),y=Math.abs(pos.y-other.y);
        if(!other.floor)return x>=2*r+3||y>=2*h+3;
        if(x<r+10 && y<h+12)return false;
        return Math.max(0,x-r-3)/(HW*z)+Math.max(0,y-h-3)/(HH*z)>=1;
      });
      if(!clear(pin)){
        const prev=this.previous.get(pin.event.id);
        let best:Point|undefined,score=Infinity;
        for(const direction of [-1,1]){
          for(let v=2;v<L/2;v+=2){
            const q=rim.at(pin.s+v*direction);
            if(!clear(q))continue;
            const cost=v+(prev?Math.min(distance(q,prev)*1.4,90):0);
            if(cost<score){score=cost;best=q}
            break;
          }
        }
        if(best)Object.assign(pin,best);
      }
      placed.push(pin);
    }
    this.previous.clear();
    for(const p of edge)this.previous.set(p.event.id,p);
    return pins;
  }
}

export function edgeHit(pins:readonly Pin[],x:number,y:number) {
  let best:Pin|undefined, nearest=Infinity;
  for (const p of pins) {
    if(p.floor && Math.abs(p.x-x)<8 && Math.abs(p.y-y)<10)return;
    if(p.floor || Math.abs(x-p.x)>p.r+5 || Math.abs(y-p.y)>Math.max(20,p.h)) continue;
    const d=Math.hypot(p.x-x,p.y-y);
    if(d<nearest){ nearest=d; best=p; }
  }
  return best?.event.id;
}
