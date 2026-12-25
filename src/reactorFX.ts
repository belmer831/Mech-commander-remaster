import Phaser from 'phaser';
import type {TriangleRange} from './hunterRenderer';
import type {Hunter} from './hunter';
import {rng} from './map';
import {REACTOR_FRAMES,REACTOR_DURATION} from './reactorVolume';

// Triangle spans from the committed H1-07A runtime mesh. No substitute
// plates. Group noncontiguous islands into actual assemblies; the pressure
// cell, missile cassette, cannons and one complete lower leg break away.
type Piece={name:string;ranges:readonly TriangleRange[];mass:number};
export const BASTION_FRAGMENTS:readonly Piece[]=[
  {name:'ivory crown',ranges:[[1648,712]],mass:.45},
  {name:'pressure cell',ranges:[[716,528],[1400,248],[2360,292],[5184,808],[8992,220]],mass:1},
  {name:'missile cassette',ranges:[[2652,2532]],mass:.79},
  {name:'left signal plate',ranges:[[5992,156]],mass:.17},
  {name:'right signal plate',ranges:[[9212,156]],mass:.17},
  {name:'left cannon assembly',ranges:[[6148,2844]],mass:.84},
  {name:'right cannon assembly',ranges:[[9368,2844]],mass:.84},
  {name:'left upper armor',ranges:[[14148,256]],mass:.28},
  {name:'right upper armor',ranges:[[20016,256]],mass:.28},
  {name:'forward sill',ranges:[[1244,156]],mass:.24},
  {name:'left lower leg and foot',ranges:[[14628,1500],[16452,324],[17148,932]],mass:.9},
  {name:'right lower spar',ranges:[[21812,92]],mass:.30},
];
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
type Fragment={image:Phaser.GameObjects.Image;key:string; x:number;y:number; vx:number;vy:number;z:number;vz:number;spin:number;angle:number;k:number;mass:number;landed:boolean;trail:boolean;bounces:number};
type Spark={x:number;y:number;vx:number;vy:number;z:number;vz:number;life:number;size:number};
function mix(a:number,b:number,t:number){return a+(b-a)*t}
function rgb(r:number,g:number,b:number){return (Math.round(r)<<16)|(Math.round(g)<<8)|Math.round(b)}

export class ReactorFX {
  age=0; fragments:Fragment[]=[]; private sparks:Spark[]=[];
  private effects:Phaser.GameObjects.Graphics; private scorch:Phaser.GameObjects.Graphics; private exposure:Phaser.GameObjects.Graphics;
  private cloud:Phaser.GameObjects.Image;private flash=false;
  private r=rng(221); private started=false;
  constructor(private scene:Phaser.Scene,private x:number,private y:number,private k=1.18){
    this.scorch=scene.add.graphics().setDepth(-49);
    this.effects=scene.add.graphics().setDepth(y+240);
    this.exposure=scene.add.graphics().setDepth(200000);
    this.cloud=scene.add.image(x,y,'reactor-volume',0).setOrigin(.5,.984).setDisplaySize(216,245)
      .setDepth(y+125).setAlpha(0).setName('reactor-volume');
  }
  blast(hunter:Hunter,friendly:boolean,cameraMotion=true){
    if(this.started)return;
    this.started=true;this.age=0;
    const r=this.r,k=this.k;
    const pieces=hunter.fracture(BASTION_FRAGMENTS);
    pieces.forEach((p,i)=>{
      const mass=BASTION_FRAGMENTS.find(q=>q.name===p.name)!.mass;
      // Lateral velocity points away from the actual mount. The central
      // pressure hull breaks toward the ground; lighter plates launch hard.
      const offset=p.image.x-this.x;
      const sign=Math.abs(offset)>5?Math.sign(offset):(i%2?1:-1);
      const speed=mix(205,55,mass)*(0.83+r()*.32)*k;
      const z=Math.max(12,this.y-p.image.y);
      const launchY=this.y+(r()-.5)*18;
      const up=mix(225,90,mass)*(0.88+r()*.24)*k;
      this.fragments.push({...p,x:p.image.x,y:launchY,vx:sign*speed,
        vy:(r()-.5)*mix(115,52,mass)*k,z,vz:up,spin:sign*mix(650,165,mass)*(0.8+r()*.45),
        angle:0,k:p.image.scaleX,mass,landed:false,trail:mass<.5,bounces:0});
    });
    for(let i=0;i<68;i++){
      const a=r()*Math.PI*2;
      const v=(170+r()*260)*k;
      this.sparks.push({x:this.x+(r()-.5)*13,y:this.y+(r()-.5)*9,
        vx:Math.cos(a)*v,vy:Math.sin(a)*v*.44,z:(33+r()*12)*k,
        vz:(95+r()*220)*k,life:.22+r()*.65,size:.6+r()*1.3});
    }
    // One warm exposure pulse, never a repeated strobe or full-screen whiteout.
    if(cameraMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      this.scene.cameras.main.shake(friendly?275:165,friendly?.0062:.0034);
      this.flash=true;
    }
  }
  update(dt:number){
    if(!this.started)return;
    this.age+=dt;
    const t=this.age,k=this.k,g=this.effects,x=this.x,y=this.y;
    g.clear();
    this.scorch.clear().fillStyle(0x171510,.42).fillEllipse(x,y+1,104*k,52*k)
      .fillStyle(0x211b17,.58).fillEllipse(x,y+1,64*k,32*k);
    this.exposure.clear();
    if(this.flash&&t<.115){
      const v=this.scene.cameras.main.worldView;
      this.exposure.fillStyle(0xffe9c8,.17*(1-t/.115)).fillRect(v.x-100,v.y-100,v.width+200,v.height+200);
    }
    // Very fast initial pressure front, then a secondary ground ripple.
    for(let i=0;i<2;i++){
      const q=clamp((t-i*.075)/.39);
      if(t<i*.075||q>=1)continue;
      const radius=(8+92*(1-(1-q)**3))*k;
      g.lineStyle(1.3+2.3*(1-q),i?0x9c8972:0xffcb8a,(i?.28:.73)*(1-q)**1.4)
        .strokeEllipse(x,y,radius*2,radius*.97);
    }
    // Short white-hot core and directional flash rays open the explosion;
    // the authored volume then carries the silhouette.
    if(t<.115){
      const a=(1-t/.115)**1.8,cy=y-39*k;
      g.fillStyle(0xff8d35,.22*a).fillCircle(x,cy,38*k);
      g.fillStyle(0xffb94a,.7*a).fillCircle(x,cy,22*k);
      g.fillStyle(0xffffdf,.93*a).fillCircle(x,cy,12*k);
      for(let i=0;i<9;i++){
        const angle=i*2.39996,dx=Math.cos(angle),dy=Math.sin(angle);
        const l=(27+12*Math.sin(i*41)+t*200)*k;
        g.lineStyle(2.2*a,0xffe5a2,a*.8).lineBetween(x+dx*12,cy+dy*12,x+dx*l,cy+dy*l);
      }
    }
    // The baked volume is sampled densely at ignition and more slowly as it
    // dissipates. It retains directional lighting, curls and interior fire.
    if(t<REACTOR_DURATION){
      const frame=Math.min(REACTOR_FRAMES-1,Math.floor((t/REACTOR_DURATION)**(1/1.65)*(REACTOR_FRAMES-1)));
      this.cloud.setFrame(frame).setAlpha(1);
      // Slight buoyant drift as smoke loses its initial impulse.
      this.cloud.setPosition(x+mix(0,7,clamp(t/2.5)),y);
    }else this.cloud.setAlpha(0);
    for(const f of this.fragments){
      if(!f.landed){
        f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;
        f.vx*=Math.max(0,1-.68*dt);f.vy*=Math.max(0,1-.55*dt);
        f.vz-=mix(570,480,f.mass)*dt;f.angle+=f.spin*dt;
        if(f.z<=0||t>=2.6){
          f.z=0;
          if(f.vz < -65 && f.bounces<1 && t<2.6){f.bounces++;f.vz=-f.vz*mix(.24,.10,f.mass);f.vx*=.29;f.vy*=.35;f.spin*=.25;}
          else if(f.vz<=0||t>=2.6){f.landed=true;f.vz=0;f.angle+=f.mass>.65?18:0;}
        }
        f.image.setPosition(f.x,f.y-f.z).setDepth(f.y+100)
          .setAngle(f.angle).setScale(f.k*(.32+.68*Math.abs(Math.cos(f.angle*.026))),f.k);
        const char=clamp((t-.13)/.55)*.68;f.image.setTint(rgb(mix(255,116,char),mix(255,98,char),mix(255,85,char)));
        // The light plates carry short bright wakes during the initial pulse.
        if(f.trail&&t<.34){
          const a=clamp(1-t/.34),px=f.x-f.vx*.055,py=f.y-f.z-(f.vy-f.vz)*.055;
          g.lineStyle(2.4,0xff7128,.56*a).lineBetween(px,py,f.x,f.y-f.z);
          g.lineStyle(1,0xffd47e,.88*a).lineBetween(px,py,f.x,f.y-f.z);
        }
      }
      this.scorch.fillStyle(0x151410,.32/(1+f.z*.025)).fillEllipse(f.x,f.y,Math.min(37,f.image.displayWidth*.82),mix(5,10,f.mass));
      if(f.landed){
        // Light sheet armor rests low against the ground instead of
        // retaining the vertical pose from its original mesh mount.
        const a=((f.angle%180)+180)%180;
        f.image.setDepth(f.y+.1).setTint(f.mass>.7?0x51473a:0x76665a)
          .setAngle(f.mass<.5?(a-90)*.38:a-90)
          .setScale(f.k,f.k*(f.mass<.5?.39:.62));
      }
    }
    for(const s of this.sparks){
      if(t>=s.life)continue;
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.vz-=410*dt;
      s.vx*=Math.max(0,1-1.9*dt);s.vy*=Math.max(0,1-1.9*dt);
      if(s.z<0)s.z=0;
      const a=clamp(1-t/s.life),xx=s.x-s.vx*.067,yy=s.y-s.z-(s.vy-s.vz)*.067;
      g.lineStyle(s.size*2.3,0xff6b20,a*.40).lineBetween(xx,yy,s.x,s.y-s.z);
      g.lineStyle(s.size,0xffd57b,a*.95).lineBetween(xx,yy,s.x,s.y-s.z);
    }
    if(t>1.1&&t<6.2){
      const a=1-clamp((t-2)/4.2);
      g.fillStyle(0xe89943,.64*a).fillCircle(x+Math.sin(t*10)*6,y-10,2.5+Math.sin(t*19)*1.2);
    }
  }
  destroy(){
    for(const f of this.fragments){f.image.destroy();this.scene.textures.remove(f.key);}
    this.fragments=[];this.cloud.destroy();this.effects.destroy();this.scorch.destroy();this.exposure.destroy();
  }
}
