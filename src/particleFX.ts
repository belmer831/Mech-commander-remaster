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

// Spiral trails shorten and brighten as they feed into the lens.
export function drawCharge(g:Ink,x:number,y:number,p:number) {
  const n=18, phase=p*2.6+p*p*1.8;
  for(let i=0;i<n;i++) {
    const f=1-((phase+i*.619)%1), a=i*2.4+phase*1.5;
    const radius=(55+noise(i)*43)*(.77+.23*p);
    const opacity=Math.sin(f*Math.PI)*(.48+.52*p);
    let xx=0,yy=0;
    g.lineStyle(1.6+p, i%3?cyan:ice,opacity*.86).beginPath();
    for(let k=0;k<5;k++){
      const t=f+(4-k)*.043, th=a-t*1.37, r=radius*t*t;
      xx=x+Math.cos(th)*r; yy=y+Math.sin(th)*r*.86;
      if(k===0)g.moveTo(xx,yy);else g.lineTo(xx,yy);
    }
    g.strokePath().fillStyle(ice,opacity).fillCircle(xx,yy,1.6+p);
  }
  const r=3+p*10+Math.sin(phase*12)*1.15;
  g.lineStyle(2,cyan,p*.8).strokeCircle(x,y,12+22*(1-p));
  plasma(g,x,y,r,.7+.3*p);
  if(p>.55)g.lineStyle(1.6,ice,(p-.55)*1.9).lineBetween(x-25*p,y,x+25*p,y);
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

export function drawOverload(g:Ink,x:number,y:number,scale:number,time:number) {
  // Crawl over the silhouette, with occasional forks grounding at the feet.
  const key=Math.floor(time*16)*83, alpha=Math.min(1,time*4);
  const w=34*scale, h=66*scale;
  g.lineStyle(2.5,cyan,alpha*.74).strokeEllipse(x,y-1,2.3*w,w);
  for(const s of [-1,1]) {
    const dx=w*s*(.73+noise(key+s)*.34);
    const top=y-h-10*scale*noise(key+4*s);
    const bottom=y-h*(.23+.25*noise(key+9*s));
    arc(g,x,top,x+dx,y-.72*h,key+13*s,8,alpha);
    arc(g,x+dx,y-.72*h,x+dx*.55,bottom,key+17*s,9,alpha);
    if(noise(key+5*s)>.28)arc(g,x+dx*.55,bottom,x+w*s*.72,y,key+22*s,7,alpha);
    plasma(g,x+dx,y-.72*h,3.4,alpha);
  }
  if(noise(key)>.36)arc(g,x-w*.75,y-h*.32,x+w*.78,y-h*.69,key+31,8,alpha);
}
