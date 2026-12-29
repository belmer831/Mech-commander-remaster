import type Phaser from 'phaser';

// Draw in game coordinates on the existing effects layer. Phase always comes
// from the simulation so Plan, slow motion and a resumed lock stay in sync.
// The small deterministic noise function never advances gameplay randomness.
type Ink = Phaser.GameObjects.Graphics;
const cyan=0x38edff, ice=0xe2ffff, cobalt=0x2779ff;
const tau=Math.PI*2;
const noise=(n:number)=>{ const v=Math.sin(n*19.419+17)*4871.39; return v-Math.floor(v); };

function plasma(g:Ink,x:number,y:number,r:number,opacity:number) {
  for(const [scale,color,a] of [[3.25,cobalt,.1],[2,cyan,.19],[1.28,cyan,.5],[1,cyan,.94],[.68,ice,1],[.42,0xffffff,1]]) {
    g.fillStyle(color,opacity*a).fillCircle(x,y,r*scale);
  }
}

function arc(g:Ink,x:number,y:number,bx:number,by:number,seed:number,amplitude:number,alpha:number) {
  const dx=bx-x,dy=by-y,d=Math.max(1,Math.hypot(dx,dy));
  const segments=Math.min(24,Math.max(5,Math.floor(d/9)));
  for (const width of [4,1.4]) {
    g.lineStyle(width,width>2 ? cobalt:ice,alpha*(width>2?.57:1)).beginPath().moveTo(x,y);
    for(let i=1;i<segments;i++){
      const offset=(noise(seed+i)-.5)*amplitude*2/d;
      g.lineTo(x+dx*i/segments+dy*offset,y+dy*i/segments-dx*offset);
    }
    g.lineTo(bx,by).strokePath();
  }
}


export function drawDischarge(g:Ink,x:number,y:number,tx:number,ty:number,age:number) {
  const power=Math.max(0,1-age/.32), fade=Math.max(0,1-age/.61);
  const seed=Math.floor(age*36);
  if (power>0) {
    for(const [width,col,a] of [[38,0x227aff,.18],[22,0x209cff,.44],[14,cyan,.85],[7,ice,1],[3,0xffffff,1]]){
      g.lineStyle(width*(.44+power*.56),col,a*Math.sqrt(power)).lineBetween(x,y,tx,ty);
    }
    arc(g,x,y,tx,ty,seed*37,13,power);
    arc(g,x,y,tx,ty,seed*49+16,10,power*.75);
    plasma(g,x,y,15*power,power);
  }
  plasma(g,tx,ty,22*fade,fade);
  const radius=9+77*(1-fade*fade);
  g.lineStyle(4*fade,ice,fade*.81).strokeCircle(tx,ty,radius);
  g.lineStyle(2,cyan,fade*.7).strokeCircle(tx,ty,radius*1.1);
  for(let i=0;i<24;i++){
    const angle=tau*i/24+noise(i)*.17, d=(.4+noise(37+i))*radius;
    const dx=Math.cos(angle),dy=Math.sin(angle),tail=d-(7+noise(i)*21)*fade;
    g.lineStyle(1.3+2*fade,i%4?ice:0xffcb79,fade).lineBetween(tx+dx*tail,ty+dy*tail,tx+dx*d,ty+dy*d);
  }
}
