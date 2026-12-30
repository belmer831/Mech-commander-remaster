import type {World} from '../world';
import type {Building, GameMap} from '../map';
import {toScreen,OX,OY} from '../iso';
import {routes} from './field';
import {landmarks,shots,surveyFrame,SurveyPatrol,tourTime} from './survey';
import {line} from './airText';
import {drawCannonCue} from './cannonCue';
import {spriteFrame} from '../pc14Charge';
import {PC14} from '../items';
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
// Compute this with gameplay bounds enabled. Restoring them after the
// flyover must leave the exact same framing, even on very tall screens.
export function squadView(w:World){
  const cam=w.cameras.main;
  const squad=w.sim.player.map(u=>toScreen(u.x,u.y));
  const middle=(v:number[])=>(Math.min(...v)+Math.max(...v))/2;
  const scroll=cam.getScroll(middle(squad.map(p=>p.x)),middle(squad.map(p=>p.y))-32);
  return {x:scroll.x+cam.width/2,y:scroll.y+cam.height/2};
}

export function survey(w:World,start:()=>void,rate:number){
  const air=w.air!,cam=w.cameras.main;
  // Use the gameplay scale from World for every shot, including Skip.
  // centerOn updates midPoint in place, so keep a copy of the actual
  // briefing view rather than estimating its center from a squad member.
  const origin={x:cam.midPoint.x,y:cam.midPoint.y};
  const formation=squadView(w);
  const points=landmarks.map(pt=>{
    const p=toScreen(...pt);
    return {x:p.x,y:p.y-32};
  }).concat(formation);
  const patrol=air.survey=new SurveyPatrol();
  // Tall portrait screens otherwise clamp the northern barricade below center.
  const bounded=cam.useBounds;
  cam.useBounds=false;
  const tour=document.createElement('div');
  tour.id='crossing-tour';
  tour.className='air-tour';
  tour.innerHTML='<div class="tour-heading" role="status"><small></small><strong></strong></div>'+
    '<div class="tour-footer"><span>Training 03</span><button type="button"></button></div><i></i>';
  tour.querySelector('button')!.textContent=line('skipTour');
  document.body.append(tour);
  const heading=tour.querySelector<HTMLElement>('.tour-heading')!;
  const ink=w.add.graphics().setDepth(200005);
  const boss=patrol.sim.enemies.find(u=>u.weapons.some(w=>w.itemId===PC14.id));
  const model=boss && w.views.find(v=>v.u.id===boss.id);
  let previous:number|undefined,t=0,active=true,focus=0;
  // The rig and sprite position are both updated during World.render.
  // Draw after that pass so the outline never trails a moving barrel.
  const highlight=()=>{
    if(!focus || !boss || !model?.high.visible)return;
    const frame=model.hunter?.cannonFrame()??spriteFrame(boss.torso);
    const pixel=cam.width/(cam.zoom*tour.offsetWidth);
    drawCannonCue(ink,frame,model.high.x,model.high.y,pixel,focus);
  };
  const clear=()=>{
    active=false;
    w.events.off('preupdate',tick);
    w.events.off('postupdate',highlight);
    w.events.off('shutdown',clear);
    cam.useBounds=bounded;
    air.survey=undefined;
    tour.remove();ink.destroy();
  };
  const stop=()=>{
    if(!active)return;
    clear();
    air.sweep=1;
    w.fogV=-1;
    cam.centerOn(formation.x,formation.y);
    start();
  };
  let last=-1;
  const tick=()=>{
    // A tab switch should not skip over an entire patrol or its caption.
    const now=performance.now(),dt=previous===undefined?0:Math.min(.15,(now-previous)/1000);
    previous=now;
    t+=dt;
    if(t>=tourTime){stop();return}
    patrol.advance(dt*rate);
    const {i,from,to,blend:f,sweep,opacity,cannon}=surveyFrame(t);
    focus=cannon;
    const a=from<0?origin:points[from],b=points[to];
    if(last!==i){
      tour.querySelector('small')!.textContent=shots[i].label;
      tour.querySelector('strong')!.textContent=shots[i].speech;
      last=i;
    }
    heading.style.opacity=String(opacity);
    tour.querySelector('i')!.style.transform='scaleX('+t/tourTime+')';
    cam.centerOn(a.x+f*(b.x-a.x),a.y+f*(b.y-a.y));
    air.sweep=sweep;
    if(air.sweep>0)w.fogV=-1;
    ink.clear();
    for(const [n,route] of routes.entries()){
      const points=route.map(([x,y])=>toScreen(x,y));
      ink.lineStyle(1.7/w.zoom,0xff9d77,(from===n?.95:.32)*(1-air.sweep));
      ink.strokePoints(points,true,true);
    }
  };
  tour.querySelector('button')!.onclick=stop;
  w.events.on('preupdate',tick);
  w.events.on('postupdate',highlight);
  w.events.once('shutdown',clear);
  tick();
}
