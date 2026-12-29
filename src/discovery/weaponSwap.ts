import type { Rig } from '../hunter';
import { PC14 } from '../items';

// Times in seconds from the tap. The last wrench click is at 640 ms.
export type WeaponSwap = {slot:number; previous:string|null; start:number};
export type SwapFrame = {slot:number; departing:boolean; travel:number; reveal:number; lock:number};
export type SwapLight = {first:number; end:number; plane:number; light:number};

const smooth=(x:number)=>{
  x=Math.max(0,Math.min(1,x));
  return x*x*(3-2*x);
};

export function swapFrame(swap:WeaponSwap, installed:string|null, now:number):SwapFrame|undefined {
  const t=(now-swap.start)/1000, {slot,previous}=swap;
  if (previous && t<.27) {
    return {slot,departing:true,travel:smooth(t/.27),reveal:1-smooth((t-.105)/.165),lock:0};
  }
  if (!installed || t>=.86) return;
  const start=previous ? .27 : 0;
  // Guide the module onto the rail, pull the last few centimetres tight,
  // then let the suspension rebound without changing the weapon scale.
  const travel=1-.84*smooth((t-start)/(.54-start))-.16*smooth((t-.54)/.10)
    +.055*Math.sin(Math.PI*smooth((t-.64)/.18));
  return {slot,departing:false,travel,reveal:smooth((t-start)/.19),
    lock:smooth((t-.59)/.05)*(1-smooth((t-.64)/.20))};
}

export function moveWeapon(rig:Rig, frame:SwapFrame, weapon:string, size:number):SwapLight {
  const {slot,departing,travel,reveal,lock}=frame;
  const {id,layout}=rig.model;
  const scout=id.Kestrel_Root!==undefined, heavy=id.Missile_Bay!==undefined;
  const roof=slot===2, right=slot===(scout ? 1 : 0);
  const side=right?'R':'L';
  const first=roof ? id.Missile_Bay??id.Dorsal_Launcher_Tilt
    : scout ? id[side+'_Laser'] : heavy ? id[side+'_Weapon_Hardpoint']
    : right ? id.R_Autocannon_Module : id.L_A2_Laser_Module;
  // The models store each joint followed by its children in depth-first order.
  let end=first+1;
  while(end<layout.parents.length && layout.parents[end]>=first) end++;
  const p=first*12;
  if(roof) {
    rig.local[p+10]+=(weapon===PC14.id ? .36 : .63)*travel;
    rig.local[p+11]+=.22*travel;
  } else {
    rig.local[p+9]+=(right?-1:1)*(heavy ? .64 : .92)*travel;
    rig.local[p+10]+=(departing?-.53:.52)*travel;
    rig.local[p+11]+=.57*Math.min(1,travel*2);
    rig.pitch(first,(departing ? .12 : -.075)*travel);
  }
  // Sweep in world height, so the same edge crosses cage, barrel and muzzle.
  const extent=roof ? (weapon===PC14.id?1.95:1.18) : heavy ? .98 : .68;
  return {first,end,plane:size*(extent-(extent+.94)*reveal),light:departing?-1:lock};
}
