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

// Render once per sight mode. The game's phase mixer scrubs these buffers
// with the same combat clock that moves the scan line over the armor.
export function scanSignal(ctx:BaseAudioContext, locked:boolean) {
  const duration=(H1E.search+H1E.scan)*seconds, search=locked ? 0 : H1E.search*seconds;
  const rate=ctx.sampleRate, buffer=ctx.createBuffer(1,Math.round(duration*rate),rate);
  const pcm=buffer.getChannelData(0), tau=2*Math.PI;
  let carrier=0, sweepPhase=0, noise=413, low=0, high=0;
  for(let i=0;i<pcm.length;i++) {
    const t=i/rate, remaining=duration-t;
    // A band of fine motor noise keeps the scanner distinct from the alarm.
    noise=(Math.imul(1664525,noise)+1013904223)>>>0;
    high+=(noise/2147483648-1-high)*Math.min(1,12400/rate);
    low+=(high-low)*Math.min(1,4900/rate);
    const grain=high-low;
    if(t<search) {
      // Soft servo sweep, absent on a retained lock.
      const u=t/search;
      sweepPhase+=tau*(525-175*u)/rate;
      pcm[i]=Math.sin(Math.PI*u)*(.04*Math.sin(sweepPhase)+.128*grain+.023*Math.sin(sweepPhase*2.19));
    } else {
      // Upward optical whirr with a tightening pulse. Leave the last instant
      // quiet so the cannon transient marks the exact release.
      const u=(t-search)/(duration-search);
      carrier+=tau*(355+355*u*u)/rate;
      const pulses=.5+.5*Math.cos(tau*(3*u+3*u*u));
      const edge=clamp((t-search)/.018)*clamp((remaining-.018)/.046);
      const tone=Math.sin(carrier)+.38*Math.sin(2.03*carrier)+.57*Math.sin(carrier*.49);
      pcm[i]=edge*(tone*(.011+.017*u+.09*pulses**5)+grain*(.056+.042*u+.075*pulses**3));
    }
  }
  // Short sensor returns at acquisition and as the scan closes.
  const ping=(at:number,hz:number,level:number)=>{
    for(let i=0,j=Math.round(at*rate);i<rate*.084 && j<pcm.length;i++,j++) {
      const t=i/rate, env=clamp(t/.004)*Math.exp(-48*t)*clamp((.084-t)/.012);
      pcm[j]+=level*env*Math.sin(tau*t*(hz+810*t));
    }
  };
  if(!locked) ping(.026,705,.17);
  ping(search,855,.18);
  ping(search+.093,855,.12);
  ping(duration-.34,1010,.21);
  ping(duration-.15,1170,.24);
  return buffer;
}
