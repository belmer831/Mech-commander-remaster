import { toScreen } from '../iso';
import { DPR, UIS, type World } from '../world';
import { tankDelay, type TankEntry } from './reinforcements';

// Map pins stay on the actual entry cells. When a street is outside the
// viewport, retain a small bearing on the corresponding edge of the play area.
export class FlankPin {
  private ink;
  private text;
  constructor(private w: World, private entry: TankEntry) {
    this.ink = w.add.graphics().setDepth(200012);
    this.text = w.add.text(0,0,'',{ fontFamily:'Arial, sans-serif',fontStyle:'bold',
      fontSize:'32px',color:'#fff4dc' }).setOrigin(.5).setDepth(200013).setVisible(false);
  }

  draw(elapsed: number) {
    const { w, entry: { point, tank } } = this, g = this.ink.clear();
    this.text.setVisible(false);
    // The alarm announces entry streets. Once a tank arrives only a real
    // sighting can supply its position, even when it is off screen.
    if (elapsed < 0 || (tank && (!tank.alive || elapsed > tankDelay + 5 || !w.seen(tank)))) return;
    const p = toScreen((tank ?? point).x, (tank ?? point).y);
    const k = 1 / (w.zoom * UIS), o = w.toWorldPx(0,0);
    const width = w.cameras.main.width / DPR * UIS;
    const top = (w.ui.portrait?.mapTop ?? 0) * UIS, bottom = w.ui.stackTop * UIS;
    const px = (p.x-o.x)/k, py = (p.y-o.y)/k;
    const x = Math.max(42,Math.min(width-42,px)), y = Math.max(top+28,Math.min(bottom-44,py-28));
    const onMap = px>=0 && px<=width && py>=top && py<=bottom;
    if (tank && onMap) return;
    const accent = 0xff7055, cx = o.x+x*k, cy = o.y+y*k;
    if (onMap) {
      const corners = [[0,-16],[32,0],[0,16],[-32,0]].map(([dx,dy])=>({x:p.x+dx,y:p.y+dy}));
      g.fillStyle(0xff3d1c,.28).fillPoints(corners,true);
      g.lineStyle(2*k,accent).strokePoints(corners,true);
    }
    const a = Math.atan2((py-y)/11,(px-x)/31);
    const tip = { x:cx+Math.cos(a)*31*k, y:cy+Math.sin(a)*11*k };
    const d = Math.atan2(p.y-tip.y,p.x-tip.x);
    const arrow = [[10,0],[-3,-6],[-3,6]].map(([f,s])=>({
      x:tip.x+(f*Math.cos(d)-s*Math.sin(d))*k,y:tip.y+(f*Math.sin(d)+s*Math.cos(d))*k}));
    g.fillStyle(accent).fillPoints(arrow,true);
    g.fillStyle(0x32171e,.97).fillRoundedRect(cx-31*k,cy-11*k,62*k,22*k,4*k);
    g.lineStyle(1.3*k,accent).strokeRoundedRect(cx-31*k,cy-11*k,62*k,22*k,4*k);
    // Side profile of the incoming tank.
    const face = px < width/2 ? 1 : -1, mid = cx-(tank?0:15)*k;
    g.fillStyle(accent).fillRoundedRect(mid-9*k,cy+k,18*k,5*k,2.5*k);
    g.fillRect(mid-5*k,cy-4*k,10*k,4*k).fillRect(mid+(face>0?4:-11)*k,cy-3*k,7*k,2*k);
    if (!tank) {
      const seconds = Math.ceil(Math.max(0,tankDelay-elapsed)*10)/10;
      this.text.setText(seconds ? seconds.toFixed(1)+'s' : 'Wait').setPosition(cx+10*k,cy)
        .setScale(12*k/32).setVisible(true);
    }
  }
}
