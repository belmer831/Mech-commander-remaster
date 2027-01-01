import Phaser from 'phaser';
import { SPR } from './art';
import { Rig, poseCovers } from './hunter';
import { preloadHunter, renderer } from './hunterRenderer';
import { angDiff, HW } from './iso';
import type { Proj } from './sim';

const SIZE=256, UNITS_PER_TILE=HW*Math.SQRT2/12.5;
const SUPPORT=[.08,.20];
let serial=0;

// The two models already share the squad's world scale. The extra width of
// the heavy is in its hull, rather than an enlargement of its sprite.
export class TankView {
  private key='tank-pose-'+serial++;
  private rig?:Rig;
  private texture?:Phaser.Textures.Texture;
  private last?:{x:number;y:number;face:number;torso:number;scale:number;time:number;recoil:boolean};
  private travel=0;
  private turn=0;
  private shot?:{time:number;p:Proj;next:number};
  private asset:'tanks/H1E'|'tanks/L1A';

  constructor(private scene:Phaser.Scene, private low:Phaser.GameObjects.Image,
              private high:Phaser.GameObjects.Image, heavy:boolean) {
    this.asset=heavy?'tanks/H1E':'tanks/L1A';
    preloadHunter(this.asset);
    // Direct uploads may have newer pixels than Phaser's recovery copy.
    const repaint=()=>{ this.last=undefined; };
    scene.game.canvas.addEventListener('webglcontextrestored',repaint);
    scene.events.once('shutdown',()=>scene.game.canvas.removeEventListener('webglcontextrestored',repaint));
    scene.events.once('shutdown',()=>{
      if (this.texture && scene.textures.exists(this.key)) scene.textures.remove(this.key);
    });
  }

  fire(p:Proj,time:number) { this.shot={p,time,next:0}; }

  covers(x:number,y:number) {
    return this.high.visible && this.high.texture===this.texture && poseCovers(this.high,x,y);
  }

  private drive(rig:Rig) {
    const {pitch,radius,offset}=rig.model.layout.drive!, id=rig.model.id;
    for(const side of ['A','B']) {
      const distance=this.travel+(side==='A'?offset:-offset)*this.turn;
      // The pads repeat every pitch. Keep each section within half a pad
      // of its tangent point, including during reverse travel and pivots.
      const step=distance-pitch*Math.round(distance/pitch);
      const belt='Belt_'+side+'_';
      rig.local[12*id[belt+'Top']+11]+=step;
      rig.local[12*id[belt+'Bottom']+11]-=step;
      rig.pitch(id[belt+'Front'],-step/radius);
      rig.pitch(id[belt+'Rear'],-step/radius);
      for(let i=1;i<=6;i++) {
        const wheelRadius=radius-((i===1 || i===6) ? .058 : .064);
        rig.pitch(id['Wheel_'+side+'_'+i],-distance/wheelRadius);
      }
    }
  }

  battle(x:number,y:number,face:number,torso:number,scale:number,time:number,alive:boolean,painter=false) {
    const model=renderer(this.asset);
    if(!model?.layout.drive)return false;
    if(this.rig?.model!==model) { this.rig=new Rig(model); this.last=undefined; }
    if(!this.texture) {
      const texture=this.scene.game.renderer.type===Phaser.WEBGL
        ? this.scene.textures.addUint8Array(this.key,new Uint8Array(SIZE*SIZE*4),SIZE,SIZE)
        : this.scene.textures.createCanvas(this.key,SIZE,SIZE);
      if(!texture)return false;
      texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.texture=texture;
    }
    const rig=this.rig,id=model.id,prev=this.last;
    if(!alive || (this.shot && time-this.shot.time>.36))this.shot=undefined;
    const age=this.shot ? time-this.shot.time : Infinity;
    const recoil=!!this.shot;
    // No GPU readback for parked tanks or a frozen Plan frame. Repaint
    // immediately on first sighting, zoom, firing and return to rest.
    const moving=prev && (x!==prev.x || y!==prev.y || face!==prev.face || torso!==prev.torso);
    if(!prev || prev.scale!==scale || recoil!==prev.recoil ||
       ((moving || recoil) && time-prev.time>=.030)) {
      if(prev) {
        const yaw=angDiff(prev.face,face), mid=prev.face+yaw*.5;
        this.travel+=((x-prev.x)*Math.cos(mid)+(y-prev.y)*Math.sin(mid))*UNITS_PER_TILE;
        this.turn+=yaw;
      }
      rig.reset();
      rig.yaw(id.Hull,face);
      rig.yaw(id.Turret,angDiff(face,torso));
      this.drive(rig);
      if(recoil) {
        rig.clip('MainFire',age*60);
        if(painter) {
          // Sharper barrel kick on release. The hull and tracks stay planted.
          const back=1-Math.pow(1-Math.min(1,age/.055),2);
          const t=Math.max(0,Math.min(1,(age-.095)/.26));
          rig.local[id.Main_Recoil*12+11]+=1.04*(t*t*(3-2*t)-back);
        }
        if(id.Auto_Recoil!==undefined && age>=SUPPORT[0])
          rig.clip('AutoFire',(age-(age>=SUPPORT[1]?SUPPORT[1]:SUPPORT[0]))*60);
      }
      rig.compose();
      if(!model.draw(rig.world,this.texture,.9/(SPR*scale))) { this.last=undefined; return false; }
      this.last={x,y,face,torso,scale,time,recoil};
    }
    this.low.setVisible(false);
    if(this.high.texture!==this.texture)this.high.setTexture(this.key).setScale(SPR/SIZE);
    return true;
  }

  muzzle(name='Main_Muzzle') {
    if(!this.rig || !this.last || !this.high.visible || this.high.texture!==this.texture)return;
    const id=this.rig.model.id[name];
    if(id===undefined)return;
    const offset=this.rig.socket(id,1);
    return {x:this.high.x+offset.x,y:this.high.y+offset.y};
  }

  // Sample each auxiliary flash at its own barrel, even while traversing.
  support(time:number) {
    const shot=this.shot;
    if(this.asset!=='tanks/H1E' || !shot || shot.next>=SUPPORT.length || time<shot.time+SUPPORT[shot.next])return;
    const start=shot.time+SUPPORT[shot.next++];
    const origin=this.muzzle('Auto_Muzzle');
    if(origin && time-start<.1)return {origin,p:shot.p,start};
  }

  groundShadow(g:Phaser.GameObjects.Graphics) {
    const rig=this.rig;
    if(!rig || !this.high.visible || this.high.texture!==this.texture)return;
    const {offset,span}=rig.model.layout.drive!;
    for(const [pad,alpha] of [[.38,.12],[.13,.25]]) {
      const w=offset+pad,l=span+pad;
      const points=[[-w,-l],[w,-l],[w,l],[-w,l]].map(([x,z])=>{
        const p=rig.socket(rig.model.id.Hull,1,x,0,z);
        return {x:this.high.x+p.x,y:this.high.y+p.y+1};
      });
      g.fillStyle(0x23170f,alpha).fillPoints(points,true);
    }
  }
}
