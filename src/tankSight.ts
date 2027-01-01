import type Phaser from 'phaser';
import { BASE_SPEED, DT, H1E } from './sim';

type Point = {x:number;y:number};
const seconds=DT/BASE_SPEED;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));

// A single pass with a short acceleration and brake. Time is in combat ticks.
export function sweep(age:number) {
  const u=clamp((age*seconds-.145)/(H1E.search*seconds-.145)), ramp=.14;
  const pos=u<ramp ? u*u/(2*ramp) : u>1-ramp ? 1-ramp-(1-u)**2/(2*ramp) : u-ramp/2;
  return .405*clamp(1-pos/(1-ramp));
}

export function drawSight(g:Phaser.GameObjects.Graphics, turret:Point, torso:number,
                          chest:Point, age:number|undefined, scale:number, tracked:boolean) {
  // Project the original left lamp relative to the rotating turret socket.
  const angle=tracked || age===undefined ? 0 : sweep(age), yaw=torso+Math.PI/4+.68;
  const x=turret.x+15*Math.cos(yaw), y=turret.y+7.5*Math.sin(yaw)-6.35;
  const t=(age??0)*seconds, on=age===undefined ? .42 : tracked ? 1 : clamp((t-.145)/.046);
  const w=Math.min(2.1,Math.max(.75,1/scale));
  const lock=tracked || age===undefined || age<H1E.search ? 0 : clamp(1-(age-H1E.search)*seconds/.13);
  if(on>0) {
    const dx=chest.x-x, dy=2*(chest.y-y);
    const ray=(a:number)=>({x:x+dx*Math.cos(a)-dy*Math.sin(a),
      y:y+.5*(dx*Math.sin(a)+dy*Math.cos(a))});
    const end=ray(angle);
    if(angle>0 && age!==undefined) {
      const trail=ray(sweep(age-.114/seconds));
      g.fillStyle(0xff4b36,.13*on).fillTriangle(x,y,trail.x,trail.y,end.x,end.y);
    }
    g.lineStyle(2.1*w,0x250e18,.6*on).lineBetween(x,y,end.x,end.y);
    g.lineStyle(1.1*w,0xff6055,on).lineBetween(x,y,end.x,end.y);
    g.fillStyle(0xff9374,on).fillCircle(end.x,end.y,(1.5+lock)*w);
  }
  const blink=!tracked && t<.1 ? 1 : on;
  g.fillStyle(0x531820).fillCircle(x,y,2.5*w);
  g.fillStyle(0xff3c26,.23*blink).fillCircle(x,y,(4+lock)*w);
  g.fillStyle(0xff4939,blink).fillCircle(x,y,2*w);
  g.fillStyle(0xffefd3,blink).fillCircle(x,y,1.15*w);
}
