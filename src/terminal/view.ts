import Phaser from 'phaser';
import { toScreen } from '../iso';
import { sfx } from '../sound';
import type { World } from '../world';
import { consoleCell, garage, type GarageTrial } from './drill';
import { drawGarage, drawTerminal } from './model';

const density = 2;
function prop(w: World, name: string, point: {x:number; y:number}, half: number, top: number, bottom: number) {
  const key = 'canal-' + name;
  const texture = w.textures.createCanvas(key, 2*half*density, (top+bottom)*density)!;
  texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  const img = w.add.image(point.x,point.y,key).setOrigin(.5,top/(top+bottom)).setScale(1/density).setDepth(point.y);
  const c = texture.context;
  c.scale(density,density);
  c.translate(half,top);
  w.events.once('shutdown', () => { img.destroy(); w.textures.remove(key); });
  return {
    paint(draw: (ctx: CanvasRenderingContext2D) => void) {
      c.clearRect(-half,-top,half*2,top+bottom);
      draw(c);
      texture.refresh();
    },
    fade() {
      const hidden = w.sim.player.some(u => {
        const p = toScreen(u.x,u.y);
        return u.alive && p.y < point.y && Math.abs(p.x-point.x)<half+5 && p.y>point.y-top;
      });
      img.setAlpha(hidden ? .35 : 1);
    },
  };
}

export class TerminalView {
  private marker: Phaser.GameObjects.Graphics;
  private meter: Phaser.GameObjects.Graphics;
  private seconds: Phaser.GameObjects.Text;
  private panel: ReturnType<typeof prop>;
  private shutter: ReturnType<typeof prop>;
  private previous = -1;
  private anchor = toScreen(consoleCell.x+.5,consoleCell.y+.5);

  constructor(w: World, readonly trial: GarageTrial) {
    this.panel = prop(w,'terminal',this.anchor,34,67,16);
    this.panel.paint(drawTerminal);
    this.shutter = prop(w,'garage',toScreen(garage.x+1.5,garage.y+.5),70,111,36);
    // Match the southwest shadows baked into the canal pavement.
    const shadows = w.add.graphics().setDepth(-61).fillStyle(0x332241,.25);
    function shadow(x: number, y: number, width: number, length: number) {
      shadows.fillPoints([toScreen(x,y),toScreen(x+width,y),toScreen(x+width,y+1),
        toScreen(x+width-length,y+1+length),toScreen(x-length,y+1+length),toScreen(x-length,y+length)],true);
    }
    shadow(garage.x,garage.y,3,.69);
    shadow(consoleCell.x,consoleCell.y,1,.41);
    this.marker = w.add.graphics().setDepth(-56);
    this.meter = w.add.graphics().setDepth(200020);
    this.seconds = w.add.text(0,0,'',{fontFamily:'Arial, sans-serif',fontStyle:'bold',fontSize:'32px',color:'#ffffff'})
      .setOrigin(.5).setDepth(200021);
  }

  draw(k: number) {
    const {terminal, lift} = this.trial;
    if (this.previous!==lift) {
      if (this.previous===0 || this.previous===1) sfx.play('refit',.55);
      this.shutter.paint(c=>drawGarage(c,lift*lift*(3-2*lift)));
      this.previous=lift;
    }
    this.panel.fade();
    this.shutter.fade();
    const occupied = terminal.active || terminal.complete;
    const tint = occupied ? 0x68fff3 : 0xffca47;
    const p = terminal.pad;
    const point = (x: number, y: number) => toScreen(p.x+x,p.y+y);
    const g = this.marker.clear();
    g.fillStyle(tint,.21).fillPoints([point(-.48,-.48),point(.48,-.48),point(.48,.48),point(-.48,.48)],true);
    for (const a of [-1,1]) for (const b of [-1,1]) {
      const corner = [point(.16*a,.47*b),point(.47*a,.47*b),point(.47*a,.16*b)];
      g.lineStyle(3.7*k,0x20132b,.76).strokePoints(corner);
      g.lineStyle(2.2*k,tint).strokePoints(corner);
    }
    if (!occupied) {
      const arrow = [point(-.28,.025),point(0,-.29),point(.28,.025),point(.28,.29),point(0,-.025),point(-.28,.29)];
      g.fillStyle(0x312138,.75).fillPoints(arrow.map(v=>({x:v.x,y:v.y+1.6*k})),true);
      g.fillStyle(0xffd65d).fillPoints(arrow,true);
    }
    const bar = this.meter.clear();
    this.seconds.setVisible(terminal.active);
    if (!terminal.active) return;
    // k converts screen pixels to world pixels at the player's current zoom.
    const {x,y} = this.anchor, top = y-75-34*k;
    bar.fillStyle(0x101b32,.96).fillRoundedRect(x-36*k,top,72*k,29*k,5*k);
    bar.lineStyle(k,0x80f6f9).strokeRoundedRect(x-36*k,top,72*k,29*k,5*k);
    bar.fillStyle(0x3b526e).fillRect(x-30*k,top+20*k,60*k,5*k);
    bar.fillStyle(0x59fcf1).fillRect(x-30*k,top+20*k,60*k*terminal.fraction,5*k);
    const left = Math.ceil(10*terminal.seconds*(1-terminal.fraction)-1e-8)/10;
    this.seconds.setPosition(x,top+10*k).setScale(.46*k).setText(left.toFixed(1)+'s');
  }
}
