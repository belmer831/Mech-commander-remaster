import Phaser from 'phaser';
import type {TriangleRange} from './hunterRenderer';
import type {Hunter} from './hunter';
import {rng} from './map';

// Triangle spans from the committed Bastion H1-07A mesh (not substitute art).
// The paired orange folded plates and ivory upper leg armor are distinct mesh islands.
export const BASTION_FRAGMENTS: readonly {name:string;range:TriangleRange}[] = [
  {name:'ivory crown',range:[1648,476]},
  {name:'left signal plate',range:[5992,156]},
  {name:'right signal plate',range:[9212,156]},
  {name:'left upper armor',range:[14148,256]},
  {name:'right upper armor',range:[20016,256]},
  {name:'forward sill',range:[1244,156]},
  {name:'left lower spar',range:[15944,92]},
  {name:'right lower spar',range:[21812,92]},
];
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
type Fragment={image:Phaser.GameObjects.Image;key:string; x:number;y:number; vx:number;vy:number;z:number;vz:number;spin:number;angle:number;k:number;ground:number;landed:boolean};
type Puff={image:Phaser.GameObjects.Image;s:number;angle:number;radius:number;delay:number;stem:boolean;shade:number;rotation:number};
type Spark={x:number;y:number;vx:number;vy:number;z:number;vz:number;life:number};
function mix(a:number,b:number,t:number){return a+(b-a)*t}
function rgba(r:number,g:number,b:number){return (Math.round(r)<<16)|(Math.round(g)<<8)|Math.round(b)}
// An irregular, shaded density field with multi-scale billows. Render once
// per variant, then re-use textures for overlapping cap and stem particles.
function smokeTextures(scene:Phaser.Scene){
  for(let v=0;v<5;v++){
    const key='reactor-cloud-'+v;
    if(scene.textures.exists(key))continue;
    const t=scene.textures.createCanvas(key,96,96)!;
    const ctx=t.context, pixels=ctx.createImageData(96,96), r=rng(199+v);
    const lobes=Array.from({length:12},(_,i)=>({a:i*Math.PI/6+r()*.4,rad:.23+r()*.25,s:.31+r()*.15}));
    for(let y=0;y<96;y++)for(let x=0;x<96;x++){
      const dx=(x-48)/48,dy=(y-48)/48, a=Math.atan2(dy,dx);
      const radius=Math.hypot(dx,dy);
      const wobble=.045*Math.sin(8*a+v)+.026*Math.sin(17*a-v);
      let density=(.76-radius+wobble)*1.35;
      for(const l of lobes){const d=Math.hypot(dx-Math.cos(l.a)*l.rad,dy-Math.sin(l.a)*l.rad);density=Math.max(density,(l.s-d)*1.9)}
      const grain=Math.sin(x*.43+y*.19+v)*Math.cos(y*.43-x*.17)*.06+Math.sin(x*1.41+y*1.09)*.023;
      const alpha=clamp((density+grain)*3.2)*clamp((1-radius)*9);
      const lighting=clamp(.69-dy*.23-dx*.13+grain+.10*Math.sin(x*.19+y*.23+v));
      const i=(y*96+x)*4; pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=Math.round(128+lighting*127);pixels.data[i+3]=Math.round(alpha*255);
    }
    ctx.putImageData(pixels,0,0);t.refresh();
  }
}

export class ReactorFX {
  age=0; fragments:Fragment[]=[]; private puffs:Puff[]=[]; private sparks:Spark[]=[];
  private effects:Phaser.GameObjects.Graphics; private scorch:Phaser.GameObjects.Graphics; private exposure:Phaser.GameObjects.Graphics; private flash=false;
  private r=rng(221); private started=false;
  constructor(private scene:Phaser.Scene,private x:number,private y:number,private k=1.18){
    smokeTextures(scene);
    this.scorch=scene.add.graphics().setDepth(-49);
    this.effects=scene.add.graphics().setDepth(y+240);
    this.exposure=scene.add.graphics().setDepth(200000);
  }
  blast(hunter:Hunter, friendly:boolean, cameraMotion=true){
    if(this.started)return;
    this.started=true;this.age=0;
    const r=this.r, k=this.k;
    this.scorch.fillStyle(0x171510,.42).fillEllipse(this.x,this.y+1,94*k,47*k)
      .fillStyle(0x211b17,.58).fillEllipse(this.x,this.y+1,58*k,29*k);
    const pieces=hunter.fracture(BASTION_FRAGMENTS);
    pieces.forEach((p,i)=>{
      const side=p.image.x<this.x?-1:1, sign=i===0?1:side;
      const z=Math.max(17,this.y-p.image.y);
      const launchY=this.y+(r()-.5)*17;
      this.fragments.push({...p,x:p.image.x,y:launchY,vx:sign*(54+r()*58)*k,vy:(r()-.48)*68*k,z,ground:0,vz:75+r()*60,spin:sign*(190+r()*390),angle:0,k:p.image.scaleX,landed:false});
    });
    for(let i=0;i<31;i++){
      const a=r()*Math.PI*2;
      this.sparks.push({x:this.x,y:this.y,vx:Math.cos(a)*(45+r()*100)*k,vy:Math.sin(a)*(30+r()*65)*k,z:34*k,vz:20+r()*95,life:.4+r()*.85});
    }
    for(let i=0;i<29;i++){
      const stem=i<8,a=r()*Math.PI*2, s=17+r()*15;
      const image=this.scene.add.image(this.x,this.y,'reactor-cloud-'+i%5).setDepth(this.y+120+i*.02).setAlpha(0);
      this.puffs.push({image,s,angle:a,radius:.25+r()*.75,delay:r()*.16,stem,shade:r(),rotation:(r()-.5)*80});
    }
    if(cameraMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      this.scene.cameras.main.shake(friendly?240:150,friendly?.0048:.0027);
      // A single restrained warm exposure lift; the view never whites out.
      this.flash=true;
    }
  }
  update(dt:number){
    if(!this.started)return;
    this.age+=dt;
    const t=this.age, k=this.k,g=this.effects, x=this.x,y=this.y;
    g.clear();
    this.scorch.clear().fillStyle(0x171510,.42).fillEllipse(x,y+1,94*k,47*k)
      .fillStyle(0x211b17,.58).fillEllipse(x,y+1,58*k,29*k);
    this.exposure.clear();
    if(this.flash && t<.125) { const v=this.scene.cameras.main.worldView; this.exposure.fillStyle(0xffe9c8,.14*(1-t/.125)).fillRect(v.x-100,v.y-100,v.width+200,v.height+200); }
    if(t<.45){
      const f=clamp(t/.45), radius=(10+73*(1-(1-f)**2))*k;
      g.lineStyle(2+(1-f)*2,0xe6b480,.75*(1-f)).strokeEllipse(x,y,radius*2,radius);
      // Small luminous core, layered over the smoke for only the ignition.
      const a=(1-f)**2;g.fillStyle(0xff8c37,.24*a).fillCircle(x,y-38*k,(22+24*f)*k);
      g.fillStyle(0xffb84e,.72*a).fillCircle(x,y-38*k,24*k);
      g.fillStyle(0xffffd6,.9*a).fillCircle(x,y-38*k,14*k);
    }
    for(const f of this.fragments){
      if(!f.landed){
        f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;f.vz-=330*dt;
        f.angle+=f.spin*dt;
        if(f.z<=0){
          f.z=0;
          if(Math.abs(f.vz)>55){f.vz=-f.vz*.17;f.vx*=.32;f.vy*=.35;f.spin*=.3;}
          else f.landed=true;
        }
        f.image.setPosition(f.x,f.y-f.z).setDepth(f.y+100)
          .setAngle(f.angle).setScale(f.k*(.47+.53*Math.abs(Math.cos(f.angle*.020))),f.k);
      }
      this.scorch.fillStyle(0x151410,.28/(1+f.z*.025)).fillEllipse(f.x,f.y,Math.min(25,f.image.displayWidth*.78),6);
      if(f.landed)f.image.setDepth(f.y+.1).setTint(0x76665a).setScale(f.k,f.k*.7);
    }
    for(const s of this.sparks){
      if(t>=s.life)continue;
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.vz-=220*dt;
      if(s.z<0)s.z=0;
      g.lineStyle(1.5,0xffbd62,(1-t/s.life)*.95).lineBetween(s.x,s.y-s.z,s.x-s.vx*.025,s.y-s.z+s.vz*.025);
    }
    for(let i=0;i<this.puffs.length;i++){
      const p=this.puffs[i], age=Math.max(0,t-p.delay), rise=1-Math.exp(-age*3.1), roll=p.angle+age*(p.stem?.25:.66), spread=(11+30*rise+age*8)*k;
      const capY=y-(38+51*rise+8*age)*k, q=p.radius;
      const px=p.stem? x+Math.cos(roll)*7*q*k+age*2:x+Math.cos(roll)*spread*q;
      const py=p.stem?y-(8+((i+1)/8)*63*rise)*k:capY+Math.sin(roll)*spread*.43*q;
      const size=p.s*(.65+rise*(p.stem?.62:1.04)+age*.11)*k;
      const hot=clamp(1-age/(.38+p.shade*.96-q*.10)),fade=clamp((3.2-age)/1.25)*clamp(age/.10);
      const shade= p.shade;
      const cold=[mix(42,80,shade),mix(38,71,shade),mix(34,62,shade)];
      const col=hot>.68?rgba(255,mix(226,110,1-hot),mix(140,36,1-hot)):rgba(mix(cold[0],244,hot),mix(cold[1],108,hot),mix(cold[2],26,hot));
      p.image.setPosition(px,py).setDisplaySize(size,size).setRotation(p.rotation*.017+age*.5).setTint(col).setAlpha(fade*(p.stem?.48:.88));
    }
    if(t>1.2 && t<5.5){
      const ember=1-clamp((t-2)/3.5);
      g.fillStyle(0xe89943,.64*ember).fillCircle(x+Math.sin(t*10)*6,y-10,2.5+Math.sin(t*19)*1.2);
    }
  }
  destroy(){
    for(const p of this.puffs)p.image.destroy();
    for(const f of this.fragments){f.image.destroy();this.scene.textures.remove(f.key);}
    this.puffs=[];this.fragments=[];this.effects.destroy();this.scorch.destroy();this.exposure.destroy();
  }
}
