import type Phaser from 'phaser';

// Azimuth is where the sun IS, measured clockwise from map north (-Y).
// Elevation is degrees above the horizon. Both values are presentation only.
export type Sun = { azimuth:number; elevation:number };
export const defaultSun:Sun = {azimuth:75, elevation:60};
export function normalizeSun(value?:Partial<Sun>):Sun {
  const a=value?.azimuth, e=value?.elevation;
  return {
    azimuth:typeof a==='number' && Number.isFinite(a) ? (a%360+360)%360 : defaultSun.azimuth,
    elevation:typeof e==='number' && Number.isFinite(e) ? Math.min(90,Math.max(15,e)) : defaultSun.elevation
  };
}

type Point={x:number;y:number};
type Project=(x:number,y:number)=>Point;
type Ground={w:number;h:number;ground:Uint8Array;island?:Uint8Array};
type XY=[number,number];

// At this camera pitch a horizontal tile is foreshortened by 1/2 in
// screen Y and a vertical object by cos(30 deg). Undo the latter before
// projecting its physical shadow back onto the ground.
export function shadowOffset(sun:Sun,rise:number):Point {
  const {azimuth,elevation}=normalizeSun(sun);
  if(elevation===90||rise<=0)return {x:0,y:0};
  const angle=(azimuth-45)*Math.PI/180;
  const length=rise/(Math.sqrt(.75)*Math.tan(elevation*Math.PI/180));
  return {x:-length*Math.cos(angle),y:-length*.5*Math.sin(angle)};
}

export type Footprint={x:number;y:number;w:number;d:number};
export type Shade={
  setVisible:(visible:boolean)=>void;
  setAlpha:(fraction:number)=>void;
  destroy:()=>void;
};
function turn(a:XY,b:XY,c:XY) {
  return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
}
// Consistent winding lets one nonzero fill union all overlapping shadows.
// A translated roof can lie in any quadrant, including directly overhead.
function hull(points:XY[]) {
  const sorted=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const half=(list:XY[])=>{
    const result:XY[]=[];
    for(const p of list) {
      while(result.length>=2&&turn(result[result.length-2],result[result.length-1],p)<=0)result.pop();
      result.push(p);
    }
    result.pop();
    return result;
  };
  return half(sorted).concat(half(sorted.reverse()));
}
function append(path:Path2D,points:XY[]){
  path.moveTo(...points[0]);
  for(let k=1;k<points.length;k++)path.lineTo(...points[k]);
  path.closePath();
}
export function silhouette(project:Project,f:Footprint,offset:Point,pad=0):XY[] {
  // Inset the contact patch slightly from the tile edge. Feather the far
  // edge more than the foot using nested silhouettes instead of a blur.
  const points:XY[]=[];
  for(const roof of [false,true]){
    const inset=Math.min(.22,Math.min(f.w,f.d)*.25,.055-pad*(roof?1:.22));
    for(const x of [f.x+inset,f.x+f.w-inset])for(const y of [f.y+inset,f.y+f.d-inset]){
      const p=project(x,y);
      points.push([p.x+(roof?offset.x:0),p.y+(roof?offset.y:0)]);
    }
  }
  return hull(points);
}

const edge=384;
const feather=[.075,.045,.015,-.015,-.045,-.075];
type Piece={paths:XY[][];contact:XY[];visible:boolean};
type Chunk={tex:Phaser.Textures.CanvasTexture;left:number;top:number;clip:Path2D;pieces:Set<Piece>};
let serial=0;
const layers=new WeakMap<Phaser.Scene,SunLayer>();

// Static tiles are cached. Only the affected chunks are rebuilt on a
// visibility change, gate movement or destruction. No full-map render target.
export class SunLayer {
  readonly sun:Sun;
  private readonly chunks=new Map<string,Chunk>();
  private readonly dirty=new Set<Chunk>();
  private readonly land=new Path2D();
  private readonly id=++serial;
  private closed=false;
  private readonly bySprite=new WeakMap<Phaser.GameObjects.Image,Shade>();
  constructor(private scene:Phaser.Scene,map:Ground,private project:Project,sun:Sun=defaultSun) {
    this.sun=normalizeSun(sun);
    const on=(i:number)=>map.island?!!map.island[i]:map.ground[i]!==6 && map.ground[i]!==0;
    // Combine runs to avoid hairline seams between the diamonds.
    for(let y=0;y<map.h;y++)for(let x=0;x<map.w;){
      if(!on(y*map.w+x)){x++;continue}
      const first=x++;
      while(x<map.w&&on(y*map.w+x))x++;
      const a=project(first,y),b=project(x,y),c=project(x,y+1),d=project(first,y+1);
      append(this.land,[[a.x,a.y-.3],[b.x+.3,b.y],[c.x,c.y+.3],[d.x-.3,d.y]]);
    }
    layers.set(scene,this);
    scene.events.on('postupdate',this.flush);
    scene.events.once('shutdown',()=>{
      this.closed=true;
      scene.events.off('postupdate',this.flush);
      for(const c of this.chunks.values())if(scene.textures.exists(c.tex.key))scene.textures.remove(c.tex.key);
      this.chunks.clear();this.dirty.clear();layers.delete(scene);
    });
  }
  private chunk(x:number,y:number){
    const key=x+','+y;
    let chunk=this.chunks.get(key);
    if(!chunk){
      const tex=this.scene.textures.createCanvas('sun-'+this.id+'-'+key,edge,edge)!;
      tex.setFilter(0);
      const left=x*edge,top=y*edge;
      this.scene.add.image(left,top,tex.key).setOrigin(0).setDepth(-96).setAlpha(.29);
      chunk={tex,left,top,clip:this.land,pieces:new Set()};
      this.chunks.set(key,chunk);
    }
    return chunk;
  }
  readonly flush=()=>{
    if(!this.dirty.size)return;
    for(const chunk of this.dirty){
      const {tex,left,top,pieces,clip}=chunk,c=tex.context;
      c.clearRect(0,0,edge,edge);
      c.save();c.translate(-left,-top);c.clip(clip);
      c.fillStyle='#251c36';
      // Alpha is applied to a combined path per band, never per building.
      for(let k=0;k<=feather.length;k++){
        const path=new Path2D();
        for(const p of pieces)if(p.visible)append(path,k===feather.length?p.contact:p.paths[k]);
        c.globalAlpha=k===feather.length ? .76 : .2;
        c.fill(path);
      }
      c.restore();tex.refresh();
    }
    this.dirty.clear();
  };
  add(foot:Footprint,rise:number,img?:Phaser.GameObjects.Image):Shade {
    const delta=shadowOffset(this.sun,rise);
    const p:Piece={paths:[],contact:silhouette(this.project,foot,{x:0,y:0},.05),visible:true};
    let cells:Chunk[]=[],shown=true,scale=1,dead=false;
    const remove=()=>{
      for(const c of cells){c.pieces.delete(p);this.dirty.add(c)}
      cells=[];
    };
    const build=()=>{
      const offset={x:delta.x*scale,y:delta.y*scale};
      p.paths=feather.map(pad=>silhouette(this.project,foot,offset,pad));
      const all=p.paths[0].concat(p.contact);
      const xs=all.map(v=>v[0]),ys=all.map(v=>v[1]);
      for(let y=Math.floor(Math.min(...ys)/edge);y<=Math.floor(Math.max(...ys)/edge);y++)
        for(let x=Math.floor(Math.min(...xs)/edge);x<=Math.floor(Math.max(...xs)/edge);x++){
          const c=this.chunk(x,y);
          cells.push(c);c.pieces.add(p);this.dirty.add(c);
        }
    };
    build();
    const shade:Shade={
      setVisible:v=>{
        if(dead||this.closed||v===shown)return;
        shown=v;p.visible=shown&&scale>0;
        for(const c of cells)this.dirty.add(c);
      },
      setAlpha:a=>{
        // Six short steps during collapse, no per-frame texture uploads.
        const v=Math.round(Math.min(1,Math.max(0,a))*6)/6;
        if(dead||this.closed||v===scale)return;
        remove();scale=v;p.visible=shown&&scale>0;
        if(scale>0)build();
      },
      destroy:()=>{
        if(dead||this.closed)return;
        dead=true;remove();
        if(img)this.bySprite.delete(img);
      }
    };
    if(img){this.bySprite.set(img,shade);img.once('destroy',shade.destroy)}
    return shade;
  }
  forSprite(img:Phaser.GameObjects.Image){return this.bySprite.get(img)}
}
export function sunlight(scene:Phaser.Scene){return layers.get(scene)!}
