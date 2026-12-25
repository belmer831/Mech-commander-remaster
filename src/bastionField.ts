/// <reference types="vite/client" />
import Phaser from 'phaser';
import { World, DPR, UIS, ZOOM, BASE_SPEED } from './world';
import { makeArt } from './art';
import { toScreen, toWorld, lerpAng } from './iso';
import { preloadDesertKit } from './desertArt';
import { Sim, DT, type Unit, type Proj } from './sim';
import { TUTS } from './tutorials';
import { PunchFX } from './punch';
import { AutocannonFX } from './autocannon';
import { MissileFX } from './missiles';
import { ReactorFX } from './reactorFX';
import { RUPTURE } from './reactorChoreography';
import { celAtlas, CEL_W, CEL_H } from './reactorCel';
import { studyAtlas, STUDY_CELL } from './reactorStudies';
import './bastionField.css';

type Mode = 'friendly'|'hostile'|'both';
type View = World['views'][number];
type Point = { x:number; y:number };
type Loss = { v:View; pilot:Phaser.GameObjects.Image; fx?:ReactorFX };
type Shot = { p:Proj; start:number; from:Point; end:Point };
const LEAD = 1.35, END = LEAD + 10.4;
const clamp = (x:number) => Math.min(1,Math.max(0,x));
const pos = (u:Unit) => toScreen(u.x,u.y);

// Share World terrain, models, and weapon renderers. This scene never starts
// the mission, steps combat AI, registers save handlers, or awards salvage.
export class BastionField extends World {
  private mode:Mode='friendly';
  private origin!:Point;
  private losses:Loss[]=[];
  private scout!:View;
  private gun!:View;
  private shots:Shot[]=[];
  private shotId=0;
  private controls!:HTMLElement;
  private message!:HTMLElement;
  private progress!:HTMLElement;
  private motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  private take=0;
  private ready=false;
  private age=0;

  preload() {
    preloadDesertKit(this);
    this.load.spritesheet('reactor-cel',celAtlas,{frameWidth:CEL_W,frameHeight:CEL_H});
    this.load.spritesheet('reactor-studies',studyAtlas,{frameWidth:STUDY_CELL,frameHeight:STUDY_CELL});
  }

  create() {
    makeArt(this);
    this.sim=new Sim(TUTS.tut0.map());
    this.drawTerrain(this.sim.map);
    const start=this.sim.map.playerStart;
    this.origin=toScreen(start.x+3.5,start.y-8.5);
    this.cameras.main.setBackgroundColor('#262e36');
    this.ground=this.add.graphics().setDepth(-52);
    this.top=this.add.graphics().setDepth(200010);
    this.fx=this.add.graphics().setDepth(200000);
    this.missiles=new MissileFX(this,this.sim.scars);
    this.punch=new PunchFX(this);
    this.autocannon=new AutocannonFX(this);

    // Both sides use the production player chassis with opposing team marks.
    const actor=(name:string,id:number) => {
      const source=this.sim.player.find(u=>u.name===name)!;
      this.addView({...source,id});
      return this.views[this.views.length-1];
    };
    this.scout=actor('Kestrel',1);
    this.gun=actor('Warden',2);
    this.gun.u.team='enemy';
    this.losses=[3,4].map(id=>({
      v:actor('Bastion',id),
      pilot:this.add.image(0,0,'pilot').setName('pilot').setOrigin(.5,1).setScale(1.45).setDepth(199999).setVisible(false)
    }));
    this.makeControls();
    this.replay(this.mode);
    this.events.once('shutdown',()=>{
      this.losses.forEach(l=>l.fx?.destroy());
      this.controls.remove();
    });
  }

  private place(v:View,x:number,y:number) {
    const p=toWorld(this.origin.x+x,this.origin.y+y);
    const u=v.u;
    u.px=u.x; u.py=u.y;
    u.x=p.x; u.y=p.y;
    const d=Math.hypot(u.x-u.px,u.y-u.py);
    u.moving=this.age>0 && d>.00001;
    if(u.moving) u.stride+=d;
  }

  private look(v:View,target:View,next?:View) {
    const u=v.u;
    const angle=(other:View)=>Math.atan2(other.u.y-u.y,other.u.x-u.x);
    const aim=angle(target);
    u.face=u.torso=next?lerpAng(aim,angle(next),clamp((this.age-LEAD)/.42)):aim;
  }

  private replay(mode:Mode) {
    this.take++;
    this.mode=mode;
    this.age=0; this.paused=false;
    // Age out every outstanding tracer and pooled impact, including when
    // restarting during a salvo. Weapons have a monotonic simulation clock.
    for(const s of this.shots)s.p.done=true;
    this.shots=[];
    this.sim.time+=5;
    this.missiles.draw(this.sim.time);
    this.autocannon.draw(this.sim.time);
    this.punch.begin(); this.punch.finish();
    this.missiles.startVolley(this.gun.u.id);
    this.place(this.scout,144,-117);
    this.place(this.gun,158,144);
    this.losses.forEach((l,i)=>{
      const {v}=l;
      l.fx?.destroy(); l.fx=undefined;
      v.u.alive=true;
      v.u.team=i===1||mode==='hostile'?'enemy':'player';
      v.hunter!.restoreArmor();
      v.high.clearTint().setVisible(i===0||mode==='both');
      l.pilot.setVisible(false);
      this.place(v,mode==='both'?(i?63:-120):0,mode==='both'?(i?20:1):0);
      this.look(v,v.u.team==='player'?this.gun:this.scout);
    });
    this.message.hidden=true;
    this.syncControls();
  }

  private makeControls() {
    const panel=document.createElement('section');
    panel.id='bastion-field';
    panel.innerHTML=`
      <header><div><small>FIRST CONTACT &nbsp; / &nbsp; V6</small><strong>Bastion reactor failure</strong></div>
        <button data-action="motion" aria-label="Screen flash and camera shake"></button></header>
      <aside role="status" hidden></aside>
      <footer>
        <div role="group" aria-label="Destruction scenario">
          <button data-action="friendly">Friendly</button><button data-action="hostile">Hostile</button><button data-action="both">Both</button>
        </div>
        <div class="track"><i></i></div>
        <div role="group" aria-label="Playback">
          <button data-action="speed" aria-label="Half speed">½×</button>
          <button data-action="pause">Pause</button>
          <button data-action="replay">Replay</button>
        </div>
      </footer>`;
    document.body.appendChild(panel);
    this.controls=panel;
    this.message=panel.querySelector('aside')!;
    this.progress=panel.querySelector('i')!;
    panel.addEventListener('click',e=>{
      const cmd=(e.target as HTMLElement).closest('button')?.dataset.action;
      switch(cmd) {
        case 'motion': this.motion=!this.motion; break;
        case 'speed': this.speed=this.speed===1?.5:1; break;
        case 'pause': this.paused=!this.paused; break;
        case 'replay': this.replay(this.mode); break;
        case 'friendly': case 'hostile': case 'both': this.replay(cmd); break;
      }
      this.syncControls();
    });
  }

  private syncControls() {
    this.controls.querySelectorAll('button').forEach(b=>{
      const cmd=b.dataset.action;
      b.disabled=!this.ready;
      if(cmd==='motion')b.textContent=this.motion?'Shake + flash':'Shake + flash off';
      if(cmd==='replay')b.textContent=this.ready?'Replay':'Loading…';
      if(cmd==='pause') {
        b.disabled=!this.ready||this.age>=END;
        b.textContent=this.age>=END?'Done':this.paused?'Resume':'Pause';
      } else if(cmd!=='replay') {
        b.setAttribute('aria-pressed',String(cmd==='speed'?this.speed===.5:cmd==='motion'?this.motion:cmd===this.mode));
      }
    });
  }

  private fire(kind:Proj['kind'],source:View,target:View,arm=0,dx=0,dy=0) {
    const u=source.u, h=source.hunter!, now=this.sim.time;
    h.fire(kind,arm);
    const tip=h.muzzle(kind,kind==='missile'?this.missiles.nextPort(u.id):arm);
    const base=pos(u), from={x:base.x+(tip?.x??0),y:base.y+(tip?.y??-45)};
    const pt=pos(target.u);
    const end={x:pt.x+dx,y:pt.y+dy-(kind==='missile'?6:48*this.scaleOf(target.u))};
    const aim=toWorld(pt.x+dx,pt.y+dy);
    const p:Proj={id:++this.shotId,kind,src:u.id,team:u.team,x:u.x,y:u.y,px:u.x,py:u.y,z:0,pz:0,
      sx:u.x,sy:u.y,tx:aim.x,ty:aim.y,t:DT,dur:kind==='missile'?.65:.20,delay:0,dmg:10,splash:0,arc:1.32,
      sourceArm:arm,done:false};
    this.shots.push({p,start:now,from,end});
    if(kind==='ballistic')this.autocannon.launch(p,from,end,now);
    if(kind==='missile')this.missiles.launch(p,from,now);
  }

  // Script the exchange so a replay at half speed preserves the same beats.
  private crossfire(prev:number) {
    const {age,gun,scout}=this;
    const cue=(t:number)=>prev<t && age>=t;
    const friendly=this.mode!=='hostile', hostile=this.mode!=='friendly';
    const ally=this.losses[0].v, enemy=this.losses[this.mode==='both'?1:0].v;
    if(cue(.22))this.fire('energy',scout,hostile?enemy:gun);
    if(cue(.53))this.fire('ballistic',gun,friendly?ally:scout,1);
    if(cue(LEAD-.25)&&friendly)this.fire('ballistic',gun,ally);
    if(cue(LEAD)&&hostile)this.fire('energy',scout,enemy,1);
    for(const at of [1.82,4.45,7.85,10.03]) {
      if(cue(at))this.fire('missile',gun,scout,0,-12,15);
      if(cue(at+.15))this.fire('missile',gun,scout,1,19,-9);
      if(cue(at+.67))this.fire('energy',scout,gun,1);
      if(cue(at+.89))this.fire('energy',scout,gun);
      if(cue(at+1.16))this.fire('ballistic',gun,scout);
    }

    const now=this.sim.time;
    this.punch.begin();
    this.shots=this.shots.filter(({p,start,from,end})=>{
      const t=now-start;
      p.t=t+DT;
      if(p.kind==='energy') {
        return this.punch.draw({start,hit:true,height:0},t/BASE_SPEED,p.sourceArm!,from.x,from.y,end.x,end.y)>0;
      }
      if(p.t+1e-6<p.dur)return true;
      p.done=true;
      if(p.kind==='missile')this.missiles.impact(end.x,end.y,true,now);
      else this.autocannon.impact(p,end,'armor',now,from);
      return false;
    });
    this.punch.finish();
    this.missiles.draw(now);
    this.autocannon.draw(now);
  }

  private paint(v:View,dt:number,deathAge=0) {
    const {u,low,high,hunter,shadow}=v;
    const s=pos(u), scale=this.scaleOf(u);
    low.setPosition(s.x,s.y).setDepth(s.y);
    high.setPosition(s.x,s.y).setDepth(s.y+.5);
    shadow.setVisible(false);
    hunter!.battle(this.sim,u,dt,u.face,u.torso,deathAge,ZOOM*UIS*scale);
    if(!u.alive)return;
    const color=u.team==='player'?0x95e3fd:0xff6747;
    const heavy=u.name==='Bastion', r=heavy?87:65;
    this.ground.lineStyle(4,0x24201b,.7).strokeEllipse(s.x,s.y,r,r*.5);
    this.ground.lineStyle(2,color,.95).strokeEllipse(s.x,s.y,r,r*.5);
    const barY=s.y-(heavy?108:u.name==='Warden'?90:76);
    this.top.fillStyle(0x161c20,.93).fillRect(s.x-22,barY,44,6);
    this.top.fillStyle(color).fillRect(s.x-21,barY+1,heavy?9:34,4);
  }

  private eject(l:Loss,t:number) {
    // Use the game's pilot art on the replay clock so the entire trail
    // freezes and resumes with the fracture, including in a double KO.
    const {pilot,v}=l, {x,y}=pos(v.u);
    const q=t-.075;
    const side=v.u.team==='player'?-1:1;
    pilot.setVisible(q>=0&&q<1.48);
    if(!pilot.visible)return;
    const px=x+side*q*112, py=y-77-145*q-290*q*q;
    pilot.setPosition(px,py).setAngle(side*12);
    for(let i=1;i<=9;i++) {
      const prev=q-i*.02;
      if(prev<0)break;
      this.fx.fillStyle(0xf2e9d2,.45*(1-i/10)).fillCircle(x+side*prev*112,y-74-145*prev-290*prev*prev,1+i*.25);
    }
    this.fx.lineStyle(3,0x504449,.48).lineBetween(px,py,px-side*10,py+15+q*38);
    this.fx.lineStyle(2,0xfff1bb,.96).lineBetween(px,py,px-side*5,py+10+q*17);
    this.fx.fillStyle(0xff9234).fillCircle(px,py+2,2.6);
  }

  private feedback(t:number) {
    const cam=this.cameras.main, {x,y}=this.origin;
    const elapsed=t-RUPTURE;
    // One bounded impulse and one message, even with simultaneous losses.
    const active=elapsed>=0&&this.motion, friendly=this.mode!=='hostile';
    const power=active?(friendly?4.2:2.7)*(1-clamp(elapsed/.235))**2:0;
    const centerY=y-(cam.width>cam.height?30:51);
    cam.setZoom(ZOOM*DPR).centerOn(x+power*Math.sin(elapsed*106+.8),centerY+power*Math.cos(elapsed*83));
    if(active&&elapsed<.105) {
      this.top.fillStyle(0xfff3d9,(friendly?.17:.11)*(1-elapsed/.105))
        .fillRect(x-5000,y-5000,10000,10000);
    }
    const show=elapsed>=0&&elapsed<1.75;
    if(show && this.message.hidden) {
      this.message.dataset.mode=this.mode;
      this.message.textContent=this.mode==='both'?'Bastion lost  /  Hostile Bastion destroyed':
        friendly?'Bastion lost':'Hostile Bastion destroyed';
    }
    this.message.hidden=!show;
    if(show)this.message.style.opacity=String(clamp((1.75-elapsed)/.32));
    this.progress.style.transform='scaleX('+this.age/END+')';
  }

  update(_time:number,delta:number) {
    const prev=this.age;
    const dt=this.paused||!this.ready?0:Math.min(delta/1000,.05)*this.speed;
    this.age=Math.min(END,prev+dt);
    this.sim.time+=dt*BASE_SPEED;
    const t=this.age-LEAD;
    this.ground.clear(); this.fx.clear(); this.top.clear();
    if(dt>0)this.place(this.scout,144+25*Math.sin(this.age*.75),-117+12.5*Math.sin(this.age*.75));
    this.look(this.gun,this.mode!=='hostile'?this.losses[0].v:this.scout,this.scout);
    this.look(this.scout,this.mode!=='friendly'?this.losses[this.mode==='both'?1:0].v:this.gun,this.gun);
    this.paint(this.scout,dt);
    this.paint(this.gun,dt);
    for(const [i,l] of this.losses.entries()) {
      const {v}=l;
      if(i===1&&this.mode!=='both') {
        if(!v.hunter!.modelReady)this.paint(v,0);
        v.high.setVisible(false);v.low.setVisible(false);v.shadow.setVisible(false);
        continue;
      }
      v.high.setVisible(true);
      if(t>=0&&!l.fx) {
        const {x,y}=pos(v.u);
        l.fx=new ReactorFX(this,x,y,this.scaleOf(v.u),'reactor',this.take*113+i*79);
        l.fx.blast(v.hunter!,v.u.team==='player',false);
      }
      if(l.fx&&dt>0)l.fx.update(Math.max(0,t-l.fx.age));
      v.u.alive=t<RUPTURE;
      v.high.setTint(t<0?0xffffff:t<RUPTURE?Math.cos(44*t)>.1?0xffbe8a:0xffffff:t<.74?0x987566:0x665c54);
      this.paint(v,dt,Math.max(0,t-RUPTURE));
      this.eject(l,t);
    }
    if(dt>0)this.crossfire(prev);
    this.feedback(t);
    if(!this.ready&&this.views.every(v=>v.hunter!.modelReady)) {
      this.ready=true;this.syncControls();
    }
    if(this.age>=END&&!this.paused) {
      this.paused=true;this.syncControls();
    }
  }
}
