import { TerminalView } from '../terminal/view';
import { FlankPin } from './flanks';
import type Phaser from 'phaser';
import { toScreen } from '../iso';
import { sfx } from '../sound';
import { UIS, type World } from '../world';
import { alarmTime, cueLength, floorAlpha, floorMask, warningSeconds } from './alarm';
import type { Checkpoint, Hatch } from './drill';
import { liftFrame, warningFrame, S3_FRAME, S3_KEY } from './sentry';
import sheet from './urban-s3.webp';
import siren from './siren-b.wav';

const cue='checkpoint-siren';

export function preloadCheckpoint(scene: Phaser.Scene) {
  if (!scene.cache.audio.exists(cue)) scene.load.audio(cue,siren);
  if (!scene.textures.exists(S3_KEY)) scene.load.spritesheet(S3_KEY,sheet,S3_FRAME);
}

function hatchView(w: World, hatch: Hatch) {
  const {x,y}=toScreen(hatch.x,hatch.y);
  const sprite = () => w.add.image(x,y,S3_KEY,0).setOrigin(.5,2/3).setScale(.5);
  const plate = sprite().setDepth(-76);
  const head = sprite().setDepth(y+.5).setVisible(false);
  const badge=w.add.graphics().setDepth(-74).setVisible(false);
  badge.fillStyle(0x211e2c,.93).fillPoints([[-26,0],[-14,-10],[14,-10],[26,0],[14,10],[-14,10]]
    .map(([a,b])=>({x:x+a,y:y-2+b})),true);
  const text=w.add.text(x,y-2,'',{fontFamily:'Arial, sans-serif',fontSize:'36px',fontStyle:'bold',color:'#fff6d7'})
    .setOrigin(.5).setScale(.5,.4).setDepth(-73).setVisible(false);
  let last='';
  return (elapsed:number,now:number,steady:boolean)=>{
    const left=warningSeconds-elapsed;
    const label=hatch.turningAt!==undefined?'':left>0?(Math.ceil(left*10-1e-7)/10).toFixed(1):'HOLD';
    if (label!==last) {
      badge.setVisible(!!label);
      text.setVisible(!!label).setText(label);
      last=label;
    }
    if (hatch.deployed!==undefined) {
      // The actual gameplay turret renders from here on.
      plate.setVisible(false);
      head.setVisible(false);
      return;
    }
    if (hatch.turningAt===undefined) {
      plate.setFrame(warningFrame(alarmTime(elapsed),steady));
      return;
    }
    // The countdown is a warning. The rising gun is only visible in sight.
    const visible=w.tileState(hatch.x,hatch.y)===2;
    plate.setVisible(visible);
    head.setVisible(false);
    if (!visible) return;
    const pose=liftFrame(alarmTime(now-hatch.turningAt),hatch.facing);
    plate.setDepth(y).setFrame(pose.plate);
    if (pose.head!==null) head.setVisible(true).setFrame(pose.head);
  };
}

export class AlarmView {
  private readonly bypassView: TerminalView;
  private readonly pins: FlankPin[];
  private readonly mask: Phaser.GameObjects.Graphics;
  private readonly reduced=matchMedia('(prefers-reduced-motion: reduce)');
  private readonly hatches;
  private raised=false;
  private linked=false;
  private turning=false;

  constructor(private w: World, private trial: Checkpoint) {
    this.bypassView=new TerminalView(w,{ terminal:trial.bypass, linkedLabel:'Disarmed' },false);
    this.pins=trial.entries.map(entry=>new FlankPin(w,entry));
    this.mask=w.add.graphics().setDepth(-85).setAlpha(0).setVisible(false).fillStyle(0xf0112c);
    for (const strip of floorMask(w.sim.map,trial.gate.y)) this.mask.fillPoints(strip,true);
    this.hatches=trial.hatches.map(h=>hatchView(w,h));
  }

  draw(rate: number) {
    const {trial,w}=this;
    this.bypassView.draw(1/(w.zoom*UIS),!!trial.alarm);
    if (trial.alarm) {
      for (const pin of this.pins) pin.draw(w.sim.time+w.acc-trial.alarm.time);
    }
    if (!this.linked && trial.open) {
      this.linked=true;
      sfx.play('traverse',1);
    }
    if (!trial.alarm || this.raised) return;
    const now=w.sim.time+w.acc;
    const elapsed=now-trial.alarm.time, cursor=alarmTime(elapsed);
    const opacity=floorAlpha(elapsed,this.reduced.matches || !rate);
    this.mask.setVisible(opacity>0).setAlpha(opacity);
    sfx.syncPhase('siren',cursor<cueLength?cursor:undefined,rate,w.cache.audio.get(cue));
    for (const draw of this.hatches) draw(elapsed,now,this.reduced.matches);
    if (!this.turning && trial.hatches.some(h=>h.turningAt!==undefined)) {
      this.turning=true;
      sfx.play('refit',.61,0,0,1.01);
      sfx.play('bastion_lift',.19,0,0,.54);
    }
    if (trial.hatches.every(h=>h.deployed!==undefined)) {
      this.raised=true;
      sfx.play('bastion_lift',.41,0,2.045,.48);
    }
  }
}
