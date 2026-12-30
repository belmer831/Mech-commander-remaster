import { crossing, tile } from '../crossing';
import { toScreen, toWorld } from '../iso';
import { rng } from '../map';
import { Sim, type Unit, type Weapon, type WKind } from '../sim';
import { Structure, type Damage, type Point } from './fracture';

export const origin=toScreen(tile(0,0).x,tile(0,0).y);
export const lineup=[
  {name:'Kestrel',weapon:'Twin lasers',kind:'energy',asset:'kestrel/k02',color:0x76ecff,at:tile(2.65,4.3)},
  {name:'Warden',weapon:'Autocannon',kind:'ballistic',asset:'hunter/d1',color:0xffc171,at:tile(4.8,3.15)},
  {name:'Bastion',weapon:'Missiles',kind:'missile',asset:'bastion/h1-07a',color:0xff9078,at:tile(7,2.25)}
] as const;
export type Lock={target:Structure; point:Point; marker:Point; rounds:number; stage:string; integrity:number};
export type Round={
  owner:Unit; target:Structure; kind:WKind; point:Point; order:Point; port:number;
  start:number; duration:number; launched:boolean;
};
export const endpoint=(r:Round)=>({x:r.target.site.x+r.point.x,y:r.target.site.y+r.point.y});

// Isolated exercise. The real squad, steering, pathfinder, mounts, reload and
// traverse use the normal 20 Hz clock. Range ammunition has no heat or range
// limit and the player can designate elevated surfaces past the walk boundary.
export class DemolitionRange extends Sim {
  readonly locks=new Map<Unit,Lock>();
  readonly rounds:Round[]=[];
  breaches=0;
  private spreadRoll=rng(3941);
  onLaunch?:(round:Round)=>void;
  onImpact?:(round:Round,damage:Damage)=>void;

  constructor(){
    const map=crossing.map();
    map.reveal=true;
    map.spawns=[];
    super(map,[]);
    for(const spec of lineup){
      const u=this.mech(spec.name,'player',spec.at.x,spec.at.y);
      u.beh=null;
      u.face=u.torso=u.pface=u.ptorso=-Math.PI*.72;
      u.maxRange=u.engage=80;
      u.weapons=u.weapons.filter(w=>w.kind===spec.kind);
      u.weapons.forEach((w,i)=>{
        Object.assign(w,{range:80,min:0,heat:0,t:i*.29,rate:1,
          cd:spec.kind==='energy'?1.05:spec.kind==='ballistic'?.32:2.25});
      });
    }
  }
  override los(){ return true; }

  override orderStop(u:Unit){
    super.orderStop(u);
    this.locks.delete(u);
    // Cancel the unfired part of a rack. Flying missiles retain their lock.
    for(let i=this.rounds.length-1;i>=0;i--)
      if(this.rounds[i].owner===u && !this.rounds[i].launched)this.rounds.splice(i,1);
  }
  move(units:Unit[],at:Point){
    for(const u of units){
      this.orderStop(u);
      this.orderMove(u,at.x,at.y);
    }
    if(units.length>1)this.spread();
  }
  assign(units:Unit[],target:Structure,point:Point){
    const s=target.site;
    const marker=target.aim(point);
    if(!marker || !s.contains(point.x,point.y))return false;
    // Bearing uses the base of this face. The endpoint remains on the
    // selected storey instead of being inverse-projected through the roof.
    const aim=toWorld(s.x+point.x,s.foot.y-Math.abs(s.foot.x-s.x-point.x)*.5);
    for(const u of units){
      this.orderStop(u);
      this.orderFire(u,aim.x,aim.y);
      u.fire={...aim,b:s.building??null};
      this.locks.set(u,{target,point:{...point},marker,rounds:0,...target.inspect(point)});
    }
    return true;
  }

  override fire(u:Unit,w:Weapon){
    const lock=this.locks.get(u);
    if(!lock)return;
    const {target,point}=lock;
    const distance=this.dist(u,u.fire!);
    const kind=w.kind;
    for(let i=0;i<w.shots;i++){
      const n=lock.rounds++;
      // Spiral out from the tap. Lasers cut tightly, shells walk along the
      // edge, and rack ports fan out independently from a common solution.
      const a=n*2.4;
      const r=(kind==='missile'?45:kind==='ballistic'?25:14)*(.55+.45*this.spreadRoll());
      const p=n===0?lock.marker:target.aim({x:point.x+Math.cos(a)*r,y:point.y+Math.sin(a)*r},point)??lock.marker;
      this.rounds.push({owner:u,target,kind,point:p,order:point,port:kind==='missile'?i:w.loc==='ra'?1:0,
        start:this.time+i*.10,duration:kind==='energy'?0:kind==='ballistic'?Math.min(.56,.11+distance*.019):Math.min(1.28,.52+distance*.046),
        launched:false});
    }
  }

  override step(){
    super.step(false);
    this.events.length=0;
    // Consume a round before applying it. A collapse can cancel later ports
    // from this same salvo as well as orders belonging to the other mechs.
    for(let i=0;i<this.rounds.length;){
      const r=this.rounds[i];
      if(this.time+1e-6<r.start){i++;continue;}
      if(!r.launched){ r.launched=true;this.onLaunch?.(r); }
      if(this.time+1e-6<r.start+r.duration){i++;continue;}
      this.rounds.splice(i,1);
      const target=r.target;
      if(!target.standing)continue;
      const breached=target.breached;
      const damage=target.hit(r.point,r.kind,r.order);
      if(!damage)continue;
      if(!breached && target.breached)this.breaches++;
      const {building,kind,foot}=target.site;
      if(building){
        // Use the game's normal collapse path for street buildings. The
        // background is never inserted into the navigation grid.
        const hp=building.maxHp*target.integrity;
        this.hitBuilding(building.x,building.y,Math.max(0,building.hp-hp),'player');
      }
      if(damage.collapsed && kind==='cover'){
        const p=toWorld(foot.x,foot.y);
        const cell=(Math.round(p.y)-1)*this.map.w+Math.round(p.x)-1;
        this.map.blocked[cell]=this.map.height[cell]=0;
      }
      for(const [u,lock] of this.locks){
        if(lock.target!==target)continue;
        Object.assign(lock,target.inspect(lock.point));
        if(!damage.removed.length)continue;
        const marker=target.aim(lock.point);
        if(marker)lock.marker=marker;
        else{
          // This may remove unfired rack ports from the rounds array.
          this.orderStop(u);
          i=0;
        }
      }
      this.onImpact?.(r,damage);
    }
  }
}
