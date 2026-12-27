import {rng} from './map';

const sat=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{v=sat(v);return v*v*(3-2*v)};
const lerp=(a:number,b:number,k:number)=>a+(b-a)*k;
// Periodic value noise advects with the rising gas. Sample continuously so
// the rim evolves between frames without a grainy flicker at small scales.
const noise=Float32Array.from({length:16384},rng(248));
export function billowNoise(x:number,y:number) {
  const a=noise;
  const i=Math.floor(x),j=Math.floor(y);
  const x0=i&127,x1=(i+1)&127,y0=(j&127)*128,y1=((j+1)&127)*128;
  const u=smooth(x-i),v=smooth(y-j);
  return lerp(lerp(a[y0+x0],a[y0+x1],u),lerp(a[y1+x0],a[y1+x1],u),v)-.5;
}

// Orthographic smoke shared by reactor failure and Warden's cold smoke screen.
// Depth gives each roll a rounded lit face, density controls its transparency.
export class BillowField {
  protected density:Float32Array;
  protected depth:Float32Array;
  protected thermal:Float32Array;
  protected top=0;
  protected bottom=0;

  constructor(private width:number, private height:number, private base:number) {
    this.density=new Float32Array(width*height);
    this.depth=new Float32Array(width*height);
    this.thermal=new Float32Array(width*height);
  }

  protected clearField() {
    this.density.fill(0);this.depth.fill(-128);this.thermal.fill(0);
    this.top=this.height;this.bottom=0;
  }

  // x = crosswind, h = projected elevation, z = horizontal distance toward
  // the camera. Project the horizontal ring with the game's 2:1 perspective.
  protected puff(x:number,h:number,z:number,rx:number,ry:number,heat:number,opacity=1) {
    const W=this.width, H=this.height, BASE=this.base;
    if(rx<.7||ry<.7||opacity<.002)return;
    const cx=W*.5+x, cy=BASE-h+z*.5, cz=z*.866+h*.577;
    const x0=Math.max(1,Math.floor(cx-rx*1.3)),x1=Math.min(W-2,Math.ceil(cx+rx*1.3));
    const y0=Math.max(1,Math.floor(cy-ry*1.3)),y1=Math.min(H-2,Math.ceil(cy+ry*1.3));
    const {density,depth,thermal}=this;
    this.top=Math.min(this.top,y0);this.bottom=Math.max(this.bottom,y1);
    const ix=1/(rx*rx),iy=1/(ry*ry),rz=(rx+ry)*.5;
    for(let y=y0;y<=y1;y++){
      const sy=(y-cy)*(y-cy)*iy;
      for(let i=y*W+x0,j=x0;j<=x1;i++,j++) {
        const r2=sy+(j-cx)*(j-cx)*ix;
        if(r2>=1.65)continue;
        const k=1-r2/1.65, densityHere=opacity*k*k*k;
        // Continue the rounded surface just beyond the visible edge so two
        // billows meet in a soft fold, without cutting holes in each other.
        const front=cz+rz*(1-r2*(.53+r2*(.16+r2*.28)))-12*(1-opacity);
        const d=depth[i],blend=Math.max(0,1-Math.abs(front-d)/7);
        depth[i]=Math.max(front,d)+blend*blend*1.75;
        density[i]+=densityHere;
        thermal[i]+=densityHere*heat;
      }
    }
  }
}
