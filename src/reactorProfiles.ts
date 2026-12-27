import type { Piece } from './bastionFracture';
import { WAVES, type Wave } from './reactorChoreography';
import type { Unit } from './sim';

export interface ReactorProfile {
  size:number;
  rate:number;
  waves:readonly Wave[];
}

// Each range is [first triangle, count] in the indicated chassis, never
// a vertex offset. The joint names and boundaries are checked against the
// packed models in tests/reactor-geometry.cjs.
const piece=(name:string,mass:number,first:number,count:number,split?:4):Piece=>
  ({name,mass,ranges:[[first,count]],split});
const kestrel=[
  [piece('left shoulder',.26,15940,464),piece('left laser',.35,16404,688)],
  [piece('right shoulder',.26,5468,464),piece('right laser',.35,5932,688)],
  [piece('canopy',.31,692,4776,4),piece('back plating',.34,13088,2852,4)],
  [piece('left knee',.51,18440,1384),piece('right hock',.56,9352,1632)]
];
// Offsets from tools/jackal/build.py. Keep the hip and legs under the wreck.
const jackal=[
  [piece('left pod',.26,12338,2244),piece('left laser',.35,14582,964)],
  [piece('right pod',.26,6722,2244),piece('right laser',.35,8966,964)],
  [piece('canopy',.31,1628,418,4)],
  [piece('aft housing',.34,2046,2460,4)]
];
const warden=[
  [piece('left shoulder',.42,11332,1644),piece('laser housing',.35,12976,652),piece('emitter',.21,13628,612)],
  [piece('right shoulder',.42,14476,1644),piece('cannon sleeve',.38,16120,736),piece('barrel',.47,16856,1172)],
  [piece('cockpit',.41,8940,992,4),piece('launcher',.48,9932,636),piece('tubes',.32,10568,480),
   piece('launcher rail',.39,11048,284),piece('breastplate',.36,14240,236),piece('rear plate',.36,18028,428)],
  [piece('left piston',.32,1440,496),piece('left shin',.59,1936,1064),piece('right knee',.56,5520,500)]
];

export const bastion:ReactorProfile={size:1,rate:1,waves:WAVES.reactor};
function variant(parts:Piece[][],size:number,rate:number,spray:number,force:number,up:number):ReactorProfile {
  return {size,rate,waves:WAVES.reactor.map((w,i)=>({
    ...w,parts:parts[i-1]??[],sparks:Math.round(w.sparks*spray),chips:Math.round(w.chips*spray),
    force:w.force*force,up:w.up*up,ox:w.ox*size
  }))};
}
const scout=variant(kestrel,.70,1.23,.58,1.10,1.02);
const hostileScout=variant(jackal,.70,1.23,.58,1.10,1.02);
const medium=variant(warden,.84,1.10,.79,1.02,1.02);

export function profileFor(u:Unit) {
  if(u.name==='Jackal')return hostileScout;
  return u.name==='Bastion'?bastion:u.name==='Kestrel'?scout:medium;
}
