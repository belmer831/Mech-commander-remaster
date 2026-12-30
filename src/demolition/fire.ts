import type Phaser from 'phaser';
import { rng } from '../map';
import { frames } from '../performance';
import { distance2, type Panel, type Point, type Structure } from './fracture';

const bank='garrison-edge-fire',width=56,height=64,base=51;
const strip=Array.from({length:20},(_,i)=>String(i));
const tau=2*Math.PI;

// One small strip shared by every breach. Keep the base fixed on the sill
// while the tips separate, bend in the draft and shed a few embers.
function makeBank(scene:Phaser.Scene){
  if(scene.textures.exists(bank))return;
  const tex=scene.textures.createCanvas(bank,width*strip.length,height)!;
  const c=tex.context;
  for(const [i,name] of strip.entries()){
    const left=i*width,t=tau*i/strip.length;
    tex.add(name,0,left,0,width,height);
    c.save();c.beginPath();c.rect(left+1,1,width-2,height-2);c.clip();
    c.translate(left+width/2,base);
    const glow=c.createRadialGradient(0,-4,1,0,-4,26);
    glow.addColorStop(0,'#ff9624f2');glow.addColorStop(.44,'#ed4c1588');
    glow.addColorStop(1,'#ed341000');
    c.fillStyle=glow;c.fillRect(-27,-31,54,45);
    for(let j=0;j<3;j++){
      const u=(i/strip.length+j/3)%1;
      const x=1+u*7+Math.sin(u*6+j)*3,y=-13-u*29;
      const mist=c.createRadialGradient(x,y,0,x,y,7+6*u);
      mist.addColorStop(0,'#2b1f30aa');mist.addColorStop(1,'#36253900');
      c.globalAlpha=Math.sin(u*Math.PI);c.fillStyle=mist;c.fillRect(x-14,y-14,28,28);
      c.fillStyle='#ffbc51';c.fillRect(x+(j-1)*5,y,1.9,3);
    }
    c.globalAlpha=1;
    const tongue=(x:number,r:number,h:number,phase:number)=>{
      const lean=2+Math.sin(t+phase)*4,bend=Math.sin(t*2+phase)*r*.7;
      const tip=h*(.87+.18*Math.sin(t*2+phase)+.12*Math.sin(t*3-phase));
      const flame=(w:number,z:number,dx:number,color:string)=>{
        c.fillStyle=color;c.beginPath();c.moveTo(x-w,0);
        c.bezierCurveTo(x-w*1.6,-z*.45,x+bend,-z*.53,x+dx,-z);
        c.bezierCurveTo(x+dx+w*.7,-z*.66,x+w*1.38,-z*.4,x+w,0);
        c.quadraticCurveTo(x,4,x-w,0);c.fill();
      };
      flame(r,tip,lean,'#e84b14');
      flame(r*.82,tip*.75,lean*.75,'#ff9220');
      flame(r*.52,tip*.48,lean*.32,'#fff6a4');
    };
    tongue(-6,4,18,2);tongue(6,3.7,15,4);tongue(0,5.7,28,0);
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
        rate:12+rand()*6,phase:rand()*strip.length,size:pitch/16*(.72+rand()*.38)});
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
      const beat=f.phase+age*(this.reduce?4:f.rate);
      const frame=strip[Math.floor(beat)%strip.length];
      if(f.image.frame.name!==frame)f.image.setFrame(frame);
      const flare=this.reduce?.84:.94+.10*Math.sin(beat*.53)+.06*Math.sin(beat*1.2);
      f.image.setVisible(true).setScale(f.size*(.54+.46*heat),f.size*heat*flare)
        .setAlpha(heat*(f.wall.result?.alpha??1));
    }
  }
}
