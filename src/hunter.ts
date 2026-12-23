import Phaser from 'phaser';
import { SPR } from './art';
import type { Unit, Loc, WKind, Sim } from './sim';
import { angDiff } from './iso';
import { preloadHunter, renderer, type HunterRenderer } from './hunterRenderer';

const PI = Math.PI;
const clamp = (x:number) => Math.max(0, Math.min(1,x));
let serial=0;

// Column-major 3x4 affine keys. Composite children after sampling so that
// aiming and recoil never replace a leg or turn the feet with the turret.
class Rig {
  local = new Float32Array(64*12);
  world = new Float32Array(64*16);
  constructor(readonly model:HunterRenderer) {}
  reset() {
    for(let i=0;i<this.model.layout.names.length*12;i++) this.local[i]=this.model.samples[i]/4096;
  }
  clip(name:string, time:number, weight=1, only?:number) {
    const [start,count,joints]=this.model.layout.clips[name];
    const frame=Math.max(0, Math.min(count-1,time)), mix=frame%1;
    const stride=joints.length*12, a=start+Math.floor(frame)*stride, b=start+Math.ceil(frame)*stride;
    const src=this.model.samples;
    joints.forEach((j,k)=>{
      if(only!==undefined && j!==only) return;
      for(let n=0;n<12;n++) {
        const p=k*12+n, q=j*12+n;
        const v=(src[a+p]+mix*(src[b+p]-src[a+p]))/4096;
        this.local[q]+=weight*(v-this.local[q]);
      }
    });
  }
  yaw(j:number, angle:number) {
    const c=Math.cos(angle), s=Math.sin(angle), m=this.local;
    for(let p=12*j;p<12*j+9;p+=3) {
      const x=m[p], z=m[p+2]; m[p]=x*c-z*s; m[p+2]=x*s+z*c;
    }
  }
  hide(j:number) { this.local.fill(0,j*12,j*12+9); }
  compose() {
    const a=this.world, b=this.local;
    this.model.layout.parents.forEach((parent,j)=>{
      const p=parent*16;
      for(let col=0;col<4;col++) {
        const src=j*12+col*3, dst=j*16+col*4;
        for(let row=0;row<3;row++) {
          const i=p+row;
          a[dst+row]=parent<0 ? b[src+row] :
            a[i]*b[src]+a[i+4]*b[src+1]+a[i+8]*b[src+2]+(col===3?a[i+12]:0);
        }
        a[dst+3]=col===3?1:0;
      }
    });
  }
  muzzle(kind:WKind) {
    const m=this.world, id=this.model.id;
    const i=(kind==='missile'?id.Dorsal_Launcher_Tilt:kind==='energy'?id.L_A2_Laser_Module:id.R_Autocannon_Module)*16;
    const height=kind==='missile'?.30:0, reach=kind==='missile'?1.89:kind==='energy'?.68:2.2;
    const at=(k:number)=>m[i+12+k]+height*m[i+4+k]+reach*m[i+8+k];
    const x=at(0),y=at(1),z=at(2);
    return {x:(x+z)*Math.SQRT1_2*12.5,y:-(.8660254*y+.35355339*(x-z))*12.5};
  }
}

type Armor=Record<Loc,number>;
export class Hunter {
  private rig?:Rig;
  private texture?: Phaser.Textures.CanvasTexture;
  private key='hunter-d1-'+(++serial);
  private elapsed=0;
  private next=-1;
  private lastFace?:number;
  private turn=0;
  private inMotion=false;
  private change=0;
  private reverse=false;
  private cold=false;
  private restart=-100;
  private rack=0;
  private shot:Record<WKind,number>={ballistic:-100,energy:-100,missile:-100};
  private lost:Partial<Record<Loc,number>>={};
  private hitAt=-100;
  private hitClip='Hit_Front';
  private cached=false;
  constructor(private scene:Phaser.Scene, private low:Phaser.GameObjects.Image,
    private high:Phaser.GameObjects.Image, private bay=false) {
    preloadHunter();
    scene.events.once('shutdown',()=>{
      if(this.texture && scene.textures.exists(this.key)) scene.textures.remove(this.key);
      this.texture=undefined;
    });
  }
  muzzle(kind:WKind) { return this.cached && renderer()===this.rig?.model ? this.rig?.muzzle(kind) : undefined; }
  fire(kind:WKind) {
    this.shot[kind]=this.elapsed;
    // A new target can be acquired and fired upon within the same sim tick.
    if (kind==='missile') this.rack=1;
    this.next=-1;
  }
  lose(loc:Loc) { this.lost[loc]=this.elapsed; }
  hit(bearing:number) {
    this.hitClip='Hit_'+['Front','Right','Rear','Left'][(Math.round(bearing/(PI/2))+4)%4];
    this.hitAt=this.elapsed;
  }
  private paint(dt:number,pose:(rig:Rig)=>void) {
    this.elapsed+=dt;
    const model=renderer();
    if (!model) return false;
    if (this.rig?.model!==model) { this.rig=new Rig(model); this.next=-1; }
    if (this.elapsed>=this.next) {
      if (!this.texture) {
        const size=this.bay?576:256;
        const tex=this.scene.textures.createCanvas(this.key,size,size);
        if (!tex) return false;
        this.texture=tex; tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
      this.rig.reset(); pose(this.rig); this.rig.compose();
      if (!model.draw(this.rig.world,this.texture)) return false;
      this.next=this.elapsed+1/(this.bay?19:27)-.002;
      this.cached=true;
    }
    if (!this.cached || !this.texture) return false;
    this.low.setVisible(false);
    if (this.high.texture!==this.texture) this.high.setTexture(this.key).setScale(this.low.scaleX*SPR/this.texture.canvas.width);
    return true;
  }
  hangar(dt:number,armor:Armor,slots:(string|null)[]) {
    this.paint(dt,rig=>{
      rig.clip(armor.t<=0?'Collapse':'Hangar',armor.t<=0?84:(this.elapsed*24)%120);
      rig.yaw(0,PI/2);
      const id=rig.model.id;
      if(armor.la<=0) rig.hide(id.L_Shoulder);
      if(armor.ra<=0) rig.hide(id.R_Shoulder);
      if(!slots[0])rig.hide(id.R_Autocannon_Module);
      if(!slots[1])rig.hide(id.L_A2_Laser_Module);
    });
  }
  battle(sim:Sim,u:Unit,dt:number,face:number,torso:number,deathAge:number) {
    const delta=angDiff(this.lastFace??face,face);
    this.lastFace=face;
    if (u.moving!==this.inMotion) { this.change=this.elapsed; this.inMotion=u.moving; this.turn=0; }
    if (u.moving && Math.hypot(u.x-u.px,u.y-u.py)>.0001)
      this.reverse=(u.x-u.px)*Math.cos(face)+(u.y-u.py)*Math.sin(face)<0;
    if(this.cold && !u.shutdown) this.restart=this.elapsed;
    this.cold=u.shutdown>0;
    const missile=u.weapons.find(w=>w.kind==='missile'&&!w.off&&!w.rest);
    const target=u.fire??u.aim;
    const status=target && missile && missile.t<.8 ? sim.shotStatus(u,missile,target) : null;
    const aimed=status==='ok'||status==='aim';
    const firing=this.elapsed-this.shot.missile<.52;
    this.rack=clamp(this.rack+dt*(firing?10:aimed?2.8:-2.2));
    if(!u.moving) this.turn+=delta;
    if(u.alive && !this.cold && Math.abs(delta)<.00001) this.turn=0;
    if(!u.alive && deathAge<2.2) this.next=-1;
    return this.paint(dt,rig=>{
      const id=rig.model.id,now=this.elapsed,age=now-this.change,parts=u.parts!;
      let base=face;
      if(!u.alive) {
        rig.clip('Collapse',deathAge*36);
      } else if(this.cold) {
        rig.clip('Shutdown',Math.max(0,(u.down??5)-u.shutdown)*24);
      } else if(now-this.restart<1.1 && !u.moving) {
        rig.clip('Restart',(now-this.restart)*44);
      } else if(u.rise) {
        rig.clip('Power_Up',clamp((.7-u.rise)/.7)*60);
      } else if(u.moving) {
        const hurt=parts.ll.hp<=0||parts.rl.hp<=0;
        const gait=hurt?(parts.ll.hp<=0?'Limp_Left':'Limp_Right'):this.reverse?'Reverse':'Patrol';
        const phase=(u.stride/1.65)%1;
        rig.clip(gait,phase*(gait==='Patrol'?48:60));
        if(age<.22 && !hurt) rig.clip('Start',35+age*154,1-age/.22);
      } else if(Math.abs(this.turn)>.002) {
        const frame=1+(Math.abs(this.turn)/(PI/2)%1)*52;
        rig.clip(this.turn>0?'Pivot_Right':'Pivot_Left',frame);
        // Remove the baked net yaw. The simulation supplies actual heading.
        const i=id.Pelvis*12;
        base-=Math.atan2(rig.local[i+2],rig.local[i]);
      } else if(age<.42 && this.change>0) {
        rig.clip('Stop',age*86);
      } else rig.clip('Ready',(now*24)%48);
      rig.yaw(0,base);
      if(u.alive && !this.cold && now-this.hitAt<20/24)
        rig.clip(this.hitClip,(now-this.hitAt)*24,.7,id.Torso_Yaw);
      // The authored pivot anticipates its turn. The live aiming angle
      // already includes lead, so remove the authored yaw while tracking.
      const t=id.Torso_Yaw*12;
      const lead=target || this.turn ? Math.atan2(rig.local[t+2],rig.local[t]) : 0;
      rig.yaw(id.Torso_Yaw,angDiff(face,torso)-lead);
      if(u.alive&&!this.cold) {
        const ac=(now-this.shot.ballistic)*24,laser=(now-this.shot.energy)*24;
        if(ac<17) rig.clip('Autocannon',ac+3);
        if(laser<32) rig.clip('Laser',laser+5);
        if(this.rack>0) {
          const since=now-this.shot.missile;
          // Hold the loaded launcher until the first actual discharge.
          const frame=firing ? 33+Math.min(15,since*33) : aimed ? 32*this.rack : 64-15*this.rack;
          rig.clip('SRM4',frame);
        }
      }
      for(const loc of ['la','ra'] as const) if(parts[loc].hp<=0) {
        const j=loc==='la'?id.L_Shoulder:id.R_Shoulder, loss=(now-(this.lost[loc]??-100))*32;
        if(loss<42 && u.alive) rig.clip(loc==='la'?'Loss_Left':'Loss_Right',loss+6,1,j);
        else rig.hide(j);
      }
      if(!u.weapons.some(w=>w.loc==='la'))rig.hide(id.L_A2_Laser_Module);
      if(!u.weapons.some(w=>w.loc==='ra'))rig.hide(id.R_Autocannon_Module);
    });
  }
}
