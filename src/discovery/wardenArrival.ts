import Phaser from 'phaser';
import type { Hunter } from '../hunter';
import type { RosterMech } from '../campaign';
import { sfx } from '../sound';

const smooth=(p:number)=>p<=0?0:p>=1?1:p*p*(3-2*p);
type Pad=Phaser.GameObjects.Container;

// Lift the rig and its contact shadows behind the deck edge. The three
// station layers stay put. The camera always returns to the normal bay lens.
export function wardenArrival(scene:Phaser.Scene,pad:Pad,model:Hunter,mech:RosterMech,
                              portrait:boolean,arriving:boolean,landed:()=>void) {
  const camera=scene.cameras.main;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const light=scene.add.graphics().setDepth(.25);
  const shaft=scene.add.graphics().setDepth(-2.5);
  pad.add([shaft,light]).sort('depth');
  const home={x:camera.scrollX,y:camera.scrollY,z:camera.zoom};
  let lifting=arriving && !reduced, elapsed=0, clock=0, lit=false;
  let started:number|undefined;
  function move(drop:number){
    for(const part of pad.list){
      if(part instanceof Phaser.GameObjects.Image && (part.depth===-1||part.depth===-.5)){
        part.y=drop;
        if(drop>0){
          const height=Math.max(0,Math.min(part.height,part.height*part.originY+(26-drop)/part.scaleY));
          part.setCrop(0,0,part.width,height);
        }else if(part.isCropped)part.setCrop();
      }else if(part instanceof Phaser.GameObjects.Graphics && (part.depth===-2||part.depth===-1.5)){
        part.setAlpha(1-smooth(drop/30)).setY(drop);
      }
    }
  }
  function finish(){
    if(!lifting)return;
    lifting=false;
    move(0);shaft.clear();light.clear();
    camera.setScroll(home.x,home.y).setZoom(home.z);
    sfx.updateLift(undefined,false);
    landed();
  }
  function animate(){
    const k=smooth((elapsed-.14)/1.86);
    const settle=Math.max(0,elapsed-2);
    const drop=(1-k)*670+Math.sin(settle*36)*6*Math.exp(-settle*10);
    if(elapsed>=2.65){finish();return}
    move(drop);
    const focus=1-smooth((elapsed-1.35)/1.3);
    const zoom=1+focus*(portrait ? .11 : .55);
    camera.setZoom(home.z*zoom).setScroll(home.x+(pad.x-home.x)*(1-1/zoom),
      home.y+(pad.y-245*pad.scaleY-home.y)*(1-1/zoom));
    const a=1-smooth(settle/.45);
    shaft.clear().fillStyle(0x061016,a).fillEllipse(0,2,490,50);
    shaft.lineStyle(4,0x8da7a7,.8*a).strokeEllipse(0,2,490,50);
    const y=2+Math.min(24,drop*.19);
    shaft.fillStyle(0x3d5056,a*k).fillEllipse(0,y,475,47);
    for(const side of [-1,1]){
      for(let i=0;i<4;i++){
        const x=side*(165+i*17);
        shaft.fillStyle(0xffad43,a*(.6+.4*Math.sin(elapsed*9-i))).fillRect(x-6,16-i*2,12,4);
      }
    }
    if(elapsed>0)sfx.updateLift(elapsed<2?'ascent':'lock',false);
  }
  // The arc follows the exposed cable on the animated torso, even as the
  // suspension settles. Only draw during a short discharge, with no emitter.
  function spark(left:boolean,t:number){
    const p=model.bayCable(left);
    if(!p)return;
    const {x,y}=p, a=1-t/.36, dir=left?1:-1;
    if(t<.095 || (t>.13 && t<.18)){
      light.fillStyle(0x68deff,.21*a).fillCircle(x,y,19*a);
      light.fillStyle(0xedfdff,a).fillCircle(x,y,5*a);
      light.lineStyle(2.5,0x98f3ff,a).beginPath().moveTo(x,y).lineTo(x+dir*8,y-7)
        .lineTo(x-dir*3,y-15).lineTo(x+dir*9,y-24).strokePath();
    }
    for(let i=0;i<8;i++){
      const dx=dir*Math.cos(i*2.4)*(80+20*i),dy=-90+Math.sin(i*2.4)*140;
      const prev=Math.max(0,t-.034);
      light.lineStyle(2.6*a,i%3?0xffc571:0xd8fcff,a)
        .lineBetween(x+prev*dx,y+prev*dy+650*prev*prev,x+t*dx,y+t*dy+650*t*t);
    }
    lit=true;
  }
  if(lifting)animate();
  else if(arriving)landed();
  scene.events.once('shutdown',()=>{if(lifting)sfx.updateLift(undefined,false)});
  return {finish,update(dt:number,visible:boolean){
    if(lit){light.clear();lit=false}
    if(!visible){finish();return}
    if(!model.bayVisible)return;
    clock+=dt;
    if(lifting){
      const now=performance.now();
      started??=now;
      elapsed=(now-started)/1000;
      animate();
    }
    if(reduced || !model.modelReady || (lifting && elapsed<2))return;
    const phase=clock%6.4;
    if(phase>=2.05 && phase<2.41 && mech.armor.la<=0)spark(true,phase-2.05);
    if(phase>=4.83 && phase<5.19 && mech.armor.ra<=0)spark(false,phase-4.83);
  }};
}
