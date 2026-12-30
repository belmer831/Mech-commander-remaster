import { posePixels } from './poseUpload';
// Cover is an information overlay, not terrain paint. Its projected depth
// is tested against the visible unit silhouettes only: terrain never clips it.
import type Phaser from 'phaser';

type Point = { x: number; y: number };
type Image = Phaser.GameObjects.Image;
export interface CoverPen {
  lineStyle(w: number, c: number, a?: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  strokePath(): void;
  lineBetween(ax: number, ay: number, bx: number, by: number): void;
  closePath(): void;
  fillStyle(c: number, a?: number): void;
  fillCircle(x: number, y: number, r: number): void;
  fillPoints(points: Point[], close?:boolean): void;
}
type Surface = { img: Image; unit: boolean; clip?: Point[] };
type Bounds = { x: number; y: number; width: number; height: number };
type Layer = { ctx: CanvasRenderingContext2D; pen: CoverPen; depth: number };
const OVERLAY_DEPTH = 99990; // above the world, below combat effects/status
const RES = 2;
const rgba = (c:number, a=1) => `rgba(${c>>16&255},${c>>8&255},${c&255},${a})`;
const overlaps = (a:Bounds,b:Bounds) => a.x < b.x+b.width && a.x+a.width > b.x && a.y < b.y+b.height && a.y+a.height > b.y;

function pen(ctx: CanvasRenderingContext2D): CoverPen {
  return {
    lineStyle(w,c,a=1) { ctx.lineWidth=w; ctx.strokeStyle=rgba(c,a); },
    beginPath() { ctx.beginPath(); },
    moveTo(x,y) { ctx.moveTo(x,y); },
    lineTo(x,y) { ctx.lineTo(x,y); },
    strokePath() { ctx.stroke(); },
    lineBetween(ax,ay,bx,by) { ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke(); },
    closePath() { ctx.closePath(); },
    fillStyle(c,a=1) { ctx.fillStyle=rgba(c,a); },
    fillPoints(points) {
      ctx.beginPath();
      for (const p of points) ctx.lineTo(p.x,p.y);
      ctx.closePath(); ctx.fill();
    },
    fillCircle(x,y,r) { ctx.beginPath(); ctx.arc(x,y,r,0,2*Math.PI); ctx.fill(); },
  };
}

function canvas() { return document.createElement('canvas').getContext('2d')!; }
function reset(ctx:CanvasRenderingContext2D, w:number, h:number) {
  if(ctx.canvas.width!==w || ctx.canvas.height!==h) { ctx.canvas.width=w; ctx.canvas.height=h; }
  ctx.setTransform(1,0,0,1,0,0);
  ctx.globalCompositeOperation='source-over'; ctx.globalAlpha=1;
  ctx.clearRect(0,0,w,h);
}

// A terrain silhouette removes any farther units from the occlusion mask;
// it never removes guide pixels. Only units nearer than the stroke can add
// to the mask. Walking this in scene-depth order handles overlapping units
// and even a unit partially hidden behind a wall.
export function occlusionOps<T extends {depth:number; unit:boolean}>(sorted: T[], depth:number) {
  return sorted.filter(s=>s.depth>depth).map(s=>({surface:s,erase:!s.unit}));
}

export class CoverOverlay {
  private slots: { texture: Phaser.Textures.CanvasTexture; image: Image }[]=[];
  private groups: Layer[]=[];
  private mask = canvas();
  private next=0;
  private surfaces: (Surface & { depth:number; bounds:Bounds; order:number })[]=[];
  private local: typeof this.surfaces=[];
  private units: typeof this.surfaces=[];
  private pending: Surface[] | null=null;
  private ready=false;
  private layers = new Map<number,Layer>();
  private rect: Bounds={x:0,y:0,width:0,height:0};
  private tick=0;
  private sources=new WeakMap<object,{ctx:CanvasRenderingContext2D; data:ImageData; tick:number}>();
  constructor(private scene: Phaser.Scene) {
    scene.events.once('shutdown',()=>{
      for (const slot of this.slots) { if(scene.textures.exists(slot.texture.key)) scene.textures.remove(slot.texture.key); }
    });
  }
  frame(surfaces: Surface[]) {
    this.tick++;
    this.next=0;
    for(const slot of this.slots) slot.image.setVisible(false);
    // No guide means no world-bounds traversal or canvas work.
    this.pending=surfaces;
  }
  begin(c:Point, radius:number, px:number) {
    this.layers.clear();
    this.ready=false;
    // Covers rails, double live-fire chevrons and their stroke widths.
    const w=Math.ceil((radius+44*px+4)*2/16)*16;
    const h=Math.ceil((radius+44*px+4)/16)*16;
    this.rect={x:Math.floor(c.x-w/2),y:Math.floor(c.y-h/2),width:w,height:h};
  }
  layer(y:number):CoverPen {
    if(!this.ready) {
      if(this.pending) {
        this.surfaces=this.pending.filter(s=>s.img.visible && s.img.alpha>0 && s.img.active)
          .map((s,order)=>({...s,depth:s.img.depth,bounds:s.img.getBounds(),order}))
          .sort((a,b)=>a.depth-b.depth || a.order-b.order);
        this.pending=null;
      }
      this.local=this.surfaces.filter(s=>overlaps(s.bounds,this.rect));
      this.units=this.local.filter(s=>s.unit);
      this.ready=true;
    }
    // Layers with the same set of foreground units share one canvas.
    // Retain exact world depth for the boundary between neighbouring units.
    const units=this.units;
    let depth=0;
    while(depth<units.length && units[depth].depth<=y) depth++;
    let layer=this.layers.get(depth);
    if(!layer) {
      const idx=this.layers.size;
      layer=this.groups[idx] ??= {ctx:canvas(),pen:null!,depth:0};
      layer.pen ??= pen(layer.ctx);
      layer.depth=depth===0 ? -Infinity : units[depth-1].depth;
      const r=this.rect;
      reset(layer.ctx,r.width*RES,r.height*RES);
      layer.ctx.setTransform(RES,0,0,RES,-r.x*RES,-r.y*RES);
      this.layers.set(depth,layer);
    }
    return layer.pen;
  }
  // Reuse the same silhouette for all operations on a given pose.
  private source(img: Image): CanvasImageSource | null {
    const src=img.frame.source;
    const raw=src.image;
    if(!(raw instanceof Uint8Array)) return raw as CanvasImageSource;
    const pixels=posePixels(src,true);
    const bytes=pixels instanceof Uint8Array ? pixels : raw;
    let cache=this.sources.get(src);
    if(!cache) {
      const ctx=canvas();
      ctx.canvas.width=src.width; ctx.canvas.height=src.height;
      cache={ctx,data:ctx.createImageData(src.width,src.height),tick:-1};
      this.sources.set(src,cache);
    }
    if(cache.tick!==this.tick) {
      cache.data.data.set(bytes); cache.ctx.putImageData(cache.data,0,0); cache.tick=this.tick;
    }
    return cache.ctx.canvas;
  }
  private paintMask(ctx:CanvasRenderingContext2D, surface:Surface, erase:boolean) {
    const {img,clip}=surface, f=img.frame, source=this.source(img);
    if(!source) return;
    ctx.save();
    if(clip) {
      ctx.beginPath(); clip.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)); ctx.closePath(); ctx.clip();
    }
    ctx.globalCompositeOperation=erase?'destination-out':'source-over';
    ctx.globalAlpha=img.alpha;
    ctx.translate(img.x,img.y); ctx.rotate(img.rotation);
    ctx.scale(img.scaleX*(img.flipX?-1:1),img.scaleY*(img.flipY?-1:1));
    // Phaser's art frames use their full texture (no atlas trimming).
    ctx.drawImage(source,f.cutX,f.cutY,f.cutWidth,f.cutHeight,
      -img.displayOriginX,-img.displayOriginY,f.width,f.height);
    ctx.restore();
  }
  end() {
    if(!this.layers.size) return;
    const r=this.rect, w=r.width*RES, h=r.height*RES;
    let slot=this.slots[this.next];
    if(!slot) {
      const key='cover-overlay-'+this.next;
      const texture=this.scene.textures.createCanvas(key,w,h)!;
      slot={texture,image:this.scene.add.image(0,0,key).setOrigin(0).setDepth(OVERLAY_DEPTH).setScale(1/RES)};
      this.slots.push(slot);
    } else if(slot.texture.width!==w || slot.texture.height!==h) { slot.texture.setSize(w,h); slot.image.setSizeToFrame(); }
    ++this.next;
    const output=slot.texture.context;
    reset(output,w,h);
    for(const [_,layer] of [...this.layers.entries()].sort((a,b)=>a[0]-b[0])) {
      const ops=occlusionOps(this.local,layer.depth);
      if(ops.some(o=>!o.erase)) {
        reset(this.mask,w,h);
        this.mask.setTransform(RES,0,0,RES,-r.x*RES,-r.y*RES);
        for(const op of ops) this.paintMask(this.mask,op.surface,op.erase);
        layer.ctx.setTransform(1,0,0,1,0,0);
        layer.ctx.globalCompositeOperation='destination-out';
        layer.ctx.drawImage(this.mask.canvas,0,0);
        layer.ctx.globalCompositeOperation='source-over';
      }
      output.drawImage(layer.ctx.canvas,0,0);
    }
    slot.texture.refresh();
    slot.image.setPosition(r.x,r.y).setVisible(true);
  }
}
