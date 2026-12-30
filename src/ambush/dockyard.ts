import type {World} from '../world';
import {toScreen,OX,OY} from '../iso';
import {routes} from './field';

export function preloadDock(w:World){
  if(!w.textures.exists('air-quay'))w.load.image('air-quay',new URL('./art/quay.webp',import.meta.url).href);
  if(!w.textures.exists('air-stack'))w.load.spritesheet('air-stack',new URL('./art/cargo.webp',import.meta.url).href,
    {frameWidth:384,frameHeight:320});
}
export function drawDock(w:World){
  // The orthographic render is centered on (16,16), with 32px half-tiles.
  // The low barricades are cast into the apron. All destructible stacks are
  // depth-sorted sprites, anchored at the center of their actual footprint.
  w.add.image(OX,OY+512,'air-quay').setDepth(-100);
}
export function dockStack(w:World,i:number,x:number,y:number){
  return w.add.image(x,y,'air-stack',i).setOrigin(.5,205/320).setDepth(y);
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
