import type Phaser from 'phaser';
import type {World} from './world';
import { toScreen } from './iso';
import {Hunter} from './hunter';
import {SPR, SPR_CX, SPR_CY} from './art';
import {contactGlyph} from './contactMarkers';
import {bounds, marks, zones, inside, strandedWarden} from './crossing';

const point=(x:number,y:number)=>toScreen(x+10,y+14);
const gold=0xffca68,mint=0x65f5bd;
type Graphics=Phaser.GameObjects.Graphics;

// Mission markers and the stranded Warden are independent of the terrain skin.
export class CrossingField {
  private labels:Phaser.GameObjects.Text[]=[];
  private ally;
  constructor(scene:World, paintedCanal:boolean){
    const q=toScreen(marks.SOS.x,marks.SOS.y);
    const sprite=(key:string)=>scene.add.image(q.x,q.y,key).setOrigin(SPR_CX/SPR,SPR_CY/SPR);
    const low=sprite('legs_player_4').setDepth(q.y),high=sprite('torso_player_4').setDepth(q.y+.5);
    const tag=(text:string,color:string)=>scene.add.text(0,0,text,{
      fontFamily:'system-ui,sans-serif',fontSize:'11px',fontStyle:'bold',
      color,backgroundColor:'#091722',padding:{x:6,y:3}
    }).setOrigin(.5).setDepth(200002).setResolution(2);
    const ring=scene.add.graphics().setDepth(q.y-.5);
    this.ally={q,low,high,ring,model:new Hunter(scene,low,high),name:tag('WARDEN','#86d6ff')};
    if(!paintedCanal)this.drawFallbackCanal(scene);
    for(let i=0;i<6;i++)this.labels.push(scene.add.text(0,0,'',{
      fontFamily:'Arial,sans-serif',fontSize:'22px',fontStyle:'bold',color:'#fff4d6'
    }).setResolution(2).setOrigin(.5).setDepth(200001));
  }
  private drawFallbackCanal(scene:World){
    const g=scene.add.graphics().setDepth(-80);
    const slab=(x:number,y:number,w:number,d:number,c:number)=>{
      g.fillStyle(c,1).fillPoints([point(x,y),point(x+w,y),point(x+w,y+d),point(x,y+d)],true);
    };
    for(const [x,width] of [[bounds.left,3-bounds.left],[7,bounds.right-7]]){
      slab(x,8,width,3,0x203b43);
      for(let i=0;i<width*6;i++){
        const u=x+(i*.817)%(width-.55),y=8.11+(i*.383)%2.76;
        const a=point(u,y),b=point(u+.16+(i%4)*.1,y);
        g.lineStyle(1.5,0x88c5c8,.2+i%3*.08).lineBetween(a.x,a.y,b.x,b.y);
      }
      slab(x,8,width,.11,0x15272f);slab(x,10.9,width,.1,0x627177);
    }
    slab(3,8,4,3,0x282f30);
    for(let i=0;i<12;i++)slab(3.08,8+i/4,3.84,.226,i%2?0x737574:0x777a79);
    for(const x of [3,6.83]){
      slab(x,8,.17,3,0x242c32);
      for(let i=0;i<8;i++)slab(x,8+i*.375,.17,.16,0xf3b151);
    }
  }
  draw(w:World,ground:Graphics,top:Graphics,k:number){
    const c=w.coach,st=w.tst,warden=w.sim.player[2];
    const ally=this.ally;
    const contact=strandedWarden(w.sim,w.canalOverview);
    const {x,y}=ally.q;
    ally.high.setVisible(contact==='visible');
    ally.ring.clear();
    ally.name.setVisible(!!contact && !w.briefing);
    if(contact==='visible'){
      ally.model.stranded(1/k);
      ally.name.setText('WARDEN').setPosition(x,y-84-10*k).setScale(k);
      ally.ring.fillStyle(0x238de0,.34).fillEllipse(x,y,70,35);
      ally.ring.lineStyle(3*k,0x0d334e,1).strokeEllipse(x,y,70,35);
      ally.ring.lineStyle(1.8*k,0x7bd3ff,1).strokeEllipse(x,y,70,35);
    }else{
      ally.low.setVisible(false);
      if(contact==='reported'){
        top.save().translateCanvas(x,y).scaleCanvas(k,k);
        contactGlyph(top,'mech',0x86d6ff);
        top.restore();
        ally.name.setText('WARDEN · LAST KNOWN').setPosition(x,y-61*k).setScale(k);
      }
    }
    let count=0;
    const badge=(p:{x:number;y:number},name:string,color:number,offset=0)=>{
      const q=toScreen(p.x,p.y),x=q.x,y=q.y+offset;
      const r=20;
      top.fillStyle(0x0a1920,.97).fillCircle(x,y,r);
      top.lineStyle(2.6,color,1).strokeCircle(x,y,r);
      this.labels[count++].setVisible(true).setScale(1).setText(name).setPosition(x,y).setColor('#'+color.toString(16).padStart(6,'0'));
    };
    if(c && !w.sim.result){
      if(warden && st.phase!=='rescue' && st.phase!=='fight')for(const [i,z] of zones.entries()){
        if(w.sim.raid&&!w.sim.raid.ended && i>=1)continue;
        if(z.radius){
          if(st.secured!==i)continue;
          const {x,y}=toScreen(z.center.x,z.center.y);
          const r=z.radius*32*Math.SQRT2;
          const here=inside(warden,z)&&!warden.path.length&&!warden.queue?.length;
          const clear=w.sim.enemies.some(e=>e.group==='rear'&&!e.alive);
          const col=clear?mint:gold;
          ground.lineStyle(6,0x152126,.8).strokeEllipse(x,y,r*2,r);
          ground.lineStyle(3,col,.84+.16*Math.sin(w.time.now*.005)).strokeEllipse(x,y,r*2,r);
          if(!here)badge(z.center,'3',col);
          continue;
        }
        const here=inside(warden,z)&&!warden.path.length;
        const done=st.secured>i||here,active=st.secured===i;
        if(!active && !done)continue;
        const col=done?mint:gold,alpha=.8+.2*Math.sin(w.time.now*.005);
        const p=(x:number,y:number)=>toScreen(z.x+x,z.y+y);
        const rim=[p(0,0),p(3,0),p(3,2),p(0,2)];
        ground.fillStyle(col,done?.24:.17).fillPoints(rim,true);
        ground.lineStyle(6,0x172126,.8).strokePoints(rim,true,true);
        ground.lineStyle(3,col,alpha).strokePoints(rim,true,true);
        for(const [x,y] of [[0,0],[0,2],[3,0],[3,2]])
          top.lineStyle(4,col,1).strokePoints([p(x+(x?-.48:.48),y),p(x,y),p(x,y+(y?-.48:.48))]);
        if(active&&!done)badge(z.center,String(i+1),col);
        else if(here)badge({x:z.x+2.7,y:z.y+1.6},'✓',col);
      }
      // A ground circle projects at 2:1. Keep the type upright and clear.
      const waypoint=(p:{x:number,y:number},letter:string,color:number)=>{
        const {x,y}=toScreen(p.x,p.y),r=Math.max(32,22*k);
        top.fillStyle(0x0a1920,.92).fillEllipse(x,y,2*r,r);
        top.lineStyle(2*k,color,1).strokeEllipse(x,y,2*r,r);
        const pulse=w.time.now%1350/1350;
        top.lineStyle(1.5*k,color,.85*(1-pulse)).strokeEllipse(x,y,2*r+36*pulse,r+18*pulse);
        this.labels[count++].setVisible(true).setScale(.68*k).setText(letter).setPosition(x,y)
          .setColor('#'+color.toString(16).padStart(6,'0'));
      };
      if(c.label && c.at && c.label!=='1')waypoint(c.at,c.label,gold);
      if(st.phase==='depot' && st.depotPlan && w.paused && !st.pauseContact){
        waypoint(marks.scout,'K',mint);waypoint(marks.support,'B',0x97d7ff);
      }
    }
    for(let i=count;i<this.labels.length;i++)this.labels[i].setVisible(false);
  }
}
