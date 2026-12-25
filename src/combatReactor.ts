import type Phaser from 'phaser';
import type { Hunter } from './hunter';
import type { Unit } from './sim';
import { ReactorFX } from './reactorFX';
import { RUPTURE } from './reactorChoreography';
import { profileFor, type ReactorProfile } from './reactorProfiles';

// Shared with the V7 review scene so the pilot, tint and breakup use one clock.
export function reactorTint(t:number) {
  if(t<0)return 0xffffff;
  if(t<RUPTURE)return Math.cos(44*t)>.1?0xffbe8a:0xffffff;
  return t<.74?0x987566:0x665c54;
}
export function drawPilot(pilot:Phaser.GameObjects.Image,g:Phaser.GameObjects.Graphics,
                          x:number,y:number,t:number,friendly:boolean,size:number) {
  const q=t-.075;
  const side=friendly?-1:1;
  pilot.setVisible(q>=0&&q<1.48);
  if(!pilot.visible)return;
  const px=x+side*q*112, py=y-77*size-145*q-290*q*q;
  pilot.setPosition(px,py).setAngle(side*12);
  for(let i=1;i<=9;i++) {
    const prev=q-i*.02;
    if(prev<0)break;
    g.fillStyle(0xf2e9d2,.45*(1-i/10)).fillCircle(x+side*prev*112,y-77*size+3-145*prev-290*prev*prev,1+i*.25);
  }
  g.lineStyle(3,0x504449,.48).lineBetween(px,py,px-side*10,py+15+q*38);
  g.lineStyle(2,0xfff1bb,.96).lineBetween(px,py,px-side*5,py+10+q*17);
  g.fillStyle(0xff9234).fillCircle(px,py+2,2.6);
}

export class CombatReactor {
  readonly profile:ReactorProfile;
  readonly fx:ReactorFX;
  private pilot?:Phaser.GameObjects.Image;
  private exhaust?:Phaser.GameObjects.Graphics;

  constructor(scene:Phaser.Scene,private u:Unit,hunter:Hunter,readonly x:number,readonly y:number,k:number,seed:number) {
    this.profile=profileFor(u);
    this.fx=new ReactorFX(scene,x,y,k,'reactor',seed,undefined,this.profile);
    // World combines overlapping losses into a single camera impulse.
    this.fx.blast(hunter,u.team==='player',false);
    this.pilot=scene.add.image(x,y,'pilot').setName('pilot').setOrigin(.5,1).setScale(1.45)
      .setDepth(199999).setVisible(false);
    this.exhaust=scene.add.graphics().setDepth(199998);
  }

  get age(){return this.fx.age;}
  get done(){return this.age>=10.4;}
  advance(seconds:number) {
    if(seconds<=0)return false;
    const prev=this.age;
    let step=this.profile.rate*seconds;
    // Bound ballistic integration on slow frames. The release times are
    // measured on the same effect clock as the collapse pose.
    while(step>1e-8) {
      const dt=Math.min(.05,step);
      step-=dt;
      // The volume is sampled from absolute age. Only project its final frame.
      this.fx.update(dt,step<=1e-8);
    }
    if(this.pilot&&this.exhaust){
      drawPilot(this.pilot,this.exhaust.clear(),this.x,this.y,this.age,this.u.team==='player',this.profile.size);
      if(this.age>1.6)this.clearPilot();
    }
    if(this.age>9.4)this.fx.fadeDebris(10.4-this.age);
    return prev<RUPTURE&&this.age>=RUPTURE;
  }
  private clearPilot(){
    this.pilot?.destroy();this.exhaust?.destroy();
    this.pilot=undefined;this.exhaust=undefined;
  }
  destroy(leaveMark=false){
    this.clearPilot();
    this.fx.destroy(leaveMark);
  }
}
