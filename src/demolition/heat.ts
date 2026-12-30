import type Phaser from 'phaser';
import { rng } from '../map';
import { frames } from '../performance';
import type { CutEdge, Panel, Point, Structure } from './fracture';

const key='garrison-cut',w=32,h=40;
const colors=Array.from({length:24},(_,i)=>'heat'+i);
type Image=Phaser.GameObjects.Image;
type Wall={depth:number;result?:Image};
type Joint={target:Structure;wall:Wall;support:Panel;age:number;life:number;pair:[Image,Image]};

// A narrow strip of glowing slag. Bake the colour progression once, with
// a much shorter white core than the red heat that remains in the cut.
function makeBank(scene:Phaser.Scene){
  if(scene.textures.exists(key))return;
  const tex=scene.textures.createCanvas(key,w*colors.length,h)!;
  const c=tex.context;
  for(const [i,name] of colors.entries()){
    const t=i/(colors.length-1),hot=1-t;
    tex.add(name,0,i*w+1,0,w-2,h);
    c.save();c.translate(i*w,h/2);
    const glow=c.createLinearGradient(0,-h/2,0,h/2);
    for(const p of [0,.18,.38,.5,.62,.82,1]){
      const v=1-Math.abs(p*2-1);
      glow.addColorStop(p,'rgba(255,75,7,'+(v*v*.84*hot)+')');
    }
    c.fillStyle=glow;c.fillRect(0,-h/2,w,h);
    // Irregular thickness and hot pinpoints keep a long edge from looking
    // like a selection highlight. All cooling frames share the same profile.
    for(let x=0;x<w;x++){
      const lump=.5+.32*Math.sin(x*.24)+.18*Math.cos(x*.42),dy=Math.sin(x*.29)*.55;
      const width=1.5+1.9*hot+lump*1.3;
      c.fillStyle='rgba(244,58,6,'+(.32+.48*hot)+')';
      c.fillRect(x,dy-width,1,2*width);
      const core=Math.max(0,1-1.7*t);
      const bright=Math.min(1,hot*1.06+lump*.08);
      c.fillStyle='rgb(255,'+Math.round(52+199*bright*bright)+','+Math.round(12+191*core)+')';
      const r=(.65+1.34*hot)*(.76+.36*lump);
      c.fillRect(x,dy-r,1,2*r);
    }
    c.restore();
  }
  tex.setFilter(0);tex.refresh();
}

export class HotEdges {
  private readonly live:Joint[]=[];
  private readonly spare:[Image,Image][]=[];
  private readonly reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  get active(){return !!this.live.length;}
  constructor(private scene:Phaser.Scene){makeBank(scene);}

  private release(i:number){
    const {pair}=this.live.splice(i,1)[0];
    for(const img of pair)img.setVisible(false);
    this.spare.push(pair);
  }
  private add(target:Structure,wall:Wall,{a,at,b,support}:CutEdge){
    const {site}=target;
    const image=()=>this.scene.add.image(0,0,key,colors[0]).setOrigin(0,.5);
    const pair:[Image,Image]=this.spare.pop()??[image(),image()];
    const fit=(img:Image,end:Point)=>{
      // Thin parapets may run out before the corner of the fracture grid.
      const dx=end.x-at.x,dy=end.y-at.y;
      let span=1;
      while(span>.01 && !site.contains(at.x+dx*span,at.y+dy*span))span-=.25;
      img.setFrame(colors[0]).setDepth(wall.depth+.03).setPosition(site.x+at.x,site.y+at.y)
        .setRotation(Math.atan2(dy,dx)).setDisplaySize(Math.hypot(dx,dy)*span+.3,site.kind==='cover'?10:15)
        .setAlpha(wall.result?.alpha??1).setVisible(true);
    };
    fit(pair[0],a);fit(pair[1],b);
    const roll=rng(Math.floor(at.x*131+at.y*277));
    this.live.push({target,wall,support,pair,age:0,life:(2.1+roll()*1.15)*(this.reduce?.65:1)});
  }
  breach(target:Structure,wall:Wall,removed:Panel[]){
    if(!removed.length)return;
    for(let i=this.live.length-1;i>=0;i--){
      const edge=this.live[i];
      if(edge.target===target && (!target.standing || edge.support.detached))this.release(i);
    }
    if(!target.standing)return;
    const budget=frames.busy || this.reduce?18:36;
    for(const panel of removed)for(const edge of target.exposedEdges(panel)){
      if(this.live.length>=budget)this.release(0);
      this.add(target,wall,edge);
    }
  }
  update(dt:number){
    if(!dt)return;
    for(let i=this.live.length-1;i>=0;i--){
      const edge=this.live[i],t=(edge.age+=dt)/edge.life;
      if(t>=1){this.release(i);continue;}
      const frame=colors[Math.floor(t*colors.length)];
      const alpha=(edge.wall.result?.alpha??1)*Math.min(1,1.55*(1-t));
      for(const img of edge.pair){
        if(img.frame.name!==frame)img.setFrame(frame);
        img.setAlpha(alpha);
      }
    }
  }
}
