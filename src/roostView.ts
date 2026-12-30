import type Phaser from 'phaser';
import type {World} from './world';
import type {Unit} from './sim';
import {toScreen} from './iso';
import {muzzleLift,surfaceHeight} from './airRaid';
import {H3,ROOST,hoverLift,visibleH3,type Hummingbird} from './roost';
import {hummingbird,paintRoost} from './roostArt';

type Point={x:number;y:number};
type G=Phaser.GameObjects.Graphics;
function surface(w:World,key:string,size:number){
  const tex=w.textures.createCanvas(key,size*2,size*2)!;
  tex.context.setTransform(2,0,0,2,size,size);
  tex.context.lineJoin='round';
  const img=w.add.image(0,0,key).setScale(.5);
  w.events.once('shutdown',()=>{if(w.textures.exists(key))w.textures.remove(key)});
  let stamp=NaN;
  return {img,draw(frame:number,paint:(ctx:CanvasRenderingContext2D)=>void){
    if(frame===stamp)return;
    stamp=frame;
    tex.context.clearRect(-size/2,-size/2,size,size);
    paint(tex.context);tex.refresh();
  }};
}
export class RoostView {
  private readonly bay;
  constructor(w:World,u:Unit){
    this.bay=surface(w,'roost-'+u.id,312);
    const pos=toScreen(u.x,u.y);
    this.bay.img.setPosition(pos.x,pos.y-64).setDepth(pos.y);
  }
  draw(u:Unit,now:number,visible:boolean){
    this.bay.img.setVisible(visible);
    if(!visible)return;
    // Hold the lift at the top until dispatch actually hands off the craft.
    const age=u.launchAt!==undefined?Math.min(ROOST.clear-.001,now-u.launchAt):u.reloadAt===undefined?-1:now-u.reloadAt+ROOST.interval;
    const frame=!u.alive?-2:age<0||age>=ROOST.seal?-1:Math.floor(age*40);
    this.bay.draw(frame,c=>{
      c.save();c.translate(0,64);paintRoost(c,now,age,u.alive);c.restore();
    });
  }
}

function sparks(g:G,p:Point,age:number){
  const k=1-age/.48;
  if(k<0||k>1)return;
  for(let i=0;i<10;i++){
    const a=i*2.4, r=(1-k)*(16+i*2);
    g.fillStyle(i%2?0x43342e:0x96785e,.75*k).fillCircle(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r-22*age,4+8*age);
  }
  g.fillStyle(0xff7c21,k).fillCircle(p.x,p.y,k*16);
  g.fillStyle(0xffdf83,k).fillCircle(p.x,p.y,k*k*11);
}
// Presentation only. A lost contact can briefly fade at its last observed
// position, but never supplies hit testing, movement or fresh damage data.
type Bar=Point & {width:number;lastSeen:number;alpha:number;fill:number;hp:number};
class ContactBars {
  private readonly bars=new Map<number,Bar>();
  private previous=0;
  observe(id:number,now:number,x:number,y:number,width:number,hp:number){
    const bar=this.bars.get(id);
    if(bar)Object.assign(bar,{x,y,lastSeen:now,hp});
    else this.bars.set(id,{x,y,width,lastSeen:now,hp,fill:hp,alpha:0});
  }
  draw(g:G,now:number,origin:Point,zoom:number,res:number){
    const elapsed=Math.max(0,now-this.previous);
    this.previous=now;
    // Snap edges to backing pixels so a subpixel bob doesn't change thickness.
    const h=Math.round(Math.max(3*zoom,2*res)),edge=Math.max(1,Math.round(zoom));
    for(const [id,b] of this.bars){
      const lost=now-b.lastSeen;
      if(lost===0){
        b.alpha=Math.min(1,b.alpha+(b.alpha ? elapsed : Math.min(40,elapsed))/120);
        b.fill=Math.max(b.hp,b.fill-elapsed/120);
      }else if(lost>50){
        b.alpha-=Math.min(elapsed,lost-50)/140;
        if(b.alpha<=0){this.bars.delete(id);continue}
      }
      const width=Math.round(Math.max(b.width*zoom,18*res));
      const x=origin.x+Math.round((b.x-origin.x)*zoom-width/2)/zoom;
      const y=origin.y+Math.round((b.y-origin.y)*zoom)/zoom;
      g.fillStyle(0x281614,.92*b.alpha).fillRect(x-edge/zoom,y-edge/zoom,(width+2*edge)/zoom,(h+2*edge)/zoom);
      g.fillStyle(0xff5b43,b.alpha).fillRect(x,y,Math.round(width*b.fill)/zoom,h/zoom);
    }
  }
}
export class WingView {
  private readonly bars=new ContactBars();
  private readonly sky:G;
  private readonly pool:ReturnType<typeof surface>[]=[];
  private readonly targets=new Map<Hummingbird,Point>();
  constructor(w:World){this.sky=w.add.graphics().setDepth(190003)}
  pick(p:Point,r:number){
    let best:Hummingbird|undefined;
    for(const [d,q] of this.targets){
      const n=Math.hypot(p.x-q.x,p.y-q.y);
      if(n<r && d.alive){r=n;best=d}
    }
    return best;
  }
  draw(w:World,ground:G,hud:G,res:number,cards?:ReadonlySet<Unit>){
    const s=w.sim,wing=s.wing!,g=this.sky.clear(),dt=w.acc,t=s.time+dt;
    const now=w.time.now;
    for(const u of s.enemies){
      if(u.kind!=='roost'||!u.alive||cards?.has(u)||!w.seen(u))continue;
      const p=toScreen(u.x,u.y);
      this.bars.observe(u.id,now,p.x,p.y-58,40,u.hp/u.maxHp);
    }
    this.targets.clear();
    let i=0;
    for(const d of wing.drones){
      if(!visibleH3(s,d))continue;
      const fall=d.down===undefined?0:Math.max(0,t-d.down);
      const f=Math.min(1,fall/.62), travel=fall?fall*(1-.45*f):dt;
      const at={x:d.x+d.vx*travel,y:d.y+d.vy*travel},p=toScreen(at.x,at.y);
      const top=surfaceHeight(s,at),lift=(hoverLift+2*Math.sin((t-d.born)*6))*(1-f*f)+top*f*f;
      if(f>=1){
        const end=toScreen(d.x+d.vx*.341,d.y+d.vy*.341);
        sparks(g,{x:end.x,y:end.y-top},fall-.62);continue;
      }
      const q={x:p.x,y:p.y-lift};
      if(d.alive)this.targets.set(d,q);
      const spr=this.pool[i]??=surface(w,'h3-'+i,84);i++;
      spr.img.setVisible(true).setPosition(q.x,q.y).setDepth(190002);
      spr.draw(t,c=>hummingbird(c,t,d.yaw+f*4,(d.bank??0)+Math.sin(t*3)*.04+f*5));
      ground.fillStyle(0x251619,.36).fillEllipse(p.x,p.y,50,19);
      if(d.flash && t-d.flash<.14)g.fillStyle(0xffe6b0,.65).fillCircle(q.x,q.y,11);
      if(!d.alive){sparks(g,q,fall*.75);continue}
      if(w.live().some(u=>wing.locks[u.id]===d.id)){
        g.lineStyle(3,0x411814).strokeCircle(q.x,q.y,34);
        g.lineStyle(1.7,0xff7054).strokeCircle(q.x,q.y,34);
      }
      this.bars.observe(d.id,now,q.x,q.y-42,30,d.hp/H3.hp);
    }
    for(;i<this.pool.length;i++)this.pool[i].img.setVisible(false);
    for(const a of wing.rounds){
      const out=a.target<0,origin=toScreen(a.from.x,a.from.y),dest=toScreen(a.x,a.y);
      const age=t-a.start,k=a.laser?1:Math.min(1,age/a.duration),color=a.laser?0x5dddff:0xff8824;
      const first=out?muzzleLift:hoverLift,last=out?hoverLift:38;
      function point(v:number){
        return {x:origin.x+(dest.x-origin.x)*v,y:origin.y-first+(dest.y-origin.y+first-last)*v};
      }
      const p=point(k);
      if(a.laser||age<=a.duration){
        const tail=point(a.laser?0:Math.max(0,k-.25));
        g.lineStyle(4,color,.64).lineBetween(tail.x,tail.y,p.x,p.y);
        g.lineStyle(1.6,0xfff3c6).lineBetween(tail.x,tail.y,p.x,p.y);
        if(age<.085)g.fillStyle(color,.9).fillCircle(origin.x,origin.y-first,4.3);
      }
      if(a.hit)g.fillStyle(color,.8).fillCircle(p.x,p.y,5);
    }
    this.bars.draw(hud,now,w.toWorldPx(0,0),w.cameras.main.zoom,res);
  }
}
