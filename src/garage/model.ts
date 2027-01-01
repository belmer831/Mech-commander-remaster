import { box, ink, plane, project, rounded, steel, type Canvas, type Paint, type Vertex } from '../terminal/model';
import { apron } from './drill';

// GURA 07. All distances are tiles. Local Y+ points from the back wall
// through the opening to the loading apron, local Z+ points up.
const shell: Paint=['#ffe8cb','#b89692','#ecc1ae'];
const trim: Paint=['#ffdfbe','#dcb4a5','#ffcfaf'];
const base: Paint=['#806876','#382b42','#47354c'];
const brass: Paint=['#ffe290','#e39132','#ffba42'];

function face(c:Canvas, x:number,y:number,z:number, draw:()=>void) {
  plane(c,[x,y,z],[1,0,0],[0,0,-1],draw);
}
function side(c:Canvas,x:number,y:number,z:number,draw:()=>void) {
  plane(c,[x,y,z],[0,-1,0],[0,0,-1],draw);
}
function polygon(c:Canvas,points:Vertex[]) {
  c.beginPath(); for(const p of points)c.lineTo(...project(p)); c.closePath();
}
// A narrow radius catches the sun on the same corners as the canal kit.
// Only the exterior is eased. The slats, rails and tool drawers stay straight.
function casing(c: Canvas, x: number, y: number, z: number, w: number, d: number, h: number,
                colors: Paint, radius = .082) {
  const X = x+w, Y = y+d, Z = z+h, r = Math.min(radius, w/2, d/2);
  const [roof, front, right] = colors;
  // Trace the visible perimeter between the two silhouette tangents.
  const rim: [number, number][] = [];
  for (const [cx,cy,start,end] of [
    [X-r,y+r,-2,0], [X-r,Y-r,0,4], [x+r,Y-r,4,6],
  ]) {
    for(let i=start;i<=end;i++)rim.push([cx+r*Math.cos(i*Math.PI/8),cy+r*Math.sin(i*Math.PI/8)]);
  }
  const dye = (s: string) => [1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
  const a=dye(right), b=dye(front);
  for(let i=1;i<rim.length;i++) {
    const [u,v]=rim[i-1], [U,V]=rim[i];
    const f=Math.max(0,Math.min(1,(i-3)/5));
    c.fillStyle='rgb('+a.map((n,j)=>Math.round(n+(b[j]-n)*f)).join(',')+')';
    polygon(c,[[u,v,z],[U,V,z],[U,V,Z],[u,v,Z]]);
    c.fill();c.lineWidth=.24;c.strokeStyle=c.fillStyle;c.stroke();
  }
  c.beginPath();
  for (const [u,v] of rim)c.lineTo(...project([u,v,z]));
  c.lineWidth=.32;c.strokeStyle='#3924428a';c.stroke();
  plane(c,[x,y,Z],[1,0,0],[0,1,0],()=>rounded(c,0,0,w,d,r,roof));
  c.beginPath();
  for (const [u,v] of rim)c.lineTo(...project([u,v,Z]));
  c.lineWidth=.38;c.strokeStyle='#ffe2bdc4';c.stroke();
}

function gear(c:Canvas,r:number,col:string) {
  c.beginPath();
  for(let i=0;i<8;i++)for(const [a,d] of [[-.5,.78],[-.235,.78],[-.205,1],[.205,1],[.235,.78]]) {
    const t=(i+a)*Math.PI/4;
    c.lineTo(r*d*Math.cos(t),r*d*Math.sin(t));
  }
  c.closePath(); c.moveTo(.395*r,0); c.arc(0,0,.395*r,0,2*Math.PI);
  c.fillStyle=col;c.fill('evenodd');
}
function fan(c:Canvas) {
  for(let i=0;i<=10;i++){
    plane(c,[.77,-.05,1.91+.012*i],[1,0,0],[0,1,0],()=>{
      c.fillStyle=i===10?'#ffdfbc':i===0?'#926f70':'#9e7b7b';
      c.beginPath();c.arc(0,0,.411,0,Math.PI*2);c.fill();
    });
  }
  plane(c,[.77,-.05,2.031],[1,0,0],[0,1,0],()=>{
    c.fillStyle='#221f37';c.beginPath();c.arc(0,0,.344,0,Math.PI*2);c.fill();
    c.rotate(-.24);
    for(let i=0;i<4;i++){
      c.fillStyle='#c28e69';c.beginPath();c.moveTo(.06,-.043);c.lineTo(.29,-.107);
      c.arc(0,0,.31,-.34,.39);c.lineTo(.063,.045);c.fill();
      c.fillStyle='#f9c484';c.fillRect(.11,-.035,.17,.04);
      c.rotate(Math.PI/2);
    }
    c.fillStyle='#f3cab4';c.beginPath();c.arc(0,0,.093,0,Math.PI*2);c.fill();
    c.fillStyle='#6a4956';c.beginPath();c.arc(0,0,.032,0,Math.PI*2);c.fill();
  });
}

function housing(c:Canvas){
  // Side service panels, base course and the upper band.
  casing(c,-1.48,-.92,0,2.96,1.86,.215,base);
  casing(c,-1.48,-.92,.215,2.96,1.86,1.385,shell);
  side(c,1.482,.94,1.596,()=>{
    c.fillStyle='#af452b';c.fillRect(.065,.738,1.73,.164);
    c.fillStyle='#ea712e';c.fillRect(.065,.763,1.73,.113);
    for (const s of [.18,1.64]) {
      c.fillStyle='#7f526683';c.fillRect(s,.015,.012,1.36);
      c.fillStyle='#fff3c877';c.fillRect(s+.014,.015,.009,1.36);
    }
    for (const s of [.29,1.11]){
      c.fillStyle=ink;c.fillRect(s,.975,.42,.304);
      for(let i=0;i<3;i++){c.fillStyle='#967780';c.fillRect(s+.009,.995+i*.096,.402,.031)}
    }
    c.fillStyle='#44364a';c.font='900 .72px Arial'; c.textAlign='center';
    c.fillText('07',.91,.62);
    c.fillStyle='#271d3b43';c.fillRect(.045,0,1.77,.075);
  });
  // The roof rim is open in the middle, with the louvres and fan set down inside.
  casing(c,-1.52,-.97,1.595,3.04,1.95,.16,trim);
  casing(c,-1.39,-.85,1.755,2.78,1.58,.043,['#c39e96','#9e7b7d','#c5a198']);
  // Stepped parapet with the same inset roof edge as neighboring towers.
  casing(c,-1.42,-.87,1.793,2.84,1.6,.108,trim,.114);
  plane(c,[0,0,1.902],[1,0,0],[0,1,0],()=>{
    rounded(c,-1.327,-.775,2.654,1.438,.092,'#977074');
    rounded(c,-1.30,-.745,2.60,1.39,.078,'#c8a299');
  });
  casing(c,-1.126,-.54,1.905,1.22,1,.071,trim);
  plane(c,[0,0,1.98],[1,0,0],[0,1,0],()=>{
    for(let j=0;j<3;j++) {
      const x=-1.064+j*.375;
      c.fillStyle='#2c233e';c.fillRect(x,-.474,.347,.854);
      for(let i=1;i<7;i++){
        c.fillStyle='#7d5965';c.fillRect(x,-.49+i*.124,.347,.043);
        c.fillStyle='#a38182';c.fillRect(x,-.493+i*.124,.347,.011);
      }
    }
  });
  fan(c);

}

function interior(c:Canvas,empty:boolean) {
  c.save();
  polygon(c,[[-1.11,.971,0],[1.11,.971,0],[1.11,.971,1.46],[-1.11,.971,1.46]]);c.clip();
  box(c,-1.15,-.08,0,2.4,.05,1.72,['#231e35','#251e36','#221f35']);
  box(c,-1.19,-.045,0,.095,1.09,1.76,['#36293e','#1e192b','#362839']);
  box(c,-1.12,0,-.02,2.29,1.02,.025,['#574354','#251e36','#2b2132']);
  for(const x of [-.87,.05,.82]) box(c,x,.01,0,.066,.08,1.42,['#574054','#392a43','#1e192c']);
  for(const x of [-.46,.4]) box(c,x,.15,.012,.084,.88,.032,steel);
  const tool:Paint=['#ff8531','#b74622','#803029'];
  for (const [x,y,w,h] of [[-1.054,.195,.325,.519],[.315,.31,.44,.38]]){
    box(c,x,y,0,w,.45,h,tool);
    for(let i=0;i<(h>.5?3:2);i++){
      box(c,x+.022,y+.45,h-.168-i*.162,w-.044,.019,.132,['#ff9846','#da6729','#662740']);
      box(c,x+.062,y+.477,h-.115-i*.162,w-.124,.012,.05,['#ffdaa7','#ecc49e','#af715c']);
    }
  }
  face(c,-.56,.34,.78,()=>{
    c.fillStyle='#101c2a';c.fillRect(-.455,-.04,.91,.17);
    c.fillStyle=empty?'#51495f':'#76ffd945';c.fillRect(-.402,-.01,.804,.11);
    if(!empty){
      c.fillStyle='#a5ffda';c.fillRect(-.34,0,.68,.076);
      const g=c.createRadialGradient(0,.044,0,0,.044,.62);
      g.addColorStop(0,'#80ffbe4c');g.addColorStop(1,'#28fed300');c.fillStyle=g;c.fillRect(-.68,-.6,1.36,1.28);
    }
  });
  c.restore();
}

function pallet(c:Canvas,t:number,gearArt:((ctx:Canvas,x:number,y:number)=>void) | undefined) {
  // The loaded tray is already visible inside as soon as the shutter rises.
  const y=.35+(1+apron-.35)*t;
  c.save();
  // The top and side edges mask the travelling cargo as it passes the frame.
  polygon(c,[[-1.1,.97,1.45],[1.1,.97,1.45],[1.1,.97,0],[1.1,3.35,0],[-1.1,3.35,0],[-1.1,.97,0]]);
  c.clip();
  if(y>.87){
    for(const x of [-.46,.4]){
      box(c,x,.965,.002,.084,y-.79,.032,base);
      box(c,x+.026,.965,.034,.032,y-.79,.009,shell);
    }
  }
  box(c,-.64,y-.476,.012,1.28,1.003,.033,['#271e30','#271e30','#271e30']);
  casing(c,-.603,y-.487,.045,1.206,.974,.075,brass);
  casing(c,-.497,y-.402,.12,.994,.804,.045,steel);
  for(const x of [-.605,.45])for(const j of [-.48,.354])box(c,x,y+j,.026,.155,.145,.101,base);
  for(let i=-1;i<=1;i++)box(c,i*.247-.053,y+.49,.044,.1,.007,.051,base);
  for(const x of [-.43,.43])for(const j of [-.35,.32])box(c,x-.017,y+j,.165,.035,.036,.012,trim);
  if(gearArt){
    const [sx,sy]=project([0,y,0]);
    gearArt(c,sx,sy);
  }
  c.restore();
}

function shutter(c:Canvas,lift:number) {
  face(c,0,.983,1.48,()=>{
    c.beginPath();c.rect(-1.122,0,2.244,1.493);c.clip();
    c.translate(0,-1.51*lift);
    c.fillStyle='#102036';c.fillRect(-1.123,0,2.246,1.5);
    for(let i=0;i<10;i++){
      c.fillStyle='#245168';c.fillRect(-1.12,i*.134+.017,2.24,.116);
      c.fillStyle='#42717a';c.fillRect(-1.12,i*.134+.018,2.24,.017);
    }
    c.save();c.translate(0,.715);
    gear(c,.449,'#ffc056');
    c.clip('evenodd');c.fillStyle='#b35d2766';
    for(let i=0;i<10;i++)c.fillRect(-.5,i*.134-.715,1,.024);
    c.restore();
    c.fillStyle='#38273a';c.fillRect(-1.12,1.335,2.24,.17);
    for(let i=-4;i<=4;i++){
      const x=i*.273;
      c.fillStyle='#ffb22e';c.beginPath();c.moveTo(x-.14,1.475);c.lineTo(x-.04,1.352);
      c.lineTo(x+.097,1.352);c.lineTo(x-.008,1.475);c.fill();
    }
    c.fillStyle='#140d2759';c.fillRect(-1.12,0,2.24,.124);
  });
}

export function drawSalvageGarage(c:Canvas,lift:number,tray:number,lit:boolean,empty:boolean,art?:(ctx:Canvas,x:number,y:number)=>void) {
  c.lineJoin='round';
  housing(c);
  interior(c,empty);
  if(lift>0) pallet(c,tray,art);
  shutter(c,lift);
  box(c,-1.233,.946,1.428,2.466,.093,.149,base);
  casing(c,-1.261,.963,1.565,2.522,.147,.198,trim);
  for(const center of [-1.273,1.273]){
    const x=center-.159;
    casing(c,x,.882,0,.318,.246,.288,base);
    casing(c,x,.882,.288,.318,.235,1.215,trim);
    casing(c,x,.882,1.5,.318,.235,.055,base);
    casing(c,x-.035,.854,1.55,.388,.312,.25,trim);
    face(c,center,1.122,1.24,()=>{
      rounded(c,-.073,0,.146,.667,.034,'#302139');
      rounded(c,-.051,.044,.102,.574,.021,empty?'#696172':lit?'#27ceaf':'#e1842d');
      if(!empty){
        const glow=lit?'#89ffcf':'#ffce3e';
        c.fillStyle=glow+'44';c.fillRect(-.095,.023,.19,.611);
        c.fillStyle=glow;c.fillRect(-.037,.082,.074,.494);
        c.fillStyle=lit?'#d9ffda':'#ffed84';c.fillRect(-.017,.084,.034,.49);
      }
    });
  }
}
