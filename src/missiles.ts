// Missile presentation only. The sim owns the salvo, destination, damage and clock.
import Phaser from 'phaser';
import { DT, type Proj, type Sim } from './sim';
import { toScreen } from './iso';

type Point = { x:number; y:number };
type Flight = {
  p:Proj; start:number; duration:number; origin:Point; end:Point;
  fan:number; loft:number; interval:number; path?:Point[];
};
type Burst = Point & { hit:boolean; start:number; seed:number };
const craterVariants = 5;
const TAU = Math.PI * 2;
const pathSteps = 160;
const wakeLife = (p:Proj) => p.sidewinder ? .51 : .39;
const atlas = 'rocket-fx';
const clamp = (v:number) => Math.min(1,Math.max(0,v));
// Stable variations across frames. Visuals shouldn't consume the game's random numbers.
const noise = (n:number) => { const v=Math.sin(n*17.17+3.5)*4817.23; return v-Math.floor(v); };

// Hold formation initially. Make the spiral legible from every camera bearing
// by orienting its axes along the local arc and across it.
function sidePath(f:Flight, aim:Point) {
  const {origin, end, p, fan, loft} = f;
  const dx = aim.x-origin.x, dy = aim.y-origin.y;
  const size = Math.min(1, Math.hypot(dx,dy)/185, f.duration/1.05);
  // If the projected flight is too short for a loop, use a compact dogleg.
  const loop = p.sidewinder === 'corkscrew' && size > .48;
  const mid = .47 + .075*noise(p.id+33);
  const vx = dx + fan*Math.PI*Math.cos(Math.PI*mid), vy = dy-4*loft*(1-2*mid);
  const speed = Math.hypot(vx,vy) || 1, c = vx/speed, s = vy/speed;
  const missX = end.x-aim.x, missY = end.y-aim.y;
  const side = Math.sign(-s*missX + c*missY) || 1;
  const radius = (22 + noise(p.id+50)*5)*size;
  const samples:Point[] = [origin], lengths = [0];
  let length = 0;
  for (let j=1; j<=pathSteps; j++) {
    const k = j/pathSteps, z = (k-mid)/.295;
    const envelope = Math.abs(z)<1 ? Math.cos(z*Math.PI/2)**2 : 0;
    const u = clamp((k-.23)/.64), mix = u*u*(3-2*u);
    const phase = z*4.65;
    const lateral = side*radius*(loop
      ? (1.27 + .92*Math.cos(phase))*envelope
      : 1.98*Math.sin(Math.PI*u)**2);
    const along = loop ? -(radius*1.35 + speed*.051)*envelope*Math.sin(phase) : 0;
    const x = origin.x + dx*k + fan*Math.sin(Math.PI*k) + mix*missX - s*lateral + c*along;
    const y = origin.y + dy*k - 4*loft*k*(1-k) + mix*missY + c*lateral + s*along;
    const last = samples[j-1];
    length += Math.hypot(x-last.x, y-last.y);
    samples.push({x,y});
    lengths.push(length);
  }

  // Resample by distance once at launch so tight turns don't stall or whip.
  const path = [origin];
  let j = 1;
  for (let i=1; i<pathSteps; i++) {
    const distance = i*length/pathSteps;
    while (j<pathSteps && lengths[j]<distance) j++;
    const a = samples[j-1], b = samples[j];
    const u = (distance-lengths[j-1])/(lengths[j]-lengths[j-1] || 1);
    path.push({x:a.x+(b.x-a.x)*u, y:a.y+(b.y-a.y)*u});
  }
  path.push(end);
  f.path = path;
  f.interval = f.duration*4.3/Math.max(40,length);
}

function flightPoint(f:Flight,k:number):Point {
  if (f.path) {
    const z = pathSteps*k, j = Math.min(pathSteps-1, Math.floor(z));
    const u = z-j, a = f.path[j], b = f.path[j+1];
    return {x:a.x+(b.x-a.x)*u, y:a.y+(b.y-a.y)*u};
  }
  const {origin:o,end,fan,loft}=f;
  return {x:o.x+(end.x-o.x)*k+fan*Math.sin(Math.PI*k),y:o.y+(end.y-o.y)*k-4*loft*k*(1-k)};
}
function flightTangent(f:Flight,k:number):Point {
  if (!f.p.sidewinder) return {
    x:f.end.x-f.origin.x+f.fan*Math.PI*Math.cos(Math.PI*k),
    y:f.end.y-f.origin.y-4*f.loft*(1-2*k),
  };
  const a=flightPoint(f,clamp(k-.001)), b=flightPoint(f,clamp(k+.001));
  const step=clamp(k+.001)-clamp(k-.001);
  return {x:(b.x-a.x)/step,y:(b.y-a.y)/step};
}

// Paint one shared sheet at startup. Each cell is drawn about its center.
function makeSheet(scene:Phaser.Scene) {
  if (scene.textures.exists(atlas)) return;
  const tex=scene.textures.createCanvas(atlas,256,256)!;
  const c=tex.context;
  let n=0;
  function cell(name:string,draw:()=>void) {
    const x=(n%4)*64, y=Math.floor(n++/4)*64;
    tex.add(name,0,x,y,64,64);
    c.save(); c.translate(x+32,y+32); draw(); c.restore();
  }
  function poly(color:string, ...xy:number[]) {
    c.fillStyle=color; c.beginPath(); c.moveTo(xy[0],xy[1]);
    for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
    c.closePath(); c.fill();
  }
  function disk(color:string,x:number,y:number,r:number) {
    c.fillStyle=color; c.beginPath(); c.arc(x,y,r,0,TAU); c.fill();
  }
  for(const friendly of [true,false]) cell(friendly?'rocket':'hostile',()=>{
    // Fin silhouette, shaded casing, band and bright tip. Nose points right.
    poly('#231e23',-29,-17,-20,-17,-8,-11,12,-11,31,0,12,11,-8,11,-20,17,-29,17,-25,0);
    poly('#77818a',-24,-13,-9,-7,-9,7,-24,13,-21,0);
    poly(friendly?'#b5b9b1':'#a74330',-19,-7,11,-7,24,0,11,7,-19,7);
    poly(friendly?'#fff9df':'#ff7352',-19,-7,11,-7,24,0,-19,1);
    poly('#454045',-12,-7,-6,-7,-6,7,-12,7);
    poly(friendly?'#ff6829':'#ffdbc1',8,-7,13,-7,26,0,13,7,8,7);
    poly('#fff5cd',12,-6,23,-1,12,-2);
    poly('#ffbf55',-27,-5,-21,-5,-21,5,-27,5);
  });
  cell('jet',()=>{
    poly('#fd4715',-31,0,-5,-5,-10,-9,20,-6,30,0,20,6,-4,8,0,5);
    poly('#ffaf1b',-24,0,7,-5,29,-4,29,4,7,5);
    poly('#fffccb',-10,0,20,-4,31,-3,31,3,20,4);
  });
  cell('halo',()=>{
    const g=c.createRadialGradient(0,0,0,0,0,31);
    g.addColorStop(0,'#ffffff'); g.addColorStop(.27,'rgba(255,255,255,.58)');
    g.addColorStop(.63,'rgba(255,255,255,.16)'); g.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=g; c.fillRect(-32,-32,64,64);
  });
  cell('cloud',()=>{
    disk('#938e8b',1,5,21); disk('#bdbab6',-11,6,15); disk('#cfcac3',12,4,15);
    disk('#e7e3db',-2,-6,20); disk('#fffdf7',-7,-11,13); disk('#f3f0ea',11,-8,11);
  });
  cell('fire',()=>{
    disk('#bd391f',1,4,24); disk('#ff5b13',-11,1,17); disk('#ff7016',11,-2,17);
    disk('#ff9b17',-2,-9,18); disk('#ffcd38',1,-2,19); disk('#fff5a2',-3,2,13);
  });
  cell('flash',()=>{
    const xy:number[]=[];
    for(let i=0;i<20;i++) {
      const a=i*TAU/20, r=i%2?8:30-10*noise(i);
      xy.push(r*Math.cos(a),r*Math.sin(a));
    }
    poly('#ffffff',...xy);
  });
  cell('spark',()=>{
    // A bright head and a narrow molten tail stay legible at game zoom.
    poly('#ff7321',-31,0,15,-11,30,-4,30,4,15,11);
    poly('#ffce46',-19,0,17,-9,29,-4,29,4,17,9);
    poly('#fffddb',-5,0,18,-7,29,-4,29,4,18,7);
  });
  cell('chip',()=>{
    poly('#30242a',-25,0,-12,-20,25,-7,16,15,-6,20);
    poly('#ff9c36',-25,0,-12,-20,25,-7,-4,-5);
  });
  cell('wave',()=>{
    c.strokeStyle='#fff'; c.lineWidth=2.6;
    c.beginPath(); c.arc(0,0,29,0,TAU); c.stroke();
  });
  // Draw top-down and compress vertically on the ground plane. Keep
  // the broken lip lit from the same side in every variation.
  for(let v=0;v<craterVariants;v++) cell('scar'+v,()=>{
    let seed=320*v+71;
    const rand=()=>noise(seed++);
    const stain=c.createRadialGradient(0,0,5,0,0,30);
    stain.addColorStop(0,'rgba(27,17,14,.85)');
    stain.addColorStop(.52,'rgba(34,21,16,.48)');
    stain.addColorStop(1,'rgba(44,26,18,0)');
    c.fillStyle=stain; c.fillRect(-31,-31,62,62);
    for(let i=0;i<23;i++) {
      const a=(i+rand())*TAU/23, len=16+rand()*15, w=1+rand()*3;
      c.save(); c.rotate(a);
      poly('rgba(29,18,15,.38)',8,-w,len,-rand(),15,w*.6,9,w);
      c.restore();
    }
    const n=19;
    const rim=Array.from({length:n},(_,i)=>{
      const a=TAU*(i+rand()*.4)/n, r=10+rand()*4;
      return {x:r*Math.cos(a),y:r*Math.sin(a)};
    });
    poly('#201a18',...rim.flatMap(p=>[p.x,p.y]));
    for(let i=0;i<n;i++) {
      const p=rim[i], q=rim[(i+1)%n];
      const edge=p.y+p.x*.5, k=1.08+rand()*.26;
      // Sunlit raised rim on the far side, exposed soil inside the near wall.
      if(rand()>.24)poly(edge<0?'#8b7254':'#33271f',
        p.x,p.y,q.x,q.y,q.x*1.09,q.y*1.09,p.x*k,p.y*k);
      if(edge>0)poly(rand()>.45?'#654b37':'#49362b',
        p.x,p.y,q.x,q.y,q.x*.73,q.y*.73,p.x*.68,p.y*.68);
    }
    for(let i=0;i<20;i++) {
      const a=rand()*TAU, r=15+rand()*13, x=Math.cos(a)*r, y=Math.sin(a)*r;
      const k=.6+rand()*1.6;
      poly('#271f1b',x-k,y,x,y-k,x+k,y+.3,x,y+k*.6);
      if(k>1.4)poly('#a78d69',x-k,y,x,y-k,x+k*.65,y-.6);
    }
  });
  tex.refresh(); tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
}

// One pool per drawing layer. Reuse the high water mark across all salvos.
class Layer {
  private images:Phaser.GameObjects.Image[]=[];
  private used=0;
  constructor(private scene:Phaser.Scene,private depth:number,private glow=false) {}
  put(frame:string,x:number,y:number,w:number,h:number,alpha=1,tint=0xffffff,angle=0) {
    if(alpha<.015 || w<=0 || h<=0) return;
    const camera=this.scene.cameras.main.worldView;
    if(x<camera.left-90 || x>camera.right+90 || y<camera.top-90 || y>camera.bottom+90) return;
    let img=this.images[this.used];
    if(!img) {
      img=this.scene.add.image(0,0,atlas,frame).setDepth(this.depth);
      if(this.glow)img.setBlendMode(Phaser.BlendModes.ADD);
      this.images.push(img);
    }
    this.used++;
    img.setVisible(true).setFrame(frame).setPosition(x,y).setScale(w/64,h/64)
      .setAlpha(alpha).setTint(tint).setRotation(angle);
  }
  finish() {
    for(let i=this.used;i<this.images.length && this.images[i].visible;i++)this.images[i].setVisible(false);
    this.used=0;
  }
}

// Separate pools can share the generated halo without sharing lifetimes.
export function lightLayer(scene: Phaser.Scene, depth: number) {
  makeSheet(scene);
  return new Layer(scene, depth, true);
}

export class MissileFX {
  private flights=new Map<number,Flight>();
  private bursts:Burst[]=[];
  private ports=new Map<number,number>();
  private ground:Layer;
  private marks:Phaser.GameObjects.Image[]=[];
  private terrainDirty=true;
  private smoke:Layer;
  private light:Layer;
  private body:Layer;
  constructor(private scene:Phaser.Scene,private scars:Sim['scars']) {
    makeSheet(scene);
    this.ground=new Layer(scene,-63);
    this.smoke=new Layer(scene,90000);
    this.light=new Layer(scene,90001,true);
    this.body=new Layer(scene,90002);
  }
  startVolley(id:number) { this.ports.set(id,0); }
  nextPort(id:number) {
    const n=this.ports.get(id)??0;
    this.ports.set(id,n+1);
    return n;
  }
  has(p:Proj) { return this.flights.has(p.id); }
  launch(p:Proj,origin:Point,time:number) {
    const end=p.surface?.end??toScreen(p.tx,p.ty);
    if(!p.surface)end.y-=6;
    const dx=end.x-origin.x, dy=end.y-origin.y;
    const size=Math.min(1,p.dur/.5);
    const fan=(p.id%2?1:-1)*(7+noise(p.id)*8+22*Math.max(0,1-Math.abs(dx)/85))*size;
    const loft=(p.arc*40+Math.abs(dy)*.12)*size;
    // Interpolation renders from the previous sim tick. Reach the target
    // on the tick that removes the projectile, including fractional trips.
    const duration=Math.max(DT,(Math.ceil(p.dur/DT)-1)*DT);
    const interval=duration*6/Math.max(40,Math.hypot(dx,dy)+loft*1.6);
    const f:Flight={p,start:time-p.t+DT,duration,origin,end,fan,loft,interval};
    if(p.sidewinder){
      const aim=toScreen(p.aimX??p.tx,p.aimY??p.ty); aim.y-=6;
      sidePath(f,aim);
    }
    this.flights.set(p.id,f);
  }
  impact(x:number,y:number,hit:boolean,time:number) {
    this.terrainDirty=true;
    this.bursts.push({x,y,hit,start:time,seed:x*11+y*3+time});
  }
  // Static between impacts, below blast waves, orders, shadows and fog.
  private refreshTerrain() {
    this.scars.forEach(({x,y,hits},i)=>{
      const s=toScreen(x,y), seed=x*13+y*27;
      const frame='scar'+Math.floor(noise(seed)*craterVariants);
      const width=55+noise(seed+1)*8+(hits-1)*9;
      const img=this.marks[i]??=this.scene.add.image(0,0,atlas,frame).setDepth(-65);
      img.setFrame(frame).setPosition(s.x,s.y).setDisplaySize(width,width*.5)
        .setAlpha(.83+.05*(hits-1));
    });
    this.terrainDirty=false;
  }
  draw(now:number) {
    if(this.terrainDirty)this.refreshTerrain();
    for(const [id,f] of this.flights) {
      const age=Math.max(0,now-f.start);
      if(age>f.duration+wakeLife(f.p)+.03 && f.p.done) this.flights.delete(id);
      else this.flight(f,age);
    }
    // Keep the latest flash above the fading fireballs in a tight salvo.
    while(this.bursts.length && now-this.bursts[0].start>=1)this.bursts.shift();
    for(const b of this.bursts) {
      this.burst(b,Math.max(0,now-b.start));
    }
    // Keep shrapnel visible over the next detonation in the salvo.
    for(const b of this.bursts) {
      const age=now-b.start;
      if(age>=0 && age<.6)this.fragments(b,age);
    }
    this.ground.finish(); this.smoke.finish(); this.light.finish(); this.body.finish();
  }
  private flight(f:Flight,t:number) {
    const {p,origin:o,duration,interval}=f;
    const friendly=p.team==='player';
    const warm=friendly?0xff982e:0xff4a28;
    // Sample the same curve for the centerline, its tangent and the wake.
    // Fix the origin on ejection so a turning launcher can't drag the trail.
    const k=clamp(t/duration);
    const {x,y}=flightPoint(f,k), v=flightTangent(f,k);
    const a=Math.atan2(v.y,v.x);
    const c=Math.cos(a), s=Math.sin(a);
    if(t<.32) {
      const u=t/.32, flare=clamp(1-t/.115);
      this.light.put('halo',o.x,o.y,64,54,flare,warm);
      this.body.put('flash',o.x,o.y,36*flare,29*flare,flare,0xfff2b0,a);
      for(let j=-1;j<=1;j+=2) {
        const r=5+13*u, size=10+14*u;
        this.smoke.put('cloud',o.x+u*5+j*r,o.y+4-u*10,size,size*.8,.65*(1-u),0xe0d3c0,j*u);
      }
    }
    // Fixed emission times keep the smoke continuous at low frame rates
    // and preserve its fading end after the rocket itself has detonated.
    const life=wakeLife(p), wind=p.sidewinder ? .38 : 1, opacity=p.sidewinder ? .7 : .58;
    for(let i=Math.max(0,Math.ceil((t-life)/interval));i*interval<Math.min(t,duration);i++) {
      const age=(t-i*interval)/life, r=i*interval/duration;
      const drift=noise(p.id*17+i)-.5;
      const pos=flightPoint(f,r);
      const px=pos.x+age*wind*(6+drift*12), py=pos.y-age*wind*(13+drift*14);
      // Stretch young puffs along the local tangent so even a steep dive
      // leaves a connected wake. Older smoke separates as it drifts up.
      const {x:vx,y:vy}=flightTangent(f,r);
      const size=(4.8+age*11)*(1+drift*.35);
      const length=size+Math.hypot(vx,vy)*interval/duration*(1-age)*1.18;
      this.smoke.put('cloud',px,py,length,size,opacity*(1-age)**1.45,
        friendly?0xfff5dd:0xd1b3a6,Math.atan2(vy,vx)+drift*age*2);
    }
    if(p.done)return;
    const length=13+4*Math.sin(t*77+p.id)+7*clamp(1-t/.19);
    const nozzleX=x-c*4.8, nozzleY=y-s*4.8;
    this.light.put('halo',nozzleX,nozzleY,24,24,.85,warm);
    this.body.put('jet',nozzleX-c*length*.46,nozzleY-s*length*.46,length,12,1,friendly?0xffffff:0xff9878,a);
    this.body.put(friendly?'rocket':'hostile',x,y,12,12,1,0xffffff,a);
  }
  private burst(b:Burst,t:number) {
    const {x,y,hit,seed}=b, power=hit?1:.79;
    const cy=y-(hit?15:4);
    const hot=clamp(1-t/.24), pop=clamp(1-t/.105);
    // Ground disturbance stays below selection rings. Hits throw hot
    // metal much farther than misses, which kick up low, sandy dust.
    const wave=clamp(t/.28), span=power*(14+64*(1-(1-wave)**3));
    this.ground.put('wave',x,y,span,span*.5,.82*(1-wave),0xffde9b);
    for(let i=0;i<4;i++) {
      const a=i*TAU/4+seed, u=clamp(t/.65), r=(1-(1-u)**3)*(16+noise(seed+i)*14);
      const w=8+22*u;
      this.smoke.put('cloud',x+Math.cos(a)*r,y+Math.sin(a)*r*.45-5*u,w,w*.65,
        (hit ? .46 : .65)*(1-u),0xc1a585,a);
    }
    for(let i=0;i<3;i++) {
      const a=seed+i*TAU/3, q=noise(seed+i+5);
      const u=clamp(t/(.68+q*.28)), r=(6+q*12)*Math.sqrt(u);
      const size=(13+u*22)*power;
      this.smoke.put('cloud',x+Math.cos(a)*r+10*u,cy+Math.sin(a)*r-u*(hit?37:20),
        size,size,.8*(1-u),hit?0x574d49:0x98816d,a+u*.6);
      const fire=clamp(1-t/(.18+.08*q)), w=power*(6+20*Math.sin(fire*Math.PI*.9));
      this.body.put('fire',x+Math.cos(a)*(3+7*(1-fire)),cy+(Math.sin(a)*8-14)*(1-fire),
        w,w,Math.min(1,fire*2),fire>.48?0xffffff:0xffa267,a);
    }
    this.light.put('halo',x,cy,100*power,80*power,hot,0xff8a27);
    this.body.put('flash',x,cy,63*power,54*power,pop,0xfffbd5,seed);
    this.light.put('halo',x,cy,108*power,7,pop,0xffcc72);
  }
  private fragments(b:Burst,t:number) {
    const {x,y,hit,seed}=b, cy=y-(hit?15:4);
    const count=hit?12:6;
    // The sparks break clear of the flash immediately, then slow and fall.
    // Space their directions around the impact with a little irregularity.
    for(let i=0;i<count;i++) {
      const q=noise(seed+31*i), j=noise(seed+13*i+4);
      const u=t/(.28+.26*j);
      if(u>=1)continue;
      const a=seed+TAU*(i+.65*q)/count;
      const speed=(38+32*q)*(hit?1:.7);
      const vx=Math.cos(a)*speed, vy=Math.sin(a)*speed*.78-15;
      const travel=1-(1-u)**3, fall=30*u*u;
      const px=x+vx*travel, py=cy+vy*travel+fall;
      const drag=3*(1-u)**2, angle=Math.atan2(vy*drag+60*u,vx*drag);
      const len=5+(15+10*j)*(1-u)**2;
      const alpha=clamp((1-u)*2.5);
      this.body.put('spark',px,py,len,9-3*u,alpha,u<.5?0xffffff:0xffb052,angle);
    }
    // Heavier pieces tumble out through the sparks and settle on the ground.
    for(let i=0;i<(hit?4:3);i++) {
      const q=noise(seed+19*i+8), u=t/(.38+.22*q);
      if(u>=1)continue;
      const dx=(i%2?1:-1)*(16+30*q), lift=11+22*noise(seed+7*i);
      const py=cy+(y-cy)*u-4*lift*u*(1-u);
      const size=4+q*3;
      this.body.put('chip',x+dx*u,py,size,size,clamp(4-4*u),0xffffff,seed+dx*u*.36);
    }
  }
}
