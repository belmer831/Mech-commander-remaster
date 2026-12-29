// Crossing victory shot. The aircraft, its shadow and the hoist share the
// same projected hardpoints. Only the rendered pose of the rescued mech moves.
import type Phaser from 'phaser';
import type { World } from './world';
import { toScreen } from './iso';
import { sfx } from './sound';

type G=Phaser.GameObjects.Graphics;
type P=[number,number,number];
type XY={x:number,y:number};
const {cos,sin,PI}=Math;
const full=PI*2;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
function ease(t:number,a:number,b:number){
  const v=clamp((t-a)/(b-a));
  return v*v*(3-2*v);
}
const ink=0x16232b,metal=0x485b60,top=0xe1d8be,orange=0xe98135;
const duration=5.8;
function face(g:G,points:XY[],colour:number,edge=1.3,alpha=1){
  g.fillStyle(colour,alpha).fillPoints(points,true);
  if(edge)g.lineStyle(edge,ink,alpha).strokePoints(points,true,true);
}
function beacon(g:G,p:XY,c:number,r:number){
  for(const [k,a] of [[3,.13],[1.6,.45],[1,1],[.5,1]])
    g.fillStyle(k<1?0xfff9dc:c,a).fillCircle(p.x,p.y,r*k);
}

// Twin duct heavy lift. Local X runs forward, Y starboard, Z up.
// Draw the far boom, keel and near boom in that order throughout the bank.
function transport(g:G,ground:G,o:XY,height:number,t:number,bank:number,pitch:number){
  const yaw=.52+bank*.65;
  const project=([x,y,z]:P,shadow=false)=>{
    const side=y*cos(bank)-z*sin(bank),rise=y*sin(bank)+z*cos(bank);
    const fore=x*cos(pitch)-rise*sin(pitch),up=x*sin(pitch)+rise*cos(pitch);
    const h=height+up;
    return {x:o.x+fore*cos(yaw)-side*sin(yaw)+(shadow ? .23*h : 0),
      y:o.y+(fore*sin(yaw)+side*cos(yaw))*.5+(shadow ? .07*h : -.866*up-height)};
  };
  const xyz=(x:number,y:number,z:number)=>project([x,y,z]);
  const panel=(ps:P[],c:number,width=1.25)=>face(g,ps.map(p=>project(p)),c,width);
  const shadow=(ps:P[])=>face(ground,ps.map(p=>project(p,true)),0x291d1b,0,.3*clamp((340-height)/185));
  const pipe=(a:P,b:P,w:number,c:number)=>{
    const u=project(a),v=project(b);
    g.lineStyle(w,c,1).lineBetween(u.x,u.y,v.x,v.y);
  };
  const ring=(x:number,y:number,z:number,r:number,n=24):P[]=>
    Array.from({length:n},(_,i)=>[x+r*cos(i*full/n),y+r*sin(i*full/n),z]);
  shadow([[-108,-10,0],[65,-26,0],[105,-11,0],[108,10,0],[65,26,0],[-108,10,0]]);
  function boom(s:number){
    const wing=(ps:P[],c:number,w=1.3)=>panel(ps.map(([x,y,z])=>[x,y*s,z]),c,w);
    const blade:P[]=[[-39,14,12],[-66,82,16],[-12,92,17],[34,16,12]];
    shadow(blade.map(([x,y,z])=>[x,s*y,z]));
    wing([[-41,16,2],[-66,82,5],[-12,92,6],[34,16,2],[34,16,12],[-12,92,17],[-66,82,16],[-39,14,12]],metal);
    wing(blade,0x8b9993);
    wing([[-38,16,13],[-63,79,17],[-56,75,18],[-34,17,14]],0xbcc1af,.7);
    wing([[-31,22,13],[-47,66,16],[-33,74,16],[1,24,13]],0x51676b,.9);
    wing([[12,24,14],[-11,65,17],[-1,65,17],[24,24,14]],orange,.9);
    // Split tail booms carry the aft landing struts and canted fins.
    wing([[-111,41,0],[-23,42,-2],[-23,47,14],[-108,47,9]],0x35494f);
    wing([[-111,41,9],[-108,50,9],[-28,56,19],[-24,36,19]],0xa3ada4);
    wing([[-104,43,10],[-100,49,10],[-47,55,17],[-49,45,17]],0x475c60,.8);
    wing([[-105,47,9],[-119,52,45],[-105,52,43],[-74,46,12]],s<0?0x788783:0x375059);
    wing([[-114,51,32],[-119,52,45],[-105,52,43],[-96,51,33]],orange,.9);
    wing([[-111,51,28],[-110,50,24],[-88,49,24],[-92,50,28]],top,.4);
    // Raised intake rim, rotating blades and an armoured hub on each lift fan.
    const x=-4,y=s*82,fan=(r:number,z:number)=>ring(x,y,z,r);
    shadow(fan(34,0));
    const jet=xyz(x,y,-12);
    for(const [w,h,c,a] of [[39,40,0x71deff,.17],[25,27,0x8edcff,.5],[13,21,0xeaffff,.9]]){
      const d=h*(.95+.08*sin(t*34+s));
      g.fillStyle(c,a).fillTriangle(jet.x-w/2,jet.y,jet.x+w/2,jet.y,jet.x-10*bank,jet.y+d);
    }
    panel(fan(28,-15),ink);
    panel(fan(32,-7),metal);
    const rim=fan(35,18);
    for(let i=-2;i<9;i++){
      const a=i*full/24,b=a+full/24;
      const arc=(v:number,r:number,z:number):P=>[x+r*cos(v),y+r*sin(v),z];
      panel([arc(a,32,-6),arc(b,32,-6),arc(b,35,18),arc(a,35,18)],i===0||i===1?0xc35826:i<=4?0x5d6c6b:0x34464a,.72);
    }
    panel(rim,top,1.9);
    for(let i=0;i<24;i+=3){
      const a=i*full/24;
      pipe([x+29*cos(a),y+29*sin(a),18],[x+34*cos(a),y+34*sin(a),18],1.1,metal);
    }
    panel(fan(28,18),0x263237,1);
    panel(fan(24,18),0x0f2029,1);
    for(let i=0;i<12;i++){
      const angle=i*PI/6+s*t*13;
      const at=(a:number,r:number):P=>[x+r*cos(a),y+r*sin(a),18];
      panel([at(angle,5),at(angle+.27,23),at(angle+.5,23),at(angle+.5,5)],0x53666a,0);
    }
    panel(fan(9,19),0x9daba3,1.4);panel(fan(5,21),orange,.8);
    beacon(g,xyz(x,y+s*34,18),s>0?0x70ffbb:0xff481d,2.1);
  }
  boom(-1);
  // Keel, belly winch, stepped side armour and the broad flight deck.
  panel([[-90,-8,-6],[-79,17,-15],[44,26,-20],[88,13,-16],[106,7,-5],[76,-15,-8]],ink);
  panel([[-82,17,-9],[37,26,-17],[66,22,-15],[66,26,14],[-81,18,13]],metal);
  panel([[66,22,-15],[100,9,-10],[106,7,1],[66,26,14]],0x87938a);
  panel([[-83,-17,14],[51,-28,17],[100,-12,6],[107,7,1],[66,26,14],[40,27,17],[-81,18,13]],top,1.8);
  panel([[-79,-12,15],[9,-18,19],[10,18,19],[-79,12,15]],0x52686b);
  panel([[-67,-10,17],[-28,-13,19],[-27,13,19],[-67,10,17]],0x23363b,.9);
  for(let i=-62;i<-30;i+=6)pipe([i,-9,19],[i,9,19],2.3,0x97a49a);
  panel([[-23,-11,19],[-1,-11,19],[-1,11,19],[-23,11,19]],0x394a50,.8);
  pipe([-19,0,20],[-5,0,20],4.8,top);
  pipe([-12,7,20],[-12,-7,20],4.8,top);
  panel([[3,-25,19],[18,-25,19],[19,25,18],[4,25,18]],orange,.8);
  panel([[4,25,18],[19,25,18],[19,25,-11],[4,25,-11]],0xbe5021,.8);
  // Segmented canopy. A pale brow keeps the cockpit readable against the fans.
  panel([[23,-19,18],[68,-18,23],[92,-8,10],[99,8,6],[68,23,15],[23,23,17]],ink);
  panel([[31,-16,21],[65,-14,26],[68,2,28],[35,3,24]],0x6ab6c7,1);
  panel([[68,-14,26],[90,-7,12],[96,5,8],[72,2,28]],0x6da1a5,.9);
  panel([[35,6,24],[68,5,28],[63,20,16],[36,20,17]],0x235665,1);
  panel([[72,5,27],[96,8,8],[67,21,16]],0x387c8a,1);
  pipe([37,6,24],[65,5,28],1.7,0xc1f6f3);
  panel([[16,-20,21],[33,-20,23],[33,19,22],[16,20,20]],0xe9dfc4,1);
  for(const x of [-52,-30,26,46]){
    const y=x<0?21:27;
    panel([[x,y,10],[x+16,y+1,10],[x+15,y+1,-9],[x+2,y,-9]],0x718282,1.2);
    pipe([x+3,y,6],[x+12,y+1,6],1.4,top);
  }
  panel([[66,22,10],[96,11,1],[96,11,-6],[66,22,-3]],0x36494a,.9);
  for(let i=0;i<4;i++)pipe([71+i*4,21-i*1.3,6-i],[71+i*4,21-i*1.3,-2-i*.5],1.4,0x83948b);
  beacon(g,xyz(94,14,-6),0xffcd70,2.6);
  beacon(g,xyz(-57,0,21),0xff6a26,1.9+1.6*Math.max(0,cos(9*t))**6);
  boom(1);
}

export class RecoveryFlight {
  private origin:XY;
  private startZoom:number;
  private craft:G;
  private winched=false;
  constructor(private world:World){
    const w=world,cam=w.cameras.main;
    cam.panEffect.reset();
    this.origin={x:cam.midPoint.x,y:cam.midPoint.y};
    this.startZoom=w.zoom;
    this.craft=w.add.graphics().setDepth(200004);
    w.sim.outro=duration;
    w.selected=[];w.coach=null;
    w.ui.clearAim();
    w.events.once('shutdown',()=>sfx.flyby());
  }
  draw(dpr:number){
    const w=this.world,g=this.craft.clear(),cam=w.cameras.main;
    const actor=w.views.find(v=>v.u===w.sim.player[2])!;
    const q=toScreen(actor.u.x,actor.u.y);
    const t=duration-Math.max(0,w.sim.outro-w.acc);
    const approach=1-ease(t,.24,2.32),depart=ease(t,4.1,5.95);
    const hoist=ease(t,3.08,4.18),lower=ease(t,2.13,2.92);
    const framing=ease(t,0,.85);
    const zoom=Math.min(1.65,cam.width/dpr/300,cam.height/dpr/330);
    w.setZoom(this.startZoom+(zoom-this.startZoom)*framing);
    cam.centerOn(this.origin.x+(q.x-this.origin.x)*framing+depart*90,
      this.origin.y+(q.y-100-this.origin.y)*framing-hoist*32-depart*38);
    // Inbound flare, hover, take up the load, then climb out past the rim.
    const travel=depart*645-approach*598;
    const lift=148+approach*90+hoist*38+depart*404+sin(t*4)*1.8;
    const o={x:q.x+travel,y:q.y+travel*.26};
    const payload=hoist*73+depart*404;
    const sway=sin(depart*PI)*10;
    const load={x:q.x+depart*645-sway,y:q.y-payload+depart*645*.26};
    for(const layer of [actor.low,actor.high]){
      layer.x=load.x; layer.y+=load.y-q.y;
      if(payload>0)layer.setDepth(200000+(layer===actor.high?1:0));
    }
    if(payload)actor.shadow.setVisible(false);
    const downwash=(1-approach)*(1-depart)*(1-hoist*.55);
    if(downwash>0){
      for(let i=0;i<44;i++){
        const a=i*2.4+t*.22,r=(t*.88+i*.137)%1,d=72+100*r;
        const x=o.x+cos(a)*d,y=o.y+sin(a)*d*.5;
        w.ground.fillStyle(i%4?0xffdb99:0x9b6239,.24*downwash*(1-r)).fillEllipse(x,y-r*13,8+r*54,5+r*19);
      }
      w.ground.fillStyle(0x291912,.34*downwash).fillEllipse(q.x,q.y,52,23);
    }
    if(lower>0)for(const s of [-1,1]){
      const x=o.x+16*s,y=o.y-lift+12+s*4;
      const ex=x+(load.x+18*s-x)*lower,ey=y+(load.y-54-y)*lower;
      g.lineStyle(3,ink,1).lineBetween(x,y,ex,ey);
      g.lineStyle(1.1,top,1).lineBetween(x,y,ex,ey);
      g.fillStyle(ink).fillRoundedRect(ex-5,ey-5,10,9,2);
      g.fillStyle(lower===1?0x83f7c0:orange).fillRect(ex-3,ey-3,6,4);
    }
    if(!this.winched && lower===1){sfx.play('landing',.65);this.winched=true;}
    transport(g,w.ground,o,lift,t,.14*approach-.24*depart,.1*approach+.22*depart);
    sfx.flyby(t>=duration?undefined:travel/215);
  }
}
