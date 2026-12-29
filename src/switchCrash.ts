import type Phaser from 'phaser';
import type { Wreck } from './airRaid';
import { toScreen } from './iso';

type G=Phaser.GameObjects.Graphics;
type P={x:number;y:number};
const {cos,sin,PI}=Math;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));

// Local coordinates along the broken fuselage and across the wings.
// The wing spins away from its root, then stays where it bounced.
function debris(g:G,p:P,site:Wreck,t:number){
  const side=site.yaw<0?-1:1, angle=PI/4+site.yaw-.23*side;
  const scale=site.top ? .64 : 1;
  const local=(a:number,b:number,z=0)=>({
    x:p.x+scale*(a*cos(angle)-b*sin(angle)),
    y:p.y+scale*((a*sin(angle)+b*cos(angle))*.5-z)
  });
  const poly=(color:number,pts:P[],edge=false)=>{
    g.fillStyle(color).fillPoints(pts,true);
    if(edge)g.lineStyle(1.35,0x241b18).strokePoints(pts,true,true);
  };
  const ink=0x241e1e;
  g.fillStyle(0x261811,.4).fillEllipse(p.x,p.y,77*scale,38*scale);
  g.fillStyle(0x181312,.73).fillEllipse(p.x,p.y,48*scale,23*scale);
  for(let i=0;i<12;i++){
    const a=i*2.4+site.yaw,d=14+11*sin(i*17);
    const q=local(cos(a)*d,sin(a)*d);
    g.fillStyle(0x241610,.48).fillEllipse(q.x,q.y,scale*(10+i),scale*(5+i*.5));
  }
  // Blackened engine block, snapped nose fairing and one upright tail fin.
  const body=(a:number,b:number,z=0)=>local(a,b*side,z);
  poly(ink,[body(-19,-5),body(-7,-12),body(14,-6),body(20,1),body(7,7),body(-15,6)],true);
  poly(0x755b49,[body(-17,-4,5),body(-6,-7,7),body(7,-4,5),body(6,5,4),body(-15,5,4)],true);
  poly(0xb53f27,[body(-16,-3,5),body(-22,-4,15),body(-16,-4,15),body(-7,-3,6)],true);
  poly(0xddab70,[body(-22,-4,15),body(-16,-4,15),body(-14,-4,13),body(-21,-4,13)]);
  poly(0xdca565,[body(5,-5,6),body(12,-4,6),body(20,1,1),body(8,4,4),body(10,1,5)],true);
  poly(ink,[body(-12,-2,7),body(2,-4,7),body(4,1,6),body(-9,3,6)]);
  const f=clamp(t/.56),bounce=clamp((t-.56)/.19);
  const spin=side*(f*3.7-.5),z=4*(30*f*(1-f)+3*bounce*(1-bounce));
  const wing=(u:number,v:number)=>local(9*f+u*cos(spin)-v*sin(spin),
    side*(6+16*f+3*bounce)+u*sin(spin)+v*cos(spin),z+1);
  poly(0xce4829,[wing(-10,-6),wing(9,-5),wing(5,9),wing(-2,10),wing(-6,1)],true);
  for(const v of [2,5])poly(0xe7bc82,[wing(-5+v*.38,v),wing(7-v*.2,v),wing(6.6-v*.2,v+1.7),wing(-4.35+v*.38,v+1.7)]);
  // Fragments coast forward as they cool. Their last frame becomes permanent.
  for(let i=0;i<9;i++){
    const a=site.slot+i*2.4,d=19+(i*13)%25,u=clamp(t/(.4+i*.046));
    const q=local((10+d*cos(a))*u,d*sin(a)*u,4*u*(1-u)*(22+i*3));
    const b=a+u*7,x=cos(b)*(2+i%3),y=sin(b)*(2+i%3)*(.5+.5*(1-u));
    g.lineStyle(i%3===0?3:2,u<.55?0xffb044:i%3===0?0x792f20:ink).lineBetween(q.x-x,q.y-y,q.x+x,q.y+y);
  }
}

function fireball(g:G,p:P,t:number,seed:number){
  const {x,y}=p;
  if(t<.5){
    const f=t/.5,r=54*(1-(1-f)**3);
    g.fillStyle(0xff8c2e,.36*(1-f)).fillEllipse(x,y,2*r,r);
    g.lineStyle(4-3*f,0xffdf90,.9*(1-f)).strokeEllipse(x,y,2*r,r);
    for(let i=0;i<17;i++){
      const a=seed+i*2.4,u=clamp(t/(.27+.013*i)),len=40+(i*17)%39;
      const dx=cos(a)*len,dy=sin(a)*len*.46;
      const arc=(k:number)=>y+dy*k-(25+i%5*8)*4*k*(1-k);
      const tail=Math.max(0,u-.16);
      g.lineStyle(2.1,i%3?0xffb137:0xfff6b1,1-u**4).lineBetween(x+dx*tail,arc(tail),x+dx*u,arc(u));
    }
  }
  // The outer lobes turn to rising smoke while the core is still bright.
  for(let i=0;i<10;i++){
    const f=clamp((t-.018*(i%4))/(1.1+(i%4)*.21));
    if(!f||f===1)continue;
    const a=seed+2.4*i,spread=Math.min(1,8*f);
    const u=x+cos(a)*(13+i)*spread+f*13,v=y+sin(a)*9*spread-6-f*(32+i*3);
    const r=(10+i%4*2)*spread*(1+.52*f);
    g.fillStyle(i%2?0x463532:0x322927,.82*(1-f*f)).fillCircle(u,v,r);
    if(f<.38){
      const h=1-(f/.38)**2;
      g.fillStyle(0xe44812,h).fillCircle(u,v+2,r);
      g.fillStyle(0xff9c21,h).fillCircle(u-1,v+4,r*.76);
      g.fillStyle(0xffed94,h*h).fillCircle(u-2,v+6,r*.5);
    }
  }
  if(t<.42){
    const h=1-t/.42;
    g.fillStyle(0xff9716,.34*h).fillCircle(x,y-9,44);
    g.fillStyle(0xffcb43,h).fillCircle(x,y-8,26*h);
    g.fillStyle(0xfff9d7,h).fillCircle(x,y-8,19*h);
  }
  const ember=clamp((4-t)/2.8)*clamp((t-.29)/.28);
  for(let i=0;i<3&&ember>0;i++){
    const a=seed+2.4*i,u=x+cos(a)*7,v=y+sin(a)*3-4;
    const r=ember*(4+sin(t*17+i));
    g.fillStyle(0xff6421,.64*ember).fillEllipse(u,v,r*2,r*3);
    g.fillStyle(0xffda5a,ember).fillCircle(u,v+1,r*.5);
  }
}

// One pair of layers per D7. Reuse on retry and stop rebuilding settled debris.
export class SwitchCrash{
  private site?:Wreck;
  private age=-1;
  constructor(private base:G,private fx:G){}
  draw(site:Wreck|undefined,time:number){
    const t=site?time-site.time:-1;
    if(!site||t<0){
      if(this.site){this.base.clear();this.fx.clear();this.site=undefined;}
      return;
    }
    const same=site===this.site;
    if(same&&(t===this.age||t>=4&&this.age>=4))return;
    const foot=toScreen(site.x,site.y),p={x:foot.x,y:foot.y-site.top};
    if(!same||this.age<.8||t<.8){
      this.base.clear().setDepth(site.top?foot.y+40:-61);
      debris(this.base,p,site,t);
    }
    this.fx.clear().setDepth(foot.y+(site.top?41:0));
    if(t<4)fireball(this.fx,p,t,site.slot+site.yaw*13);
    this.site=site;this.age=t;
  }
}
