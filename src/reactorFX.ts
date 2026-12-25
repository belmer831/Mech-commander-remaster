import Phaser from 'phaser';
import type {Hunter} from './hunter';
import {rng} from './map';

import {ReactorVolume} from './reactorBillows';
import {ReactorCrown,type LegacyFrames} from './reactorCrown';
import {bastion,type ReactorProfile} from './reactorProfiles';
import {ChoreographyVisual,RUPTURE,WAVES,type Sequence,type Wave} from './reactorChoreography';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
type Fragment={image:Phaser.GameObjects.Image;key:string; x:number;y:number; vx:number;vy:number;z:number;vz:number;spin:number;angle:number;k:number;mass:number;landed:boolean;trail:boolean;bounces:number;born:number};
type Chip={x:number;y:number;z:number;vx:number;vy:number;vz:number;spin:number;angle:number;size:number;color:number;landed:boolean};
type Spark={x:number;y:number;vx:number;vy:number;z:number;vz:number;life:number;size:number;born:number};
function mix(a:number,b:number,t:number){return a+(b-a)*t}
function rgb(r:number,g:number,b:number){return (Math.round(r)<<16)|(Math.round(g)<<8)|Math.round(b)}

export class ReactorFX {
  age=0; fragments:Fragment[]=[]; private sparks:Spark[]=[]; private chips:Chip[]=[];
  private effects:Phaser.GameObjects.Graphics; private scorch:Phaser.GameObjects.Graphics; private exposure:Phaser.GameObjects.Graphics;
  private cloud?:Phaser.GameObjects.Image;private flash=false;
  private r:ReturnType<typeof rng>; private started=false;
  private crown?:ReactorCrown;
  private choreo?:ChoreographyVisual|ReactorVolume; private waveIndex=0; private hunter?:Hunter;
  private waves:readonly Wave[];
  private cameraMotion=false; private friendly=false;
  constructor(private scene:Phaser.Scene,private x:number,private y:number,private k:number,private study:Sequence,seed:number,private frames?:LegacyFrames,private profile:ReactorProfile=bastion){
    this.waves=study==='reactor'?profile.waves:WAVES[study];
    this.r=rng(seed);
    this.scorch=scene.add.graphics().setDepth(-49);
    this.effects=scene.add.graphics().setDepth(y+240);
    this.exposure=scene.add.graphics().setDepth(200000);
    if(frames)this.cloud=scene.add.image(x,y,'reactor-cel',0).setOrigin(.5,.95).setDisplaySize(155,155)
      .setDepth(y+125).setAlpha(0).setName('reactor-cel');
    if(study==='reactor')this.crown=new ReactorCrown(scene,x,y,this.cloud,seed%2?1:-1,frames,profile.size);
    if(!frames)this.choreo=new ReactorVolume(scene,x,y,seed,profile.size);
    else if(study!=='classic')this.choreo=new ChoreographyVisual(scene,x,y,study);
  }
  blast(hunter:Hunter,friendly:boolean,cameraMotion=true){
    if(this.started)return;
    this.started=true;this.age=0;
    this.hunter=hunter;this.friendly=friendly;this.cameraMotion=cameraMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.launchWave(this.waves[0]);this.waveIndex=1;
    if(this.cameraMotion){
      this.scene.cameras.main.shake(friendly?275:165,friendly?.0062:.0034);
      this.flash=true;
    }
  }
  private launchWave(w:Wave){
    const r=this.r,k=this.k;
    const pieces=w.parts.length?this.hunter!.fracture(w.parts):[];
    if(((this.study==='cookoff'&&w.at===0)||(this.crown&&w.at===.15))&&pieces.length&&this.choreo){
      const center=pieces.reduce((sum,p)=>sum+p.image.x-this.x,0)/pieces.length;
      this.choreo.side=center>0?-1:1;
    }
    const ox=w.ox*(this.choreo?.side??1);
    pieces.forEach((p,i)=>{
      const mass=w.parts.find(q=>q.name===p.source)!.mass;
      const offset=p.image.x-this.x;
      const sign=Math.abs(offset)>5?Math.sign(offset):(i%2?1:-1);
      // Spread each assembly through a fan in ground space, weighted by
      // mass. A shallow or steep trajectory can land on either side of it.
      const pitch=this.crown ? (r()-.5)*2.28 : 0;
      const speed=mix(185,55,mass)*(this.crown ? .65+r()*.65 : .83+r()*.32)*k*w.force;
      const z=Math.max(12,this.y-p.image.y);
      const launchY=this.y+(r()-.5)*18;
      const up=mix(220,90,mass)*(0.88+r()*.24)*k*w.up;
      const size=this.study==='classic'?(mass>.58?.84:.74):(mass>.58?.77:.67);
      this.fragments.push({...p,x:p.image.x,y:launchY,vx:sign*speed*Math.cos(pitch),
        vy:this.crown?speed*Math.sin(pitch)*.62:(r()-.5)*mix(115,52,mass)*k,z,vz:up,spin:sign*mix(650,165,mass)*(0.8+r()*.45),
        angle:0,k:p.image.scaleX*size,mass,landed:false,trail:mass<.5,bounces:0,born:w.at});
    });
    // Keep the RNG stream identical across versions. Discard every third
    // small particle after sampling so later armor follows the same paths.
    const thin=this.choreo instanceof ReactorVolume;
    for(let i=0;i<w.sparks;i++){
      const a=r()*Math.PI*2,late=i>=w.sparks*.68;
      const v=(late?85+r()*125:160+r()*270)*k*w.force;
      const spark:Spark={x:this.x+ox+(r()-.5)*13,y:this.y+(r()-.5)*9,
        vx:Math.cos(a)*v,vy:Math.sin(a)*v*.44,z:(w.oz-6+r()*12)*k,
        vz:(late?40+r()*120:95+r()*220)*k*w.up,life:late?.55+r()*.85:.27+r()*.67,size:.52+r()*1.08,born:w.at+(late?.07+r()*.23:0)};
      if(!thin||i%3!==2)this.sparks.push(spark);
    }
    for(let i=0;i<w.chips;i++){
      const a=r()*Math.PI*2,v=(95+r()*175)*k*w.force;
      const chip:Chip={x:this.x+ox+(r()-.5)*22,y:this.y+(r()-.5)*13,z:(w.oz-5+r()*16)*k,
        vx:Math.cos(a)*v,vy:Math.sin(a)*v*.48,vz:(105+r()*200)*k*w.up,spin:(r()-.5)*13,
        angle:a,size:1.4+r()*2.5,color:[0xd77a32,0xe9d4a6,0x56524c][i%3],landed:false};
      // Rotate the dropped color across complete trios of chips.
      const group=Math.floor(i/3);
      if(!thin||i%3!==group%3||group>=Math.floor(w.chips/3))this.chips.push(chip);
    }
    if(this.cameraMotion&&this.study==='cookoff'&&w.at===.32)this.scene.cameras.main.shake(this.friendly?175:100,this.friendly?.004:.002);
  }
  update(dt:number,renderCloud=true){
    if(!this.started)return;
    this.age+=dt;
    const t=this.age,k=this.k,g=this.effects,x=this.x,y=this.y;
    g.clear();
    const waves=this.waves;
    while(this.waveIndex<waves.length&&t>=waves[this.waveIndex].at)this.launchWave(waves[this.waveIndex++]);
    this.scorch.clear();
    if(!this.crown)this.scorch.fillStyle(0x171510,.42).fillEllipse(x,y+1,104*k,52*k)
      .fillStyle(0x211b17,.58).fillEllipse(x,y+1,64*k,32*k);
    this.exposure.clear();
    if(this.flash&&t<.115){
      const v=this.scene.cameras.main.worldView;
      this.exposure.fillStyle(0xffe9c8,.17*(1-t/.115)).fillRect(v.x-100,v.y-100,v.width+200,v.height+200);
    }
    // Very fast initial pressure front, then a secondary ground ripple.
    for(let i=0;!this.crown&&i<2;i++){
      const q=clamp((t-i*.075)/.39);
      if(t<i*.075||q>=1)continue;
      const radius=(8+92*(1-(1-q)**3))*k;
      g.lineStyle(1.3+2.3*(1-q),i?0x9c8972:0xffcb8a,(i?.28:.73)*(1-q)**1.4)
        .strokeEllipse(x,y,radius*2,radius*.97);
    }
    // Graphic anime impact: sharply tapered, asymmetrical silhouettes.
    // One brief bright pulse, layered ink/amber/cream shapes, not soft glow.
    const volume=this.choreo instanceof ReactorVolume;
    const hit=volume?t-RUPTURE:t;
    if((this.study==='classic'||volume)&&hit>=0&&hit<.20){
      const k=volume?1.18*this.profile.size:this.k;
      const q=hit/.20,a=1-clamp((q-.24)/.76),cy=y-(volume?51:40)*k;
      const rays=[[-166,25],[-146,45],[-123,72],[-102,46],[-82,110],[-58,62],[-31,87],[-8,38],[15,63],[48,37],[84,28],[127,41],[162,58]];
      const burst=(scale:number,color:number,opacity:number)=>{
        const pts:{x:number;y:number}[]=[];
        rays.forEach(([deg,len],i)=>{
          const rad=deg*Math.PI/180,prev=(rays[(i+rays.length-1)%rays.length][0]-(i===0?360:0))*Math.PI/180;
          const root=(rad+prev)/2,r=(12+(i%3)*3)*k*scale;
          pts.push({x:x+Math.cos(root)*r,y:cy+Math.sin(root)*r});
          const l=len*k*scale*(.74+.47*Math.min(1,q*4));
          pts.push({x:x+Math.cos(rad)*l,y:cy+Math.sin(rad)*l});
        });
        g.fillStyle(color,opacity).fillPoints(pts,true);
      };
      burst(1.07,0x362322,a*.95);
      burst(.92,0xf25b23,a);
      burst(.78,0xffbd49,a);
      burst(.60,0xfff6c4,a);
      g.fillStyle(0xfff8db,a).fillEllipse(x,cy,20*k,25*k);
    }
    // Authored flipbook: quick ignition and a sculptural rolling cap,
    // then smoke curls lift and break up. Sample as animation cels.
    if(this.cloud&&this.frames&&this.study==='classic'&&t<this.frames.CEL_DURATION){
      const {CEL_FRAME_TIMES,CEL_DURATION}=this.frames;
      let frame=0;
      for(let i=1;i<CEL_FRAME_TIMES.length;i++)if(t>=CEL_FRAME_TIMES[i])frame=i;
      const start=CEL_FRAME_TIMES[frame],end=CEL_FRAME_TIMES[frame+1]??CEL_DURATION;
      const within=clamp((t-start)/(end-start));
      this.cloud.setFrame(frame).setAlpha(t<2.05?1:1-clamp((t-2.05)/(CEL_DURATION-2.05)));
      // Subtle growth within each held cel, to preserve hand-drawn timing.
      const size=155*(1+.025*within);
      this.cloud.setDisplaySize(size,size).setPosition(x+mix(0,5,clamp(t/2.4)),y-37*k);
    }else this.cloud?.setAlpha(0);
    if(renderCloud)this.choreo?.update(t,g);
    this.crown?.update(t,this.scorch);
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
        const char=clamp((t-f.born-.13)/.55)*.68;f.image.setTint(rgb(mix(255,116,char),mix(255,98,char),mix(255,85,char)));
        // The light plates carry short bright wakes during the initial pulse.
        if(f.trail&&t-f.born<.34){
          const a=clamp(1-(t-f.born)/.34),px=f.x-f.vx*.055,py=f.y-f.z-(f.vy-f.vz)*.055;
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
    for(const c of this.chips){
      if(!c.landed){
        c.x+=c.vx*dt;c.y+=c.vy*dt;c.z+=c.vz*dt;c.angle+=c.spin*dt;
        c.vx*=Math.max(0,1-.8*dt);c.vy*=Math.max(0,1-.8*dt);c.vz-=530*dt;
        if(c.z<=0){c.z=0;c.landed=true;}
      }
      const cy=c.y-c.z,w=c.size*(.45+.55*Math.abs(Math.cos(c.angle*1.7))),h=c.size*.65;
      const co=Math.cos(c.angle),si=Math.sin(c.angle);
      const pts=[[-w,-h*.4],[-w*.35,-h],[w,-h*.5],[w*.55,h],[-w*.55,h*.45]].map(([px,py])=>({x:c.x+px*co-py*si,y:cy+px*si+py*co}));
      const target=c.landed?this.scorch:g;
      target.fillStyle(c.landed?0x726251:c.color,1).fillPoints(pts,true);
      target.lineStyle(.8,0x3b2924,.9).strokePoints(pts,true);
    }
    for(const s of this.sparks){
      const age=t-s.born;
      if(age<0||age>=s.life)continue;
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.vz-=410*dt;
      s.vx*=Math.max(0,1-1.9*dt);s.vy*=Math.max(0,1-1.9*dt);
      if(s.z<0)s.z=0;
      const a=clamp(1-age/s.life),xx=s.x-s.vx*.067,yy=s.y-s.z-(s.vy-s.vz)*.067;
      const sy=s.y-s.z,dx=s.x-xx,dy=sy-yy,l=Math.max(1,Math.hypot(dx,dy)),nx=-dy/l*s.size,ny=dx/l*s.size;
      g.fillStyle(0xff6526,a*.86).fillPoints([{x:xx,y:yy},{x:s.x+nx*1.6,y:sy+ny*1.6},{x:s.x+dx*.12,y:sy+dy*.12},{x:s.x-nx*1.6,y:sy-ny*1.6}],true);
      g.fillStyle(0xffe9a3,a).fillPoints([{x:xx+dx*.18,y:yy+dy*.18},{x:s.x+nx*.65,y:sy+ny*.65},{x:s.x+dx*.10,y:sy+dy*.10},{x:s.x-nx*.65,y:sy-ny*.65}],true);
    }
    if(!this.crown&&t>1.1&&t<6.2){
      const a=1-clamp((t-2)/4.2);
      g.fillStyle(0xe89943,.64*a).fillCircle(x+Math.sin(t*10)*6,y-10,2.5+Math.sin(t*19)*1.2);
    }
  }
  fadeDebris(alpha:number) {
    for(const f of this.fragments)f.image.setAlpha(clamp(alpha));
  }
  destroy(keepScorch=false){
    for(const f of this.fragments){
      f.image.destroy();
      if(this.scene.textures.exists(f.key))this.scene.textures.remove(f.key);
    }
    this.fragments=[];this.crown?.destroy();this.choreo?.destroy();this.cloud?.destroy();this.effects.destroy();if(!keepScorch)this.scorch.destroy();this.exposure.destroy();
  }
}
