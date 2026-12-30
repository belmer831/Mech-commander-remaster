import type Phaser from 'phaser';
import { bounds, tile } from '../crossing';
import { toScreen, HW } from '../iso';
import { rng, type GameMap } from '../map';
import type { Damage, Point, Site } from './fracture';

const bank='garrison-rubble',width=80,height=56,scale=1.5,variants=6;
type Pile=Point & {
  right:boolean; small:boolean; spread:number; mass:number; stage:number; delay:number;
  image?:Phaser.GameObjects.Image;
};
const pile=(x:number,y:number,right:boolean,spread:number,small=false):Pile=>
  ({x,y,right,spread,small,mass:0,stage:0,delay:0});

// Build four cumulative frames of each heap once. Later frames retain every
// earlier stone, even when they are partially buried under a larger slab.
function makeBank(scene:Phaser.Scene){
  if(scene.textures.exists(bank))return;
  const w=width*scale,h=height*scale;
  const texture=scene.textures.createCanvas(bank,w*variants,h*4)!;
  const c=texture.context;
  for(let i=0;i<variants;i++){
    const rand=rng(131+i*71);
    for(let stage=1;stage<=4;stage++){
      const left=w*i,top=h*(stage-1);
      texture.add(i+'-'+stage,0,left,top,w,h);
      if(stage>1)c.drawImage(texture.canvas,left,top-h,w,h,left,top,w,h);
      c.save();c.translate(left+w/2,top+h/2);c.scale(scale,scale);
      const radius=4+stage*3;
      c.fillStyle='#3924343d';c.beginPath();c.ellipse(0,2,radius*1.3,radius*.49,.43,0,Math.PI*2);c.fill();
      // The long axis follows the curb. Small fragments scatter farther
      // onto the pavement, with the heaviest masonry resting near the wall.
      for(let j=0;j<4;j++){
        const slab=j===3,glass=!slab && rand()<.25;
        const x=(rand()-.5)*radius*(slab?1.5:3.45);
        const y=x*.36+(rand()-.5)*(slab?12:21)+(slab?-1:3);
        const size=slab?2.4+stage*1.6:1.5+rand()*3;
        c.save();c.translate(x,y);
        c.fillStyle='#271b3099';c.beginPath();c.ellipse(-1,size*.48,size*1.4,size*.54,0,0,Math.PI*2);c.fill();
        c.rotate((rand()-.5)*1.65);
        c.scale(size,size*(.53+rand()*.65));
        const tip=slab && (stage+i)%3===0?-.52:.39;
        c.beginPath();c.moveTo(-1.1,-.25);c.lineTo(-.88,.58);c.lineTo(.54,.91);
        c.lineTo(1,.23);c.lineTo(.94,-.43);c.closePath();
        c.fillStyle=glass?'#142034':'#46343e';c.fill();
        c.beginPath();c.moveTo(tip,.19);c.lineTo(.54,.91);c.lineTo(1,.23);c.lineTo(.94,-.43);
        c.fillStyle=glass?'#476174':'#8a6460';c.fill();
        c.beginPath();c.moveTo(-1.1,-.25);c.lineTo(-.62,-.82);c.lineTo(.94,-.43);c.lineTo(tip,.19);c.closePath();
        c.fillStyle=glass?'#849ca4':rand()<.42?'#ac877a':'#dbb295';c.fill();
        c.strokeStyle=glass?'#b8d6d8':'#fad1a1';c.lineWidth=.8/size;
        c.beginPath();c.moveTo(tip,.19);c.lineTo(.94,-.43);c.stroke();
        c.restore();
      }
      c.restore();
    }
  }
  texture.setFilter(0);texture.refresh();
}

// Each frontage has at most one static image per tile. Only heaps awaiting
// a landing are updated. No stationary fragments enter the physics world.
export class Debris {
  private readonly pavement:Pile[]=[];
  private readonly fronts=new Map<Site,Pile[]>();
  private readonly pending=new Set<Pile>();
  get falling(){return this.pending.size>0;}

  constructor(private scene:Phaser.Scene,map:GameMap){
    makeBank(scene);
    // The perimeter is baked into the plate. Use the visible sidewalk at
    // the board edge, including under the viaduct, and skip the canal.
    const edge=(x:number,y:number,right:boolean)=>{
      const p=tile(x,y);
      if(!map.island?.[p.y*map.w+p.x])return;
      const at=toScreen(p.x+(right?0:.5),p.y+(right?.5:0));
      this.pavement.push(pile(at.x,at.y-(right && y>=11?23:14),right,21));
    };
    for(let x=bounds.left;x<bounds.right;x++)edge(x,bounds.top,false);
    for(let y=bounds.top;y<bounds.bottom;y++)edge(bounds.left,y,true);
  }

  private frontage(site:Site){
    const saved=this.fronts.get(site);
    if(saved)return saved;
    const slots:Pile[]=[];
    if(site.kind==='tower'||site.kind==='rail'){
      for(const p of this.pavement)
        if(p.x>=site.x-HW/2 && p.x<=site.x+site.width+HW/2)slots.push(p);
    }else{
      const small=site.kind==='cover';
      for(let x=site.x+HW/2;x<site.x+site.width;x+=HW){
        const y=site.foot.y-Math.abs(x-site.foot.x)*.5;
        slots.push(pile(x,y+(small?7:11),x>site.foot.x,small?6:13,small));
      }
    }
    this.fronts.set(site,slots);
    return slots;
  }

  hit(site:Site,d:Damage){
    if(!d.chip && !d.removed.length)return;
    const slots=this.frontage(site);
    if(!slots.length)return;
    const add=(point:Point,amount:number)=>{
      const x=site.x+point.x;
      let p=slots[0];
      for(const other of slots)if(Math.abs(other.x-x)<Math.abs(p.x-x))p=other;
      if(p.stage===4)return;
      p.mass+=amount;
      const next=p.mass>=14?4:p.mass>=6?3:p.mass>=2?2:1;
      if(next===p.stage)return;
      p.stage=next;
      // Match the short upward kick and gravity of the flying shards.
      const drop=Math.max(0,p.y-site.y-point.y);
      const delay=d.collapsed?.55:.14+Math.sqrt(2*drop/560);
      p.delay=p.delay?Math.min(p.delay,delay):delay;
      this.pending.add(p);
    };
    if(d.chip)add(d.chip,1);
    for(const p of d.removed)add(p,2);
  }
  update(dt:number){
    if(!dt || !this.pending.size)return;
    for(const p of this.pending){
      p.delay-=dt;
      if(p.delay>0)continue;
      this.pending.delete(p);p.delay=0;
      const roll=rng(p.x*11+p.y*7);
      const frame=Math.floor(roll()*variants)+'-'+p.stage;
      if(p.image)p.image.setFrame(frame);
      else{
        // Break up the grid, keeping the offset parallel to the curb
        // separate from the distance scattered out onto the street.
        const dx=(roll()-.5)*15;
        const y=p.y+dx*(p.right?-.5:.5)+(roll()-.45)*p.spread;
        const size=(p.small?.68:1)*(.9+.38*roll());
        p.image=this.scene.add.image(p.x+dx,y,bank,frame).setFlipX(p.right)
          .setScale(size/scale).setDepth(-50+y*.001);
      }
    }
  }
}
