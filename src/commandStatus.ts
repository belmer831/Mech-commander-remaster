import type Phaser from 'phaser';
import type { Unit } from './sim';

// A cooling cycle temporarily takes priority. On restart, a standing
// hold-fire order is still relevant even after selecting another mech.
export function commandStatus(u:Unit) {
  if (u.shutdown>0) {
    const vent=u.ventFrom!==undefined;
    return {text:(vent?'VENT ':'DOWN ')+Math.ceil(u.shutdown)+'s',color:vent?0x9adeff:0xff9474,vent};
  }
  if (u.holdFire) return {text:'HOLD FIRE',color:0xffce73,vent:false};
}

export const interceptionMs=1200;
export function interceptionStatus(chance?:number) {
  const hit=chance===undefined;
  const pct=chance && Math.round(chance*1000)/10;
  return {text:hit?'INTERCEPTED':pct?'INTERCEPT '+pct+'%':'INTERCEPT',
    color:hit?0xffce73:0x9adeff,vent:false,interception:true};
}

export function drawStatus(g:Phaser.GameObjects.Graphics,label:Phaser.GameObjects.Text,
                           status:NonNullable<ReturnType<typeof commandStatus>> & {interception?:boolean},x:number,y:number,k:number) {
  const ink=0x131d23;
  label.setText(status.text).setScale(k).setPosition(x+7*k,y).setVisible(true);
  const w=(label.width+23)*k;
  g.fillStyle(ink,.98).fillRoundedRect(x-w/2-k,y-10*k,w+2*k,20*k,2*k);
  g.fillStyle(status.color).fillRoundedRect(x-w/2,y-9*k,w,18*k,1.5*k);
  g.fillTriangle(x-4*k,y-9*k,x,y-13*k,x+4*k,y-9*k);
  const cx=x-w/2+9*k;
  g.lineStyle(1.4*k,ink,1);
  if (status.interception) {
    // A projectile meeting an armor plate, in the existing command tag.
    g.lineBetween(cx+3*k,y-5*k,cx+3*k,y+5*k);
    g.lineBetween(cx-5*k,y,cx+k,y);
    for(const side of [-1,1])g.lineBetween(cx-2*k,y+side*3*k,cx+k,y);
  } else if (status.vent) {
    for (const offset of [-3,0,3]) g.lineBetween(cx-4*k,y+offset*k,cx+(offset?2:5)*k,y+offset*k);
  } else {
    g.strokeCircle(cx,y,4.7*k);
    g.lineBetween(cx-2.4*k,y+2.4*k,cx+2.4*k,y-2.4*k);
  }
}
