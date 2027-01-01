import Phaser from 'phaser';
import type { Hunter } from '../hunter';
import { renderer, type FieldAttachment } from '../hunterRenderer';
import { toScreen, chassisScale } from '../iso';
import type { Unit } from '../sim';
import { sfx } from '../sound';
import type { World } from '../world';
import { pose, project, scale, radius, track, tileWidth, type V, type Pose } from './crane';
import { upload } from './hardware';
import type { RepairStation } from './drill';

const tau=2*Math.PI, origin:V=[0,0,0];
function plate(c:CanvasRenderingContext2D,spent:boolean) {
  c.clearRect(0,0,c.canvas.width,c.canvas.height);
  c.save(); c.translate(c.canvas.width/2,c.canvas.height/2);c.scale(4,2);
  // The square is the existing four paving tiles. Inset both rails into the disk.
  const circle=(r:number,color:string,width=0)=>{
    c.beginPath();c.arc(0,0,r*scale,0,tau);
    if (width) {c.lineWidth=width;c.strokeStyle=color;c.stroke();}
    else {c.fillStyle=color;c.fill();}
  };
  c.translate(0,3);
  circle(radius,'#302437');c.translate(0,-3);
  circle(radius,'#292338');circle(4.10,'#a79aa0');circle(4.00,'#272435');
  for (let i=0;i<72;i++) {
    c.rotate(tau/72);
    c.fillStyle='#60586a';c.fillRect(track*scale-1.5,0,3,.72);
  }
  circle(3.91,'#a9a5b3',.7);circle(3.62,'#a9a5b3',.7);
  circle(3.50,'#b4a9ac');circle(3.43,'#63637a');circle(3.31,'#4a485f',.58);
  c.rotate(-Math.PI/4);
  for(let s=0;s<4;s++){
    c.rotate(tau/4);
    c.fillStyle='#363748';
    for(let j=0;j<3;j++)c.fillRect(17,18+1.75*j,5,.95);
    if (s%2===0) {
      c.fillStyle=spent?'#9e8c7f':'#ffb62b';
      for(let k=-1;k<=1;k++) {
        const x=4*k;
        c.beginPath();c.moveTo(x-2,30);c.lineTo(x+.6,30);c.lineTo(x+2.4,34);c.lineTo(x-.2,34);c.fill();
      }
    }
  }
  c.rotate(Math.PI/4);
  c.fillStyle=spent?'#898993':'#fff6d9';
  c.fillRect(-15,-5,30,10); c.fillRect(-5,-15,10,30);
  c.restore();
}

export class RepairView {
  detail=true;
  private readonly pos;
  private readonly deck;
  private readonly parked;
  private readonly shoe;
  private readonly fx;
  private gear?:ReturnType<typeof upload>;
  private current?:Pose;
  private bound=false;
  private offset:V=origin;
  private key='';
  private prev=-1;
  private finished=false;
  private readonly slowFX=matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly empty=new Float32Array(16);

  constructor(private w:World, readonly rig:RepairStation) {
    const {x,y}=this.pos=toScreen(rig.center.x,rig.center.y);
    this.deck=w.textures.createCanvas('repair-plate',400,208)!;
    plate(this.deck.context,false);this.deck.refresh();
    w.add.image(x,y,'repair-plate').setDepth(-67).setScale(.25);
    this.parked=w.textures.createCanvas('repair-parked',320,320)!;
    this.shoe=w.add.image(x,y,'repair-parked').setScale(chassisScale('Light')*144/320).setOrigin(.5,104/144);
    this.fx=w.add.graphics().setDepth(y+3);
    w.events.once('shutdown',()=>{
      this.gear?.destroy();
      for(const texture of [this.deck,this.parked]) w.textures.remove(texture.key);
    });
  }
  private readonly drawTool:FieldAttachment=(gl,uniform,world,id)=>{
    if(this.gear?.gl!==gl) {
      this.gear?.destroy();
      this.gear=upload(gl);
    }
    const mech=this.bound?{world,id:{R_Hip:id.R_Hip,Torso_Yaw:id.Torso_Yaw}}:undefined;
    this.current=pose(this.rig.clock(this.w.acc),this.rig.extension,this.offset,mech);
    this.gear.draw(this.current,uniform);
  };
  bind(hunter:Hunter,u:Unit) {
    const r=this.rig;
    // When docked use Kestrel's depth pass. Otherwise the crane belongs to
    // the pad, so a walk or jump away can never drag it along with the mech.
    this.bound=u===r.parked && (r.docked || r.spent) && u.alive && !!renderer('kestrel/k02');
    this.offset=this.bound?[(u.y-r.center.y)*tileWidth,0,(r.center.x-u.x)*tileWidth]:origin;
    hunter.setFieldTool(this.bound?this.drawTool:undefined);
  }
  draw() {
    const {w,rig:r,fx}=this,t=r.clock(w.acc);
    const model=renderer('kestrel/k02');
    fx.clear();
    this.shoe.setVisible(!this.bound && !!model);
    if(!this.bound) {
      const key=[Math.floor(t*30),r.extension,!!model].join('/');
      if(key!==this.key){
        this.key=key;
        this.current=pose(t,r.extension,origin);
        if(model && model.draw(this.empty,this.parked.context,.003,[],undefined,undefined,0,undefined,this.drawTool))
          this.parked.refresh();
      }
      const depth=this.current?project(this.current.foot).y:0;
      this.shoe.setDepth(this.pos.y+depth);
    } else this.key='';
    const p=this.current;
    if(!p)return;
    const center=this.bound?toScreen(r.parked!.x,r.parked!.y):this.pos;
    fx.setPosition(center.x,center.y);
    if(!model){
      // Match the game's simplified sprite fallback if WebGL is unavailable.
      const points=[p.foot,p.pivot,p.wrist,p.tip].map(project);
      fx.lineStyle(4,0x2d2638).strokePoints(points,false);
      fx.lineStyle(2.7,0xffba31).strokePoints(points.slice(0,3),false);
      for(const q of points.slice(0,3))fx.fillStyle(0x393548).fillCircle(q.x,q.y,1.6);
    }
    const active=r.working && p.heat>0 && r.docked;
    if(active)this.weld(p,t);
    const cue=!r.docked?-1:active?p.k*2+1:p.k*2;
    if(cue!==this.prev && !w.paused){
      if(cue>=0)sfx.play(active?'refit':'traverse',active?.39:.50,project(p.foot).x/82);
      else if(this.prev>=0)sfx.play('traverse',.4);
      this.prev=cue;
    }
    if(r.spent && !this.finished) {
      this.finished=true;
      plate(this.deck.context,true);this.deck.refresh();
      sfx.play('salvage',.55);
    }
  }
  private weld(p:Pose,t:number){
    const {x,y}=project(p.tip),g=this.fx,f=this.slowFX?.78:.8+.18*Math.sin(t*66);
    g.fillStyle(0x30bfff,.24).fillCircle(x,y,5*f);
    g.fillStyle(0x94faff,.9).fillCircle(x,y,2.3*f);
    g.fillStyle(0xffffff).fillCircle(x,y,1.31*f);
    if(this.slowFX)return;
    g.lineStyle(.7,0xd6ffff).lineBetween(x-4*f,y,x+4*f,y).lineBetween(x,y-4*f,x,y+4*f);
    for(let i=0;i<11;i++){
      const dt=(t+i*.037)%.4, phase=i*17+Math.floor((t+i*.037)/.4);
      const vx=(p.k===2?1:-1)*(23+18*Math.cos(phase)),vy=31*Math.sin(phase);
      const a=x+dt*vx,b=y+dt*(vy+114*dt);
      g.lineStyle(.76,0xffce50,1-dt*2.5).lineBetween(a,b,a-.04*vx,b-.04*(vy+228*dt));
    }
  }
}