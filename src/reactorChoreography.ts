import Phaser from 'phaser';
import {BASTION_FRAGMENTS,type Piece} from './bastionFracture';

export type Study='cookoff'|'vortex'|'rupture'|'classic';
export const STUDY_LABELS:Record<Study,string>={
  cookoff:'A · Chain reaction',vortex:'B · Rolling vortex',rupture:'C · Graphic rupture',classic:'V4 · Mushroom'
};
export const RUPTURE = .35;
export type Sequence = Study | 'reactor';
export type Wave={at:number;parts:readonly Piece[];force:number;up:number;ox:number;oz:number;sparks:number;chips:number;};
const named=(re:RegExp)=>BASTION_FRAGMENTS.filter(p=>re.test(p.name));
const other=(...sets:readonly Piece[][])=>BASTION_FRAGMENTS.filter(p=>!sets.some(s=>s.includes(p)));
const left=named(/^left (gun|signal|upper)|^missile rack casing/);
const right=named(/^right (gun|signal|upper)|^missile rack cells/);
const feet=named(/knee|foot|lower spar/);
const core=other(left,right,feet);
const roof=named(/crown|hull|missile/);
const rest=other(roof,feet);
export const WAVES:Record<Sequence,readonly Wave[]>={
  reactor:[
    {at:0,parts:[],force:.36,up:.58,ox:0,oz:53,sparks:16,chips:0},
    {at:.15,parts:left,force:.98,up:.96,ox:-25,oz:54,sparks:33,chips:5},
    {at:.25,parts:right,force:1.04,up:1,ox:25,oz:54,sparks:37,chips:5},
    {at:RUPTURE,parts:core,force:1.15,up:1.26,ox:0,oz:50,sparks:106,chips:12},
    {at:.54,parts:feet,force:.55,up:.54,ox:0,oz:14,sparks:23,chips:4},
  ],
  cookoff:[
    {at:0,parts:left,force:.88,up:.74,ox:-24,oz:44,sparks:40,chips:6},
    {at:.145,parts:right,force:.94,up:.85,ox:24,oz:41,sparks:48,chips:6},
    {at:.32,parts:core,force:1.16,up:1.28,ox:0,oz:49,sparks:102,chips:12},
    {at:.49,parts:feet,force:.64,up:.55,ox:0,oz:16,sparks:32,chips:5},
  ],
  vortex:[
    {at:0,parts:roof,force:.82,up:1.45,ox:0,oz:52,sparks:84,chips:12},
    {at:.13,parts:rest,force:1.0,up:1.05,ox:0,oz:36,sparks:68,chips:10},
    {at:.32,parts:feet,force:.7,up:.75,ox:0,oz:17,sparks:26,chips:4},
  ],
  rupture:[
    {at:0,parts:BASTION_FRAGMENTS,force:1.38,up:1.2,ox:0,oz:39,sparks:150,chips:25},
    {at:.095,parts:[],force:1.2,up:.9,ox:0,oz:38,sparks:42,chips:4},
  ],
  classic:[{at:0,parts:BASTION_FRAGMENTS,force:1,up:1,ox:0,oz:39,sparks:176,chips:24}],
};
type Pulse={at:number;duration:number;x:number;y:number;size:number;row:number;rotation:number;rise:number;drift:number;growth:number;single?:number;};
const p=(at:number,duration:number,x:number,y:number,size:number,row:number,rotation:number,rise:number,drift:number,growth:number,single?:number):Pulse=>
  ({at,duration,x,y,size,row,rotation,rise,drift,growth,single});
const PULSES:Record<Exclude<Sequence,'classic'>,readonly Pulse[]>={
  reactor:[
    p(.15,.34,-25,-63,51,0,-.20,12,-11,1.25),
    p(.25,.32,25,-63,54,0,.16,10,12,1.24),
    p(RUPTURE,.215,0,-60,151,2,-.12,9,0,1.16),
    p(.46,.58,0,-8,95,3,0,3,2,1.37,14),
    p(.89,.62,1,-4,61,3,.06,2,5,1.3,14),
  ],
  cookoff:[
    p(0,.53,-20,-48,72,0,-.13,11,-13,1.35),
    p(.145,.58,24,-43,79,0,.16,14,17,1.33),
    p(.32,.82,0,-46,110,0,-.05,24,-2,1.50),
    p(.43,.64,-17,-54,64,0,-.18,22,-13,1.35),
    p(.49,.48,12,-18,58,0,.32,5,14,1.25),
    p(.68,1.28,-14,-76,63,3,-.28,43,-15,1.25,15),
    p(.79,1.14,14,-64,58,3,.3,37,15,1.2,15),
    p(.56,.75,0,-4,105,3,0,4,3,1.15,14),
  ],
  vortex:[
    p(0,.62,0,-43,110,1,-.13,30,0,1.30),
    p(.08,.80,-18,-47,77,1,-.7,33,-30,1.44),
    p(.15,.83,21,-49,84,1,.7,42,30,1.4),
    p(.61,1.20,-13,-87,76,3,-.38,43,-13,1.27,13),
    p(.77,1.16,13,-83,74,3,.35,51,19,1.3,15),
    p(.38,.74,0,-6,94,3,0,3,0,1.25,14),
  ],
  rupture:[
    p(0,.31,0,-42,150,2,-.10,8,0,1.20),
    p(.04,.27,0,-40,138,2,.63,1,0,1.08),
    p(.13,.5,-38,-58,70,0,-.25,5,-23,1.18),
    p(.16,.45,34,-55,66,0,.24,7,24,1.16),
    p(.33,.74,0,-48,84,3,-.1,28,1,1.14,15),
    p(.06,.66,0,-4,122,3,0,0,0,1.5,14),
  ],
};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export class ChoreographyVisual {
  private sprites:{pulse:Pulse;image:Phaser.GameObjects.Image}[];
  side=1;
  constructor(scene:Phaser.Scene,private x:number,private y:number,private study:Exclude<Sequence,'classic'>) {
    this.sprites=PULSES[study].map(pulse=>({pulse,image:scene.add.image(x,y,'reactor-studies',0)
      .setDepth(y+120).setVisible(false).setName('study-pulse')}));
  }
  update(t:number,g:Phaser.GameObjects.Graphics) {
    const {x,y,study}=this;
    for(const {pulse:p,image:i} of this.sprites){
      const q=(t-p.at)/p.duration;
      if(q<0||q>=1){i.setVisible(false);continue;}
      const frame=p.single??p.row*4+Math.min(3,Math.floor(q*4.25));
      const grow=(study==='rupture'||study==='reactor')&&p.row===2?Math.min(1,q*10):1-Math.exp(-q*5);
      const s=p.size*(.52+(p.growth-.52)*grow);
      const drift=study==='vortex'?Math.sin(q*Math.PI*.8)*p.drift:q*p.drift;
      i.setVisible(true).setFrame(frame).setPosition(x+(p.x+drift)*this.side,y+p.y-p.rise*q)
        .setRotation(p.rotation*this.side+(study==='vortex'?.6*q:0)).setDisplaySize(s,s)
        .setAlpha(1-clamp((q-.69)/.31));
    }
    if(study==='vortex'){
      // Curved bands roll away from the core: wide in depth, flat near the floor.
      for(let j=0;j<3;j++){
        const q=(t-j*.08)/.52;if(q<0||q>=1)continue;
        const size=13+76*(1-(1-q)**2.5),alpha=(1-q)**1.2;
        const points:{x:number;y:number}[]=[];
        for(let a=0;a<24;a++){
          const angle=(a/23)*Math.PI*1.53+t*2.2+j*2.1;
          points.push({x:x+Math.cos(angle)*size,y:y-28-j*10+Math.sin(angle)*size*.57});
        }
        g.lineStyle(2.7*(1-q)+.9,0x4a241c,alpha*.75).strokePoints(points);
        g.lineStyle(1.45*(1-q)+.6,0xffd18a,alpha*.95).strokePoints(points);
      }
    }
    if(study==='rupture'&&t<.30){
      // Deliberately graphic pressure ring with a serrated silhouette, not a soft glow.
      const q=t/.30,r=22+132*(1-(1-q)**3),alpha=(1-q)**1.3;
      const pts=Array.from({length:32},(_,j)=>{const a=j*Math.PI/16,rr=r*(j%2?.91:1);
        return{x:x+Math.cos(a)*rr,y:y-15+Math.sin(a)*rr*.62};});
      g.lineStyle(5.2*(1-q)+.8,0x3a2824,alpha).strokePoints(pts,true);
      g.lineStyle(2.5*(1-q)+.8,0xffdf91,alpha).strokePoints(pts,true);
    }
    if(study==='cookoff'){
      for(const w of WAVES.cookoff){
        const q=(t-w.at)/.23;if(q<0||q>=1)continue;
        const cx=x+w.ox*this.side,cy=y-w.oz,alpha=1-q,rad=14+32*q;
        for(let j=0;j<7;j++){
          const a=j*2.39996+w.at*4;
          g.lineStyle(1.8*(1-q)+.5,0xfff0be,alpha).lineBetween(cx+Math.cos(a)*rad*.45,cy+Math.sin(a)*rad*.45,cx+Math.cos(a)*rad,cy+Math.sin(a)*rad);
        }
      }
    }
  }
  destroy(){this.sprites.forEach(s=>s.image.destroy());}
}
