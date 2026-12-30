import type { Rig } from '../hunter';
import type { TriangleRange } from '../hunterRenderer';
import type { Loc } from '../sim';

type Armor = Record<Loc,number>;
export type Recovery = {
  leftSocket:boolean; rightSocket:boolean; leftFrame:boolean; rightFrame:boolean;
  armL:number; armR:number; wrecked:boolean; hull:number; left:number; right:number; strain:number; time:number;
};

// Only the painted thigh and shin castings on 03C are shed. Keep the continuous
// load path through the knee, its lever, both rams, the ankle and the boot.
const shells = [
  [[988,124],[2756,172]], [[5796,124],[7564,172]]
] as const;
export function platedRanges(state:Recovery, count:number):TriangleRange[]|undefined {
  if (!state.leftFrame && !state.rightFrame) return;
  const spans:TriangleRange[]=[];
  let first=0;
  for (const side of [0,1]) {
    if (!(side ? state.leftFrame : state.rightFrame)) continue;
    for (const [at,n] of shells[side]) {
      spans.push([first,at-first]);
      first=at+n;
    }
  }
  spans.push([first,count-first]);
  return spans;
}
const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const severity=(hp:number,max:number)=>clamp((.77-hp/max)/.67);
export function recoveryState(armor:Armor, full:Armor, time:number):Recovery|undefined {
  const hull=severity(armor.t,full.t), left=severity(armor.ll,full.ll), right=severity(armor.rl,full.rl);
  const leftSocket=armor.la<=0, rightSocket=armor.ra<=0;
  // A reattached shoulder has its mechanical assembly but is missing
  // the ivory finish until the armor work is complete.
  const armL=leftSocket ? 0 : clamp((1-armor.la/full.la)/.7);
  const armR=rightSocket ? 0 : clamp((1-armor.ra/full.ra)/.7);
  if (!(hull || left || right || leftSocket || rightSocket || armL || armR)) return;
  const strain=clamp(Math.max((hull-.38)*1.55,(Math.max(left,right)-.56)*1.65,
    leftSocket && rightSocket ? .55 : leftSocket || rightSocket ? .2 : 0) + Math.min(left,right)*.22);
  return {armL,armR,wrecked:armor.t<=0,hull,left,right,strain,leftSocket,rightSocket,leftFrame:armor.ll<=0,rightFrame:armor.rl<=0,time};
}

// With one arm fitted, present the exposed socket to the camera. Allow for
// the twist in the braced pose so the other weapon stays in silhouette.
export function recoveryYaw(yaw:number,state?:Recovery) {
  if (!state || state.wrecked || state.leftSocket===state.rightSocket) return yaw;
  const front=Math.PI/4;
  return front+(state.leftSocket ? 1 : -1)*(yaw-front-.21*state.strain);
}

// Sample the rig's own planted compression keys for the two linked piston
// pairs. Override the upper bearing independently, so it never starts the
// alert five-second tracking sweep or pitches all the way into the deck.
export function braceWarden(rig:Rig, state:Recovery) {
  const {time:t, strain:k, left, right, leftSocket, rightSocket}=state;
  const {id, samples}=rig.model;
  const openSide=+leftSocket - +rightSocket;
  const side=Math.sign(left-right) || openSide || 1;
  const phase=t%6.8;
  const ramp=(start:number,duration:number)=>{
    const f=clamp((phase-start)/duration);
    return f*f*(3-2*f);
  };
  // A slow pressure build, a short check, then a valve slipping under load.
  const rise=ramp(1.3,1.9)-.74*ramp(3.38,.24)-.26*ramp(3.82,.65);
  const slip=Math.max(0,phase-3.58);
  const recoil=Math.sin(slip*19)*Math.exp(-slip*5);
  const sag=.715-.119*rise+.026*recoil+.017*Math.sin(t*1.63);
  const depth=clamp(sag*k);
  // Invert the smoothstep used to author the 03C compression keys.
  rig.clip('Collapse',84*(.5-Math.sin(Math.asin(1-2*depth)/3))/1.42);
  const j=id.Torso_Yaw, a=j*12, m=rig.local;
  for(let i=0;i<9;i++) m[a+i]=samples[a+i]/4096;
  const roll=-side*k*(.167-.043*rise+.015*recoil);
  m[a]=m[a+4]=Math.cos(roll); m[a+1]=Math.sin(roll); m[a+3]=-m[a+1];
  rig.pitch(j,-k*(.325-.088*rise+.02*recoil+.009*Math.sin(2.1*t)));
  rig.yaw(j,(openSide || side)*k*(.315+.036*Math.sin(.92*t)+.027*rise));
  for (const shoulder of [id.L_Shoulder,id.R_Shoulder]) {
    for(let i=0;i<9;i++) m[shoulder*12+i]=samples[shoulder*12+i]/4096;
    rig.pitch(shoulder,-.22*k);
  }
  rig.pitch(id.Dorsal_Launcher_Tilt,-.14*k);
}
