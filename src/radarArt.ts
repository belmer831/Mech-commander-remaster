import type Phaser from 'phaser';
import { toScreen } from './iso';
import type { GameMap } from './map';
import type { Unit } from './sim';
import { RELAY, signalTiles, supplies } from './radar';

export const POST_TEXTURE='relay-post';
export const RELAY_TEXTURE='relay-r1';
export const RELAY_BASE=64;
const amber=0xffb334, shine=0xffdc79, tau=Math.PI*2;
const sweep=(time:number)=>time*tau/4.8;
export const dishFrame=(time:number)=>Math.round(sweep(time)/tau*RELAY_BASE)%RELAY_BASE;
type Pen=Phaser.GameObjects.Graphics;

export class RadarField {
  private sources:Unit[]=[];
  private tiles:ReturnType<typeof this.layout>=[];
  private layout(map:GameMap,sources:Unit[]) {
    return signalTiles(map,sources).map(({x,y,edges})=>{
      const corners=[toScreen(x,y),toScreen(x+1,y),toScreen(x+1,y+1),toScreen(x,y+1)];
      return {corners,border:corners.flatMap((a,i)=>edges[i]?[[a,corners[(i+1)%4]]]:[])};
    });
  }

  draw(g:Pen,map:GameMap,sources:Unit[],time:number) {
    if (this.sources.length!==sources.length || sources.some((u,i)=>this.sources[i]!==u)) {
      this.sources=sources;
      this.tiles=this.layout(map,sources);
    }
    if (!sources.length) return;
    g.fillStyle(amber,.135);
    for(const tile of this.tiles) g.fillPoints(tile.corners,true);
    for(const {border} of this.tiles) for(const [a,b] of border) {
      g.lineStyle(5,amber,.21).lineBetween(a.x,a.y,b.x,b.y);
      g.lineStyle(1.9,amber,.98).lineBetween(a.x,a.y,b.x,b.y);
    }
    // The sweep indicates direction only. Every lit tile is active throughout.
    for(const s of sources) {
      const c=toScreen(s.x,s.y), angle=sweep(time);
      if(s.satelliteOf) {
        // Only draw a link when both endpoints are visible.
        const h=sources.find(src=>supplies(src,s));
        if(h) {
          const start=toScreen(h.x,h.y);
          const dx=c.x-start.x,dy=c.y-start.y;
          const n=Math.ceil(Math.hypot(dx,dy)/14);
          g.lineStyle(2.4,shine,.78);
          for(let i=1;i<n-1;i++) {
            g.lineBetween(start.x+dx*i/n,start.y+dy*i/n,start.x+dx*(i+.55)/n,start.y+dy*(i+.55)/n);
          }
          const t=(time/2)%1;
          g.fillStyle(shine,.95).fillCircle(start.x+dx*t,start.y+dy*t,4);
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
      g.lineStyle(1.35,amber,.44);
      for(const r of [2,4])g.strokeEllipse(c.x,c.y,r*90.51,r*45.25);
    }
  }
}

// Upright at all zooms. The shield owns the opposite end of the bar.
export function signalBadge(g:Pen,x:number,y:number,k:number) {
  g.fillStyle(0x201914,.94).fillCircle(x,y,8*k);
  g.fillStyle(shine).fillCircle(x-3.5*k,y+3.5*k,1.6*k);
  g.lineStyle(1.75*k,shine,1);
  for(const r of [5,9]) {
    g.beginPath();
    g.arc(x-3.5*k,y+3.5*k,r*k,-Math.PI/2,0,false);
    g.strokePath();
  }
}
