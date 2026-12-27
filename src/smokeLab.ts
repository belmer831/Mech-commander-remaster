import { World, UIS, ZOOM, BASE_SPEED } from './world';
import { makeArt } from './art';
import { toScreen, toWorld } from './iso';
import { preloadDesertKit } from './desertArt';
import { Sim, SMOKE } from './sim';
import { rng } from './map';
import { TUTS } from './tutorials';
import { SmokeScreen } from './smokeScreen';
import './smokeLab.css';

const end=SMOKE.duration+.9*BASE_SPEED;
const clamp=(f:number)=>Math.max(0,Math.min(1,f));

// Isolated review build (vite build --mode smoke). Both effects use the same
// camera, terrain, deployment point and timeline. No mission or saves.
export class SmokeLab extends World {
  private origin!:{x:number;y:number};
  private elapsed=0;
  private running=true;
  private detail=true;
  private revised=true;
  private bank?:SmokeScreen;
  private original!:(t:number,visible:boolean)=>void;
  private sync!:()=>void;

  preload(){ preloadDesertKit(this); }
  create(){
    makeArt(this);
    this.sim=new Sim(TUTS.tut0.map());
    this.drawTerrain(this.sim.map);
    const start=this.sim.map.playerStart;
    this.origin=toScreen(start.x+3.5,start.y-8.5);
    const {x,y}=this.origin;
    this.cameras.main.setBackgroundColor('#262e36');
    this.ground=this.add.graphics().setDepth(-52);
    this.sim.vis.fill(1);
    this.drawHatch(this.ground);
    const u=this.sim.player.find(u=>u.name==='Warden')!;
    const at=toWorld(x-84,y+109), target=toWorld(x+23,y-25);
    u.x=u.px=at.x; u.y=u.py=at.y;
    u.face=u.torso=Math.atan2(target.y-u.y,target.x-u.x);
    this.addView(u);
    const s=toScreen(u.x,u.y);
    this.ground.lineStyle(4,0x24201b,.7).strokeEllipse(s.x,s.y,65,32);
    this.ground.lineStyle(2,0x95e3fd,.95).strokeEllipse(s.x,s.y,65,32);
    this.sim.useAbility(u,target.x,target.y);
    this.input.on('pointerdown',(pointer:Phaser.Input.Pointer)=>{
      const point=this.toWorldPx(pointer.x,pointer.y);
      const aim=toWorld(point.x,point.y);
      const next=this.sim.abilityTarget(u,aim.x,aim.y);
      if(!next.ok)return;
      const offset=toScreen(target.x,target.y), dest=toScreen(next.x,next.y);
      for(const p of puffs){
        p.img.x+=dest.x-offset.x;
        p.y+=dest.y-offset.y;
        p.img.setDepth(p.y+30);
      }
      target.x=next.x; target.y=next.y;
      u.torso=u.face=Math.atan2(target.y-u.y,target.x-u.x);
      this.bank?.destroy();this.bank=undefined;
      this.sim.smokes.length=0;
      u.abT=0;
      this.sim.useAbility(u,target.x,target.y);
      this.elapsed=0;this.running=true;
    });
    // Seed the old random puff sprites once, so scrubbing is reproducible.
    const random=rng(42);
    const puffs=Array.from({length:18},()=>{
      const r=Math.sqrt(random())*SMOKE.radius*.85,a=random()*Math.PI*2;
      const q=toScreen(target.x+Math.cos(a)*r,target.y+Math.sin(a)*r);
      const img=this.add.image(q.x,q.y-10,'puff').setTint(0xb9bcb8).setDepth(q.y+20);
      return {img,y:q.y-10,scale:2.4+random()*1.2,rise:8+random()*14,time:.7+random()*.5};
    });
    this.original=(t,visible)=>{
      const fade=clamp((t-SMOKE.duration)/(.9*BASE_SPEED));
      for(const p of puffs){
        const k=clamp(t/(p.time*BASE_SPEED));
        p.img.setVisible(visible).setAlpha(.82*k*(1-fade))
          .setScale((.6+(p.scale-.6)*k)*(1+.3*fade)).setY(p.y-k*p.rise);
      }
    };
    this.panel();
  }

  private panel(){
    const root=document.createElement('div');
    root.id='smoke-lab';
    root.innerHTML=`
      <header><div><small>Warden &nbsp; / &nbsp; Ability</small><h1>Smoke screen</h1></div>
        <button data-view>Game view</button></header>
      <section>
        <div class="cast-hint">Tap the field to deploy smoke</div>
        <div class="readout"><small data-phase></small><output></output></div>
        <input type="range" aria-label="Playback position" min="0" max="${end}" step="0.001">
        <div class="buttons">
          <button data-replay aria-label="Replay" title="Replay"><svg viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></svg></button>
          <button data-play></button>
          <div class="versions"><button data-old>Original</button><button data-new>Revised</button></div>
        </div>
      </section>`;
    document.body.append(root);
    const btn=(key:string)=>root.querySelector<HTMLButtonElement>('[data-'+key+']')!;
    const slider=root.querySelector('input')!, time=root.querySelector('output')!;
    const phase=root.querySelector<HTMLElement>('[data-phase]')!;
    btn('replay').onclick=()=>{this.elapsed=0;this.running=true};
    btn('play').onclick=()=>{this.running=!this.running};
    btn('old').onclick=()=>{this.revised=false};
    btn('new').onclick=()=>{this.revised=true};
    btn('view').onclick=()=>{this.detail=!this.detail};
    slider.oninput=()=>{this.running=false;this.elapsed=slider.valueAsNumber};
    let lastState='';
    this.sync=()=>{
      const t=this.elapsed;
      slider.value=String(t);
      slider.style.setProperty('--fill',100*t/end+'%');
      time.textContent=(t/BASE_SPEED).toFixed(1)+' / '+(end/BASE_SPEED).toFixed(1)+' s';
      phase.textContent=t<.65?'Deploying':t>=SMOKE.duration?'Dispersed':t>SMOKE.duration-1.65?'Clearing':'Screen active';
      const state=[this.revised,this.running,this.detail].join();
      if(state===lastState)return;
      lastState=state;
      btn('old').setAttribute('aria-pressed',String(!this.revised));
      btn('new').setAttribute('aria-pressed',String(this.revised));
      btn('play').textContent=this.running?'Pause':'Play';
      btn('view').textContent=this.detail?'Game view':'Close-up';
    };
    this.events.once('shutdown',()=>{root.remove();this.bank?.destroy()});
  }

  update(_time:number,ms:number){
    const dt=this.running?Math.min(ms,100)*.001*BASE_SPEED:0;
    if(this.running)this.elapsed=(this.elapsed+dt)%end;
    const t=this.sim.time=this.elapsed;
    const {x,y}=this.origin;
    const close=Math.min(innerWidth/330,Math.max(200,innerHeight-192)/320,2.25);
    this.setZoom(this.detail?close/UIS:ZOOM);
    this.cameras.main.centerOn(x,y+18/this.zoom);
    const {u,low,high,hunter,shadow}=this.views[0];
    const s=toScreen(u.x,u.y);
    low.setPosition(s.x,s.y).setDepth(s.y);
    high.setPosition(s.x,s.y).setDepth(s.y+.5);
    shadow.setVisible(false);
    hunter!.battle(this.sim,u,dt,u.face,u.torso,0,this.zoom*UIS);
    const sm=this.sim.smokes[0];
    sm.t=SMOKE.duration-t;
    this.original(t,!this.revised);
    if(this.revised && sm.t>0){
      this.bank??=new SmokeScreen(this,sm);
      this.bank.update(t,[u]);
    }else if(this.bank){this.bank.destroy();this.bank=undefined}
    this.sync();
  }
}
