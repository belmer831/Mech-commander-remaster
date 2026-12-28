import type { World } from './world';
import { toScreen } from './iso';
import { marks, tile, zones } from './crossing';
import { rescueObjectives } from './crossingCopy';
import './crossingFlyover.css';

const screen=(p:{x:number,y:number})=>toScreen(p.x,p.y);
const blend=(a:number,b:number,f:number)=>a+(b-a)*f;
const ease=(x:number)=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,x)));
const route=[marks.SOS,tile(5,4.4),tile(5,9.5),zones[0].center,zones[1].center,
  tile(5,24.5),tile(8.5,26),zones[2].center].map(screen);
// The bridge is a bend in the escort, not a separate objective.
// Introduce the order during the approach, then pulse its pin just as the
// destination comes into frame. Times use the same clock as the camera.
const objectives=[
  {p:route[0],cue:1.15,pin:3.1,at:3.5,depart:5.55},
  {p:route[4],cue:5.55,pin:7.93,at:8.46,depart:9.25},
  {p:route[7],cue:9.25,pin:10.25,at:10.74,depart:11.85},
];
const duration=13.1;

// Run inside the briefing, before the simulation or coach starts. A map
// projection of the last radio contact never spawns or reveals any units.
export function flyover(w:World,begin:()=>void){
  const cam=w.cameras.main, bastion=w.sim.player[1];
  // Aim at the chassis in world space. The hidden briefing HUD has no
  // valid tray measurements, so it must never offset the camera path.
  const landing=screen(bastion);
  landing.y-=36;
  const scout=screen(w.sim.player[0]);
  const squad={x:(scout.x+landing.x)/2,y:(scout.y+landing.y)/2-18};
  // One continuous outward sweep through the canal crossing.
  const control=screen(tile(3.25,15.875));
  const shots=[
    {p:squad,at:0,depart:.85},
    objectives[0],
    {p:route[3],at:7.08,depart:7.08},
    objectives[1],
    objectives[2],
    {p:landing,at:duration,depart:duration},
  ];
  const overlay=document.createElement('div');
  overlay.id='crossing-tour';
  overlay.innerHTML='<div class="tour-heading" role="status" aria-atomic="true"><small></small><strong></strong></div>'+
    '<div class="tour-footer"><span>Training 02</span><button type="button">Skip flyover <b>»</b></button></div><i></i>';
  document.body.append(overlay);
  const heading=overlay.querySelector<HTMLElement>('.tour-heading')!;
  const progress=overlay.querySelector('i')!;
  const ink=w.add.graphics().setDepth(200005);
  const pins=objectives.map(({p},i)=>w.add.text(p.x,p.y,'0'+(i+1),{
    fontFamily:'system-ui, sans-serif',fontStyle:'bold',fontSize:'16px',color:'#101c23',
  }).setOrigin(.5).setDepth(200006).setResolution(2).setAlpha(0));
  const oldAlpha=w.fogRT.alpha;
  let active=true, label=-1;
  // Phaser smooths slow frames. Use real time so the tour never turns
  // into a long wait on a device that's still warming up the renderer.
  const started=performance.now();
  const revealRoute=()=>{
    for(const b of w.blds){
      if(objectives.some(({p})=>p.x>b.l && p.x<b.r && p.y<b.base && p.y>b.top))
        b.img.setAlpha(.35);
    }
  };
  const clear=()=>{
    active=false;
    overlay.remove();
    w.events.off('preupdate',tick);
    w.events.off('postupdate',revealRoute);
    w.events.off('shutdown',clear);
  };
  const stop=()=>{
    if(!active)return;
    clear();
    ink.destroy();
    for(const pin of pins)pin.destroy();
    w.fogRT.setAlpha(oldAlpha);
    begin();
    // The first prompt already has its subject in frame. Leave its HUD
    // visibility check intact for short screens, without a second pan.
    if(w.tst.look===bastion)w.tst.look=null;
    cam.centerOn(landing.x,landing.y);
  };
  const tick=()=>{
    if(!active || document.hidden)return;
    const t=(performance.now()-started)/1000;
    if(t>=duration){stop();return;}
    const arrival=shots.findIndex(shot=>shot.at>t);
    const a=shots[arrival-1], b=shots[arrival];
    const f=ease((t-a.depart)/(b.at-a.depart));
    const fade=ease((t-12.35)/.75);
    w.fogRT.setAlpha(oldAlpha*(.23+.77*fade));
    const pan=(start:number,mid:number,end:number)=>arrival===1
      ? blend(blend(start,mid,f),blend(mid,end,f),f) : blend(start,end,f);
    cam.centerOn(pan(a.p.x,control.x,b.p.x),pan(a.p.y,control.y,b.p.y));
    const size=cam.width/(cam.zoom*overlay.offsetWidth);
    const current=t<objectives[1].cue?0:t<objectives[2].cue?1:2;
    if(label!==current){
      label=current;
      heading.querySelector('small')!.textContent='Objective 0'+(current+1);
      heading.querySelector('strong')!.textContent=rescueObjectives[current];
    }
    const order=objectives[current];
    heading.style.opacity=String(ease((t-order.cue)/.18)*ease((order.depart-t)/.2));
    progress.style.transform='scaleX('+t/duration+')';
    ink.clear().setAlpha(1-fade);
    const gold=0xffcf76;
    // Reveal only the leg being briefed and the trail already covered.
    for(const [width,color] of [[4,0x142028],[2,gold]]){
      for(let i=1;i<route.length;i++){
        const opacity=ease((t-(i<=4?objectives[1]:objectives[2]).cue+.3)/.35);
        if(!opacity)continue;
        ink.lineStyle(width*size,color,.9*opacity);
        const p=route[i-1],q=route[i],length=Math.hypot(q.x-p.x,q.y-p.y)/size;
        for(let u=0;u<length;u+=12){
          const v=Math.min(length,u+7);
          ink.lineBetween(blend(p.x,q.x,u/length),blend(p.y,q.y,u/length),
            blend(p.x,q.x,v/length),blend(p.y,q.y,v/length));
        }
      }
    }
    // The base stays on the tile while the head rises, then folds down
    // into a dimmer, numbered disc. Never show a future objective early.
    objectives.forEach(({p,pin,depart},i)=>{
      if(t<pin)return;
      const age=t-pin, enter=ease(age/.22), settle=ease((t-depart+.32)/.44);
      const pulse=Math.sin(Math.PI*Math.min(1,age/.54));
      const scale=size*(1+.19*pulse)*(.65+.35*enter);
      const radius=(18-7*settle)*scale, y=p.y-(37-37*settle)*scale;
      // Leave the stranded ally's silhouette unobstructed.
      const x=p.x-(i===0?40*(1-settle)*scale:0);
      const alpha=enter*(1-.22*settle), dark=0x101c23;
      const wave=age%.82/.82;
      const ring=(21+22*wave)*size;
      ink.lineStyle(2*size,gold,alpha*(1-settle)*(1-wave))
        .strokeEllipse(p.x,p.y,2*ring,ring);
      ink.fillStyle(dark,alpha).fillCircle(p.x,p.y,5*size);
      ink.fillStyle(gold,alpha).fillCircle(p.x,p.y,3*size);
      ink.fillTriangle(p.x,p.y,x-radius*.58,y+radius*.38,x+radius*.58,y+radius*.38);
      ink.fillStyle(dark,alpha).fillCircle(x,y,radius+2*size);
      ink.fillStyle(gold,alpha).fillCircle(x,y,radius);
      const number=pins[i];
      number.x=x;number.y=y;
      number.setScale(scale*(1-.34*settle)).setAlpha(alpha*(1-fade));
    });
  };
  overlay.querySelector('button')!.onclick=stop;
  overlay.addEventListener('keydown',e=>{if(e.key==='Escape')stop();});
  overlay.querySelector('button')!.focus({preventScroll:true});
  w.events.once('shutdown',clear);
  w.events.on('postupdate',revealRoute);
  w.events.on('preupdate',tick);
  tick();
}
