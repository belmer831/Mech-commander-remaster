import { garrisonTextures } from '../garrisonArt';
import type { Unit } from '../sim';
import type { World } from '../world';
import { City } from './city';
import { FacadeCombat } from './combat';
import { Effects } from './effects';
import type { Point, Structure } from './fracture';

// Constructed on an explicit Force Fire tap or when restoring a previous order.
export class MissionCity {
  private city?:City;
  private fx?:Effects;
  private combat:FacadeCombat;

  constructor(private world:World){
    const {sim}=world;
    this.combat=sim.facades=new FacadeCombat(sim,key=>this.surfaces().find(key),(hit,d)=>{
      this.surfaces().mark(hit.target,d);
      if(d.collapsed)this.retire(hit.target);
      // BattleSound already owns gun and projectile audio in the mission.
      (this.fx??=new Effects(world)).impact(hit,d,false);
    });
    if(sim.savedDistrict){
      this.combat.restore(sim.savedDistrict,target=>{
        this.surfaces().restore(target);
        if(!target.standing)this.retire(target);
      });
      sim.savedDistrict=undefined;
    }
  }
  private surfaces(){
    const w=this.world;
    return this.city??=new City(w,w.sim.map,w.textures.get(garrisonTextures.floor).getSourceImage() as HTMLImageElement,w);
  }
  private retire(target:Structure){
    // The image now belongs to the collapse and then the static ruin. Fog
    // and occlusion must stop tinting it as a standing cover object.
    const w=this.world;
    const img=this.city!.surfaces.find(s=>s.damage===target)?.original;
    if(target.site.building)w.blds=w.blds.filter(v=>v.img!==img);
    else w.rocks=w.rocks.filter(v=>v.img!==img);
  }
  assign(units:Unit[],at:Point){
    const pick=this.surfaces().pick(at);
    if(!pick)return false;
    const armed=units.filter(u=>u.weapons.some(w=>!w.off));
    if(!armed.length)this.world.ui.toast('Select a mech with working weapons');
    else if(this.combat.assign(armed,pick.target,pick.point)){
      for(const u of armed)this.world.planned.delete(u);
    }else this.world.ui.toast('Frame exposed · Aim at another section');
    return true;
  }
  update(dt:number){
    if(this.city?.busy)this.city.update(dt);
    if(dt && this.fx?.busy)this.fx.update(dt);
  }
}
