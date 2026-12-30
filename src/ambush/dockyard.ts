import type {World} from '../world';
import type {Building, GameMap} from '../map';
import {toScreen,OX,OY} from '../iso';
import {routes} from './field';
import atlas from './art/frames.json';

const frames:Record<string,number[]> = atlas;
const quay='air-quay', cargo='air-stack';
const address=(b:Building)=>[b.x,b.y,b.w,b.d].join(',');
export const DOCK_SKY=0x031727;

export function preloadDock(w:World){
  if(!w.textures.exists(quay))w.load.image(quay,new URL('./art/quay.webp',import.meta.url).href);
  if(!w.textures.exists(cargo))w.load.image(cargo,new URL('./art/cargo.webp',import.meta.url).href);
}

// The 3520 × 2016 plate is centered on tile coordinates (16,16).
// Art outside the play area has no collision, visibility or targeting cells.
export function drawDock(w:World,map:GameMap){
  if(!w.textures.exists(quay)||!w.textures.exists(cargo)||
     map.buildings.some(b=>!frames[address(b)]))return;
  w.textures.get(quay).setFilter(0);
  const kit=w.textures.get(cargo);
  kit.setFilter(0);
  for(const [key,[x,y,width,height]] of Object.entries(frames)){
    if(!kit.has(key))kit.add(key,0,x,y,width,height);
  }
  w.add.image(OX,OY+512,quay).setDepth(-100);
  return dockHaze(w,map);
}

// A frame's final pair is the projected footprint center in its trimmed
// 2× image. Preserve that anchor even if a neighboring stack has collapsed.
function place(w:World,key:string,x:number,y:number){
  const [,,width,height,ax,ay]=frames[key];
  const p=toScreen(x,y);
  return w.add.image(p.x,p.y,cargo,key)
    .setOrigin(ax/width,ay/height).setScale(.5).setDepth(p.y);
}
export function dockStack(w:World,b:Building){
  return place(w,address(b),b.x+b.w/2,b.y+b.d/2);
}
export function dockBarrier(w:World,x:number,y:number){
  return place(w,y===23&&x>=15&&x<22?'shield':'bollard',x+.5,y+.5);
}

// Cast onto the ground below the fog, never onto adjacent units. Share the
// texture across identical footprints. World removes it with the last known
// building, including when a collapse is discovered after leaving the area.
export function dockShadow(w:World,b:Building){
  const key='air-shadow-'+b.w+'-'+b.d;
  const span=b.w+b.d;
  if(!w.textures.exists(key)){
    const tex=w.textures.createCanvas(key,span*32+48,span*16+34)!;
    const ctx=tex.context;
    ctx.translate(b.d*32+30,6);
    ctx.beginPath();
    for(const [x,y] of [[0,0],[b.w,0],[b.w,b.d],[0,b.d]])ctx.lineTo((x-y)*32,(x+y)*16);
    ctx.closePath();
    ctx.fillStyle='rgba(12,17,32,.42)';
    ctx.shadowColor='rgba(12,17,32,.42)';
    ctx.shadowBlur=6;
    ctx.shadowOffsetX=-14;
    ctx.shadowOffsetY=10;
    ctx.fill();
    ctx.shadowOffsetX=-3;
    ctx.shadowOffsetY=3;
    ctx.fill();
    tex.refresh();
    tex.setFilter(0);
  }
  const p=toScreen(b.x,b.y);
  return w.add.image(p.x-b.d*32-30,p.y-6,key).setOrigin(0).setDepth(-97);
}

// The tapered end of a container row leaves empty screen space inside its
// bounding box. Only a painted pixel can intercept an aimed ground order.
export function hitsDock(img:Phaser.GameObjects.Image,x:number,y:number){
  if(img.texture.key!==cargo)return true;
  const px=Math.floor((x-img.x)/img.scaleX+img.displayOriginX);
  const py=Math.floor((y-img.y)/img.scaleY+img.displayOriginY);
  return (img.scene.textures.getPixelAlpha(px,py,cargo,img.frame.name)??0)>32;
}

// Scenery beyond the north and west roads follows the nearest visible quay.
// Only the off-board portion is softly shaded. The on-board shroud, pings
// and last-known contacts remain entirely under the simulation's control.
function dockHaze(w:World,map:GameMap){
  const key='air-harbor-haze';
  const tex=(w.textures.exists(key)?w.textures.get(key):w.textures.createCanvas(key,880,504)) as Phaser.Textures.CanvasTexture;
  tex.setFilter(0);
  const overlay=w.add.image(OX,OY+512,key).setScale(4).setDepth(-42).setVisible(false);
  const ctx=tex.context;
  let last='';
  return ()=>{
    let edge='';
    for(let i=0;i<map.h;i++)edge+=w.tileState(0,i)===2?'1':'0';
    for(let i=0;i<map.w;i++)edge+=w.tileState(i,0)===2?'1':'0';
    if(edge===last)return;
    last=edge;
    overlay.setVisible(edge.includes('0'));
    if(!overlay.visible)return;
    ctx.save();
    ctx.clearRect(0,0,880,504);
    const ox=440,oy=124; // (OX,OY), relative to the quarter-size plate
    ctx.fillStyle='#031727';
    ctx.fillRect(0,0,880,504);
    ctx.globalCompositeOperation='destination-out';
    ctx.beginPath();
    for(const [x,y] of [[0,0],[map.w,0],[map.w,map.h],[0,map.h]])ctx.lineTo(ox+8*(x-y),oy+4*(x+y));
    ctx.closePath();
    ctx.fill();
    for(let i=0;i<edge.length;i++)if(edge[i]==='1'){
      const d=i<map.h?-i-.5:i-map.h+.5;
      const x=ox+d*8,y=oy+Math.abs(d)*4;
      const glow=ctx.createRadialGradient(x,y,6,x,y,78);
      glow.addColorStop(0,'#000');
      glow.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=glow;
      ctx.fillRect(x-78,y-78,156,156);
    }
    ctx.restore();
    tex.refresh();
    overlay.setAlpha(.48);
  };
}
const ease=(x:number)=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,x)));
export function survey(w:World,start:()=>void){
  const air=w.air!,cam=w.cameras.main;
  const shots=w.sim.enemies.map(u=>toScreen(u.x,u.y)).concat(toScreen(16,15),toScreen(7.5,19.5));
  const labels=[
    ['West  /  Jackal','Draw the scout down the west road.'],
    ['East  /  Raider','The warehouse hides Kestrel’s approach.'],
    ['Center  /  Warlord','Two arm guns. One PC-14. Break its lock.'],
    ['Signal lost','The patrols are moving. Find them again.']
  ];
  const tour=document.createElement('div');
  tour.id='crossing-tour';
  tour.innerHTML='<div class="tour-heading" role="status"><small></small><strong></strong></div>'+
    '<div class="tour-footer"><span>Training 03</span><button type="button">Skip flyover »</button></div><i></i>';
  document.body.append(tour);
  const ink=w.add.graphics().setDepth(200005);
  const started=performance.now();
  const clear=()=>{
    w.events.off('preupdate',tick);
    w.events.off('shutdown',clear);
    tour.remove();ink.destroy();
  };
  const stop=()=>{
    clear();
    air.sweep=1;
    w.fogV=-1;
    w.setZoom(.76);
    cam.centerOn(shots[4].x,shots[4].y);
    start();
  };
  let last=-1;
  const tick=()=>{
    const t=(performance.now()-started)/1000;
    if(t>=12){stop();return}
    const i=Math.min(3,Math.floor(t/3)),a=shots[i],b=shots[i+1],f=ease((t-i*3-1.65)/1.35);
    if(last!==i){
      tour.querySelector('small')!.textContent=labels[i][0];
      tour.querySelector('strong')!.textContent=labels[i][1];
      last=i;
    }
    tour.querySelector('i')!.style.transform='scaleX('+t/12+')';
    const z=[.92,.92,1.2,.44,.76];
    w.setZoom(z[i]+f*(z[i+1]-z[i]));
    cam.centerOn(a.x+f*(b.x-a.x),a.y-32+f*(b.y-a.y));
    air.sweep=ease((t-8.75)/1.8);
    if(air.sweep>0)w.fogV=-1;
    ink.clear();
    for(const [n,route] of routes.entries()){
      const points=route.map(([x,y])=>toScreen(x,y));
      ink.lineStyle(1.7/w.zoom,0xff9d77,(i===n?.95:.32)*(1-air.sweep));
      ink.strokePoints(points,true,true);
      const p=points[0];
      ink.strokeEllipse(p.x,p.y,82,41);
    }
  };
  tour.querySelector('button')!.onclick=stop;
  w.events.on('preupdate',tick);
  w.events.once('shutdown',clear);
  tick();
}
