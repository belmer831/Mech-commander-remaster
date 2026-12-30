import type Phaser from 'phaser';
import type { Unit } from './sim';
import { stateNames, type EnemyState } from './enemyAwareness';

type Icon = EnemyState | 'hold' | 'vent' | 'intercept';
export type Status = {text:string; color:number; icon:Icon};
export type StatusBox = {x:number; y:number; w:number; h:number};
const colors:Record<EnemyState,number>={
  unaware:0xb2c3c9, suspicious:0xffdf91, alert:0xffaa61, searching:0xffc766, engaged:0xff927c
};

// Use the same clock as the fire lane. A null forecast means lost contact.
// In particular, a unit investigating a salvo can still have a live gun lock.
export function commandStatus(u:Unit,state?:EnemyState|null):Status|undefined {
  if (u.jump || u.overloadUntil) return;
  if (u.team==='enemy') {
    if (!state || u.kind==='radar' || u.kind==='roost') return;
    return {text:stateNames[state].toUpperCase(),color:colors[state],icon:state};
  }
  // Cooling takes priority over a standing hold-fire order.
  if (u.shutdown>0) {
    const vent=u.ventFrom!==undefined;
    return {text:(vent?'VENT ':'DOWN ')+Math.ceil(u.shutdown)+'s',color:vent?0x9adeff:0xff9474,icon:vent?'vent':'hold'};
  }
  if (u.holdFire) return {text:'HOLD FIRE',color:0xffce73,icon:'hold'};
}

export const interceptionMs=1200;
export function interceptionStatus(chance?:number):Status {
  const hit=chance===undefined;
  const pct=chance && Math.round(chance*1000)/10;
  return {text:hit?'INTERCEPTED':pct?'INTERCEPT '+pct+'%':'INTERCEPT',
    color:hit?0xffce73:0x9adeff,icon:'intercept'};
}

const ink=0x131d23;
function drawIcon(g:Phaser.GameObjects.Graphics,icon:Icon,cx:number,cy:number,k:number) {
  const line=(a:number,b:number,c:number,d:number)=>g.lineBetween(cx+a*k,cy+b*k,cx+c*k,cy+d*k);
  const dot=(x:number,y:number)=>g.fillCircle(cx+x*k,cy+y*k,1.1*k);
  g.fillStyle(ink,1).lineStyle(1.4*k,ink,1);
  switch(icon) {
    case 'intercept':
      line(3,-5,3,5); line(-5,0,1,0);
      for(const side of [-1,1])line(-2,side*3,1,0);
      break;
    case 'vent':
      for(const offset of [-3,0,3]) line(-4,offset,offset?2:5,offset);
      break;
    case 'hold':
      g.strokeCircle(cx,cy,4.7*k);
      line(-2.4,2.4,2.4,-2.4);
      break;
    case 'unaware':
      line(-5,-1,-2,1); line(-2,1,2,1); line(2,1,5,-1);
      line(-3,.5,-4,2.5); line(3,.5,4,2.5); line(0,1,0,3.5);
      break;
    case 'suspicious':
      g.beginPath().arc(cx,cy-1.8*k,2.7*k,Math.PI,2.26*Math.PI);
      g.lineTo(cx,cy+1.2*k).lineTo(cx,cy+2*k).strokePath();
      dot(0,4.2);
      break;
    case 'alert':
      g.fillTriangle(cx,cy-5.5*k,cx-5.7*k,cy+4.5*k,cx+5.7*k,cy+4.5*k);
      g.fillStyle(colors.alert).fillRect(cx-.8*k,cy-2*k,1.6*k,3.3*k).fillCircle(cx,cy+2.8*k,.85*k);
      break;
    case 'searching':
      g.strokeCircle(cx-k,cy-k,3.6*k);
      line(1.6,1.6,5,5);
      break;
    case 'engaged':
      g.strokeCircle(cx,cy,3.8*k);
      for(const d of [-1,1]) { line(3*d,0,6*d,0); line(0,3*d,0,6*d); }
      break;
  }
}

// Reserve the entire badge, including its pointer, for the card layout.
// In a tight formation slide sideways first, retaining the anchor at the feet.
export function statusBox(x:number,y:number,width:number,k:number,occupied:StatusBox[],left:number,right:number) {
  const w=width+2*k, h=23*k;
  const clamp=(p:number)=>Math.max(left,Math.min(p,right-w));
  const anchor=clamp(x-w/2);
  let top=y-13*k;
  for (;;) {
    const row=occupied.filter(b=>b.y<top+h+2*k && b.y+b.h+2*k>top);
    const candidates=[anchor];
    for(const b of row) candidates.push(b.x-w-2*k,b.x+b.w+2*k);
    candidates.sort((a,b)=>Math.abs(a-anchor)-Math.abs(b-anchor));
    for(const a of candidates) {
      if(a<left || a+w>right || Math.abs(a-anchor)>width/2-7*k) continue;
      if(row.every(b=>a+w+k<=b.x || a>=b.x+b.w+k))return {x:a,y:top,w,h};
    }
    if(!row.length)return {x:anchor,y:top,w,h};
    top=Math.min(...row.map(b=>b.y+b.h))+2*k;
  }
}

export function drawStatus(g:Phaser.GameObjects.Graphics,label:Phaser.GameObjects.Text,
                           status:Status,anchor:number,base:number,k:number,occupied:StatusBox[],
                           left:number,right:number) {
  label.setText(status.text).setScale(k);
  const w=(label.width+23)*k;
  const box=statusBox(anchor,base,w,k,occupied,left,right);
  const x=box.x+box.w/2, y=box.y+13*k;
  const tip=Math.max(x-w/2+6*k,Math.min(anchor,x+w/2-6*k));
  label.setPosition(x+7*k,y).setVisible(true);
  g.fillStyle(ink,.98).fillRoundedRect(x-w/2-k,y-10*k,w+2*k,20*k,2*k);
  g.fillStyle(status.color).fillRoundedRect(x-w/2,y-9*k,w,18*k,1.5*k);
  g.fillTriangle(tip-4*k,y-9*k,tip,y-13*k,tip+4*k,y-9*k);
  drawIcon(g,status.icon,x-w/2+9*k,y,k);
  occupied.push(box);
}
