import type Phaser from 'phaser';
import type { Building, GameMap } from './map';
import { DESERT_COVER_PX } from './desertLayout';
import { defaultSun, type Sun } from './sunlight';

// Map overrides travel with a custom level. Missions without an override
// can share a lighting setup, including the urban sandbox variants.
const missionSun:Partial<Record<string, Sun>> = {
  tut0: { azimuth: 8, elevation: 59 },
  tut1: defaultSun,
  tutAir: { azimuth: 15, elevation: 72 }
};
export function levelSun(map:GameMap, mission:string) {
  return map.sun ?? missionSun[mission] ?? defaultSun;
}

// Heights are the rise of the solid roof above the footprint, in projected
// pixels at zoom 1. Collision tiers, antennae and transparent padding are
// deliberately excluded.
type Sprite = Phaser.GameObjects.Image;
export function buildingRise(b:Building, img:Sprite, city:boolean, dock:boolean) {
  if (city) return b.w===2 ? 106 : 82;
  if (dock) return Math.max(1,img.displayOriginY*img.scaleY-(b.w+b.d)*8);
  if (img.texture.key==='desert-mesh-workshop') return DESERT_COVER_PX[3];
  return Math.max(1,img.displayHeight-(b.w+b.d)*16);
}
export function coverRise(map:GameMap,x:number,y:number,img:Sprite,city:boolean,desert:boolean,dock:boolean) {
  const tier=map.height[y*map.w+x]===1?1:2;
  if (city) return DESERT_COVER_PX[tier];
  if (desert) {
    const style=map.desert?.scrap?.find(r=>r.x===x && r.y===y)?.style;
    const taper = style===7 ? .68 : style===11 || style===12 ? .56 : 1;
    return DESERT_COVER_PX[tier]*taper;
  }
  if (dock) return Math.max(1,img.displayOriginY*img.scaleY-16);
  return img.texture.key==='rock'?30:tier===1?14:map.theme==='range'?29:24;
}
