import { bounds, tile } from '../crossing';
import { toScreen, toWorld } from '../iso';
import { rng, type Building } from '../map';
import type { Sim, Unit, WKind } from '../sim';
import type { Damage, FractureState, Point, Site, Structure } from './fracture';

export const origin=toScreen(tile(0,0).x,tile(0,0).y);
export const blockName=(i:number)=>'Block '+String(i+1).padStart(2,'0');
export type Contact={target:Structure;kind:WKind;point:Point};
export const endpoint=({target,point}:Pick<Contact,'target'|'point'>)=>
  ({x:target.site.x+point.x,y:target.site.y+point.y});

// Spiral out around the designated storey. A later salvo follows the lip
// of the breach, even when the original point is now empty.
export function aimRound(target:Structure,point:Point,kind:WKind,n:number,roll:()=>number){
  const a=n*2.4;
  const r=(kind==='missile'?45:kind==='ballistic'?25:14)*(.55+.45*roll());
  return n===0?target.aim(point):target.aim({x:point.x+Math.cos(a)*r,y:point.y+Math.sin(a)*r},point);
}

export type FacadeOrder={name:string;point:Point;marker:Point;rounds:number};
export type FacadeShot={name:string;point:Point;order:Point;end:Point};
export type DistrictState=Record<string,FractureState>;

// Keep the ballistic solution on the board. A tall wall is not a patch of
// ground a dozen tiles behind it. Use the near occupied cell for a block
// and the nearest stretch of the perimeter for the baked skyline.
function bearing(site:Site,point:Point,u:Unit){
  const b=site.building;
  if(b)return {
    x:Math.max(b.x+.5,Math.min(b.x+b.w-.5,Math.floor(u.x)+.5)),
    y:Math.max(b.y+.5,Math.min(b.y+b.d-.5,Math.floor(u.y)+.5))
  };
  const foot=toWorld(site.foot.x,site.foot.y);
  if(site.kind==='cover')return {x:foot.x-.5,y:foot.y-.5};
  const x=site.x+point.x;
  const p=toWorld(x,site.foot.y-Math.abs(site.foot.x-x)*.5);
  const lo=tile(bounds.left+.5,bounds.top+.5),hi=tile(bounds.right-.5,bounds.bottom-.5);
  return {x:Math.max(lo.x,Math.min(hi.x,p.x)),y:Math.max(lo.y,Math.min(hi.y,p.y))};
}

export function clearBarrier(sim:Sim,site:Site){
  const p=toWorld(site.foot.x,site.foot.y);
  const cell=(Math.round(p.y)-1)*sim.map.w+Math.round(p.x)-1;
  sim.map.blocked[cell]=sim.map.height[cell]=0;
}

// The mission owns time, aiming, heat, reloads and projectiles. The only
// persistent link to a particular surface in a unit order is plain data.
export class FacadeCombat {
  private readonly altered=new Map<string,Structure>();
  constructor(private sim:Sim,private find:(key:string|Building)=>Structure|undefined,
    private paint:(hit:Contact,d:Damage,incidental:boolean)=>void){}

  assign(units:Unit[],target:Structure,point:Point){
    const {site}=target;
    const at=target.aim(point);
    if(!at || !site.contains(point.x,point.y))return false;
    const marker=endpoint({target,point:at});
    for(const u of units){
      const p=bearing(site,point,u);
      u.queue=[];
      this.sim.orderFire(u,p.x,p.y,{name:site.name,point,marker,rounds:0},site.building);
    }
    return true;
  }
  shot(order:FacadeOrder,kind:WKind,id:number){
    const target=this.find(order.name);
    if(!target?.standing)return;
    const n=order.rounds++;
    const point=aimRound(target,order.point,kind,n,rng(id*9349+n*193));
    if(point)return {name:order.name,order:order.point,point,end:endpoint({target,point})};
  }
  impact(shot:FacadeShot,kind:WKind){
    const target=this.find(shot.name);
    if(!target?.standing)return;
    const d=target.hit(shot.point,kind,shot.order);
    if(!d)return;
    const b=target.site.building;
    if(b)this.sim.hitBuilding(b.x,b.y,Math.max(0,b.hp-b.maxHp*target.integrity),'player');
    this.apply({target,kind,point:shot.point},d,false);
  }
  // Catch stray shots on street buildings without changing damage to units
  // or letting incidental hits demolish tutorial barriers.
  incidental(b:Building,x:number,y:number,dmg:number,kind:WKind){
    const target=this.find(b);
    if(!target?.standing)return dmg;
    const pos=toScreen(x,y),s=target.site;
    const point=target.aim({x:pos.x-s.x,y:pos.y-s.y-55});
    if(!point)return dmg;
    const d=target.hit(point,kind,point,1-Math.max(0,b.hp-dmg)/b.maxHp);
    if(!d)return dmg;
    this.apply({target,kind,point},d,true);
    return d.collapsed?b.hp:dmg;
  }
  private apply(hit:Contact,d:Damage,incidental:boolean){
    const {target}=hit,{site}=target;
    this.altered.set(site.name,target);
    if(d.collapsed && site.kind==='cover')clearBarrier(this.sim,site);
    if(d.removed.length)for(const u of this.sim.player){
      const lock=u.fire?.surface;
      if(lock?.name!==site.name)continue;
      const at=target.aim(lock.point);
      if(at)lock.marker=endpoint({target,point:at});
      else this.sim.orderStop(u);
    }
    this.paint(hit,d,incidental);
  }
  save():DistrictState|undefined{
    if(this.altered.size)return Object.fromEntries([...this.altered].map(([key,t])=>[key,t.save()]));
  }
  restore(state:DistrictState,redraw:(s:Structure)=>void){
    for(const [name,data] of Object.entries(state)){
      const target=this.find(name);
      if(!target)continue;
      target.restore(data);
      this.altered.set(name,target);
      if(!target.standing && target.site.kind==='cover')clearBarrier(this.sim,target.site);
      redraw(target);
    }
    for(const u of this.sim.player){
      const lock=u.fire?.surface;
      if(lock && !this.find(lock.name)?.standing)this.sim.orderStop(u);
    }
  }
}
