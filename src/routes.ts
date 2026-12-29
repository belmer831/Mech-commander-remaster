// Map-space orders. Positions are always on the navigable polyline. Line weights,
// ticks and type are sized in screen pixels so they survive a phone pinch-zoom.
import type Phaser from 'phaser';
import type { Unit } from './sim';
import type { World } from './world';
import { forecastOpacity, forecastTime, rewindProgress, HORIZON, patrolReturn, posAt, type Forecast } from './forecast';
import { toScreen } from './iso';
import { planeArc, polar, slope, threatRadius } from './ground';

type Point = { x: number; y: number };
const project = (p: Point) => toScreen(p.x,p.y);
const ink = 0x151c1e, chalk = 0xeeeede, patrol = 0x70f6e0, range = 0xffbd78;
const attackMove = 0xe6c7aa;
const callsigns: Record<string,string> = { Kestrel:'KST', Bastion:'BST', Warden:'WRD' };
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

  // Let the footprints scale with the map, bounded for small and large zooms.
  private get size() { return Math.max(.85*this.k, Math.min(1.2*this.k, 1.1)); }

  private arrow(x: number, y: number, dx: number, dy: number, color: number) {
    const g = this.lines, r = this.size, c = {x,y};
    const heading = Math.atan2(dy/slope,dx);
    const a = polar(c,4.7*r,heading + 2.23);
    const b = polar(c,4.7*r,heading - 2.23);
    const tip = polar(c,3*r,heading);
    g.lineStyle(1.1*this.k,color,.90);
    g.beginPath(); g.moveTo(a.x,a.y); g.lineTo(tip.x,tip.y); g.lineTo(b.x,b.y); g.strokePath();
  }

  // A continuous route, with a dashed return or queued leg. Drop only collinear
  // forecast samples, never a corner chosen by the pathfinder.
  private line(path: Point[], color: number, dashed=false) {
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
    const strokes=color===patrol ? [[4.7,ink,.86],[2.15,color,dashed?.78:1]]
      : [[2.25,ink,.22],[1.05,color,dashed ? .63 : .73]];
    for (const [width,c,alpha] of strokes) {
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
    // Spinning endpoint rings identify the patrol in either direction.
    if (color === patrol || span < 65*k) return;
    const a = pts[longest-1], b = pts[longest];
    const dx = (b.x-a.x)/span, dy = (b.y-a.y)/span;
    this.arrow(a.x+dx*span*.67,a.y+dy*span*.67,dx,dy,color);
  }

  private waypoint(p: Point, c: number) {
    const {x,y} = project(p), g = this.marks, d = 9*this.size;
    g.fillStyle(ink,.64); g.fillEllipse(x,y,d,d*slope);
    g.lineStyle(this.k,c,.95); g.strokeEllipse(x,y,d,d*slope);
  }

  // A tile-aligned square with open edges. Each corner follows both map axes.
  private stop(q: Point, c: number, selected: boolean) {
    const g = this.marks, r = 10*this.size*(selected ? 1 : .8);
    const alpha = selected ? .97 : .53;
    const corners = [0,1,2,3].map(i => polar(q,r,i*Math.PI/2));
    g.fillStyle(ink,.35*alpha);
    g.fillPoints(corners,true);
    for (const [width,color,a] of [[2.7,ink,.43],[1.25,c,alpha]]) {
      g.lineStyle(width*this.k,color,a);
      corners.forEach((v,i) => {
        const prev = corners[(i+3)%4], next = corners[(i+1)%4];
        g.beginPath();
        g.moveTo(v.x+.34*(prev.x-v.x),v.y+.34*(prev.y-v.y));
        g.lineTo(v.x,v.y);
        g.lineTo(v.x+.34*(next.x-v.x),v.y+.34*(next.y-v.y));
        g.strokePath();
      });
    }
  }

  private crossing(q: Point, f: Forecast, t: number, joined: boolean) {
    // Entry can fall on a stationary turn or exactly on a corner. Use the
    // incoming travel direction, or the first moving leg for contact at t=0.
    const moving = (s: Forecast['segs'][number]) => s.ax !== s.bx || s.ay !== s.by;
    const leg = f.segs.find(s => s.t1 >= t && moving(s)) ?? f.segs.find(moving);
    if (!leg) return;
    const a = toScreen(leg.ax,leg.ay), b = toScreen(leg.bx,leg.by);
    const normal = Math.atan2((b.y-a.y)/slope,b.x-a.x) + Math.PI/2;
    const r = (joined ? 5.2 : 8)*this.size, g = this.marks;
    const l = polar(q,-r,normal), h = polar(q,r,normal);
    g.lineStyle(3.4*this.k,ink,.58); g.lineBetween(l.x,l.y,h.x,h.y);
    g.lineStyle(1.7*this.k,range,.99); g.lineBetween(l.x,l.y,h.x,h.y);
    if (this.w.fcClock >= t) {
      g.fillStyle(range); g.fillEllipse(q.x,q.y,6*this.size,6*this.size*slope);
    }
  }

  private loopMark(p: Point) {
    const c=project(p),g=this.marks,k=this.k,r=14*k;
    const phase=this.w.time.now/680, end=phase+1.55*Math.PI;
    g.fillStyle(ink,.88).fillEllipse(c.x,c.y,2*r+4*k,(2*r+4*k)*slope);
    g.lineStyle(2.2*k,patrol,1);
    planeArc(g,c,r,phase,end);
    const tip=polar(c,r,end+.46),outer=polar(c,r+5*k,end-.07),inner=polar(c,r-6*k,end-.07);
    g.fillStyle(patrol).fillTriangle(tip.x,tip.y,outer.x,outer.y,inner.x,inner.y);
    g.fillEllipse(c.x,c.y,6*k,6*k*slope);
  }

  // Pool text objects. Alternate sides when flags share a short final leg.
  private label(p:Point, text:string, c:number, below=false, markerAlpha?:number, footprint=0) {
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
    const marker=markerAlpha!==undefined;
    const style=marker?'bold':'';
    if (t.style.fontStyle!==style) t.setFontStyle(style);
    t.setText(text).setAlpha(markerAlpha??.93).setScale(k/(marker?2.55:3)).setColor('#'+c.toString(16).padStart(6,'0'));
    const hw=t.displayWidth/2+1*k,hh=7*k;
    const sign=below?1:-1;
    // Reserve the full ring even between locks so names don't jump on retarget.
    const rim=footprint/k;
    const side=(p.x<v.centerX?-1:1)*(hw/k+Math.max(18,rim+5));
    const vertical=Math.max(marker?20:19,rim*slope+11);
    const horizontal=hw/k+Math.max(15,rim+5);
    const candidates=marker
      ? [[side,0],[-side,0],[0,-vertical],[0,vertical]]
      : [[0,vertical*sign],[-horizontal,0],[horizontal,0],[0,-vertical*sign],[0,(vertical+30)*sign],[0,-(vertical+30)*sign]];
    // Prefer open ground. A nearby segment or a mech can force a side label.
    for(const strict of [true,false]) for(const [dx,dy] of candidates) {
      const x=Math.max(v.left+hw+5*k,Math.min(v.right-hw-5*k,p.x+dx*k));
      const y=p.y+dy*k;
      if(y-hh<top || y+hh>bottom || (!dy && Math.abs(x-p.x)<hw+Math.max(13,rim+3)*k)) continue;
      let free=true;
      for(let i=0;i<this.used;i++) {
        const o=w.fcTxt[i];
        if(Math.abs(x-o.x)<hw+o.displayWidth/2+10*k && Math.abs(y-o.y)<(marker?16:21)*k) {free=false;break;}
      }
      if(!free) continue;
      if(strict) {
        if(!marker && this.segments.some(([a,b])=>{
          // Separating axes of a segment and an axis-aligned rectangle.
          if(Math.min(a.x,b.x)>x+hw || Math.max(a.x,b.x)<x-hw ||
             Math.min(a.y,b.y)>y+hh || Math.max(a.y,b.y)<y-hh) return false;
          const vx=b.x-a.x,vy=b.y-a.y;
          return Math.abs(vx*(y-a.y)-vy*(x-a.x))<=hw*Math.abs(vy)+hh*Math.abs(vx);
        })) continue;
        if([...w.sim.player,...w.sim.enemies].some(u=>{
          if(!u.alive || !w.sim.teamSees('player',u)) return false;
          const a=project(u);
          return Math.abs(x-a.x)<hw+(marker?39:27) && y+hh>a.y-(marker?98:76) && y-hh<a.y+14;
        })) continue;
      }
      const sx=Math.sign(x-p.x),sy=Math.sign(dy);
      g.lineStyle(.85*k,c,.62*(markerAlpha??1));
      if(dy) g.lineBetween(p.x,p.y+sy*6*k,Math.max(x-hw+3*k,Math.min(x+hw-3*k,p.x)),y-sy*hh);
      else g.lineBetween(p.x+sx*6*k,y,x-sx*hw,y);
      t.setPosition(x,y).setVisible(true); this.used++; return;
    }
  }

  private projection(f:Forecast) {
    if (!f.segs.some(s=>s.arc || s.ax!==s.bx || s.ay!==s.by)) return;
    const w=this.w,k=this.k,g=this.marks;
    const sample=(time:number)=>{
      const p=posAt(f,Math.min(f.end,time)), q=project(p);
      return {x:q.x,y:q.y-p.air*40};
    };
    // Resample the route instead of recording frame history. Scrubbing backwards,
    // waiting at a destination and wrapping around all use the same short tail.
    const rewind=rewindProgress(w), clock=forecastTime(w), head=sample(clock);
    const returning=rewind>0 && !w.reduceForecastMotion;
    const color=returning?0xffcc65:0xffffff;
    const a=returning?Math.min(1,(1-rewind)*9):
      !w.reduceForecastMotion && w.fcClock>=w.fcSpan?1:forecastOpacity(w);
    let prev=head;
    const samples=returning?11:8;
    for (let i=1;i<=samples;i++) {
      const t=returning?Math.min(w.fcSpan,clock+i*.13):Math.max(0,clock-i*.06);
      const next=sample(t), strength=(samples+1-i)/samples;
      if (dist(prev,next)>.01) {
        if (returning) g.lineStyle((4+6*strength)*k,0xff9a26,.32*strength*a).lineBetween(prev.x,prev.y,next.x,next.y);
        g.lineStyle((2+strength*4)*k,ink,.65*strength*a).lineBetween(prev.x,prev.y,next.x,next.y);
        g.lineStyle((1+strength*(returning?4:3))*k,color,strength*a).lineBetween(prev.x,prev.y,next.x,next.y);
      }
      if (!t) break;
      prev=next;
    }
    // The dot and its label are one annotation. Keep them together above
    // cover, with the movement trail and the threat arrow down on the grid.
    const diameter=(returning?9:7)*k;
    this.tags.fillStyle(ink,.92*a).fillEllipse(head.x,head.y,diameter+3*k,diameter+3*k);
    this.tags.fillStyle(color,a).fillEllipse(head.x,head.y,diameter,diameter);
    this.label(head,callsigns[f.u.name]??f.u.name.slice(0,3).toUpperCase(),color,false,a,threatRadius(f.u,k));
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
  queuedMove(u: Unit, from: Point, to: Point, attack: boolean, selected: boolean) {
    const c = attack ? attackMove : chalk;
    if (selected) {
      const sim = this.w.sim;
      let cached = this.queued.get(to);
      if (!cached || cached.until <= sim.time || dist(from, cached.start) > .01) {
        const start = { x: from.x, y: from.y };
        cached = { start, path: [start, ...sim.movePath(u, from.x, from.y, to.x, to.y)], until: sim.time + 1 };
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
        // After passing the first endpoint, the live path shortens.
        // Keep the full two-point patrol visible until the next lap.
        const first=u.loop![0];
        const join=path.findIndex(p=>dist(p,first)<.05);
        if(join>0 && back.length>1 && dist(back[back.length-1],first)<.05) {
          this.line(path.slice(0,join+1),chalk);
          path.splice(0,join);
        }
        if(both && join<0 && back.length>1){
          const turn=back.findIndex(p=>dist(p,first)<.05);
          this.line(turn>0?back.slice(0,turn+1):back,patrol);
        } else if (!both || !back.every(p => path.some(q => dist(p,q) < .05))) {
          this.line(back,patrol,true);
        }
      }
      this.line(path,c);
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
      for (const pt of u.loop!) this.loopMark(pt);
      if (inspect) this.label(project(loop),name+'PATROL',patrol,true);
    } else if (!loop && target) {
      this.stop(target,c,selected);
      if (inspect && arrival) {
        const text = (joined ? 'IN RANGE + STOP ' : 'STOP ') + time(arrival.t);
        this.label(target,name+text,joined ? range : c,true,undefined,w.sim.map.awareness?threatRadius(u,k):0);
      }
    }
    if (selected && entry && contact && f && (!w.sim.map.awareness || contact.t>0)) {
      this.crossing(joined ? target! : entry, f, contact.t, !!joined);
      if (inspect && !joined) this.label(entry,name+'IN RANGE '+time(contact.t),range);
    }
    if(!f) return;
    if(w.sim.map.awareness) return this.projection(f);
    const p=posAt(f,Math.min(w.fcClock,f.end)),q=project(p),g=this.marks;
    const y = q.y - p.air*40, alpha = selected ? .96 : .5;
    if (p.air) { g.fillStyle(ink,.35); g.fillEllipse(q.x,q.y,8*k,4*k); }
    if (target && arrival && w.fcClock >= arrival.t) {
      if (!joined) { g.fillStyle(c,alpha); g.fillEllipse(q.x,y,6*this.size,6*this.size*slope); }
      return;
    }
    const d = 7*this.size;
    g.fillStyle(ink,.63*alpha); g.fillEllipse(q.x,y,d+2*k,d*slope+2*k);
    g.fillStyle(chalk,alpha); g.fillEllipse(q.x,y,d,d*slope);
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
