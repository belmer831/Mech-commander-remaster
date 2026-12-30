import type Phaser from 'phaser';
import { band, ink, ringWidth } from './commandRing';
import type { CoverPen } from './coverOverlay';
import { HH, HW } from './iso';

type Point = {x:number;y:number};
type Graphics = Phaser.GameObjects.Graphics;
const gold=0xffd25d, light=0xfff5bd, slope=HH/HW, quarter=Math.PI/2;

// Both prompts continue cycling while the simulation is paused.
export function cueBeat(ms:number, reduced:boolean) {
  const phase=reduced ? .32 : (ms%1600)/1600;
  const distance=Math.max(0,phase<.28 ? 1-phase/.28 : (phase-.57)/.43);
  const open=.5-.5*Math.cos(Math.PI*distance);
  return {open, wave:reduced ? 1 : (phase+.8)%1};
}
type Beat = ReturnType<typeof cueBeat>;

// Cut four arcs from the projected footprint. The gaps and ink keylines
// keep the same visual weight on the long and short axes of the ellipse.
function brackets(g:CoverPen,c:Point,r:number,px:number,open:number,color=gold,quiet=false) {
  const gap=(4.7+2.2*open)*px/r;
  for(let i=0;i<4;i++) {
    const start=i*quarter+gap/(i%2 ? 1 : slope);
    const end=(i+1)*quarter-gap/(i%2 ? slope : 1);
    const under={start:start-1.1*px/r,end:end+1.1*px/r};
    if(quiet) {
      band(g,c,r,under,3.5*px,ink,.82);
      band(g,c,r,{start,end},ringWidth*px,color,.94);
      continue;
    }
    band(g,c,r,under,9*px,color,.09*(1-open));
    band(g,c,r,under,5.3*px,ink,.97);
    band(g,c,r,{start,end},(ringWidth+.85)*px,color,1);
    if(color===gold)band(g,c,r,{start,end},1.1*px,light,.7*(1-open));
  }
}

export function selectCue(g:CoverPen,foot:Point,px:number,footprint:number,{open}:Beat) {
  // Stop just outside the unit rim so selection, fire and cover stay visible.
  const radius=footprint+(6+10*open)*px;
  brackets(g,foot,radius,px,open);
}

// Gear is drawn on the near side of a wreck. The hit test and the ring
// share this radius, distinct from the simulated pickup location.
export const salvageRadius=(px:number)=>Math.max(31,22*px);
export function salvageCue(g:CoverPen,center:Point,px:number,beat?:Beat) {
  const radius=salvageRadius(px);
  if(beat)selectCue(g,center,px,radius,beat);
  else brackets(g,center,radius,px,0,0x8fffd1,true);
}

export function moveCue(g:Graphics,c:Point,px:number,{open,wave}:Beat,labelColor?:number) {
  const {x,y}=c,r=Math.max(36,23*px);
  const color=labelColor??gold;
  const disk=(radius:number,color:number,opacity:number)=>{
    g.fillStyle(color,opacity);
    g.fillEllipse(x,y,2*radius,2*radius*slope,48);
  };
  disk(r,ink,labelColor===undefined ? .38 : .95);
  if(labelColor===undefined)disk(r,gold,.10+.11*(1-open));
  if(wave<1) {
    const ripple=8*px+(r+15*px)*(1-(1-wave)**2);
    const fade=1-wave**1.25;
    g.lineStyle(3*px,ink,.48*fade);
    g.strokeEllipse(x,y,2*ripple,2*ripple*slope,56);
    g.lineStyle(1.65*px,color,.96*fade);
    g.strokeEllipse(x,y,2*ripple,2*ripple*slope,56);
  }
  brackets(g,c,r+8*open*px,px,open,color);
  if(labelColor!==undefined)return; // The waypoint letter replaces the pip.
  // The center remains motionless, exactly on the tile the command uses.
  disk(7.1*px,ink,1);
  disk(5.45*px,gold,1);
  disk(3.15*px,light,1);
}
