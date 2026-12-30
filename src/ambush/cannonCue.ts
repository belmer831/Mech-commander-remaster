import {pool} from '../discovery/forge.js';
import {buildWeapon} from '../discovery/weapons.js';
import {PC14} from '../items';
import {chassisScale} from '../iso';
import type {BoreFrame} from '../pc14Charge';

const unit=12.5*chassisScale('Heavy');
const directions=Array.from({length:24},(_,i)=>{
  const a=i*Math.PI/12;
  return {x:Math.cos(a),y:Math.sin(a)};
});

// Sample the silhouette of the fitted weapon in the current pose. The
// workshop mesh is defined relative to the breech, the field frame to the tip.
export function cannonOutline(frame:BoreFrame,x:number,y:number){
  buildWeapon(PC14.id);
  const {points}=pool[PC14.id];
  const {origin,forward,right,up}=frame;
  const outline:{x:number;y:number}[]=[];
  let previous=-1;
  for(const d of directions){
    const along=(v:{x:number;y:number})=>d.x*v.x+d.y*v.y;
    const a=along(forward),b=along(right),c=along(up);
    let best=-Infinity,index=0;
    for(let i=0;i<points.length;i+=3){
      const extent=a*points[i]+b*points[i+1]+c*points[i+2];
      if(extent>best){best=extent;index=i}
    }
    if(index===previous)continue;
    previous=index;
    const f=points[index]-PC14.muzzle,r=points[index+1],h=points[index+2];
    const at=(k:'x'|'y')=>origin[k]+unit*(f*forward[k]+r*right[k]+h*up[k]);
    outline.push({x:x+at('x'),y:y+at('y')});
  }
  const first=outline[0],last=outline[outline.length-1];
  if(first.x===last.x&&first.y===last.y)outline.pop();
  return outline;
}

// Keep the ivory panels and blue optic readable. The small pointer settles
// once above the housing. A live charge uses an entirely separate effect.
export function drawCannonCue(ink:Phaser.GameObjects.Graphics,frame:BoreFrame,x:number,y:number,pixel:number,strength:number){
  const pts=cannonOutline(frame,x,y);
  const mid=(Math.min(...pts.map(p=>p.x))+Math.max(...pts.map(p=>p.x)))/2;
  const top=Math.min(...pts.map(p=>p.y))-(4+6*(1-strength))*pixel;
  const pointer=[{x:mid-5*pixel,y:top-4*pixel},{x:mid,y:top},{x:mid+5*pixel,y:top-4*pixel}];
  ink.fillStyle(0xffc153,.28*strength);
  ink.fillPoints(pts,true);
  for(const [width,color,alpha] of [[3,0x07101a,.8],[1.2,0xffd079,1]]){
    ink.lineStyle(width*pixel,color,alpha*strength);
    ink.strokePoints(pts,true,true);
    ink.lineStyle((width+.6)*pixel,color,alpha*strength);
    ink.strokePoints(pointer,false,false);
  }
}
