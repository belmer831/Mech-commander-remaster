import type Phaser from 'phaser';
import { rng } from '../map';
import { frames } from '../performance';
import { distance2, type Panel, type Point, type Structure } from './fracture';

const bank='garrison-edge-fire',width=72,height=88,base=71;
const strip=Array.from({length:24},(_,i)=>String(i));
const tau=2*Math.PI;
const clamp=(v:number)=>Math.min(1,Math.max(0,v));

// A repeating field of rising eddies. Wind both octaves by an integral
// number of periods so there is no hitch when the last frame wraps.
function turbulence(){
  const roll=rng(172);
  const values=Float32Array.from({length:64},()=>2*roll()-1);
  return (x:number,y:number)=>{
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
    const a=u*u*(3-2*u),b=v*v*(3-2*v);
    const l=i&7,r=(i+1)&7,low=(j&7)*8,high=((j+1)&7)*8;
    return ((1-a)*values[low+l]+a*values[low+r])*(1-b)+
      ((1-a)*values[high+l]+a*values[high+r])*b;
  };
}

// Bake the plume once. Hot fuel curls and tears away from the broad bed of
// coals, while the smoke column widens and drifts further with height.
function makeBank(scene:Phaser.Scene){
  if(scene.textures.exists(bank))return;
  const tex=scene.textures.createCanvas(bank,width*strip.length,height)!;
  const c=tex.context,noise=turbulence(),frame=c.createImageData(width,height);
  for(const [i,name] of strip.entries()){
    const left=i*width,phase=i/strip.length,t=tau*phase;
    tex.add(name,0,left,0,width,height);
    frame.data.fill(0);
    for(let y=2;y<=base+3;y++){
      const z=base-y,f=z/36,v=f*4-phase*8;
      const wind=f*(4+4*Math.sin(6*f-t*2)+1.6*Math.sin(12*f-3*t));
      const root=clamp((z+3)*.43),curl=2.1+Math.min(1,f)*4.8;
      for(let j=2;j<width-2;j++){
        const x=j-width/2,dx=x-wind;
        const flow=noise(dx*.09+2,v);
        const eddy=noise(dx*.18+flow,v*1.75+phase*6);
        const offset=dx-curl*flow-1.5*eddy;
        const d=Math.abs(offset);
        const fuel=1.19-f*1.16-d*.074+.43*flow+.28*eddy+
          .13*noise(offset*.34+2,v*3)-.2*Math.cos(x*.59-t*2+z*.3);
        const k=(y*width+j)*4,data=frame.data;
        if(fuel>.025 && root>0){
          const hot=clamp(fuel);
          data[k]=217+48*clamp(hot*3);
          data[k+1]=53+205*clamp(hot*1.14);
          data[k+2]=9+203*hot*hot*hot;
          data[k+3]=255*root*clamp(fuel*5);
        }else{
          const billow=clamp(1.23-d/(8+f*6)+.48*flow+.39*eddy);
          const smoke=clamp((z-6)/19)*clamp((66-z)/25)*billow;
          const glow=clamp(1.12-Math.sqrt(x*x+(z-5)**2)/28);
          const warmth=glow*glow;
          data[k]=47+flow*15+235*warmth;
          data[k+1]=36+flow*10+54*warmth;
          data[k+2]=49+flow*12-23*warmth;
          data[k+3]=135*smoke+205*warmth;
        }
      }
    }
    c.putImageData(frame,left,0);
    c.save();c.translate(left+width/2,base);
    c.globalCompositeOperation='destination-over';
    const spill=c.createRadialGradient(0,-5,1,0,-5,31);
    spill.addColorStop(0,'#ffae32ef');spill.addColorStop(.49,'#ed4c1566');spill.addColorStop(1,'#ed341000');
    c.fillStyle=spill;c.fillRect(-32,-37,64,53);
    c.globalCompositeOperation='source-over';
    for(let n=0;n<6;n++){
      const u=(phase+n*.37)%1,drift=3*Math.sin(u*9+n);
      const x=(n%2?-1:1)*(3+n*1.55)+drift+u*7,y=-4-u*(44+n*3);
      c.globalAlpha=Math.sin(u*Math.PI);
      c.strokeStyle=n%2?'#ffb344':'#ffec99';c.lineWidth=1.1+(n%3)*.23;
      c.beginPath();c.moveTo(x,y);c.lineTo(x-.33*drift,y+1.8+u*1.7);c.stroke();
    }
    c.restore();
  }
  tex.setFilter(0);tex.refresh();
}

type Wall={depth:number;result?:Phaser.GameObjects.Image};
type Fire={
  target:Structure;wall:Wall;at:Point;support:Panel;image:Phaser.GameObjects.Image;
  age:number;life:number;rate:number;phase:number;size:number;
};

export class FacadeFires {
  private readonly live:Fire[]=[];
  private readonly free:Phaser.GameObjects.Image[]=[];
  private readonly reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  get active(){return this.live.length>0;}

  // Keep the cosmetic rolls independent of weapon spread and structural damage.
  constructor(private scene:Phaser.Scene,private roll=rng(Math.random()*0x100000000)){
    makeBank(scene);
  }

  private release(i:number){
    const [f]=this.live.splice(i,1);
    this.free.push(f.image.setVisible(false));
  }

  breach(target:Structure,wall:Wall,removed:Panel[]){
    if(!removed.length)return;
    const {site,pitch}=target;
    const nearby:Point[]=[];
    for(let i=this.live.length-1;i>=0;i--){
      const f=this.live[i];
      if(f.target!==target)continue;
      if(!target.standing || f.support.detached)this.release(i);
      else nearby.push(f.at);
    }
    if(!target.standing || nearby.length>=(site.width>96?2:1) ||
      this.live.length>=(frames.busy || this.reduce?3:6))return;
    const rand=this.roll;
    // Try once per breach, never per frame. The first torn panel in an
    // untouched area is more likely to catch than an enlarging opening.
    for(const p of removed){
      const edge=target.exposedEdge(p);
      if(!edge || nearby.some(a=>distance2(a,edge.at)<(pitch*2.4)**2))continue;
      const open=target.panels.some(q=>q!==p && q.detached && distance2(q,p)<(pitch*2)**2);
      const chance=(open?.065:.32)*(site.kind==='cover'?.45:1);
      if(rand()>=chance)return;
      const {at,support}=edge;
      const image=this.free.pop()??this.scene.add.image(0,0,bank,strip[0]).setOrigin(.5,base/height);
      image.setVisible(false).setPosition(site.x+at.x,site.y+at.y)
        .setDepth(wall.depth+.05).setFlipX(rand()<.5);
      this.live.push({target,wall,at,support,image,age:-.09-rand()*.24,life:4.2+rand()*3.8,
        rate:18+rand()*7,phase:rand()*strip.length,size:pitch/16*(.76+rand()*.36)});
      return;
    }
  }

  update(dt:number){
    if(!dt)return;
    for(let i=this.live.length-1;i>=0;i--){
      const f=this.live[i],age=f.age+=dt;
      if(age>=f.life){this.release(i);continue;}
      if(age<0)continue;
      const heat=Math.min(1,age/.32,(f.life-age)/1.35);
      const beat=f.phase+age*(this.reduce?6:f.rate);
      const frame=strip[Math.floor(beat)%strip.length];
      if(f.image.frame.name!==frame)f.image.setFrame(frame);
      const flare=this.reduce?.84:.95+.06*Math.sin(beat*.32)+.05*Math.sin(beat*.71);
      f.image.setVisible(true).setScale(f.size*(.54+.46*heat),f.size*heat*flare)
        .setAlpha(heat*(f.wall.result?.alpha??1));
    }
  }
}
