import type Phaser from 'phaser';
import { rng } from '../map';
import { frames } from '../performance';
import { distance2, type CutEdge, type Panel, type Point, type Structure } from './fracture';

type Image=Phaser.GameObjects.Image;
type Wall={depth:number;result?:Image};
type Jet=Point & {phase:number;radius:number;speed:number};
type Fire={
  target:Structure;wall:Wall;at:Point;support:Panel;image:Image;slot:Slot;
  age:number;life:number;interval:number;next:number;
};
type Slot={field:Flame;image:Image;texture:Phaser.Textures.CanvasTexture;pixels:ImageData};
const width=56,height=72,base=55,center=width/2;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));

// One local field per burning opening. Twenty-four cells span one panel,
// irrespective of building scale. Warm gas rises across the actual break
// and the cooler smoke and sparks drift out over the wall.
class Flame {
  private readonly fuel=new Float32Array(width*height);
  private readonly smoke=new Float32Array(width*height);
  private readonly opening=new Uint8Array(width*height);
  private readonly light=new Float32Array(width*height);
  private readonly jets:Jet[]=[];
  private readonly sparks:(Point & {velocity:number;age:number})[]=[];
  private roll=rng(1);
  private time=0;
  private wind=0;
  private seed=0;

  start(target:Structure,edge:CutEdge,seed:number){
    const roll=this.roll=rng(seed);
    this.seed=roll()*20;
    this.wind=roll()*1.1-.55;
    this.fuel.fill(0);this.smoke.fill(0);
    this.time=this.sparks.length=0;
    this.anchor(target,edge);
  }

  anchor(target:Structure,edge:CutEdge){
    const roll=this.roll;
    this.jets.length=0;
    this.light.fill(0);
    const {a,at,b,support}=edge,k=24/target.pitch;
    // Individual hot spots follow the slope of the torn sill, just inside
    // the opening. A vertical joint can also vent from its exposed side.
    const count=2+Math.floor(roll()*2);
    for(let i=0;i<count;i++){
      const along=((i+.15+roll()*.7)/count-.5)*1.52;
      const end=along<0?a:b;
      const x=center+((end.x-at.x)*Math.abs(along)+(at.x-support.x)*.12)*k;
      const y=Math.min(height-6,base+((end.y-at.y)*Math.abs(along)+(at.y-support.y)*.11)*k);
      const radius=2.4+roll()*2.9;
      this.jets.push({x,y,radius,phase:roll()*6.28,speed:3+roll()*5});
      for(let v=0;v<height;v++)for(let u=0;u<width;u++){
        const d=(u-x)**2+(v-y+2)**2;
        this.light[v*width+u]+=Math.max(0,1-Math.sqrt(d)/18)**2;
      }
    }
    this.mask(target,at);
  }

  // Only rebuild this small stencil when another section falls away. The
  // opening admits the flame. Intact masonry catches reflected light.
  mask(target:Structure,at:Point){
    const k=24/target.pitch;
    const xs:number[]=[];
    this.opening.fill(0);
    for(const panel of target.panels){
      if(!panel.detached || distance2(panel,at)>(target.pitch*4)**2)continue;
      const rim=panel.rim;
      let top=height,bottom=0;
      for(const point of rim){
        const y=Math.round(base+(point.y-at.y)*k);
        top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      for(let y=Math.max(0,top);y<Math.min(height,bottom);y++){
        const row=at.y+(y+.5-base)/k;
        // The jittered fracture grid has eight vertices. Fill between
        // crossings, including the occasional concave corner.
        xs.length=0;
        for(let i=0;i<8;i++){
          const p=rim[i],q=rim[(i+1)%8];
          if((p.y>row)===(q.y>row))continue;
          const x=p.x+(q.x-p.x)*(row-p.y)/(q.y-p.y);
          xs.push(Math.round(center+(x-at.x)*k));
        }
        if(xs.length>2)xs.sort((a,b)=>a-b);
        for(let j=1;j<xs.length;j+=2){
          const lo=Math.max(0,Math.min(xs[j-1],xs[j])),hi=Math.min(width,Math.max(xs[j-1],xs[j]));
          if(hi>lo)this.opening.fill(1,y*width+lo,y*width+hi);
        }
      }
    }
  }

  step(seconds:number,intensity:number){
    const {fuel,smoke,roll}=this,t=this.time+=seconds;
    // Top to bottom lets a cell read the still-unmodified row below it.
    // A broad draft carries the smoke. Faster eddies split the flame tips.
    const breeze=this.wind+.68*Math.sin(t*2.1+this.seed);
    for(let y=1;y<height-4;y++){
      const z=base-y;
      const drift=breeze+1.18*Math.sin(z*.34-t*6+this.seed)+.64*Math.sin(z*.51-t*11);
      for(let x=2,i=y*width+x;x<width-2;x++,i++){
        const j=i+2*width;
        const hot=fuel[j],gas=smoke[j];
        if(hot+gas+fuel[j-1]+fuel[j+1]+smoke[j-1]+smoke[j+1]+fuel[j+width]<.001){
          fuel[i]=smoke[i]=0;continue;
        }
        const flow=drift+(roll()-.5)*1.4;
        const side=flow>0?-1:1,mix=Math.min(.87,Math.abs(flow)*.53);
        const heat=(hot*(1-mix)+fuel[j+side]*mix)*.66+fuel[j+width]*.34;
        fuel[i]=Math.max(0,heat*(.87+.11*roll())-.058-.046*roll());
        const soot=gas*.51+smoke[j+side]*.36+smoke[j-side]*.13;
        smoke[i]=Math.min(.95,Math.max(0,soot*.962-.009)+heat*.115);
      }
    }
    for(const jet of this.jets){
      const beat=t*jet.speed+jet.phase;
      const drive=intensity*(.8+.37*Math.sin(beat)+.25*Math.sin(beat*2.4)+.24*roll());
      const x=jet.x+Math.sin(beat*.77)*2.4,y=Math.round(jet.y);
      const radius=jet.radius*(.94+.17*Math.sin(beat*1.9));
      for(let u=Math.floor(x-radius);u<=x+radius;u++){
        const value=drive*(1-((u-x)/radius)**2);
        for(let v=-2;v<=1;v++){
          const i=(y+v)*width+u;
          fuel[i]=Math.max(fuel[i],value*(.94-.08*Math.abs(v)));
        }
      }
      if(this.sparks.length<4 && roll()<.054*intensity)
        this.sparks.push({x,y:y-3,age:0,velocity:27+roll()*36});
    }
    for(let i=this.sparks.length-1;i>=0;i--){
      const s=this.sparks[i];
      s.age+=seconds;s.y-=s.velocity*seconds;
      s.x+=seconds*(breeze*15+Math.sin(t*9+i)*7);
      if(s.age>.81 || s.y<3 || s.x<=1 || s.x>=width-2)this.sparks.splice(i,1);
    }
  }

  paint(data:Uint8ClampedArray,intensity:number){
    const {fuel,smoke,opening,light}=this;
    const flicker=(.83+.1*Math.sin(this.time*9+this.seed)+.07*Math.sin(this.time*17))*intensity;
    data.fill(0);
    for(let y=1;y<height-1;y++)for(let x=2;x<width-2;x++){
      const i=y*width+x,k=i*4;
      const v=fuel[i],haze=smoke[i]*Math.min(1,y/14,x/6,(width-x)/6);
      if(!v && !haze && !light[i])continue;
      const glow=clamp(light[i]*flicker*.68+v*.32);
      const flame=opening[i]?clamp((v-.04)*2.55):0;
      const warmth=clamp(glow*1.6+flame);
      const core=clamp((v-.24)*1.26)*flame;
      data[k]=46+209*warmth;
      data[k+1]=37+36*warmth+173*core;
      data[k+2]=53-39*warmth+166*core**3;
      data[k+3]=255*clamp(.74*haze+.54*glow+flame*.95);
    }
    for(const s of this.sparks){
      const k=(Math.round(s.y)*width+Math.round(s.x))*4;
      data[k]=255;data[k+1]=182;data[k+2]=69;data[k+3]=240*(1-s.age);
      data[k+width*4]=255;data[k+width*4+1]=93;data[k+width*4+3]=144*(1-s.age);
    }
  }
}

export class FacadeFires {
  private readonly live:Fire[]=[];
  private readonly free:Slot[]=[];
  private readonly reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  private count=0;
  private cursor=0;
  get active(){return this.live.length>0;}

  // Cosmetic randomness is independent of weapon spread and panel strength.
  constructor(private scene:Phaser.Scene,private roll=rng(Math.random()*0x100000000)){
    scene.events.once('shutdown',()=>{
      for(let i=0;i<this.count;i++)scene.textures.remove('garrison-embers-'+i);
    });
  }

  private slot(){
    if(this.free.length)return this.free.pop()!;
    const texture=this.scene.textures.createCanvas('garrison-embers-'+this.count++,width,height)!;
    texture.setFilter(0);
    const image=this.scene.add.image(0,0,texture.key).setOrigin(.5,base/height);
    return {texture,image,field:new Flame(),pixels:texture.context.createImageData(width,height)};
  }

  private release(i:number){
    const [f]=this.live.splice(i,1);
    f.image.setVisible(false);
    this.free.push(f.slot);
  }

  breach(target:Structure,wall:Wall,removed:Panel[]){
    if(!removed.length)return;
    const {site,pitch}=target;
    const nearby:Point[]=[];
    for(let i=this.live.length-1;i>=0;i--){
      const f=this.live[i];
      if(f.target!==target)continue;
      if(!target.standing){this.release(i);continue;}
      if(f.support.detached){
        // The fire is inside the room. Move the vent by at most one panel
        // as its sill breaks, retaining heat and the original expiry time.
        const edge=target.exposedEdge(f.support);
        if(!edge || this.live.some(o=>o!==f && o.target===target && distance2(o.at,edge.at)<(pitch*1.8)**2)){
          this.release(i);continue;
        }
        f.at=edge.at;f.support=edge.support;
        f.image.setPosition(site.x+edge.at.x,site.y+edge.at.y);
        f.slot.field.anchor(target,edge);
      }else if(removed.some(p=>distance2(p,f.at)<(pitch*4)**2))f.slot.field.mask(target,f.at);
      nearby.push(f.at);
    }
    if(!target.standing || nearby.length>=(site.width>96?2:1) ||
      this.live.length>=(frames.busy || this.reduce?3:6))return;
    const rand=this.roll;
    for(const p of removed){
      const edge=target.exposedEdge(p);
      if(!edge || nearby.some(a=>distance2(a,edge.at)<(pitch*2.4)**2))continue;
      const open=target.panels.some(q=>q!==p && q.detached && distance2(q,p)<(pitch*2)**2);
      if(rand()>=(open?.065:.32)*(site.kind==='cover'?.45:1))return;
      const {at,support}=edge,slot=this.slot(),image=slot.image;
      slot.field.start(target,edge,rand()*0x100000000);
      image.setVisible(false).setPosition(site.x+at.x,site.y+at.y)
        .setDepth(wall.depth+.05).setScale(pitch/24);
      this.live.push({target,wall,at,support,image,slot,age:-.09-rand()*.24,
        life:10+rand()*6,interval:1/(16+rand()*4),next:0});
      return;
    }
  }

  update(dt:number){
    if(!dt || !this.live.length)return;
    for(let i=this.live.length-1;i>=0;i--){
      const f=this.live[i],age=f.age+=dt;
      if(age>=f.life){this.release(i);continue;}
      if(age>=0)f.image.setAlpha(Math.min(1,age/.2,(f.life-age)*1.32)*(f.wall.result?.alpha??1));
    }
    // Spread simultaneous ignitions across frames. Start at the next
    // waiting flame even if the device is running below the target rate.
    let budget=frames.busy?1:2;
    for(let n=0;n<this.live.length && budget;n++){
      this.cursor%=this.live.length;
      const f=this.live[this.cursor++];
      if(f.age<f.next)continue;
      const {field,pixels,texture}=f.slot;
      const interval=this.reduce?.14:frames.busy?.09:f.interval;
      const heat=clamp((f.life-f.age)/1.25);
      field.step(interval,heat);
      field.paint(pixels.data,heat);
      texture.context.putImageData(pixels,0,0);
      texture.refresh();
      f.image.setVisible(true);
      f.next=Math.max(f.next+interval,f.age);
      budget--;
    }
  }
}
