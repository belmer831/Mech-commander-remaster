import type Phaser from 'phaser';
import type {World} from '../world';
import {sunlight, type Shade} from '../sunlight';
import {toScreen} from '../iso';
import {paintA2} from './a2.js';
import {returnRuns, type Gate} from './gate';
import {paintCorner} from './corner.js';
import {clearRadius, StripFade, wallOpacity, wallPipeline, type Reveal} from './wallFade';

const res=3;
type Layer={canvas:HTMLCanvasElement;x:number;y:number;kind:Parameters<typeof paintA2>[1] | 'outer' | 'inner';repaint:(level:number)=>void};
type Strip={x:number;y:number;texture:Phaser.Textures.CanvasTexture;nearGate:boolean;last:string;fade?:StripFade};
let serial=0;
const width=64,height=248,pad=1;
function canvas(w:number,h:number){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
function smooth(t:number){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}

export class Fortress {
  private layers:Layer[]=[];
  private strips:Strip[]=[];
  private mask?:CanvasRenderingContext2D;
  private local:Reveal[]=[];
  private progress=-1;
  private readonly leaves:Shade[][]=[];
  private lit=false;
  solid=false;
  get alpha(){return this.solid?1:wallOpacity}
  constructor(private w:World,private g:Gate){
    const pipeline=wallPipeline(w.game);
    const [start,end]=g.wallSpan;
    const light=sunlight(w), z=32*Math.sqrt(1.5), y=g.y;
    for(const [x,width,h] of [[start,g.x-1-start,3.1],[g.x-1,1,3.3],
      [g.x+g.width,1,3.3],[g.x+g.width+1,end-g.x-g.width-1,3.1]]){
      if(width>0) light.add({x,y,w:width,d:1},h*z);
    }
    for (const run of returnRuns(g)) light.add(run,3.1*z);
    // The two leaves retract behind the jambs. Retire paired strips from
    // the centre outwards, updating only the chunks touching the opening.
    const step=g.width/16;
    for(let i=0;i<8;i++){
      this.leaves.push([g.x+g.width/2-(i+1)*step,g.x+g.width/2+i*step].map(x=>
        light.add({x,y:y+.6,w:step,d:.24},2.7*z)));
    }
    // Anchor the repeat at each pier. Cap any unmatched perimeter tile.
    let x=g.x-1;
    while(x-2>=start){this.add('left',2,x-2,0);x-=2}
    if(x>start)this.add('end',1,start,8);
    this.add('leftPost',1,g.x-1,2);
    this.add('door',g.width,g.x,3);
    this.add('rightPost',1,g.x+g.width,7);
    x=g.x+g.width+1;
    const wing=g.returnWing;
    if(wing){
      const col=end-1;
      this.add('link',col-x,x,0);
      this.add('inner',1,col,0,wing.y);
      this.add('return',g.y-wing.y-1,col,0,wing.y+1);
      this.add('outer',1,col,0);
      x=end;
    }
    const last=wing?.end ?? end;
    while(x+2<=last){this.add('right',2,x,8,wing?.y);x+=2}
    if(x<last)this.add('end',1,x,8,wing?.y);
    // Composite the opaque parts first. Adjacent faces cannot double-tint
    // a mech or leave an interior surface behind a transparent post.
    const origin=toScreen(start,g.y),door=toScreen(g.x,g.y);
    // Screen x increases along all three runs. The ground line changes
    // slope at each bend. Use it for the strip bounds AND depth samples.
    const right=toScreen(last,wing?.y ?? g.y).x+2;
    const turn=toScreen(end-1,g.y).x, rise=wing?32*(g.y-wing.y):0;
    const baseline=(x:number)=>origin.y+(x-origin.x)/2-Math.min(rise,Math.max(0,x-turn));
    for(let x=origin.x-34;x<right;x+=width){
      const y=baseline(x)-169;
      const key='fortress-a2-'+(++serial);
      const texture=w.textures.createCanvas(key,(width+2*pad)*res,height*res)!;
      // Only the depth sort is sliced. The reveal is continuous in world
      // coordinates. Sample a small gutter on each side under linear filtering.
      const images:Phaser.GameObjects.Image[]=[];
      for(const dx of [0,32]){
        const frame=String(dx);
        texture.add(frame,0,(dx+pad)*res,0,32*res,height*res);
        images.push(w.add.image(x+dx,y,key,frame).setOrigin(0).setScale(1/res).setDepth(baseline(x+dx+16)+16));
      }
      const fade=pipeline?new StripFade(pipeline,images):undefined;
      this.strips.push({x:x-pad,y,texture,fade,nearGate:x+width>=door.x-68&&x<=door.x+32*(g.width+1)+4,last:'new'});
    }
    w.events.once('shutdown',()=>{
      for(const a of this.strips)w.textures.remove(a.texture.key);
      this.layers=[];this.strips=[];
    });
  }
  private createMask(){
    // Reuse one alpha-only ramp across strips. Ease in and out of the
    // transition so neither the clear center nor the rim has a hard edge.
    const mask=canvas(width+2*pad,height).getContext('2d')!;
    const fade=mask.createRadialGradient(0,0,0,0,0,1);
    for(let i=0;i<=16;i++){
      const t=i/16;
      fade.addColorStop(clearRadius+(1-clearRadius)*t,`rgba(0,0,0,${1-smooth(t)})`);
    }
    mask.fillStyle=fade;
    return mask;
  }
  private add(kind:Layer['kind'],span:number,x:number,artX:number,row=this.g.y) {
    const g=this.g;
    const anchor=toScreen(x,row),ref=toScreen(artX,7),origin=toScreen(0,0);
    const vertical=kind==='return';
    const left=vertical?-32*span-2:-34,top=-152,sw=(span+1)*32+4,sh=span*16+176;
    const layer=canvas(sw*res,sh*res);
    const repaint=(level:number)=>{
      const ctx=layer.getContext('2d')!;
      ctx.resetTransform();ctx.clearRect(0,0,sw*res,sh*res);ctx.save();
      ctx.scale(res,res);ctx.translate(-left,-top);
      // Only exposed parts of the end faces belong to the pier or the
      // previous module. Otherwise their solid sides reappear through faded bays.
      if(kind==='rightPost'||kind==='left'||kind==='right'){
        const edge=32*(span-1), side=kind==='rightPost'?6.2:6;
        ctx.beginPath();ctx.moveTo(-34,-152);ctx.lineTo(sw,-152);
        ctx.lineTo(sw,span*16-106);ctx.lineTo(edge+32,span*16-105);
        ctx.lineTo(edge+side,span*16-92);ctx.lineTo(edge+side,span*16+18);
        ctx.lineTo(-34,span*16+18);ctx.closePath();ctx.clip();
      }
      if(kind==='inner'||kind==='outer'){
        const dir=kind==='outer'?-1:1;
        paintCorner(ctx,dir,dir);
      }else{
        if(vertical)ctx.scale(-1,1);
        ctx.translate(origin.x-ref.x,origin.y-ref.y);
        paintA2(ctx,kind,span,level===1,level);
      }
      ctx.restore();
    };
    this.layers.push({canvas:layer,x:anchor.x+left,y:anchor.y+top,kind,repaint});
    if(kind!=='door')repaint(g.progress);
  }
  private reveals():Reveal[]{
    const spots:Reveal[]=[];
    if(this.alpha===1)return spots;
    const {w,g}=this;
    for(const {u,low,high} of w.views){
      if(!u.alive||(!low.visible&&!high.visible)||!w.seen(u))continue;
      // Follow the actual interpolated sprite. Ease off in the doorway
      // as the unit crosses onto the bridge, without a binary tile test.
      // Behind the stepped wall means north of the gate row AND
      // either west of the return or north of the final run.
      let distance=g.y+1-u.y;
      if(g.returnWing)distance=Math.min(distance,Math.max(g.wallSpan[1]-u.x,g.returnWing.y+1-u.y));
      const amount=smooth((distance+.22)/.82);
      if(!amount)continue;
      const mech=u.kind==='mech',size=mech?w.scaleOf(u)/.85:1;
      const x=Math.round(low.x*2)/2,y=Math.round((low.y-(mech?30*size:13))*2)/2;
      const radiusScale=1.15*size;
      spots.push({x,y,rx:(mech?89:101)*radiusScale,ry:(mech?129:83)*radiusScale,amount});
    }
    return spots;
  }
  private compose(strip:Strip,spots:Reveal[],changed:boolean){
    const {x,y,texture}=strip,W=width+2*pad;
    const local=this.local;
    local.length=0;
    for(const p of spots){
      if(p.x+p.rx>x&&p.x-p.rx<x+W&&p.y+p.ry>y&&p.y-p.ry<y+height)local.push(p);
    }
    // In WebGL, moving the reveal changes uniforms only. The original art
    // stays on the GPU unless the door moves or a Canvas mask needs clearing.
    if(strip.fade?.update(local,x,y,W,height))local.length=0;
    const signature=local.length?this.alpha+'|'+local.map(s=>[s.x,s.y,s.rx,s.ry,s.amount].join(',')).join('|'):'';
    if(strip.last===signature&&!(changed&&strip.nearGate))return;
    strip.last=signature;
    const c=texture.context;
    c.clearRect(0,0,W*res,height*res);
    for(const layer of this.layers){
      if(layer.x>=x+W||layer.x+layer.canvas.width/res<=x)continue;
      c.drawImage(layer.canvas,(layer.x-x)*res,(layer.y-y)*res);
    }
    if(local.length){
      // All units contribute to one mask. The chosen opacity is applied
      // once even when two mechs overlap or straddle an armour joint.
      const m=this.mask??=this.createMask();
      m.clearRect(0,0,W,height);
      for(const s of local){
        m.save();m.translate(s.x-x,s.y-y);m.scale(s.rx,s.ry);m.globalAlpha=s.amount;
        m.fillRect(-1,-1,2,2);m.restore();
      }
      c.save();c.globalCompositeOperation='destination-out';c.globalAlpha=1-this.alpha;
      c.drawImage(m.canvas,0,0,W*res,height*res);c.restore();
    }
    texture.refresh();
  }
  draw(){
    const g=this.g,changed=this.progress!==g.progress;
    if(changed){
      for(const a of this.layers){
        if(a.kind==='door'||(a.kind.endsWith('Post')&&this.lit!==(g.progress===1)))a.repaint(g.progress);
      }
      const travel=Math.round(smooth(g.progress)*this.leaves.length);
      this.leaves.forEach((pair,i)=>pair.forEach(leaf=>leaf.setVisible(i>=travel)));
      this.lit=g.progress===1;this.progress=g.progress;
    }
    const spots=this.reveals();
    for(const strip of this.strips)this.compose(strip,spots,changed);
  }
}
