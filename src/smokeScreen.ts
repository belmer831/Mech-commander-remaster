import Phaser from 'phaser';
import {BillowField, billowNoise as noise} from './billowField';
import {toScreen, HW} from './iso';
import {rng} from './map';
import {SMOKE, type Sim, type Unit} from './sim';

type Cloud=Sim['smokes'][number];
const W=208,H=162, BASE=114, R=68, TAU=Math.PI*2;
const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const smooth=(n:number)=>{n=clamp(n);return n*n*(3-2*n)};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
let serial=0;

// Cool folds and sunlit edges in the same broad bands as the reactor smoke.
const colors=[[63,70,81],[83,92,104],[101,113,123],[119,132,142],[156,168,173],
              [192,200,199],[220,222,213],[239,235,219]];
const ramp=Uint8Array.from({length:3*512},(_,i)=>{
  const f=i/192, j=Math.floor(f);
  return mix(colors[j][i%3],colors[Math.min(j+1,7)][i%3],smooth((f-j-.18)/.64));
});

// A ground-hugging radial release. All phases are sampled from the lifetime
// of the actual obstruction so overlapping casts, pause and restored saves agree.
export class SmokeScreen extends BillowField {
  private texture:Phaser.Textures.CanvasTexture;
  private pixels:ImageData;
  private image:Phaser.GameObjects.Image;
  private shade:Phaser.GameObjects.Image;
  private phase:number[];
  private last=-1;
  private scale:number;
  private center:{x:number;y:number};
  constructor(private scene:Phaser.Scene, readonly cloud:Cloud) {
    super(W,H,BASE);
    const seed=Math.floor(cloud.x*617+cloud.y*1349);
    this.phase=Array.from({length:96},rng(seed));
    this.scale=cloud.r*HW*Math.SQRT2/R;
    this.center=toScreen(cloud.x,cloud.y);
    const {x,y}=this.center;
    this.texture=scene.textures.createCanvas('warden-smoke-'+(++serial),W,H)!;
    this.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.pixels=this.texture.context.createImageData(W,H);
    this.image=scene.add.image(x,y,this.texture.key).setName('warden-smoke')
      .setOrigin(.5,BASE/H).setScale(this.scale).setDepth(y+R*this.scale*.5);
    this.shade=scene.add.image(x+4,y+3,'shadow').setDepth(-49).setAlpha(0);
  }

  private rolls(t:number, release:number) {
    const p=this.phase, drift=release*release*12, lift=release*14;
    // A quick skirt pushes along the ground before the denser banks roll over it.
    const front=1-Math.exp(-8*(t+.04)), fill=1-Math.exp(-4*(t+.03));
    const r=R*front;
    this.puff(0,5,0,r*.95,r*.49,0,1-.86*release);
    for(let i=0;i<16;i++){
      const a=TAU*(i+p[i]*.45)/16, c=Math.cos(a), s=Math.sin(a);
      const d=r*(.83+.036*Math.sin(t*2.1+i*8));
      const size=front*(12+p[i+16]*8);
      const pulse=Math.exp(-3*t);
      this.puff(d*c+drift*.5,3+lift*.25+3*Math.sin(a*3+t)+5*pulse,d*s,
        size,size*(.56+.21*pulse),0,(.56+.38*pulse)*(1-.87*release));
    }
    // Staggered eddies turn around a horizontal axis, feeding small curls
    // from the outside of each bank up and back toward the center.
    for(let i=0;i<13;i++) {
      const inner=i>=9, a=(inner ? (i-9)/4 : i/9)*TAU+p[i]*.28+.13*Math.sin(t*.72+i);
      const c=Math.cos(a),s=Math.sin(a), phase=p[32+i]*TAU;
      const roll=t*(1.34+p[i]*.76)+phase;
      const spread=1-Math.exp(-Math.max(0,t+.055-p[i]*.09)*(inner?6:5));
      const d=((inner?16:43)+4*Math.sin(roll))*spread;
      const size=(inner?27:21)+p[48+i]*7+2.6*Math.sin(roll*.8);
      const radius=size*spread*(1-release*.22);
      const h=(inner?29:15)*fill+fill*(6*Math.cos(roll)+p[i+16]*9)+lift;
      const x=drift+4*Math.sin(t*.83+phase)+release*(4+12*p[i]);
      const life=1-smooth((release-.18*p[i])/.9);
      this.puff(x+c*d,h,s*d,radius,radius*.89,0,life);
      for(let j=0;j<4;j++) {
        const b=roll+j*1.57;
        const reach=d+radius*.71*Math.sin(b), tangent=radius*(.54-.34*j);
        const rt=radius*(.36+.27*p[32+4*i+j]);
        this.puff(x+c*reach-s*tangent,h+radius*.62*Math.cos(b),s*reach+c*tangent,
          rt,rt*.91,0,life*.94);
      }
    }
    // Thin sheared wisps have separate lifetimes and follow a shared wind.
    for(let i=0;i<15;i++){
      const f=(p[60+i]+t*(.36+.16*p[i]))%1;
      const a=TAU*i/15, d=47+9*Math.sin(i*12);
      // Keep translucent wisps behind the bank so they never stamp a
      // hard shadow on the dense surface. Project back to the same height.
      const size=(7+9*f)*fill;
      this.puff(Math.cos(a)*d+f*f*19+drift,10+46*f+lift-25,Math.sin(a)*d-50,
        size*1.2,size*.77,0,.20*Math.sin(f*Math.PI)**2*fill*fill*(1-release));
    }
  }

  private light(t:number,release:number) {
    const out=this.pixels.data, D=this.density, Z=this.depth;
    out.fill(0);
    const eddy=8+release*7, phase=this.phase[0]*80;
    const opacity=1-smooth((t-SMOKE.duration+.18)/.18);
    for(let y=this.top;y<=this.bottom;y++){
      const v=y*.074+t*1.36;
      for(let x=1,i=y*W+1;x<W-1;x++,i++){
        if(D[i]<.0001)continue;
        const u=x*.072+phase-t*.41;
        const n=noise(u,v), fine=noise(u*2.6,v*2.35-t*.37);
        const sx=Math.max(1,Math.min(W-2,x+eddy*(n+.4*fine)));
        const sy=Math.max(1,Math.min(H-2,y+eddy*(noise(u+17,v+4)-.36*fine)));
        const a=Math.floor(sx),b=Math.floor(sy),j=b*W+a;
        const den=mix(mix(D[j],D[j+1],sx-a),mix(D[j+W],D[j+W+1],sx-a),sy-b);
        if(den<.012)continue;
        const nx=(Z[j-1]-Z[j+1])*.5,ny=(Z[j-W]-Z[j+W])*.5;
        const sun=clamp((.51-.56*nx-.77*ny)/Math.sqrt(1+nx*nx+ny*ny)+.24);
        const shadow=clamp(((Z[j-W*7-5]??-128)-Z[j])/13);
        const foot=smooth((y-BASE+22)/50);
        const light=clamp(.255+.565*sun-.15*shadow-.17*foot+.16*n+.08*fine);
        const k=Math.floor(light*511)*3, o=i*4;
        const edge=smooth(Math.min(x,W-1-x,y,H-1-y)/10);
        const alpha=(1-Math.exp(-den*4.3))*.934*opacity*edge;
        out[o]=ramp[k];out[o+1]=ramp[k+1];out[o+2]=ramp[k+2];out[o+3]=255*alpha;
      }
    }
  }

  // Leave friendly chassis legible through the cloud without uncovering
  // anything hidden by the simulation's visibility rules.
  private reveal(u:Unit) {
    const q=toScreen(u.x,u.y), k=this.scale;
    const cx=W/2+(q.x-this.center.x)/k, cy=BASE+(q.y-this.center.y-31)/k;
    if(cx < -32 || cx>W+32 || cy < -40 || cy>H+40)return;
    const data=this.pixels.data;
    for(let y=Math.max(0,Math.floor(cy-41));y<Math.min(H,cy+41);y++){
      const dy=(y-cy)/41;
      for(let x=Math.max(0,Math.floor(cx-31));x<Math.min(W,cx+31);x++){
        const dx=(x-cx)/31;
        data[(y*W+x)*4+3]*=.35+.65*smooth((dx*dx+dy*dy-.18)/.82);
      }
    }
  }

  update(age:number, allies:readonly Unit[]) {
    const t=Math.max(0,age), release=clamp((t-SMOKE.duration+1.65)/1.65);
    const frame=Math.floor(t*40);
    if(frame===this.last)return;
    this.last=frame;
    this.clearField();
    this.rolls(t,release);
    this.light(t,release);
    for(const unit of allies)if(unit.alive&&!unit.rise&&!unit.jump)this.reveal(unit);
    this.texture.context.putImageData(this.pixels,0,0);
    this.texture.refresh();
    const width=R*this.scale*2.58*(1-Math.exp(-7*t));
    this.shade.setDisplaySize(width,width*.5).setAlpha(.58*(1-release));
  }
  destroy() {
    this.image.destroy();
    this.shade.destroy();
    if(this.scene.textures.exists(this.texture.key))this.scene.textures.remove(this.texture.key);
  }
}
