// Map-space orders. Positions are always on the navigable polyline. Line weights,
// ticks and type are sized in screen pixels so they survive a phone pinch-zoom.
import type Phaser from 'phaser';
import type { Unit } from './sim';
import type { World } from './world';
import { HORIZON, patrolReturn, posAt, type Forecast } from './forecast';
import { toScreen } from './iso';
import { findPath } from './path';

type Point = { x: number; y: number };
const project = (p: Point) => toScreen(p.x,p.y);
const ink = 0x151c1e, chalk = 0xeeeede, patrol = 0xb3d8d6, range = 0xffbd78;
const attackMove = 0xe6c7aa;
const time = (t: number) => t.toFixed(1) + 's';
const dist = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.y-b.y);

export class Routes {
  private lines: Phaser.GameObjects.Graphics;
  private marks: Phaser.GameObjects.Graphics;
  private tags: Phaser.GameObjects.Graphics;
  private returns = new WeakMap<Unit, { loop: Unit['loop']; next: Point; end: Point; until: number; path: Point[] }>();
  private queued = new WeakMap<Point, { start: Point; path: Point[]; until: number }>();
  private segments: [Point, Point][] = [];
  private used = 0;
  private k = 1;

  constructor(private w: World) {
    // Orders remain legible in unexplored terrain without revealing the terrain itself.
    this.lines = w.add.graphics().setDepth(-38);
    this.marks = w.add.graphics().setDepth(-37);
    this.tags = w.add.graphics().setDepth(239999);
  }

  private arrow(x: number, y: number, dx: number, dy: number, color: number) {
    const k = this.k, g = this.lines;
    g.lineStyle(1.15*k, color, .88);
    g.beginPath();
    g.moveTo(x - (2*dx + 3*dy)*k, y - (2*dy - 3*dx)*k);
    g.lineTo(x + 2.5*dx*k, y + 2.5*dy*k);
    g.lineTo(x - (2*dx - 3*dy)*k, y - (2*dy + 3*dx)*k);
    g.strokePath();
  }

  // A continuous route, with a dashed return or queued leg. Drop only collinear
  // forecast samples, never a corner chosen by the pathfinder.
  private line(path: Point[], color: number, dashed=false, both=false, arrows=true) {
    const g = this.lines, k = this.k;
    if (path.length < 2) return;
    const pts:Point[] = [];
    for (const p of path) {
      const q = project(p), a = pts[pts.length-2], b = pts[pts.length-1];
      if (b && dist(b,q)<.001) continue;
      if (a && Math.abs((b.x-a.x)*(q.y-b.y)-(b.y-a.y)*(q.x-b.x)) < .001 &&
        (b.x-a.x)*(q.x-b.x)+(b.y-a.y)*(q.y-b.y)>0) pts.pop();
      pts.push(q);
    }
    for (const [width,c,alpha] of [[2.25,ink,.22],[1.05,color,dashed ? .63 : .73]]) {
      g.lineStyle(width*k,c,alpha);
      if (dashed) {
        let offset=0;
        for (let i=1;i<pts.length;i++) {
          const a=pts[i-1], b=pts[i], len=dist(a,b), dx=(b.x-a.x)/len, dy=(b.y-a.y)/len;
          for(let d=-offset;d<len;d+=9*k) {
            const s=Math.max(0,d), e=Math.min(len,d+4.5*k);
            if(e>s) g.lineBetween(a.x+s*dx,a.y+s*dy,a.x+e*dx,a.y+e*dy);
          }
          offset=(offset+len)%(9*k);
        }
      } else if (pts.length>1) {
        g.beginPath(); g.moveTo(pts[0].x,pts[0].y);
        for(let i=1;i<pts.length;i++) g.lineTo(pts[i].x,pts[i].y);
        g.strokePath();
      }
    }
    // One direction cue on the longest clear stretch. Short hops need only the pip.
    let longest = 0, span = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i-1], b = pts[i], len = dist(a, b);
      this.segments.push([a,b]);
      if (len > span) { longest = i; span = len; }
    }
    if (!arrows || span < (both ? 43 : 65)*k) return;
    const a = pts[longest-1], b = pts[longest];
    const dx = (b.x-a.x)/span, dy = (b.y-a.y)/span;
    const d = span * (both ? .5 : .67);
    const x = a.x + dx*d, y = a.y + dy*d;
    const offset = both ? 5*k : 0;
    this.arrow(x+dx*offset, y+dy*offset, dx, dy, color);
    if (both) this.arrow(x-dx*offset, y-dy*offset, -dx, -dy, color);
  }

  private waypoint(p: Point, c: number) {
    const {x,y} = project(p), g = this.marks, k = this.k;
    g.fillStyle(ink,.62); g.fillCircle(x,y,2.8*k);
    g.lineStyle(k,c,.86); g.strokeCircle(x,y,2.6*k);
  }

  private stop(q: Point, c: number, selected: boolean, joined = false) {
    const {x,y} = q, g = this.marks, k = this.k * (selected ? 1 : .8);
    const a = selected ? .92 : .48;
    g.fillStyle(ink,.57*a); g.fillRect(x-4*k,y-4*k,8*k,8*k);
    g.lineStyle(1.2*k,c,a); g.strokeRect(x-4*k,y-4*k,8*k,8*k);
    if (joined) this.diamond(q, 2.6*k, true);
  }

  private diamond(q: Point, r: number, filled: boolean) {
    const {x,y} = q, g = this.marks;
    g.beginPath();
    g.moveTo(x,y-r); g.lineTo(x+r,y); g.lineTo(x,y+r); g.lineTo(x-r,y);
    g.closePath();
    g.fillStyle(filled ? range : ink, filled ? .86 : .62); g.fillPath();
    g.lineStyle(1.25*this.k,range,.96); g.strokePath();
  }

  private loopMark(p: Point) {
    const {x,y} = project(p), g = this.marks, k = this.k;
    g.fillStyle(ink,.56); g.fillCircle(x,y,6*k);
    g.lineStyle(1.2*k,patrol,.94);
    g.beginPath(); g.arc(x,y,5*k,.15*Math.PI,1.95*Math.PI); g.strokePath();
    g.fillStyle(patrol,.96);
    g.fillTriangle(x+2*k,y-2*k,x+5.6*k,y+.4*k,x+7*k,y-3.7*k);
  }

  // Pool text objects. Alternate sides when flags share a short final leg.
  private label(p:Point, text:string, c:number, below=false) {
    const w=this.w, g=this.tags,k=this.k,v=w.cameras.main.worldView;
    const top=v.top+(w.ui.portrait?.mapTop ?? 0)/w.zoom, bottom=v.top+w.ui.stackTop/w.zoom;
    if(p.x<v.left || p.x>v.right || p.y<top || p.y>bottom) return;
    let t=w.fcTxt[this.used];
    if(!t) {
      t=w.add.text(0,0,'',{fontFamily:'ui-monospace,monospace',fontSize:'31px',
          stroke:'rgba(10,17,18,.84)',strokeThickness:5})
        .setOrigin(.5).setDepth(240000);
      w.fcTxt.push(t);
    }
    t.setText(text).setAlpha(.93).setScale(k/3).setColor('#'+c.toString(16).padStart(6,'0'));
    const hw=t.displayWidth/2+1*k,hh=7*k;
    const sign=below?1:-1;
    const candidates=[[0,19*sign],[-hw/k-15,0],[hw/k+15,0],[0,-19*sign],[0,49*sign],[0,-49*sign]];
    // Prefer open ground. A nearby segment or a mech can force a side label.
    for(const strict of [true,false]) for(const [dx,dy] of candidates) {
      const x=Math.max(v.left+hw+5*k,Math.min(v.right-hw-5*k,p.x+dx*k));
      const y=p.y+dy*k;
      if(y-hh<top || y+hh>bottom || (!dy && Math.abs(x-p.x)<hw+13*k)) continue;
      let free=true;
      for(let i=0;i<this.used;i++) {
        const o=w.fcTxt[i];
        if(Math.abs(x-o.x)<hw+o.displayWidth/2+10*k && Math.abs(y-o.y)<21*k) {free=false;break;}
      }
      if(!free) continue;
      if(strict) {
        if(this.segments.some(([a,b])=>{
          // Separating axes of a segment and an axis-aligned rectangle.
          if(Math.min(a.x,b.x)>x+hw || Math.max(a.x,b.x)<x-hw ||
             Math.min(a.y,b.y)>y+hh || Math.max(a.y,b.y)<y-hh) return false;
          const vx=b.x-a.x,vy=b.y-a.y;
          return Math.abs(vx*(y-a.y)-vy*(x-a.x))<=hw*Math.abs(vy)+hh*Math.abs(vx);
        })) continue;
        if([...w.sim.player,...w.sim.enemies].some(u=>{
          if(!u.alive || !w.sim.teamSees('player',u)) return false;
          const a=project(u);
          return Math.abs(x-a.x)<hw+27 && y+hh>a.y-76 && y-hh<a.y+14;
        })) continue;
      }
      const sx=Math.sign(x-p.x),sy=Math.sign(dy);
      g.lineStyle(.85*k,c,.62);
      if(dy) g.lineBetween(p.x,p.y+sy*6*k,Math.max(x-hw+3*k,Math.min(x+hw-3*k,p.x)),y-sy*hh);
      else g.lineBetween(p.x+sx*6*k,y,x-sx*hw,y);
      t.setPosition(x,y).setVisible(true); this.used++; return;
    }
  }

  // Cache the return path between turns. A lap can pass through many cells and
  // its closing leg must use the same obstacle rules as the outbound leg.
  private returnLeg(u:Unit) {
    const next=u.wps?.[0] ?? u.dest!, end=u.dest!, cache=this.returns.get(u);
    if(cache && cache.loop===u.loop && cache.next===next && cache.end===end && cache.until>this.w.sim.time) return cache.path;
    const path=patrolReturn(this.w.sim,u);
    this.returns.set(u,{loop:u.loop,next,end,until:this.w.sim.time+1,path});
    return path;
  }

  // Execute and orders beyond the forecast window still show queued destinations.
  queuedMove(from: Point, to: Point, attack: boolean, selected: boolean) {
    const c = attack ? attackMove : chalk;
    if (selected) {
      const sim = this.w.sim;
      let cached = this.queued.get(to);
      if (!cached || cached.until <= sim.time || dist(from, cached.start) > .01) {
        const start = { x: from.x, y: from.y };
        cached = { start, path: [start, ...findPath(sim.map, from.x, from.y, to.x, to.y)], until: sim.time + 1 };
        this.queued.set(to, cached);
      }
      this.line(cached.path, c, true);
    }
    this.waypoint(to, c);
  }

  private route(u:Unit,f:Forecast|undefined,selected:boolean,multi:boolean) {
    const w=this.w, loop=u.loop?.length && u.dest, k=this.k;
    const c=loop?patrol:u.order==='attackmove'?attackMove:chalk;
    const name=multi?u.name.toUpperCase()+'  ':'';
    const contact=f?.marks.find(m=>m.k==='engage');
    const walking=u.path.length && !(w.paused && u.order==='attack' && u.target);
    if(selected && walking) {
      const both=u.loop?.length===2;
      const path=[u,...u.path];
      if(loop) {
        const back=this.returnLeg(u);
        // Avoid doubling the stroke on a two-point out-and-back.
        if (!both || !back.every(p => path.some(q => dist(p,q) < .05))) {
          this.line(back,patrol,true,false,!both);
        }
        // A route may join a patrol partway along. Its approach is one-way.
        const first=u.loop![0];
        const join=path.findIndex(p=>dist(p,first)<.05);
        if(join>0 && back.length>1 && dist(back[back.length-1],first)<.05) {
          this.line(path.slice(0,join+1),chalk);
          path.splice(0,join);
        }
      }
      this.line(path,c,false,both,!loop || both);
      for (const wp of u.wps ?? []) {
        if (!u.loop?.some(p => dist(p,wp) < .05)) this.waypoint(wp,loop ? chalk : c);
      }
    }
    if (f && selected) {
      for (const leg of f.walks) this.line(leg.path, chalk, leg.step >= 0);
      for (const [i, path] of f.moves) {
        const st = u.queue?.[i];
        this.line(path, st?.k === 'move' && st.atk ? attackMove : chalk, true);
      }
      if (!loop && u.queue?.length) for (const m of f.marks) {
        if (m.k === 'way' && !u.wps?.some(p => dist(p,m) < .05)) this.waypoint(m, c);
      }
    }

    // The final move may be followed by time waiting on an ability. Show the
    // actual arrival time. A truncated preview must never imply a stop at 45s.
    let arrival;
    if (f && f.end < HORIZON && !loop) {
      for (let i = f.segs.length - 1; i >= 0; i--) {
        const s = f.segs[i];
        if (s.ax === s.bx && s.ay === s.by) continue;
        arrival = { x: s.bx, y: s.by, t: s.t1 };
        break;
      }
    }
    const stop = arrival ?? (walking && !u.queue?.length ? u.dest : null);
    const target = stop && project(stop), entry = contact && project(contact);
    const joined = target && entry && arrival && Math.abs(contact.t - arrival.t) < .05 && dist(target, entry) < 3*k;
    // Let the route read as geometry while the preview plays. Scrubbing or
    // pausing the timeline reveals the exact event names and predicted times.
    const inspect = selected && w.paused && w.fcHold;
    if (loop && selected) {
      for (const pt of u.loop!) if (dist(pt,loop) > .05) this.waypoint(pt,patrol);
      this.loopMark(loop);
      if (inspect) this.label(project(loop),name+(u.loop!.length === 2 ? '↔ PATROL' : 'PATROL'),patrol,true);
    } else if (!loop && target) {
      this.stop(target,c,selected,!!joined);
      if (inspect && arrival) {
        const text = (joined ? 'IN RANGE + STOP ' : 'STOP ') + time(arrival.t);
        this.label(target,name+text,joined ? range : c,true);
      }
    }
    if (selected && entry && contact && !joined) {
      this.diamond(entry,5*k,w.fcClock >= contact.t);
      if (inspect) this.label(entry,name+'IN RANGE '+time(contact.t),range);
    }
    if(!f) return;
    const p=posAt(f,Math.min(w.fcClock,f.end)),q=project(p),g=this.marks;
    const y = q.y - p.air*40, alpha = selected ? .96 : .5;
    if (p.air) { g.fillStyle(ink,.35); g.fillEllipse(q.x,q.y,8*k,4*k); }
    if (target && arrival && w.fcClock >= arrival.t) {
      if (!joined) { g.fillStyle(c,alpha); g.fillRect(q.x-2*k,y-2*k,4*k,4*k); }
      return;
    }
    g.fillStyle(ink,.58*alpha); g.fillCircle(q.x,y,3.65*k);
    g.fillStyle(chalk,alpha); g.fillCircle(q.x,y,2.55*k);
    if (inspect && multi && w.fcClock < f.end) this.label({x:q.x,y},u.name,chalk);
  }

  draw(pixel:number) {
    const w=this.w,sel=w.live();
    this.lines.clear();this.marks.clear();this.tags.clear();
    this.used=0; this.k=pixel; this.segments.length=0;
    if(!w.sim.result) {
      for(const u of w.sim.player) if(u.alive && (w.paused || sel.includes(u))) {
        this.route(u,w.paused?w.fc.find(f=>f.u===u):undefined,sel.includes(u),sel.length>1);
      }
      if(w.g==='path' && w.drawn.length && sel.length) {
        this.line([sel[0],...w.drawn],chalk,true);
        this.stop(project(w.drawn[w.drawn.length-1]),chalk,true);
      }
    }
    for(let i=this.used;i<w.fcTxt.length;i++) w.fcTxt[i].setVisible(false);
  }
}
