import Phaser from 'phaser';
import { toScreen } from '../iso';
import { shadeCanal } from '../garrisonArt';
import { sfx } from '../sound';
import type { World } from '../world';
import { garage, type Terminal } from './drill';
import { drawGarage, drawTerminal } from './model';

export function prop(w: World, name: string, point: {x:number; y:number}, half: number, top: number, bottom: number, density=2) {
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

type Link = { terminal: Terminal; open: boolean; lift: number }
  | { terminal: Terminal; linkedLabel: string };

export class TerminalView {
  private marker: Phaser.GameObjects.Graphics;
  private meter: Phaser.GameObjects.Graphics;
  private seconds: Phaser.GameObjects.Text;
  private panel: ReturnType<typeof prop>;
  private shutter?: ReturnType<typeof prop>;
  private previous = -1;
  private anchor: ReturnType<typeof toScreen>;

  private display = -1;
  private lit = true;

  private updatePanel(display: number) {
    const {cell} = this.trial.terminal;
    const lit = !this.w.sim.shroud || this.w.tileState(cell.x,cell.y) === 2;
    if (display === this.display && lit === this.lit) return;
    this.panel.paint(c => {
      drawTerminal(c,display);
      if (!lit) shadeCanal(c);
    });
    this.lit = lit;
    this.display = display;
  }

  constructor(private w: World, readonly trial: Link, showGarage=true) {
    const consoleCell = trial.terminal.cell;
    this.anchor = toScreen(consoleCell.x+.5,consoleCell.y+.5);
    this.panel = prop(w,'terminal-'+consoleCell.x+'-'+consoleCell.y,this.anchor,34,67,16);
    this.panel.paint(drawTerminal);
    if (showGarage) this.shutter = prop(w,'garage',toScreen(garage.x+1.5,garage.y+.5),70,111,36);
    // Match the southwest shadows baked into the canal pavement.
    const shadows = w.add.graphics().setDepth(-61).fillStyle(0x332241,.25);
    function shadow(x: number, y: number, width: number, length: number) {
      shadows.fillPoints([toScreen(x,y),toScreen(x+width,y),toScreen(x+width,y+1),
        toScreen(x+width-length,y+1+length),toScreen(x-length,y+1+length),toScreen(x-length,y+length)],true);
    }
    if (showGarage) shadow(garage.x,garage.y,3,.69);
    shadow(consoleCell.x,consoleCell.y,1,.41);
    this.marker = w.add.graphics().setDepth(-56);
    this.meter = w.add.graphics().setDepth(200020);
    this.seconds = w.add.text(0,0,'',{fontFamily:'Arial, sans-serif',fontStyle:'bold',fontSize:'32px',color:'#ffffff'})
      .setOrigin(.5).setDepth(200021);
  }

  draw(k: number, offline = false) {
    const {terminal} = this.trial;
    const lift='lift' in this.trial ? this.trial.lift : 0;
    this.marker.setVisible(!offline);
    this.meter.setVisible(!offline);
    if (offline) {
      this.panel.fade();
      this.seconds.setVisible(false);
      this.updatePanel(-1);
      return;
    }
    if (this.shutter && this.previous!==lift) {
      if (this.previous===0 || this.previous===1) sfx.play('refit',.55);
      this.shutter.paint(c=>drawGarage(c,lift*lift*(3-2*lift)));
      this.previous=lift;
    }
    this.panel.fade();
    this.shutter?.fade();
    // Use the simulation clock so pausing freezes the meter and every transition.
    const live=terminal.active, done=terminal.complete, lost=terminal.interrupted;
    const elapsed=terminal.fraction*terminal.seconds+this.w.acc;
    const display=done ? 3 : live ? Math.floor(elapsed*7)%3 : -1;
    if (live && this.display<0 && display!==this.display) sfx.play('select',.8);
    this.updatePanel(display);
    const planned=this.w.sim.player.some(u=>
      (u.dest && terminal.onPad(u.dest)) || (u.jump && terminal.onPad({x:u.jump.tx,y:u.jump.ty})));
    this.drawPad(k,planned);
    this.drawMeter(k,elapsed,live,done,lost);
  }

  private drawPad(k:number, planned:boolean) {
    const t=this.trial.terminal, p=t.pad, g=this.marker.clear();
    if (t.complete && t.completedFor>=.36) return;
    const a=t.complete ? 1-t.completedFor/.36 : 1;
    const tint=t.active || t.complete ? 0x63ffea : 0xffce50;
    // A single landing response. At rest both the arrow and tile are fixed.
    const landing=t.active ? Math.sin(Math.PI*Math.min(1,t.fraction*t.seconds/.27)) : 0;
    const at=(x:number,y:number)=>toScreen(p.x+x,p.y+y);
    g.fillStyle(tint,(t.active ? .12+landing*.15 : .245)*a)
      .fillPoints([at(-.48,-.48),at(.48,-.48),at(.48,.48),at(-.48,.48)],true);
    const r=.475+.022*landing, inner=t.active ? .27 : .16, width=(t.active?1.75:2.3)*k;
    for (const i of [-1,1]) for (const j of [-1,1]) {
      const corner=[at(i*inner,j*r),at(i*r,j*r),at(i*r,j*inner)];
      g.lineStyle(width+2*k,0x0c1a29,.75*a).strokePoints(corner);
      g.lineStyle(width,tint,a).strokePoints(corner);
    }
    // Leave the center clear for the game's destination marker and cover preview.
    if (t.active || t.complete || planned) return;
    const q=at(0,0);
    const arrow=[[-14,.6],[-8,-2.65],[7.5,-2.65],[7.5,5],[1.5,8],[1.5,.6]]
      .map(([x,y])=>({x:q.x+x,y:q.y+y-1}));
    g.fillStyle(0x462d15,.86).fillPoints(arrow.map(v=>({x:v.x,y:v.y+1.75*k})),true);
    g.fillStyle(0xffda56).fillPoints(arrow,true);
    g.lineStyle(.7*k,0xffefaf,.9).strokePoints(arrow,true);
  }

  private drawMeter(k:number, elapsed:number, live:boolean, done:boolean, lost:boolean) {
    const {terminal:t}=this.trial, g=this.meter.clear();
    this.seconds.setVisible(false);
    if ((!live && !done && !lost) || (done && t.completedFor>=2)) return;
    const alpha=done ? Math.min(1,(2-t.completedFor)/.3) : 1;
    const accent=lost ? 0xffca60 : 0x63ffea;
    // Keep the small callout above health and cover, with a leader back to the console.
    const cx=this.anchor.x+16*k, cy=this.anchor.y-67-35*k;
    const half=live ? 60 : 49, left=cx-half*k;
    g.setAlpha(alpha);
    for (const [width,color] of [[3.6,0x0c1a29],[1.5,accent]]) {
      g.lineStyle(width*k,color).lineBetween(this.anchor.x,cy+15*k,this.anchor.x,this.anchor.y-55);
    }
    g.fillStyle(0x0c1a29,.98).fillRoundedRect(left,cy-15*k,half*2*k,30*k,5*k);
    g.lineStyle(1.2*k,accent).strokeRoundedRect(left,cy-15*k,half*2*k,30*k,5*k);

    let label:string;
    if (live) {
      const fraction=Math.min(1,elapsed/t.seconds);
      const x=left+10*k, w=64*k;
      g.fillStyle(0x344e60).fillRoundedRect(x,cy-3*k,w,6*k,1.5*k);
      g.fillStyle(accent).fillRect(x,cy-3*k,w*fraction,6*k);
      g.fillStyle(0xd7fffe).fillRect(x+w*fraction-1.3*k,cy-4*k,1.6*k,8*k);
      const tenths=Math.max(1,Math.ceil((t.seconds-elapsed)*10-1e-6));
      label=(tenths/10).toFixed(1)+'s';
    } else if (done) {
      g.lineStyle(2.4*k,accent).beginPath().moveTo(left+9*k,cy)
        .lineTo(left+13*k,cy+4*k).lineTo(left+21*k,cy-5*k).strokePath();
      const link=this.trial;
      label='linkedLabel' in link ? link.linkedLabel :
        link.lift!==Number(link.open) ? 'Linked' : link.open ? 'Open' : 'Closed';
    } else {
      g.lineStyle(2*k,accent).lineBetween(left+9*k,cy-4*k,left+18*k,cy+4*k);
      g.lineBetween(left+18*k,cy-4*k,left+9*k,cy+4*k);
      label='Link lost';
    }
    this.seconds.setVisible(true).setAlpha(alpha).setScale(14*k/32)
      .setPosition(cx+(live?37:9)*k,cy).setText(label);
  }
}
