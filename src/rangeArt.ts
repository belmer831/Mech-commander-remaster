// The preview and the live field use the same tile coordinates and cover heights.
// Bake the floor once per layout. Obstacles stay separate for unit occlusion.
import type Phaser from 'phaser';
import type { GameMap } from './map';
import { signalTiles } from './radar';
import { fieldGeometry } from './radarArt';
import { toScreen } from './iso';
import { rangeBounds, type Exercise } from './range';

type C = CanvasRenderingContext2D;
type V = [number,number];
const hub=toScreen(28.5,28.5);
const tau=2*Math.PI;
function at(x:number,y:number):V {const p=toScreen(x,y);return [p.x-hub.x,p.y-hub.y];}
function line(c:C,points:V[],stroke:string,width=1,fill?:string|CanvasGradient) {
  c.beginPath();
  for(const [x,y] of points)c.lineTo(x,y);
  if(fill){ c.closePath();c.fillStyle=fill;c.fill(); }
  c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
}
function plate(c:C,x:number,y:number,r:number,color:string) {
  c.save();c.translate(x,y);c.scale(1,.5);
  const glow=c.createRadialGradient(0,0,0,0,0,r*1.38);
  glow.addColorStop(0,color+'45');glow.addColorStop(.76,color+'20');glow.addColorStop(1,color+'00');
  c.fillStyle=glow;c.fillRect(-r*1.4,-r*1.4,r*2.8,r*2.8);
  const arc=(rr:number,a:number,b:number,width:number,s:string)=>{
    c.beginPath();c.arc(0,0,rr,a,b);c.strokeStyle=s;c.lineWidth=width;c.stroke();
  };
  arc(r,0,tau,2,color+'99');
  for(let i=0;i<8;i++) {
    const a=i*tau/8;
    arc(r-7,a+.05,a+.7,6,color+(i%2?'ad':'5c'));
    arc(r+5,a-.022,a+.022,10,color);
  }
  for(let i=0;i<48;i++)arc(r-17,i*tau/48,i*tau/48+.016,4,color+'b0');
  c.restore();
}
function floor(c:C,map:GameMap,config:Exercise,mini:boolean) {
  const {min,limit}=rangeBounds(config),far=limit-4,near=min+4;
  const corners:V[]=[[near,min],[far,min],[limit,near],[limit,far],[far,limit],[near,limit],[min,far],[min,near]];
  const outline=corners.map(([x,y])=>at(x,y));
  c.save();
  for(let i=0;i<8;i++) {
    const [x,y]=outline[i],[u,v]=outline[(i+1)%8];
    const drop=mini?46:70;
    line(c,[[x,y],[u,v],[u,v+drop],[x,y+drop]],'#23647c',2,'#071925');
    for(let j=0;j<14;j++) {
      const a=x+(u-x)*j/14,b=y+(v-y)*j/14;
      line(c,[[a,b+6],[a,b+drop]],'#14617c',2);
      line(c,[[a,b+18],[a+(u-x)/22,b+18+(v-y)/22]],j%3?'#147b98':'#68ecff',5);
    }
    line(c,[[x,y+drop-8],[u,v+drop-8]],'#209cb8',2);
  }
  const g=c.createRadialGradient(12,-36,4,0,0,551);
  g.addColorStop(0,'#174456');g.addColorStop(.52,'#102f40');g.addColorStop(1,'#071b2c');
  line(c,outline,'#6cd9f8',3,g);
  c.save();c.clip();
  for(let y=min;y<limit;y++) for(let x=min;x<limit;x++) {
    const [a,b]=at(x,y),major=(x+y)%4===0;
    line(c,[[a,b],[a+32,b+16],[a,b+32],[a-32,b+16]],mini?'#2c7488':'#225067',mini?2.6:1,((x*5+y*13)%7<2)?'#6defff07':'#0830450a');
    if(major) {
      line(c,[[a-3,b],[a+3,b]],'#408098',1.5);
      line(c,[[a,b-2],[a,b+2]],'#408098',1.5);
    }
  }
  for(let i=20;i<limit;i+=4) for(const swap of [false,true]){
    line(c,swap?[at(i,min),at(i,limit)]:[at(min,i),at(limit,i)],'#50b8df55',1.4);
  }
  const tar=map.practiceCamp??map.spawns[0],start=map.playerStart;
  const [tx,ty]=at(tar.x,tar.y),[sx,sy]=at(start.x,start.y);
  // Physical distance rings, measured in simulation tiles.
  if(!mini && config.mission!=='radar') for(const d of [3,6,9,12]) {
    const r=d*Math.SQRT2*32;
    c.beginPath();c.ellipse(tx,ty,r,r*.5,0,0,tau);c.setLineDash([8,7]);
    c.strokeStyle='#67c3d783';c.lineWidth=1.5;c.stroke();c.setLineDash([]);
    for(const s of [-1,1]){
      const a=Math.PI/2+.34*s,x=tx+r*Math.cos(a),y=ty+r*.5*Math.sin(a);
      c.fillStyle='#103243';c.fillRect(x-12,y-8,24,16);
      c.textAlign='center';c.font='600 14px monospace';c.fillStyle='#73bbd2';c.fillText(''+d,x,y+5);
    }
  }
  for(let i=0;i<8;i++) {
    const [x,y]=outline[i], [a,b]=outline[(i+1)%8];
    line(c,[[x*.974,y*.974],[a*.974,b*.974]],'#2889a8',6);
    line(c,[[x*.95,y*.95],[a*.95,b*.95]],'#1c5b70',3);
    line(c,[[x,y],[(x+a)*.5,(y+b)*.5]],'#a1efff',6);
  }
  if(config.mission==='radar') { c.restore(); c.restore(); return; }
  plate(c,tx,ty,mini?72:60,'#ff8068');
  plate(c,sx,sy,mini?105:119,'#57d8fc');
  if(!mini) {
    const id=['range','cover','flank'].indexOf(config.course)+1;
    for(const side of [-1,1]) {
      c.save();c.translate(side*172,24);c.transform(.95,side*-.475,side*.79,.5,0,0);
      c.fillStyle='#70d7f373';c.font='bold 41px S3Head,monospace';c.textAlign='center';
      c.fillText('SIM  /  0'+id,0,0);
      c.fillRect(-54,8,108,2);
      for(let i=0;i<=16;i++)c.fillRect(i*6-48,14,2,i%4?4:9);
      c.restore();
    }
    // Recessed projectors around the outer rail.
    for(const [x,y] of outline){
      const a=x*.89,b=y*.89;
      const h=c.createLinearGradient(0,b,0,b-110);h.addColorStop(0,'#51d9ff60');h.addColorStop(1,'#49dfff00');
      c.fillStyle=h;c.fillRect(a-9,b-110,18,110);c.fillStyle='#b1fbff';c.fillRect(a-10,b-3,20,4);
    }
    for(const w of map.walls){
      const [x,y]=at(w.x,w.y);
      line(c,[[x-30,y+17],[x+30,y+17],[x+14,y+39],[x-16,y+40]],'#0d223300',1,'#001524a0');
    }
  }
  c.restore();c.restore();
}
function barrier(c:C,h:1|2) {
  const z=h===1?14:29;
  const edge=h===1?'#8de7ed':'#85d4ff';
  line(c,[[0,16],[32,32],[32,32+z],[0,16+z]],'#2f9fba',1,'#0c3548');
  line(c,[[32,32],[64,16],[64,16+z],[32,32+z]],'#397f9c',1,'#0b253b');
  for(let y=5;y<z;y+=4) line(c,[[2,16+y],[32,31+y],[62,16+y]],'#539bc776',1);
  for(const [x,y] of [[1,16],[32,32],[63,16]]) line(c,[[x,y],[x,y+z-1]],'#68ccee',1.4);
  line(c,[[0,16],[32,0],[64,16],[32,32]],edge,1.8,h===1?'#328394':'#245f8a');
  line(c,[[6,16],[32,3],[58,16],[32,29],[6,16]],'#bceaff99',1.5);
  if(h===1)for(let i=-2;i<=2;i++)line(c,[[25+i*5,19+i*2.5],[39+i*5,12+i*2.5]],'#ade4ec83',2.5);
  else line(c,[[17,16],[32,8.5],[47,16],[32,23.5],[17,16]],'#5db9de',1.3);
  line(c,[[5,22],[24,31.5]],edge,2.5);
}
export const rangeWall=(h:number)=>'sim-barrier-'+h;
export function installRange(scene:Phaser.Scene,map:GameMap,config:Exercise) {
  const key='sim-surface-'+(map.practiceCamp?'camp-':config.mission==='radar'?'relay-':'')+config.course;
  function texture(k:string,w:number,h:number,paint:(c:C)=>void){
    if(scene.textures.exists(k))return;
    const tex=scene.textures.createCanvas(k,w,h)!;
    paint(tex.context);tex.refresh();tex.setFilter(0);
  }
  const relay=config.mission==='radar';
  const half=relay?720:592,top=relay?382:318;
  texture(key,half*2,top+418,c=>{
    c.translate(half,top);
    for(let i=-27;i<=27;i++) {
      line(c,[[i*64-800,-400],[i*64+800,400]],'#113144',1);
      line(c,[[i*64-800,400],[i*64+800,-400]],'#113144',1);
    }
    floor(c,map,config,false);
  });
  for(const h of [1,2] as const)texture(rangeWall(h),128,128,c=>{ c.scale(2,2);barrier(c,h); });
  scene.add.image(hub.x-half,hub.y-top,key).setOrigin(0).setDepth(-100);
}
export function rangePreview(canvas:HTMLCanvasElement,map:GameMap,config:Exercise,count:number) {
  const relay=config.mission==='radar';
  canvas.width=relay?1370:1100;canvas.height=relay?760:map.practiceCamp?680:632;
  const c=canvas.getContext('2d')!;c.translate(canvas.width/2,relay?360:map.practiceCamp?346:296);
  floor(c,map,config,true);
  const sources=map.spawns.filter(s=>s.type==='radar');
  for(const post of sources) if(post.satelliteOf) {
    const dish=sources.find(s=>s.network===post.satelliteOf);
    if(dish) line(c,[at(dish.x,dish.y),at(post.x,post.y)],'#ffce6a',5);
  }
  if(sources.length) {
    const {faces,hatch,border}=fieldGeometry(signalTiles(map,sources));
    c.save();c.translate(-hub.x,-hub.y);
    c.fillStyle='#ffb33430';
    for(const face of faces) {
      c.beginPath();
      for(const p of face)c.lineTo(p.x,p.y);
      c.fill();
    }
    for(const [a,b] of hatch)line(c,[[a.x,a.y],[b.x,b.y]],'#ffdc795e',3);
    for(const [a,b] of border)line(c,[[a.x,a.y],[b.x,b.y]],'#ffbc47',4);
    c.restore();
  }
  for(const w of [...map.walls].sort((a,b)=>a.x+a.y-b.x-b.y)) {
    const [x,y]=at(w.x,w.y);c.save();c.translate(x-32,y-(w.h===1?14:29));barrier(c,w.h);c.restore();
  }
  const token=(p:{x:number;y:number;type?:string;satelliteOf?:string},enemy:boolean,dx=0)=>{
    const [x,y]=at(p.x,p.y),color=p.type==='radar'?'#ffbc47':enemy?'#ff9179':'#7cffdd';
    c.save(); c.translate(x+dx,y);
    if(p.satelliteOf)c.scale(.72,.65);
    if(map.practiceCamp && enemy)c.scale(.93,.83);
    const g=c.createLinearGradient(0,0,0,-115);g.addColorStop(0,color+'10');g.addColorStop(1,color+'92');
    c.fillStyle=g;c.fillRect(-15,-94,30,94);c.strokeStyle=color;c.lineWidth=5;c.beginPath();c.ellipse(0,0,25,13,0,0,tau);c.stroke();
    c.shadowColor=color;c.shadowBlur=20;c.fillStyle=color;c.translate(0,-89);
    if(p.type==='radar') {
      c.fillStyle=color;c.beginPath();c.arc(0,0,8,0,tau);c.fill();
      for(const r of [18,31]) {
        c.strokeStyle=color;c.lineWidth=6;c.beginPath();c.arc(0,0,r,Math.PI,tau);c.stroke();
      }
    } else if(enemy)line(c,[[0,-25],[25,0],[0,25],[-25,0]],'#ffeede',4,color);
    else line(c,[[0,-23],[-19,16],[0,8],[19,16]],'#d8fffa',3,color);
    c.restore();
  };
  // Match the actual squad formation and draw the back rank first.
  for(let i=0;i<count;i++){
    const [dx,dy]=[[0,0],[1.4,-1.3],[-.6,1.5]][i];
    token({x:map.playerStart.x+dx,y:map.playerStart.y+dy},false);
  }
  for(const target of [...map.spawns].reverse())token(target,true);
}
