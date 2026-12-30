// A finger on the mech means "screen me here". Aim at the ground directly
// under a tap. Preserve the raised reticle when dragging from the toolbar.
type Point = {x:number;y:number};
export function smokeAim(caster:Point, ground:Point, hitBody:boolean, dragPreview=ground):Point {
  if(hitBody || Math.hypot(ground.x-caster.x,ground.y-caster.y)<.55)
    return {x:caster.x,y:caster.y};
  return dragPreview;
}
// A screen that covers the caster starts now, even partway through a walk.
// More distant screens retain the usual move-then-cast queue semantics.
export const coversCaster=(caster:Point & {ability?:string|null},p:Point|undefined,radius:number)=>
  caster.ability==='smoke' && !!p && Math.hypot(caster.x-p.x,caster.y-p.y)<radius;
export const onSelf=(caster:Point & {ability?:string|null},p?:Point)=>
  caster.ability==='smoke' && !!p && caster.x===p.x && caster.y===p.y;
