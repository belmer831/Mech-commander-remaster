import Phaser from 'phaser';
import {rng} from './map';
import {RUPTURE} from './reactorChoreography';

// Orthographic volume splats. Each ellipsoid contributes an integrated optical
// depth along the camera ray and a smooth front surface for lighting. One live
// texture per blast, with no stored frames or paths through the animation.
const W=208, H=248, BASE=228, N=W*H;
const TAU=2*Math.PI;
const sat=(v:number)=>Math.max(0,Math.min(1,v));
const rise=(v:number)=>1-Math.exp(-Math.max(0,v));
const smooth=(v:number)=>{v=sat(v);return v*v*(3-2*v)};
const lerp=(a:number,b:number,k:number)=>a+(b-a)*k;
let serial=0;

// Periodic value noise advects with the rising gas. Sample continuously so
// the rim evolves between frames without a grainy flicker at small scales.
const noise=Float32Array.from({length:16384},rng(248));
function sample(a:Float32Array,x:number,y:number) {
  const i=Math.floor(x),j=Math.floor(y);
  const x0=i&127,x1=(i+1)&127,y0=(j&127)*128,y1=((j+1)&127)*128;
  const u=smooth(x-i),v=smooth(y-j);
  return lerp(lerp(a[y0+x0],a[y0+x1],u),lerp(a[y1+x0],a[y1+x1],u),v)-.5;
}
const colors=[
  [34,27,38],[53,40,49],[74,54,59],[98,72,77],[126,97,96],[163,132,119],[208,176,145],
  [90,33,36],[154,43,24],[209,58,21],[249,91,22],[255,143,35],[255,191,63],
  [255,222,115],[255,242,175],[255,252,224]
];
// Broad graphic bands with a soft shoulder between the colors.
const ramp=Uint8Array.from({length:16*64*3},(_,i)=>{
  const k=i/192,j=Math.floor(k),channel=i%3;
  return lerp(colors[j][channel],colors[Math.min(15,j+1)][channel],smooth((k-j-.24)/.52));
});

export class ReactorVolume {
  private tex:Phaser.Textures.CanvasTexture;
  private pixels:ImageData;
  private image:Phaser.GameObjects.Image;
  private density=new Float32Array(N);
  private depth=new Float32Array(N);
  private thermal=new Float32Array(N);
  private top=0;
  private bottom=0;
  private last=-1;
  private seed:number;
  private wind:number;
  private phase:number[];
  side=1;
  constructor(scene:Phaser.Scene,x:number,y:number,seed:number,size=1) {
    this.seed=seed;
    this.wind=seed%2?1:-1;
    this.phase=Array.from({length:48},rng(seed*19));
    this.tex=scene.textures.createCanvas('reactor-volume-'+(++serial),W,H)!;
    this.tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.pixels=this.tex.context.createImageData(W,H);
    this.image=scene.add.image(x,y,this.tex.key).setName('reactor-volume')
      .setOrigin(.5,BASE/H).setScale(size).setDepth(y+125).setVisible(false);
  }

  // x = crosswind, h = projected elevation, z = horizontal distance toward
  // the camera. Project the horizontal ring with the game's 2:1 perspective.
  private puff(x:number,h:number,z:number,rx:number,ry:number,heat:number,opacity=1) {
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

  private column(u:number,h:number,dx:number,scale:number) {
    const {phase:p}=this;
    // A continuous feed of rising, entrained rolls. The stem thins first
    // at the wreck, then its final curl is carried into the underside.
    const start=49-30*rise(u*7);
    for(let i=0;i<11;i++) {
      const f=(i/11+u*1.68)%1;
      const k=smooth(f*5)*smooth((1-f)*5)*smooth((1.18+f*.54-u)/.62);
      const a=6.2*f-u*2.4+p[i]*1.3-.6;
      const w=scale*(6.3+6.3*f+9*f**4)*(.94+p[i]*.5);
      const x=dx*f+Math.cos(a)*w*.49, y=lerp(start-11,h+2,f);
      this.puff(x,y,Math.sin(a)*w*.52,w,w*1.25,1.25-u*.99-f*.24,k);
      this.puff(x+w*.69*Math.cos(i*2.4+u*4),y+w*.14,w*.60,w*.54,w*.78,.96-u*.78-f*.16,k);
    }
  }

  private billows(u:number) {
    const {phase:p,wind}=this;
    const scale=rise(u*8), expand=rise(u*4.8);
    const drift=wind*(4*expand+19*smooth((u-.4)/2.5));
    const h=58+66*expand+12*u;
    const heat=.985-u*.97;
    const fade=1-smooth((u-1.14)/1.23);
    this.column(u,h,drift,scale);
    this.puff(drift,h+6*scale,0,38*scale,32*scale,heat+.16,fade);
    this.puff(drift*.88,h+20*expand,-2,29*scale,22*scale,heat+.11,fade);

    // Stagger the inner updrafts. Each breaks through the leading edge
    // before falling outward into the ring.
    for(let i=0;i<5;i++){
      const a=i*TAU/5+p[22],roll=2.6*u+p[i]*2;
      const r=scale*(15+5*Math.sin(roll));
      const size=scale*(13+9*p[i])*(1-.36*smooth(u-1.1));
      this.puff(drift+Math.cos(a)*r,h+(18+9*Math.cos(roll)+10*p[i])*scale,
        Math.sin(a)*r,size,size*.90,heat+.07,fade);
    }

    // A toroidal vortex. Rising gas rolls over the lip and descends
    // on the outside. Smaller folds ride the larger eddies in 3D.
    for(let i=0;i<8;i++) {
      const a=TAU*(i/8+p[i]*.045)+p[19]+wind*u*.18;
      const c=Math.cos(a),s=Math.sin(a);
      const roll=u*(2.3+p[i]*.9)+p[8+i]*1.6-.8;
      const radius=(31+8*p[24+i])*expand+7*scale*Math.sin(roll)+6*u+11*smooth(u-1.2);
      const height=h+scale*(10*Math.cos(roll)+17*(p[i]-.5))+23*p[i]*smooth(u-1.2);
      const size=(21+9*p[16+i])*scale*(1-.47*smooth((u-1.25)/1.35));
      const life=1-smooth((u-1.15-p[32+i]*.68)/1.05);
      const temp=heat-.19+.16*p[32+i];
      this.puff(drift+c*radius,height,s*radius,size,size*.90,temp,life);
      for(let j=0;j<4;j++) {
        const b=roll+j*1.53+p[32+i]*.82;
        const edge=radius+size*.74*Math.sin(b);
        const offset=size*(.37-j*.24);
        const r=size*(.39+.29*p[(i*4+j+8)%48]);
        this.puff(drift+c*edge-s*offset,height+size*.70*Math.cos(b),s*edge+c*offset,
          r,r*.94,temp+.12*Math.cos(b)+.10,life);
      }
    }
    // Air and sand displaced at ground level, behind the hot stem.
    if(u<.92)for(let i=0;i<9;i++) {
      const a=i*TAU/9, radius=9+33*rise(u*5);
      const r=(10+8*p[i])*rise(u*8);
      const alpha=smooth(u/.16)*(1-smooth((u-.26)/.66));
      this.puff(radius*Math.cos(a),5+9*u,radius*Math.sin(a)*.5,r,r*.64,-2,alpha*.56);
    }
  }

  private shape(t:number) {
    const u=t-RUPTURE;
    for(let i=0;i<2;i++) {
      const q=(t-(i ? .25 : .15))/.39;
      if(q<0||q>=1)continue;
      const d=this.side*(i?1:-1),r=15*rise(q*8);
      for(let j=0;j<5;j++){
        const angle=j*TAU/5+q*1.82;
        this.puff(d*(24+13*q)+r*.49*Math.cos(angle),63+19*q+r*.52*Math.sin(angle),j-2,
          r*.78,r*.75,1.04-1.03*q,1-smooth((q-.48)/.52));
      }
    }
    if(u>0&&u<2.92)this.billows(u);
    if(u>1) {
      for(let i=0;i<6;i++){
        const f=((u-1)*.58+i/6)%1;
        const a=this.phase[i]*6+u*.94;
        const x=this.wind*(3+15*f)+Math.sin(a)*6;
        const fade=smooth((u-1)/.47)*smooth((10.4-t)/1.5)*Math.sin(f*Math.PI);
        this.puff(x,12+57*f,Math.cos(a)*7,5+9*f,8+11*f,-.45,.13*fade);
      }
    }
  }

  private shade(u:number) {
    const {density,depth,thermal,seed}=this;
    const out=this.pixels.data;
    out.fill(0);
    const time=Math.max(0,u), fray=smooth((time-1)/1.38);
    const turbulence=2+3.55*smooth(time/.65)+9*fray;
    const core=smooth((time-.42)/.42), smoke=smooth((time-.86)/.94);
    const fade=smooth((time-1.23)/.45);
    for(let y=this.top;y<=this.bottom;y++) {
      const vapor=fade*smooth((y-BASE+82)/26);
      const lower=sat((BASE-y-52)/34);
      const fy=(y+time*39)*.055;
      for(let x=1,i=y*W+1;x<W-1;x++,i++) {
        if(density[i]<.0001)continue;
        const fx=x*.057+seed;
        const n=sample(noise,fx,fy), fine=sample(noise,fx*2.24,fy*2.36+time*.65);
        const sx=Math.min(W-2,Math.max(1,x+(n+.32*fine)*turbulence));
        const sy=Math.min(H-2,Math.max(1,y+(sample(noise,fx+24,fy+8)-.3*fine)*turbulence));
        const ix=Math.floor(sx),iy=Math.floor(sy),j=iy*W+ix,dx=sx-ix,dy=sy-iy;
        const d=lerp(lerp(density[j],density[j+1],dx),lerp(density[j+W],density[j+W+1],dx),dy);
        if(d<.024)continue;
        const heat=lerp(lerp(thermal[j],thermal[j+1],dx),lerp(thermal[j+W],thermal[j+W+1],dx),dy)/d;
        const nx=(depth[j-1]-depth[j+1])*.5,ny=(depth[j-W]-depth[j+W])*.5;
        const nz=1/Math.sqrt(nx*nx+ny*ny+1);
        const sun=sat((.44-.51*nx-.73*ny)*nz+.15+.14*fine);
        const shadow=sat(((depth[j-8*W-5]??-100)-depth[j]-2)/17);
        const light=sat(sun*.84+.14-shadow*.59);
        const rim=sat(1-d*4.7);
        const dark=.97+light*3.95-.6*rim+.65*n;
        // Heat shines through folds while the outer smoke cools and picks
        // up the same directional light as the armor and the desert.
        // Local concavity makes pockets of hotter gas visible in the
        // sheltered folds as the outer surface darkens.
        const cavity=sat((Math.max(depth[j-9]+depth[j+9],(depth[j-W*9]??-128)+(depth[j+W*9]??-128))-depth[j]*2)/21);
        const under=sat(ny*nz)*lower;
        const glow=heat+.64*(light-.5)+.09*shadow+.13*(1-nz)+.32*n+.13*fine-.105
          +core*(.23*cavity+.23*under-.13*light);
        const fire=smooth((glow+.025)/.24);
        const hot=7.1+Math.min(7.82,glow*7.35);
        const strength=heat< -1 ? 1.5+light*4.2 : dark;
        const sh=Math.max(0,Math.floor(strength*64))*3;
        const fl=Math.max(0,Math.floor(hot*64))*3;
        const alpha=smooth((d-.024)/(.064+smoke*.16))*(1-fray*.96);
        const ink=1-(1-smooth((d-.065)/.08))*(.63-.49*smoke);
        const k=i*4;
        out[k]=lerp(ramp[sh],ramp[fl],fire)*ink;
        out[k+1]=lerp(ramp[sh+1],ramp[fl+1],fire)*ink;
        out[k+2]=lerp(ramp[sh+2],ramp[fl+2],fire)*ink;
        out[k+3]=255*lerp(alpha*(heat < -1 ? .73 : 1),smooth((d-.024)/.18)*.55,vapor);
      }
    }
  }

  update(t:number) {
    if(t<.15)return;
    // Update at most once per rendered beat, and less often for the small
    // lingering plume. All motion comes from effect age, including replay.
    const frame=t<3.4?Math.floor(40*t):136+Math.floor((t-3.4)*18);
    if(frame===this.last)return;
    this.last=frame;
    this.density.fill(0);this.depth.fill(-128);this.thermal.fill(0);
    this.top=H;this.bottom=0;
    this.shape(t);
    this.shade(t-RUPTURE);
    this.tex.context.putImageData(this.pixels,0,0);
    this.tex.refresh();
    this.image.setVisible(t<10.4);
  }

  destroy() {
    this.image.destroy();
    this.tex.destroy();
  }
}
