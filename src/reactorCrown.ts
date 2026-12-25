import type Phaser from 'phaser';
import { RUPTURE } from './reactorChoreography';

export type LegacyFrames=Pick<typeof import('./reactorCel'),'CEL_FRAME_TIMES'|'CEL_DURATION'>;
const clamp = (x:number) => Math.max(0,Math.min(x,1));
const ease = (x:number) => 1-(1-clamp(x))**3;
const IMAGE = 'reactor-studies';

// The support column, cap, and shed curls rise on separate clocks. Keep the
// foot of the column planted at the torn hull even as the chassis folds.
export class ReactorCrown {
  private jet: Phaser.GameObjects.Graphics;
  private lobes: Phaser.GameObjects.Image[];
  private smoke: Phaser.GameObjects.Image[];
  constructor(scene:Phaser.Scene, private x:number, private y:number,
              private cap:Phaser.GameObjects.Image|undefined, private wind:number, private frames?:LegacyFrames, private size=1) {
    this.cap?.setFlipX(wind<0);
    this.jet=scene.add.graphics().setDepth(y+126).setPosition(x*(1-size),y*(1-size)).setScale(size);
    const sprite=(frame:number,depth:number) => scene.add.image(x,y,IMAGE,frame)
      .setVisible(false).setDepth(y+depth);
    this.lobes=cap?[sprite(0,123),sprite(0,123),sprite(15,127)]:[];
    this.smoke=cap?[sprite(15,50),sprite(15,51),sprite(15,52)]:[];
  }

  update(t:number,ground:Phaser.GameObjects.Graphics) {
    const {x,y,wind,cap}=this;
    const g=this.jet.clear(), u=t-RUPTURE;
    if(u<0) {
      // Two bright vents appear through the armor before the guns tear free.
      for (const d of [-1,1]) {
        const glow=(.56+.44*Math.cos(48*t+d)) * clamp(t/.035);
        const a=x+d*10, b=y-65;
        g.lineStyle(4,0xff4b17,glow).lineBetween(a,b,a+d*7,b-8);
        g.lineStyle(1.6,0xfff9ce,glow).lineBetween(a,b,a+d*7,b-8);
      }
      return;
    }

    if(this.size!==1)ground.save().translateCanvas(x,y).scaleCanvas(this.size,this.size).translateCanvas(-x,-y);
    const burn=clamp(u/.23);
    ground.fillStyle(0x352623,.37*burn).fillEllipse(x,y+2,111,52);
    for(let i=0;i<14;i++) {
      const a=2.4*i+wind, r=43+Math.cos(i*4)*20;
      ground.fillStyle(0x241f1a,.34*burn).fillTriangle(x-10,y+3,x+10,y-3,x+Math.cos(a)*r,y+Math.sin(a)*r*.57);
    }
    ground.fillStyle(0x1c1716,.68*burn).fillEllipse(x,y,75,39);
    if(u<.32) {
      const q=u/.32, radius=24+101*ease(q);
      ground.lineStyle(5-4*q,0x682d21,.68*(1-q)).strokeEllipse(x,y,radius*2,radius);
      ground.lineStyle(3-2*q,0xffe7a5,1-q).strokeEllipse(x,y,radius*2,radius);
    }

    if(this.size!==1)ground.restore();
    // A short, white-hot spike opens the cap. Rip away the outer edges
    // first, then narrow the stem as the jet cools.
    if(cap && u<.83) {
      const lift=ease(u/.29), heat=1-clamp((u-.29)/.54);
      const bottom=y-51+32*ease(u/.66), top=y-77-43*lift;
      const width=6+9*heat, lean=wind*4+Math.sin(19*u)*3;
      const tongue=(k:number,color:number,alpha:number)=>{
        const w=width*k, h=(bottom-top)*k;
        const pts=[[0,0],[-w,-h*.37],[-w*.48,-h*.31],[-w*1.55,-h*.74],
          [-w*.36,-h*.62],[lean,-h],[w*.48,-h*.63],[w*1.31,-h*.79],
          [w*.46,-h*.41],[w*.65,-h*.46]];
        g.fillStyle(color,alpha).fillPoints(pts.map(([a,b])=>({x:x+a,y:bottom+b})),true);
      };
      tongue(1,0xb02f1a,heat*.98);
      tongue(.78,0xff8b1c,heat);
      tongue(.57,0xffdf58,heat);
      tongue(.42,0xfffbe1,heat**2);
    }
    // Read the luminous crown for a beat, then each rim rolls past the
    // hot center. The smoke keeps rising after the fuel cuts out.
    const c=(u-.065)*(1+.095*wind);
    if(cap && this.frames && c>=0 && c<this.frames.CEL_DURATION) {
      const {CEL_FRAME_TIMES}=this.frames;
      let frame=0;
      while(frame+1<CEL_FRAME_TIMES.length && c>=CEL_FRAME_TIMES[frame+1]) frame++;
      const size=90+65*ease(c/.52)+6*clamp(c/1.1);
      const drift=wind*17*clamp((c-.47)/1.85);
      cap.setFrame(frame).setRotation(wind*.065*ease(c/.52)).setPosition(x+drift,y-45-12*ease(c/.55)-14*clamp(c/2))
         .setDisplaySize(size,size*.90).setAlpha(1-clamp((c-1.87)/.58));
    } else cap?.setAlpha(0);
    this.lobes.forEach((image,i)=>{
      const side=i===0?-1:1;
      const q=(u-[.18,.235,.94][i]+side*wind*.048)/[1.15,.99,1.52][i];
      image.setVisible(q>=0&&q<1);
      if(!image.visible)return;
      const late=i===2, roll=Math.sin(q*Math.PI);
      const size=late ? 26+26*roll : 19+45*ease(q/.66);
      const dx=late ? wind*(6+33*q) : side*(17+31*ease(q/.75)+9*q);
      const h=late ? 67+89*q : 82+35*ease(q/.76)+8*roll+16*q;
      image.setFrame(late||q>.72?15:Math.min(3,Math.floor(q*5)))
        .setFlipX(side<0).setDisplaySize(size,size*.87).setPosition(x+dx,y-h)
        .setRotation(side*(q*1.23-.24)).setAlpha(Math.min(1,roll*1.85)*(late?.65:.97));
    });

    if(t<1.05 || t>10.5) return;
    const fade=clamp((t-1.05)/.6)*clamp((10.4-t)/1.2);
    this.smoke.forEach((image,i)=>{
      const q=((t-1.05)/1.65+i/3)%1;
      const size=13+28*q;
      image.setVisible(fade>0).setPosition(x+wind*(4+17*q)+4*Math.sin(q*6), y-16-54*q)
        .setAlpha(fade*Math.sin(Math.PI*q)*.62).setDisplaySize(size,size*1.25)
        .setRotation(wind*q*.55);
    });
    for(let i=0;i<9;i++) {
      const q=(t*(.58+i*.053)+i*.39)%1;
      const dx=18*Math.cos(i*2.4);
      g.fillStyle(0xff5021,fade*(.55+.4*Math.sin(i+t*13))).fillEllipse(x+dx,y-11+dx*.22,4,2.4);
      g.fillStyle(i%2?0xff9725:0xffe693,fade*(1-q)).fillRect(x+dx+wind*q*10,y-12-35*q,1.8,2.3);
    }
  }

  destroy() {
    this.jet.destroy();
    [...this.lobes,...this.smoke].forEach(i=>i.destroy());
  }
}
