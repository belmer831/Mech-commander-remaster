import Phaser from 'phaser';
import { mechKey, SPR, SPR_CX, SPR_CY } from '../art';
import { CANAL_SKY, garrisonTextures, preloadGarrison } from '../garrisonArt';
import { Hunter } from '../hunter';
import { preloadHunter } from '../hunterRenderer';
import { chassisScale, dirIndex, lerpAng, toScreen, toWorld } from '../iso';
import { frames } from '../performance';
import { DT, type Unit } from '../sim';
import { sfx } from '../sound';
import { City } from './city';
import { Effects } from './effects';
import { distance2, type Point } from './fracture';
import { HUD } from './hud';
import { DemolitionRange, lineup, origin, type Lock } from './range';

type View={
  u:Unit; rig:Hunter; low:Phaser.GameObjects.Image; high:Phaser.GameObjects.Image; at:Point; portrait:boolean;
  pose?:{face:number;torso:number;moving:boolean}; fireAt:number;elapsed:number;settle:number;
};
const clamp=Phaser.Math.Clamp;

// Keep a single decoded copy of the fixed 3640 × 2296 background. Compositing
// it below the transparent field avoids a full-screen draw every frame, and
// avoids uploading a texture larger than 2048 on smaller mobile GPUs.
const plate=new Image();
export async function prepareRange(){
  for(const m of lineup)preloadHunter(m.asset);
  plate.src=garrisonTextures.floorURL;
  plate.alt='';
  plate.draggable=false;
  plate.style.cssText='position:absolute;left:0;top:0;pointer-events:none;transform-origin:0 0;width:2080px;height:1312px';
  await plate.decode().catch(()=>{});
  return Demolition;
}

class Demolition extends Phaser.Scene {
  sim!:DemolitionRange;
  private city!:City;
  private fx!:Effects;
  private hud!:HUD;
  private views!:View[];
  private marks!:Phaser.GameObjects.Graphics;
  private feet!:Phaser.GameObjects.Graphics;
  private focus?:Lock;
  private selected=0;
  private paused=false;
  private slow=false;
  private acc=0;
  private idle=0;
  private pressure=0;
  private z=1;
  private center={...origin};
  private w=0;
  private h=0;
  private shift=0;
  private touched=false;
  private pointers=new Map<number,Point>();

  constructor(){super('Demolition');}
  preload(){
    preloadGarrison(this,false);
  }
  create(){
    if(!plate.naturalWidth || ![garrisonTextures.kit,garrisonTextures.skyline].every(key=>this.textures.exists(key))){
      const retry=document.createElement('button');
      retry.textContent='City art unavailable · Retry';
      retry.style.cssText='position:fixed;top:45%;left:50%;transform:translateX(-50%);padding:16px';
      retry.onclick=()=>location.reload();document.body.append(retry);return;
    }
    this.selected=1;
    this.slow=this.paused=this.touched=false;
    this.pointers.clear();this.focus=undefined;this.acc=this.idle=0;
    const canvas=this.game.canvas;
    canvas.parentElement!.style.background='#'+CANAL_SKY.toString(16);
    canvas.style.position='relative';
    canvas.before(plate);
    this.sim=new DemolitionRange();
    this.city=new City(this,this.sim.map,plate);
    this.feet=this.add.graphics().setDepth(-30);
    this.marks=this.add.graphics().setDepth(5000);
    this.fx=new Effects(this);
    this.views=this.sim.units.map((u,i)=>{
      const sprite=()=>this.add.image(0,0,'__WHITE').setOrigin(SPR_CX/SPR,SPR_CY/SPR).setScale(chassisScale(u.cls));
      const low=sprite(),high=sprite(),rig=new Hunter(this,low,high,false,lineup[i].asset);
      return {u,low,high,rig,at:toScreen(u.x,u.y),portrait:false,fireAt:-10,elapsed:0,settle:0};
    });
    this.sim.onLaunch=r=>{
      const view=this.views.find(v=>v.u===r.owner)!;
      const mount=view.rig.muzzle(r.kind,r.port);
      view.fireAt=this.sim.time;
      this.fx.launch(r,{x:view.at.x+(mount?.x??0),y:view.at.y+(mount?.y??-39)});
    };
    this.sim.onImpact=(r,d)=>{
      this.city.mark(r.target,d);
      this.fx.impact(r,d);
      if(this.focus?.target===r.target && !this.focus.integrity){
        this.focus=undefined;
        this.hud.note(d.collapsed?r.target.site.name+' down':'Frame exposed',2);
      }
    };
    this.hud=new HUD(id=>this.action(id));
    this.controls();
    this.resize();
    this.scale.on('resize',this.resize,this);
    this.events.once('shutdown',()=>{
      this.scale.off('resize',this.resize,this);
      this.hud.root.remove();sfx.stop();frames.reset();
    });
  }
  private resize(){
    const canvas=this.game.canvas;
    this.w=canvas.clientWidth;this.h=canvas.clientHeight;
    const head=this.h<=640?55:68,dock=this.h<=540 && this.w>this.h?100:this.h<=640?154:190;
    this.shift=(head-dock)/2;
    if(!this.touched){
      this.z=clamp((this.h-head-dock)/535,.52,1.85);
      if(this.w<this.h)this.z=Math.min(this.z,this.w/365);
      this.center={x:origin.x+50,y:origin.y-54};
    }
    this.frame();
    this.wake();
  }
  private get fit(){return Math.max(.12,Math.min((this.w-30)/2100,(this.h-210)/1270));}
  private frame(){
    const camera=this.cameras.main;
    this.center.x=clamp(this.center.x,origin.x-1215,origin.x+732);
    this.center.y=clamp(this.center.y,origin.y-295,origin.y+782);
    camera.setZoom(this.z*this.scale.width/Math.max(1,this.w));
    camera.centerOn(this.center.x,this.center.y-this.shift/this.z);
    const x=this.w/2+(origin.x-1280-this.center.x)*this.z;
    const y=this.h/2+this.shift+(origin.y-432-this.center.y)*this.z;
    plate.style.transform=`translate3d(${x}px,${y}px,0) scale(${this.z})`;
  }
  private unproject(p:Point){
    return {x:this.center.x+(p.x-this.w/2)/this.z,y:this.center.y+(p.y-this.h/2-this.shift)/this.z};
  }
  private zoom(factor:number,at={x:this.w/2,y:this.h/2+this.shift}){
    const before=this.unproject(at);
    this.z=clamp(this.z*factor,this.fit,3.6);
    const after=this.unproject(at);
    this.center.x+=before.x-after.x;this.center.y+=before.y-after.y;
    this.touched=true;this.frame();this.wake();
  }
  private wake=()=>{
    this.idle=0;
    if(!document.hidden && !this.game.loop.running){
      const meter=document.getElementById('performance-meter');
      if(meter){frames.reset();meter.textContent='Measuring frames…';}
      this.game.loop.resetDelta();this.game.loop.wake();
    }
  };
  private controls(){
    // DOM input can wake Phaser even when its render loop is fully asleep.
    const listeners=new AbortController(),signal=listeners.signal;
    this.events.once('shutdown',()=>listeners.abort());
    const canvas=this.game.canvas;
    const coord=(e:MouseEvent)=>({x:e.clientX,y:e.clientY});
    const points=this.pointers;
    let start:Point,dragged=false;
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);
      start=coord(e);dragged=points.size>0;
      points.set(e.pointerId,start);
      this.wake();
    },{signal});
    canvas.addEventListener('pointermove',e=>{
      const old=points.get(e.pointerId);
      if(!old)return;
      const p=coord(e);
      if(!dragged && distance2(start,p)<49)return;
      this.touched=dragged=true;
      points.set(e.pointerId,p);
      if(points.size===1){
        this.center.x-=(p.x-old.x)/this.z;
        this.center.y-=(p.y-old.y)/this.z;
        this.frame();this.wake();
      }else if(points.size===2){
        const other=[...points.values()].find(q=>p!==q)!;
        const ratio=Math.sqrt(distance2(p,other)/Math.max(1,distance2(old,other)));
        this.zoom(ratio,other);
      }
    },{signal});
    canvas.addEventListener('pointerup',e=>{
      if(points.delete(e.pointerId) && !dragged && distance2(start,coord(e))<100)this.tap(this.unproject(coord(e)));
      this.wake();
    },{signal});
    for(const type of ['pointercancel','lostpointercapture'] as const)
      canvas.addEventListener(type,e=>{if(points.delete(e.pointerId))dragged=true;},{signal});
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();this.zoom(Math.exp(-clamp(e.deltaY,-160,160)*.002),coord(e));
    },{signal,passive:false});
    canvas.addEventListener('webglcontextrestored',()=>{
      for(const view of this.views)view.pose=undefined;
      this.wake();
    },{signal});
    document.addEventListener('visibilitychange',()=>{
      points.clear();
      if(document.hidden)this.game.loop.sleep();
      else this.wake();
    },{signal});
    window.addEventListener('pageshow',this.wake,{signal});
    window.addEventListener('keydown',e=>{
      if(e.repeat || e.target instanceof HTMLButtonElement && e.key===' ')return;
      const id:Record<string,string>={'1':'0','2':'1','3':'2','4':'all',' ':'pause','Escape':'stop',f:'center',m:'map',s:'speed',p:'fps'};
      if(id[e.key]){e.preventDefault();this.action(e.key==='Escape' && this.hud.targeting?'aim':id[e.key]);}
    },{signal});
  }
  private get squad(){return this.selected<0?this.sim.units:[this.sim.units[this.selected]];}
  private choose(i:number){
    this.hud.targeting=false;
    this.selected=i;
    this.focus=i<0?undefined:this.sim.locks.get(this.sim.units[i]);
  }
  private action(id:string){
    this.wake();
    if(id==='exit'){location.assign('?hangar=1');return;}
    if(id==='reset'){this.scene.restart();return;}
    if(id==='wake')return;
    if(id==='aim')this.hud.targeting=!this.hud.targeting;
    if(id==='sound'){sfx.setEnabled(!sfx.enabled);this.hud.sound();}
    if(id==='fps'){frames.reset();frames.toggle();}
    if(id==='speed'){this.slow=!this.slow;this.hud.speed(this.slow);}
    if(id==='pause'){this.paused=!this.paused;if(this.paused)sfx.stop();}
    if(id==='all')this.choose(this.selected<0?1:-1);
    if(/^[012]$/.test(id))this.choose(Number(id));
    if(id==='stop'){
      this.hud.targeting=false;
      for(const u of this.squad)this.sim.orderStop(u);
      this.focus=undefined;
      this.hud.note('Orders cleared',1);
    }
    if(id==='plus'||id==='minus')this.zoom(id==='plus'?1.35:1/1.35);
    if(id==='center'||id==='map'){
      this.touched=true;
      if(id==='center'){
        const squad=this.squad;
        const n=squad.length;
        this.center=squad.reduce((c,u)=>{
          const p=toScreen(u.x,u.y);
          return {x:c.x+p.x/n,y:c.y+p.y/n};
        },{x:0,y:-76});
        this.z=clamp(this.h/650,.75,1.6);
      }else{
        this.center={x:origin.x-240,y:origin.y+220};this.z=this.fit;
        this.hud.note('Tap the map to zoom in');
      }
      this.frame();
    }
    sfx.play('select',.5);
  }
  private tap(p:Point){
    if(this.z<=this.fit+.001){
      this.center=p;this.z=clamp(this.h/640,.75,1.7);
      this.hud.note('',0);this.frame();return;
    }
    const mech=this.views.findIndex(v=>
      Math.abs(v.at.x-p.x)<21*chassisScale(v.u.cls) && v.at.y-p.y<57*chassisScale(v.u.cls) && v.at.y-p.y>-7);
    if(mech>=0){this.choose(mech);sfx.play('select');return;}
    if(this.hud.targeting){
      this.hud.targeting=false;
      const picked=this.city.pick(p);
      if(!picked){this.hud.note('No structure there');return;}
      if(!this.sim.assign(this.squad,picked.target,picked.point)){
        this.hud.note('Exposed frame · Aim at an intact wall',1.8);
        return;
      }
      this.focus=this.sim.locks.get(this.squad[0]);this.hud.note('',0);
      sfx.play('execute',.6);return;
    }
    if(this.city.surfaceAt(p))return;
    const at=toWorld(p.x,p.y),map=this.sim.map;
    if(at.x<0||at.y<0||at.x>=map.w||at.y>=map.h||map.blocked[Math.floor(at.y)*map.w+Math.floor(at.x)])return;
    this.sim.move(this.squad,at);
    this.focus=undefined;this.hud.note('Moving',1.2);
    sfx.play('select');
  }

  private pose(v:View,i:number,dt:number){
    const {u,rig,high,low}=v,a=this.acc/DT;
    const face=lerpAng(u.pface,u.face,a),torso=lerpAng(u.ptorso,u.torso,a);
    const at=v.at=toScreen(u.px+(u.x-u.px)*a,u.py+(u.y-u.py)*a);
    const scale=chassisScale(u.cls);
    low.setPosition(at.x,at.y).setDepth(at.y);high.setPosition(at.x,at.y).setDepth(at.y+.5);
    const outside=Math.abs(at.x-this.center.x)*this.z>this.w/2+130 ||
      Math.abs((at.y-this.center.y)*this.z+this.shift)>this.h/2+160;
    // A field pose involves a second WebGL renderer and texture transfer.
    // Hold it between turns and steps. Recoil, trails and debris continue
    // at display cadence without a mesh render per round or per pinch step.
    v.elapsed+=dt;
    if(v.pose?.moving && !u.moving)v.settle=.4;
    const changed=!v.pose || face!==v.pose.face || torso!==v.pose.torso || u.moving || v.settle>0;
    let ready=rig.modelReady;
    if(!ready || !v.pose || (!outside && changed && v.elapsed>=(frames.busy?.09:.034))){
      ready=rig.battle(this.sim,u,Math.max(.04,v.elapsed),face,torso,10,scale,a);
      v.settle=Math.max(0,v.settle-v.elapsed);
      v.pose={face,torso,moving:u.moving};
      v.elapsed=0;
    }
    const kick=Math.max(0,1-(this.sim.time+this.acc-v.fireAt)/.17)**2;
    if(kick){
      const dx=Math.cos(torso),dy=Math.sin(torso);
      high.setPosition(at.x-kick*(dx-dy)*2.1,at.y-kick*(dx+dy)*1.05);
    }
    if(!ready && high.visible){
      low.setTexture(mechKey(this,'legs','player',dirIndex(face),0)).setVisible(true);
      high.setTexture(mechKey(this,'torso','player',dirIndex(torso),0));
    }
    if(ready && !v.portrait){this.hud.portrait(i);v.portrait=true;}
    if(outside)return;
    this.feet.fillStyle(0x211c2c,.42).fillEllipse(at.x-3,at.y,57*scale,27*scale);
    if(ready)rig.groundShadow(this.feet);
    const selected=this.selected<0||this.selected===i,color=lineup[i].color;
    if(selected){
      this.feet.lineStyle(5/this.z,0x081827,.75).strokeEllipse(at.x,at.y,74*scale,37*scale)
        .lineStyle(2.5/this.z,color,1).strokeEllipse(at.x,at.y,74*scale,37*scale);
    }
    if(u.dest){
      const d=toScreen(u.dest.x,u.dest.y);
      this.feet.lineStyle(2/this.z,color,.88).strokeEllipse(d.x,d.y,29,15);
    }
    const lock=this.sim.locks.get(u);
    if(!lock)return;
    const {site}=lock.target;
    const x=site.x+lock.marker.x,y=site.y+lock.marker.y;
    const r=(selected?13:9)/this.z;
    const marker=this.marks;
    for(let pass=0;pass<2;pass++){
      marker.lineStyle((pass?2:4)/this.z,pass?color:0x101424,selected?1:.75);
      for(const d of [-1,1]){
        marker.lineBetween(x+d*r*.66,y,x+d*r*1.35,y).lineBetween(x,y+d*r*.66,x,y+d*r*1.35);
      }
      marker.strokeCircle(x,y,r);
    }
  }
  update(_time:number,delta:number){
    if(!this.sim)return;
    const wall=Math.min(.1,delta/1000),dt=this.paused?0:wall*(this.slow?.25:1);
    const start=frames.begin();
    this.acc+=dt;
    while(this.acc>=DT){this.sim.step();this.acc-=DT;}
    frames.simulationDone(start);
    const drawing=frames.begin();
    this.city.update(dt);
    this.feet.clear();this.marks.clear();
    this.views.forEach((v,i)=>this.pose(v,i,dt));
    this.city.fade(this.views.map(v=>v.at));
    this.fx.update(dt);
    this.hud.update(wall,this.sim,this.selected,this.paused,this.focus);
    frames.drawDone(drawing);
    const active=this.sim.locks.size||this.sim.rounds.length||this.city.busy||this.fx.busy||
      this.views.some(v=>v.u.path.length||v.u.moving);
    // Ignore initial shader compilation and isolated hitches. Under sustained
    // load lower field resolution once, without oscillating between sizes.
    if(this.pressure<1){
      this.pressure=active && !this.paused && frames.busy ? this.pressure+wall : 0;
      if(this.pressure>=1)this.game.events.emit('demolition-budget');
    }
    if(this.pointers.size || this.hud.alerting || !this.paused && active ||
      this.views.some(v=>!v.high.visible && !v.portrait))this.idle=0;
    else this.idle+=wall;
    if(this.idle>(this.paused?.15:.85)){
      const meter=document.getElementById('performance-meter');
      if(meter)meter.textContent='Idle · Rendering suspended';
      this.game.loop.sleep();
    }
  }
}
