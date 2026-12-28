import Phaser from 'phaser';
import { toScreen } from './iso';
import { DT, type Unit, type Proj } from './sim';
import { SLIDE_TIME, type Slip } from './evade';

type Wake = {head:number; start:number; slide:Slip; u:Unit};
type Credit = {start:number; u:Unit; shell:Proj; jets:boolean; text:Phaser.GameObjects.Text};

// The jet wake follows the ground. All animation samples the simulation clock,
// so a tactical pause preserves the distance between the shell and the mech.
export class EvadeFX {
  private wakes:Wake[]=[];
  private calls:Credit[]=[];
  private wake:Phaser.GameObjects.Graphics;
  private ink:Phaser.GameObjects.Graphics;
  constructor(private scene:Phaser.Scene) {
    this.wake=scene.add.graphics().setDepth(90002);
    this.ink=scene.add.graphics().setDepth(245000);
  }
  thrust(u:Unit,slide:Slip,start:number) { this.wakes.push({head:0,start,u,slide}); }
  miss(u:Unit,shell:Proj,jets:boolean,start:number) {
    // One callout per volley, with priority for a deliberate jet burn.
    const prev=this.calls.find(c=>c.u===u);
    if(prev) {
      if(!jets)return;
      prev.text.destroy();
      this.calls.splice(this.calls.indexOf(prev),1);
    }
    const text=this.scene.add.text(0,0,jets?'EVADED':'NEAR MISS',{
      fontFamily:'"Chakra Petch", system-ui, sans-serif',fontStyle:'bold italic',
      fontSize:jets?'34px':'26px',color:jets?'#defff2':'#d2f5ff',padding:{right:8}
    }).setOrigin(.5).setDepth(245001);
    this.calls.push({start,u,shell,jets,text});
  }
  draw(time:number,zoom:number,alpha:number) {
    const position=(u:Unit)=>toScreen(u.px+(u.x-u.px)*alpha,u.py+(u.y-u.py)*alpha);
    const g=this.wake.clear(), ink=this.ink.clear();
    for(let i=this.wakes.length-1;i>=0;i--) {
      const {slide:j,start,u}=this.wakes[i],age=time-start;
      if(age>SLIDE_TIME+DT+.35 || !u.alive){this.wakes.splice(i,1);continue;}
      const a=toScreen(j.sx,j.sy), b=toScreen(j.sx+j.dx,j.sy+j.dy);
      const len=Math.hypot(b.x-a.x,b.y-a.y), dx=(b.x-a.x)/len,dy=(b.y-a.y)/len;
      // Follow the rendered chassis, including a burn cut short by a new obstacle.
      const wake=this.wakes[i], foot=position(u);
      if(age<=SLIDE_TIME+DT) {
        const along=(foot.x-a.x)*dx+(foot.y-a.y)*dy;
        wake.head=Math.max(wake.head,Math.min(len,along));
      }
      const head=wake.head, burn=Math.min(1,age/SLIDE_TIME);
      const power=Math.min(1,(1-burn)*2.15);
      // Sand rises behind the skids only after each patch of terrain is crossed.
      const count=Math.ceil(len/6);
      for(let n=0;n<=count;n++){
        const f=n/count;
        if(f*len>head)break;
        const t=age-DT-SLIDE_TIME*(1-Math.sqrt(1-f));
        if(t<0 || t>=.35)continue;
        const r=(3+24*t)*(1+.3*Math.cos(n*23)),d=len*f-30*t;
        const x=a.x+d*dx+Math.sin(n*43)*32*t,y=a.y+d*dy+Math.cos(n*17)*23*t;
        g.fillStyle(n%2?0xdfa560:0xffdea0,.64*(1-t/.35)).fillEllipse(x,y,r*2.4,r*1.25);
      }
      // Flare immediately at ignition. Taper the exhaust before the feet settle.
      if(power>0 && (u.slip===j || age<=DT))for(const sign of [-1,1]) {
        const x=a.x+dx*(head-8)-sign*dy*7,y=a.y+dy*(head-8)+sign*dx*7-15;
        const tail=(28+Math.min(53,head*.72))*power;
        for(const [rad,color,opacity,reach] of [[10,0x059ac6,.34,1.2],[5.5,0x49f6ff,.97,1],[3.2,0xf8ffff,1,.68]]) {
          const r=rad*Math.sqrt(power);
          g.fillStyle(color,opacity*power).fillTriangle(x+r*dy,y-r*dx,x-r*dy,y+r*dx,x-dx*tail*reach,y-dy*tail*reach);
        }
        g.fillStyle(0xfaffff,power).fillCircle(x,y,(4+4*Math.max(0,1-age/.1))*power);
      }
    }
    for(let i=this.calls.length-1;i>=0;i--){
      const {start,u,shell,jets,text}=this.calls[i], age=time-start;
      const life=jets?1.15:.88;
      if(age>=life || !u.alive){text.destroy();this.calls.splice(i,1);continue;}
      const hit=toScreen(shell.tx,shell.ty),pos=position(u);
      if(age<.52) {
        const t=age/.52, r=9+24*Math.sqrt(t);
        g.lineStyle(2,0xffd494,.85*(1-t)).strokeEllipse(hit.x,hit.y,2*r,r);
        for(let j=0;j<11;j++) {
          const a=2.4*j, d=(j%4+3)*9*Math.sqrt(t);
          const x=hit.x+Math.cos(a)*d,y=hit.y+.5*Math.sin(a)*d-(12+j%3*8)*4*t*(1-t);
          g.lineStyle(2,0xffedb0,1-t*t).lineBetween(x,y,x-4*Math.cos(a),y-3);
        }
      }
      const alpha=Math.min(1,(life-age)/.24);
      const scale=(1+(jets ? .25 : .10)*Math.max(0,1-age/.13))/zoom;
      const x=pos.x, y=pos.y+21+(18+5*age)*scale;
      const h=(jets?12:10)*scale,w=(text.width/4+(jets?18:9))*scale;
      const c=jets?0x5effc7:0x8adfff;
      ink.fillStyle(0x08191f,.95*alpha).beginPath().moveTo(x-w+6*scale,y-h)
        .lineTo(x+w+4*scale,y-h).lineTo(x+w-3*scale,y+h).lineTo(x-w-3*scale,y+h).closePath().fillPath();
      ink.lineStyle(2*scale,c,alpha).lineBetween(x-w-3*scale,y+h,x+w-3*scale,y+h);
      if(jets)for(let j=0;j<2;j++){
        const l=x-w+(7+j*5)*scale;
        ink.beginPath().moveTo(l,y-5*scale).lineTo(l+4*scale,y).lineTo(l,y+5*scale).strokePath();
      }
      text.setPosition(x+(jets?8:1)*scale,y).setScale(scale/2).setAlpha(alpha);
    }
  }
}
