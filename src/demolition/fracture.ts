import { rng, type Building } from '../map';
import type { WKind } from '../sim';

export type Point = { x:number; y:number };
export type Site = {
  name:string; kind:'tower'|'rail'|'block'|'cover';
  // Geometry in projected world pixels. Mask and impact positions are local.
  x:number; y:number; width:number; height:number; foot:Point;
  contains:(x:number,y:number)=>boolean;
  building?:Building;
};
export type Panel = Point & { rim:Point[]; detached:boolean; grounded:boolean };
export type Damage = { removed:Panel[]; unsupported:number; collapsed:boolean; radius:number };
export const distance2 = (a:Point,b:Point) => (a.x-b.x)**2 + (a.y-b.y)**2;

// A fracture grid is created only for a structure receiving an order. Adjacent
// panels share both corner and mid-edge vertices, so a severed row produces
// a single broken edge even when the impacts came from different weapons.
export class Structure {
  readonly panels: Panel[] = [];
  readonly pitch:number;
  private readonly grid:(Panel|undefined)[] = [];
  private readonly cols:number;
  private readonly connected:Uint8Array;
  private readonly stack:Int32Array;
  private remaining=0;
  private stress=0;
  private readonly strength:number;
  get standing(){ return this.remaining>0; }
  get integrity(){ return this.standing ? Math.max(.01,Math.min(1-this.stress/this.strength,this.remaining/this.panels.length)) : 0; }

  constructor(readonly site:Site) {
    const {width,height,contains,kind}=site;
    this.pitch=kind==='cover'?8:kind==='block'?12:16;
    const cols=this.cols=Math.ceil(width/this.pitch), rows=Math.ceil(height/this.pitch);
    const w=width/cols,h=height/rows;
    const rand=rng(width*491+height);
    const points=Array.from({length:2*rows+1},(_,j)=>Array.from({length:2*cols+1},(_,i)=>({
      x:(i/2+(i && i<2*cols ? (rand()-.5)*.36:0))*w,
      y:(j/2+(j && j<2*rows ? (rand()-.5)*.36:0))*h
    })));
    this.grid.length=cols*rows;
    this.connected=new Uint8Array(this.grid.length);
    this.stack=new Int32Array(this.grid.length);
    for(let col=0;col<cols;col++){
      let gap=rows;
      for(let row=rows-1;row>=0;row--){
        const i=2*col,j=2*row;
        const rim=[points[j][i],points[j][i+1],points[j][i+2],points[j+1][i+2],
          points[j+2][i+2],points[j+2][i+1],points[j+2][i],points[j+1][i]];
        // Thin parapets and pylons still catch shots at their outer edge.
        const center=points[j+1][i+1];
        const sample=contains(center.x,center.y)?center:rim.find(p=>contains(p.x,p.y));
        if(!sample){gap++;continue;}
        // The viaduct occludes entire floors of the towers behind it. A new
        // island of facade above that gap has its own concealed footings.
        const panel={...sample,rim,detached:false,grounded:gap>=2};
        gap=0;
        this.grid[row*cols+col]=panel;
        this.panels.push(panel);
      }
    }
    this.remaining=this.panels.length;
    this.strength=kind==='cover'?18:kind==='rail'?40:kind==='block'?54+this.remaining*.12:87+this.remaining*.14;
  }

  // Keep a new order exact. Follow the lip of an expanding hole for later
  // rounds instead of endlessly firing through missing material.
  aim(p:Point):Point {
    let nearest:Panel|undefined,dist=Infinity;
    for(const panel of this.panels){
      if(panel.detached)continue;
      const d=distance2(p,panel);
      if(d<dist){dist=d;nearest=panel;}
    }
    if(dist<this.pitch*this.pitch*.84 && this.site.contains(p.x,p.y))return {x:p.x,y:p.y};
    return nearest?{x:nearest.x,y:nearest.y}:{x:p.x,y:p.y};
  }

  private supports(){
    const {grid,connected,stack,cols}=this;
    connected.fill(0);
    let n=0;
    const add=(i:number)=>{
      const p=grid[i];
      if(p && !p.detached && !connected[i]){connected[i]=1;stack[n++]=i;}
    };
    for(let i=0;i<grid.length;i++)if(grid[i]?.grounded)add(i);
    while(n){
      const i=stack[--n];
      if(i%cols)add(i-1);
      if(i%cols!==cols-1)add(i+1);
      add(i+cols);add(i-cols);
    }
  }

  hit(at:Point,kind:WKind):Damage {
    const radius=(kind==='energy'?26:kind==='missile'?32:20)*Math.min(1,this.pitch/13);
    const removed:Panel[]=[];
    const detach=(p:Panel)=>{ p.detached=true; this.remaining--; removed.push(p); };
    let core:Panel|undefined,nearest=Infinity;
    for(const p of this.panels){
      if(p.detached)continue;
      const d=distance2(at,p);
      if(d<nearest){nearest=d;core=p;}
      if(d<radius*radius)detach(p);
    }
    // Two shells can arrive together at the same freshly exposed edge.
    if(!removed.length && core && nearest<(radius+this.pitch)**2)detach(core);
    if(!removed.length)return {removed,unsupported:0,collapsed:false,radius};
    const foundation=at.y>this.site.height*.75;
    this.stress+=(kind==='energy'?12:kind==='missile'?8:7)*(foundation?1.5:1);
    const direct=removed.length;
    this.supports();
    for(let i=0;i<this.grid.length;i++){
      const p=this.grid[i];
      if(p && !p.detached && !this.connected[i])detach(p);
    }
    const unsupported=removed.length-direct;
    if(this.stress>=this.strength || this.remaining<=this.panels.length*.32){
      for(const p of this.panels)if(!p.detached)detach(p);
    }
    return {removed,unsupported,collapsed:!this.standing,radius};
  }
}
