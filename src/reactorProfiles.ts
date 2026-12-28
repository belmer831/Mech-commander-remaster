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
// R16C. Release each arm independently, then the cockpit and the two
// vented upper shin plates. Leave the engine, pelvis and leg frames.
const raider=[
  [piece('left shoulder',.40,8578,650),piece('launcher',.39,9228,2226)],
  [piece('right shoulder',.45,5548,2136),piece('receiver',.37,7684,380),piece('barrel',.31,8064,514)],
  [piece('roof',.42,2600,1436,4),piece('chin',.33,4036,808),piece('optic',.21,4844,704)],
  [piece('left greave',.49,16670,428),piece('right greave',.49,13426,428)]
];
// Offsets from tools/jackal/build.py. Keep the hip and legs under the wreck.
const jackal=[
  [piece('left pod',.26,12338,2244),piece('left laser',.35,14582,964)],
  [piece('right pod',.26,6722,2244),piece('right laser',.35,8966,964)],
  [piece('canopy',.31,1628,418,4)],
  [piece('aft housing',.34,2046,2460,4)]
];
// W1I / W1A. Keep the undercarriage and pressure hull on the field.
const warlord=[
  [piece('left shield',.51,9952,1112),piece('launcher',.49,11064,1092),piece('cells',.28,12156,1504)],
  [piece('mantlet',.55,7396,1016),piece('receiver',.39,8412,684),piece('barrel',.44,9096,856)],
  [piece('roof',.44,4648,428,4),piece('cockpit',.49,3788,860)],
  [piece('right stack',.52,5076,1160),piece('left stack',.52,6236,1160)]
];
// Warden 03C. The last wave sheds the knee actuators and ivory shin
// fairings, leaving both load-bearing leg frames on the wreck.
const warden=[
  [piece('left shoulder',.42,17400,1528),piece('laser mount',.35,18928,400),piece('laser housing',.21,19328,576)],
  [piece('right shoulder',.42,15184,1528),piece('cannon sleeve',.38,16712,372),piece('barrel',.47,17084,316)],
  [piece('cockpit',.41,10236,2924,4),piece('optic',.36,13160,748),piece('launcher',.48,13908,604),
   piece('right tubes',.32,14512,336),piece('left tubes',.32,14848,336)],
  [piece('left piston',.32,9936,300),piece('left shin',.59,7564,172),
   piece('right piston',.32,5128,300),piece('right shin',.59,2756,172)]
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
const hostileMedium=variant(raider,.84,1.10,.79,1.02,1.02);
const hostileHeavy=variant(warlord,1,1,1,1,1);
const medium=variant(warden,.84,1.10,.79,1.02,1.02);

// Flatten static geometry once, before a lethal hit or a resumed wreck.
const masks = new Map([scout,hostileScout,hostileMedium,hostileHeavy,medium,bastion].map(profile =>
  [profile,profile.waves.flatMap(w=>w.parts.flatMap(part=>part.ranges))] as const));
export const wreckMask = (u:Unit) => masks.get(profileFor(u))!;

export function profileFor(u:Unit) {
  if(u.name==='Raider')return hostileMedium;
  if(u.name==='Jackal')return hostileScout;
  if(u.name==='Warlord')return hostileHeavy;
  return u.name==='Bastion'?bastion:u.name==='Kestrel'?scout:medium;
}
