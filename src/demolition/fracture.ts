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
export type Scorch = Point & { radius:number; hits:number };
export type Panel = Point & {
  rim:Point[]; detached:boolean; grounded:boolean;
  wear:number; resistance:number; strike?:Point; scorches?:Scorch[];
};
export type CutEdge={a:Point;at:Point;b:Point;support:Panel};
export type Damage = {
  removed:Panel[]; unsupported:number; collapsed:boolean; repaint:boolean;
  chip?:Point; failure?:Point; scorch?:Scorch;
};
export type FractureState={
  stress:number;panels:[number,number,boolean,Point?,Scorch[]?][];
};
export const crackStage=(wear:number)=>Math.min(7,Math.floor(wear*8));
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
  // The district image has no geometry behind the outer buildings. Their
  // cladding breaks away, but the structural frame always stays in place.
  readonly backdrop:boolean;
  private readonly reach:number;
  get standing(){ return this.backdrop || this.remaining>0; }
  get breached(){ return this.remaining<this.panels.length; }
  get integrity(){ return this.remaining ? Math.max(.01,1-this.stress/this.strength) : 0; }

  // Checkpoints keep only the altered panels. Geometry is deterministic,
  // and short-lived effects should not play again on retry.
  save():FractureState{
    const panels:FractureState['panels']=[];
    this.panels.forEach((p,i)=>{
      if(p.wear || p.detached)panels.push([i,p.wear,p.detached,p.strike,p.scorches]);
    });
    return {stress:this.stress,panels};
  }
  restore(state:FractureState){
    this.stress=state.stress;
    for(const [i,wear,detached,strike,scorches] of state.panels){
      const p=this.panels[i];
      if(p)Object.assign(p,{wear,detached,strike:strike??undefined,scorches:scorches??undefined});
    }
    this.remaining=this.panels.filter(p=>!p.detached).length;
  }

  constructor(readonly site:Site) {
    const {width,height,contains,kind}=site;
    this.pitch=kind==='cover'?8:kind==='block'?12:16;
    this.backdrop=kind==='tower'||kind==='rail';
    this.reach=kind==='tower'?56:40;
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
        // The weakest wall must still take more than three six-rocket
        // salvos (144). Vary the break points so adjacent bays fail in turn.
        const resistance=kind==='cover'?42+rand()*14:152+rand()*42;
        const panel={...sample,rim,detached:false,grounded:gap>=2,wear:0,resistance};
        gap=0;
        this.grid[row*cols+col]=panel;
        this.panels.push(panel);
      }
    }
    this.remaining=this.panels.length;
    this.strength=this.backdrop?this.remaining:kind==='cover'?112:480+this.remaining*1.65;
  }

  // Stronger bays arrest the fracture sooner. Use the same boundary for
  // the marker, section integrity and incoming rounds, including edge taps.
  private inSection(p:Panel,order:Point){
    return !this.backdrop || distance2(order,p)<=(this.reach*152/p.resistance)**2;
  }

  // Follow the lip of the breach. On a skyline target, stop when that
  // section is stripped instead of chasing material across the whole tower.
  aim(p:Point,order=p):Point|undefined {
    let nearest:Panel|undefined,dist=Infinity;
    for(const panel of this.panels){
      if(panel.detached || !this.inSection(panel,order))continue;
      const d=distance2(p,panel);
      if(d<dist){dist=d;nearest=panel;}
    }
    if(dist<this.pitch*this.pitch*.84 && this.site.contains(p.x,p.y))return {x:p.x,y:p.y};
    return nearest && {x:nearest.x,y:nearest.y};
  }

  // Inspect only on orders and impacts. A fresh floor of the same tower
  // should read as intact even if another squad has stripped its roof.
  inspect(order:Point){
    let count=0,loss=0,peak=0,open=false;
    for(const p of this.panels){
      if(!this.inSection(p,order))continue;
      count++;
      // Reserve two thirds of each panel for the final tear. Saturated
      // but unbroken cladding still has considerable material to remove.
      loss+=p.detached?1:p.wear/3;
      peak=Math.max(peak,p.wear);
      open ||= p.detached;
    }
    const integrity=this.backdrop ? (count?1-loss/count:0) : this.integrity;
    const stage=!this.backdrop && integrity<.23?'Buckling':open?'Breached':
      peak>.72?'Chipped':peak>.32?'Fractured':peak?'Cracked':'Intact';
    return {stage,integrity};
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

  // The fracture follows the order, but soot follows each actual projectile.
  // Nearby hits deepen a single burn. Saturated burns need no texture upload.
  private scorch(panel:Panel,at:Point,kind:WKind){
    const burns=panel.scorches??=[];
    const radius=(kind==='missile'?9.5:kind==='energy'?6:7)*Math.min(1,this.pitch/12);
    const old=burns.find(b=>distance2(b,at)<(.33*(b.radius+radius))**2);
    if(!old){
      const fresh={x:at.x,y:at.y,radius,hits:1};
      burns.push(fresh);
      return fresh;
    }
    if(old.hits>=3 && old.radius>=radius)return;
    old.hits=Math.min(3,old.hits+1);
    old.radius=Math.max(old.radius,radius);
    return old;
  }

  // A joint exists only between missing and surviving material. Both sides
  // share the same three vertices. Sills come first for upward flames.
  exposedEdges(p:Panel){
    const edges:CutEdge[]=[];
    if(!p.detached || !this.standing)return edges;
    const i=this.grid.indexOf(p),col=i%this.cols;
    if(i<0)return edges;
    const below=this.grid[i+this.cols],above=this.grid[i-this.cols],left=col>0?this.grid[i-1]:undefined;
    const right=col+1<this.cols?this.grid[i+1]:undefined;
    for(const [support,j] of [[below,5],[left,7],[right,3],[above,1]] as const){
      const at=p.rim[j];
      if(support && !support.detached && this.site.contains(at.x,at.y))
        edges.push({a:p.rim[j-1],at,b:p.rim[(j+1)%8],support});
    }
    return edges;
  }
  exposedEdge(p:Panel){
    return this.exposedEdges(p).find(e=>e.at!==p.rim[1]);
  }

  hit(at:Point,kind:WKind,order=at,incidentalLoss?:number):Damage|undefined {
    const power=kind==='energy'?12:kind==='missile'?8:7;
    const radius=(kind==='energy'?55:kind==='missile'?78:62)*Math.min(1,this.pitch/12);
    const removed:Panel[]=[];
    const detach=(p:Panel)=>{ p.detached=true; p.scorches=undefined; this.remaining--; removed.push(p); };
    let core:Panel|undefined,nearest=Infinity,marked=false;
    const spacing2=(this.pitch*3)**2;
    for(const p of this.panels){
      // A salvo has one point of aim, even when its rounds fan out. Keep
      // stressing that scar until a breach takes its place. A deliberate
      // order on a different section can still leave its own mark.
      if(p.strike && distance2(order,p.strike)<spacing2 ||
        p.detached && distance2(order,p)<spacing2)marked=true;
      if(p.detached || !this.inSection(p,order))continue;
      const d=distance2(at,p);
      if(d<nearest){nearest=d;core=p;}
    }
    // An in-flight round can arrive at an opening another mech just made.
    if(!core || nearest>(this.pitch*1.65)**2)return;
    let repaint=!marked && !core.strike;
    if(repaint)core.strike={x:at.x,y:at.y};
    let chip:Point|undefined;
    // Nearby panels build up strain but won't tear out until struck.
    // Only the directly hit panel can break on this round.
    for(const p of this.panels){
      if(p.detached)continue;
      const factor=p===core?1:1-distance2(at,p)/(radius*radius);
      if(factor<=0)continue;
      const before=p.wear;
      p.wear=Math.min(p===core?1:Math.max(before,.94),before+factor*power/p.resistance);
      if(p.strike && crackStage(before)!==crackStage(p.wear)){
        repaint=true;
        if(before<.75 && p.wear>=.75)chip=p.strike;
      }
      if(this.backdrop)this.stress+=(p.wear-before)/3;
    }
    if(core.wear>=1){
      detach(core);
      if(this.backdrop)this.stress+=2/3;
    }
    const scorch=core.detached?undefined:this.scorch(core,at,kind);
    if(this.backdrop)return {removed,chip,scorch,unsupported:0,collapsed:false,repaint:repaint || removed.length>0};

    const foundation=this.breached && at.y>this.site.height*.75;
    // Incidental fire uses the mission's normal hit point damage. Deliberate
    // fire works through the wall and can undermine a foundation.
    this.stress=incidentalLoss===undefined?this.stress+power*(foundation?1.4:1):
      Math.max(this.stress,this.strength*incidentalLoss);
    const direct=removed.length;
    if(direct){
      this.supports();
      for(let i=0;i<this.grid.length;i++){
        const p=this.grid[i];
        if(p && !p.detached && !this.connected[i])detach(p);
      }
    }
    const unsupported=removed.length-direct;
    let failure:Point|undefined;
    if(this.stress>=this.strength || this.remaining<=this.panels.length*.2){
      // Preserve the load-bearing damage before detaching the remaining
      // panels. A stray final round shouldn't reverse the direction of fall.
      let x=0,y=0,total=0;
      for(const p of this.panels){
        const weight=(p.detached?2:p.wear*p.wear)*(1+p.y/this.site.height);
        x+=p.x*weight;y+=p.y*weight;total+=weight;
      }
      failure=total?{x:.15*order.x+.85*x/total,y:.15*order.y+.85*y/total}:order;
      for(const p of this.panels)if(!p.detached)detach(p);
    }
    return {removed,chip,scorch,failure,unsupported,collapsed:!this.standing,repaint:repaint || removed.length>0};
  }
}
