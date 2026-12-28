import type Phaser from 'phaser';
import { toScreen } from './iso';
import type { GameMap } from './map';
import type { Unit } from './sim';
import { RELAY, inSignal, signalTiles, supplies } from './radar';

export const POST_TEXTURE='relay-post';
export const RELAY_BASE=64;
export const RELAY_TEXTURE='relay-r1';
const amber=0xffb334, shine=0xffdc79, ink=0x21190e, tau=Math.PI*2;
const sweep=(time:number)=>time*tau/4.8;
export const dishFrame=(time:number)=>Math.round(sweep(time)/tau*RELAY_BASE)%RELAY_BASE;
type Pen=Phaser.GameObjects.Graphics;
type Point={x:number;y:number};
type Line=[Point,Point];

// Intersect parallel lines x+y=constant with the outer edges of the lit tiles.
// Pairing crossings handles gaps and holes. The phase stays fixed to the world
// when posts go offline, and avoids passing through any grid vertices.
export function fieldGeometry(tiles:ReturnType<typeof signalTiles>) {
  const faces:Point[][]=[], border:Line[]=[], hatch:Line[]=[];
  const crossings=new Map<number,Point[]>();
  const spacing=32, phase=8;
  for(const {x,y,edges} of tiles) {
    const corners=[toScreen(x,y),toScreen(x+1,y),toScreen(x+1,y+1),toScreen(x,y+1)];
    faces.push(corners);
    for(let i=0;i<4;i++) {
      if(!edges[i])continue;
      const a=corners[i],b=corners[(i+1)%4];
      border.push([a,b]);
      const u=a.x+a.y,v=b.x+b.y;
      const first=Math.ceil((Math.min(u,v)-phase)/spacing)*spacing+phase;
      for(let d=first;d<Math.max(u,v);d+=spacing) {
        const t=(d-u)/(v-u);
        const list=crossings.get(d)??[];
        list.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
        crossings.set(d,list);
      }
    }
  }
  for(const line of crossings.values()) {
    line.sort((a,b)=>a.x-b.x);
    for(let i=1;i<line.length;i+=2)hatch.push([line[i-1],line[i]]);
  }
  return {faces,border,hatch};
}

// Send one packet per recipient, even in overlapping fields. Both ends of
// each animation are supplied by the visible-unit pass to respect fog.
export function servingStation(sources:Unit[], receiver:Unit) {
  let best:Unit|undefined, distance=Infinity;
  for(const s of sources) {
    if(s.team!==receiver.team || !inSignal(s,receiver))continue;
    const d=(s.x-receiver.x)**2+(s.y-receiver.y)**2;
    if(d<distance) { best=s;distance=d; }
  }
  return best;
}

const period=4, toPost=.65, toUnit=1.15;
function packet(g:Pen,a:Point,b:Point,t:number,k:number) {
  if(t<0 || t>=1)return;
  const dx=b.x-a.x,dy=b.y-a.y;
  const x=a.x+dx*t,y=a.y+dy*t;
  const tail=Math.min(t,20*k/Math.max(1,Math.hypot(dx,dy)));
  g.lineStyle(2*k,shine,.86).lineBetween(x-dx*tail,y-dy*tail,x,y);
  g.fillStyle(amber,.26).fillCircle(x,y,5*k);
  g.fillStyle(0xffefb8).fillCircle(x,y,2.5*k);
}

export class RadarField {
  private sources:Unit[]=[];
  private geometry=fieldGeometry([]);

  draw(g:Pen,map:GameMap,sources:Unit[],receivers:Unit[],time:number,alpha:number,k:number) {
    if (this.sources.length!==sources.length || sources.some((u,i)=>this.sources[i]!==u)) {
      this.sources=sources;
      this.geometry=fieldGeometry(signalTiles(map,sources));
    }
    if (!sources.length) return;
    const {faces,hatch,border}=this.geometry;
    g.fillStyle(amber,.10);
    for(const face of faces) g.fillPoints(face,true);
    g.lineStyle(2.4,shine,.24);
    for(const [a,b] of hatch)g.lineBetween(a.x,a.y,b.x,b.y);
    for(const [a,b] of border) {
      g.lineStyle(5,amber,.21).lineBetween(a.x,a.y,b.x,b.y);
      g.lineStyle(2,amber,.98).lineBetween(a.x,a.y,b.x,b.y);
    }
    // The sweep indicates direction only. Every lit tile is active throughout.
    const beat=time%period;
    for(const s of sources) {
      const c=toScreen(s.x,s.y), angle=sweep(time);
      if(s.satelliteOf) {
        const h=sources.find(src=>supplies(src,s));
        if(h) {
          const start=toScreen(h.x,h.y);
          const dx=c.x-start.x,dy=c.y-start.y;
          const n=Math.ceil(Math.hypot(dx,dy)/14);
          g.lineStyle(2.4,shine,.78);
          for(let i=1;i<n-1;i++) {
            g.lineBetween(start.x+dx*i/n,start.y+dy*i/n,start.x+dx*(i+.55)/n,start.y+dy*(i+.55)/n);
          }
          packet(g,start,c,beat/toPost,k);
        }
        continue;
      }
      const radius=RELAY.radius-.55;
      const end=(a:number)=>toScreen(s.x+Math.cos(a)*radius,s.y+Math.sin(a)*radius);
      let p=end(angle);
      g.lineStyle(2.1,shine,.94).lineBetween(c.x,c.y,p.x,p.y);
      for(let i=0;i<18;i++) {
        const q=end(angle-(i+1)*.05);
        g.fillStyle(amber,.31*(1-i/18)).fillTriangle(c.x,c.y,p.x,p.y,q.x,q.y);
        p=q;
      }
    }
    if(beat<toPost || beat>=toUnit)return;
    for(const u of receivers) {
      const source=servingStation(sources,u);
      if(!source)continue;
      const end=toScreen(u.px+(u.x-u.px)*alpha,u.py+(u.y-u.py)*alpha);
      packet(g,toScreen(source.x,source.y),end,(beat-toPost)/(toUnit-toPost),k);
    }
  }
}

// Upright at all zooms. The shield owns the opposite end of the bar.
export function signalBadge(g:Pen,x:number,y:number,k:number,time:number) {
  const arrival=time%period-toUnit;
  const lit=arrival>=0 && arrival<.32;
  g.fillStyle(ink).fillCircle(x,y,10*k);
  g.fillStyle(lit?0xfff2b7:0xffbf46).fillCircle(x,y,8.5*k);
  g.fillStyle(ink).fillCircle(x-3.4*k,y+3.4*k,1.55*k);
  g.lineStyle(1.8*k,ink,1);
  for(const r of [4.6,8.4]) {
    g.beginPath();
    g.arc(x-3.4*k,y+3.4*k,r*k,-Math.PI/2,0,false);
    g.strokePath();
  }
}
