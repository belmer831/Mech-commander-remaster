import type Phaser from 'phaser';
import { rng } from '../map';
import type { Panel, Point, Site } from './fracture';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const vertical=Math.sqrt(1.5); // projected pixels per vertical unit on the 2:1 board
type Section={
  face:'roof'|'wall'; rim:Point[]; pivot:Point; dir:number;
  drop:number; slide:number; pitch:number; roll:number; yaw:number;
  delay:number; duration:number; bounce:number; layer:number;
};
type Transform={x:number;y:number;a:number;b:number;c:number;d:number;travel:number};
const settle=.16;

// Split the existing damaged sprite on its actual isometric planes. Distances
// along each of the two street axes project to (+/-1, -.5). The exposed
// corner is asymmetric on long depots, so the sprite centre isn't the hinge.
export function sections(s:Site,weak:Point,partial=false):Section[]{
  const {width:w,height:h}=s,corner=s.foot.x-s.x,small=s.kind==='cover';
  const rise=h-w*.5+(small && h<80?4:0);
  const levels=small?(h<80?1:2):Math.round(rise/27);
  const rand=rng(s.x*151+s.y*43),parts:Section[]=[];
  const column=(length:number)=>Math.max(1,Math.round(length/32));
  const side=weak.x<corner?-1:1;
  const add=(roof:boolean,rim:Point[],pivot:Point,dir:number,z:number,row:number)=>{
    const distance=clamp(Math.abs(weak.x-pivot.x)/w);
    const high=z/rise,sign=pivot.x<weak.x?-1:1;
    // A foundation gives way first under the damaged side. Upper floors
    // then lose support. The far sill can remain propped against the pile.
    const delay=(partial?0:high*(small?.07:.16))+distance*(small?.12:.23)+rand()*.03;
    const ledge=!partial && !roof && row===0 && dir!==side && Math.abs(pivot.x-corner)<32;
    const bed=partial?0:roof?(small?4:9)+rand()*4:row*1.85+rand()*3;
    const drop=Math.max(0,z-bed);
    const pitch=roof?(small?.03+rand()*.19:(rand()-.42)*.73)
      :ledge?(small?.22:.46)+rand()*.35:.07+rand()*.27;
    // The cap slips towards the breach while the feet kick outwards.
    const slide=(partial?11:small?6:9)*((roof?side:sign)*.72+(rand()-.5)*1.24);
    const duration=(small?.16:.22)+Math.sqrt(2*drop/1280);
    parts.push({face:roof?'roof':'wall',rim,pivot,dir,drop,slide,pitch,
      yaw:(rand()-.5)*(roof?1.52:1.16),roll:(rand()-.5)*(roof && !small?.67:.32),
      delay,duration,bounce:Math.min(5,1+drop*.045),
      layer:ledge && !small?10:roof?7+rand():row+rand()*.5});
  };
  for(const dir of [-1,1]){
    const length=dir<0?corner:w-corner,n=column(length);
    for(let i=0;i<n;i++){
      const start=i*length/n,end=(i+1)*length/n;
      const at=(u:number,z:number)=>({x:corner+dir*u,y:h-u*.5-z});
      // Shared broken joints leave no gaps while the pieces are at rest.
      const seams=Array.from({length:levels+1},(_,j)=>{
        const z=j*rise/levels;
        if(j===0 || j===levels)return [at(start,z),at(end,z)];
        return [at(start,z),at(start*.63+end*.37,z+rand()*7-3.5),
          at(start*.38+end*.62,z+rand()*7-3.5),at(end,z)];
      });
      for(let row=0;row<levels;row++){
        const z=row*rise/levels;
        add(false,[...seams[row],...seams[row+1].slice().reverse()],at((start+end)/2,z),dir,z,row);
      }
    }
  }
  const roof=(u:number,v:number)=>({x:corner-u+v,y:h-rise-(u+v)*.5});
  const cols=column(corner),rows=column(w-corner);
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const a=corner/cols,b=(w-corner)/rows,u=i*a,v=j*b;
    // Include the raised vents and parapet beyond the back roof edge.
    const right=u+a+(i===cols-1?10:0),back=v+b+(j===rows-1?10:0);
    // Opposite edges use the same few torn points in reverse order.
    const edge=(p:number,q:number,end:number,across:boolean,inner:boolean)=>{
      const at=(n:number,z:number)=>across?roof(n,z):roof(z,n);
      const points=[at(p,q)];
      if(inner){
        const split=(p+q)%3===0?1:-1;
        points.push(at(p+(end-p)*.36,q+3*split),at(p+(end-p)*.55,q-2*split));
      }
      points.push(at(end,q));
      return points;
    };
    const sides=[edge(u,v,right,true,j>0),edge(v,right,back,false,i<cols-1),
      edge(u,back,right,true,j<rows-1).reverse(),edge(v,u,back,false,i>0).reverse()];
    add(true,sides.flatMap(path=>path.slice(0,-1)),
      roof(u+a/2,v+b/2),-1,rise,levels);
  }
  return parts.sort((a,b)=>a.layer-b.layer);
}

// Project a rigid plane rotating about its lower edge (wall) or centre
// (roof). The three angles rotate orthogonal axes in world space. Apparent
// foreshortening is entirely a consequence of viewing those axes from above.
export function project(p:Section,age:number):Transform{
  const t=clamp((age-p.delay)/p.duration),travel=t*t;
  const recoil=clamp((age-p.delay-p.duration)/settle);
  const hop=Math.sin(Math.PI*recoil)*(1-recoil);
  const turn=t*t*(2-t)-.06*hop;
  const roof=p.face==='roof',initial=roof?0:Math.PI/2;
  const pitch=initial+(p.pitch-initial)*turn,roll=p.roll*turn,yaw=p.yaw*turn;
  const co=Math.cos(yaw),si=Math.sin(yaw),cr=Math.cos(roll),sr=Math.sin(roll);
  const cp=Math.cos(pitch),sp=Math.sin(pitch);
  // Project the tangent along the hinge, then the perpendicular in the slab.
  const tx=p.dir*(co-si),ty=-(co+si)*.5;
  const ax=tx*cr,ay=ty*cr-vertical*sr;
  const bx=-p.dir*(si+co)*cp-tx*sr*sp;
  const by=(si-co)*.5*cp-(ty*sr+vertical*cr)*sp;
  const x=p.pivot.x+p.slide*(turn+.14*hop);
  const y=p.pivot.y+p.drop*travel-p.bounce*hop;
  // Compose with the inverse of the original face projection. At t=0
  // the map is identity, including on the shorter face of a corner block.
  if(roof)return {x,y,a:p.dir*(ax-bx)/2,b:p.dir*(ay-by)/2,c:-ax-bx,d:-ay-by,travel};
  return {x,y,a:p.dir*(ax-.5*bx/vertical),b:p.dir*(ay-.5*by/vertical),
    c:-bx/vertical,d:-by/vertical,travel};
}

// Phaser composes a parent rotation/scale with the child's rotation. This
// factorisation sends a general projected plane through its sprite batch,
// including on Canvas, without rasterising a texture on each frame.
export function rotations({a,b,c,d}:Transform){
  const sum=Math.atan2(b-c,a+d),diff=Math.atan2(b+c,a-d);
  const u=Math.hypot(a+d,b-c),v=Math.hypot(a-d,b+c);
  return {outer:(sum+diff)/2,inner:(sum-diff)/2,sx:(u+v)/2,sy:(u-v)/2};
}

type Piece={
  part:Section; holder:Phaser.GameObjects.Container; face:Phaser.GameObjects.Image;
  x:number;y:number;w:number;h:number;ox:number;oy:number;
};
const resolution=1.5;

// One transient, tightly packed atlas per falling prop. It captures the
// actual battle damage, including holes from earlier shots. All pieces share
// it, then the final poses are baked onto the ground and the atlas released.
export class Collapse {
  private readonly atlas:Phaser.Textures.CanvasTexture;
  private readonly pieces:Piece[]=[];
  private age=0;
  private end=settle;
  private readonly partial:boolean;
  constructor(private scene:Phaser.Scene,readonly site:Site,depth:number,
    source:HTMLCanvasElement,weak:Point,loose?:Panel[]){
    this.partial=!!loose;
    const parts=sections(site,weak,this.partial);
    const frames=[];
    let x=0,y=0,row=0;
    const width=site.kind==='cover'?192:384;
    for(const part of parts){
      const xs=part.rim.map(v=>v.x),ys=part.rim.map(v=>v.y);
      const l=Math.max(0,Math.floor(Math.min(...xs))),r=Math.min(site.width,Math.ceil(Math.max(...xs)));
      const t=Math.max(0,Math.floor(Math.min(...ys))),b=Math.min(site.height,Math.ceil(Math.max(...ys)));
      if(loose && !loose.some(p=>p.x>=l-12 && p.x<=r+12 && p.y>=t-12 && p.y<=b+12))continue;
      const w=Math.ceil((r-l)*resolution)+4,h=Math.ceil((b-t)*resolution)+7;
      if(x+w>width){y+=row;row=x=0;}
      frames.push({part,x,y,w,h,l,t});
      x+=w;row=Math.max(row,h);
    }
    const key='demolition-'+site.name+'-fall';
    const tex=this.atlas=scene.textures.createCanvas(key,width,Math.max(1,y+row))!;
    tex.setFilter(0);
    const c=tex.context;
    for(const [i,f] of frames.entries()){
      const {part,x,y,w,h,l,t}=f;
      const ox=(part.pivot.x-l)*resolution+3,oy=(part.pivot.y-t)*resolution+1;
      c.save();c.beginPath();c.rect(x+3,y+1,w-4,h-7);c.clip();
      c.translate(x+3,y+1);c.scale(resolution,resolution);c.translate(-l,-t);
      const outline=(points:Point[])=>{
        c.moveTo(points[0].x,points[0].y);
        for(let n=1;n<points.length;n++)c.lineTo(points[n].x,points[n].y);
        c.closePath();
      };
      if(loose){c.beginPath();for(const p of loose)outline(p.rim);c.clip();}
      c.beginPath();outline(part.rim);c.clip();
      c.drawImage(source,0,0,site.width,site.height);
      c.globalCompositeOperation='source-atop';
      c.lineWidth=2.7;c.strokeStyle='#291d2ba6';c.stroke();
      c.lineWidth=1.1;c.strokeStyle='#edb888b5';c.stroke();
      c.restore();
      tex.add(String(i),0,x,y,w,h);
      const face=scene.add.image(0,0,key,String(i)).setOrigin(ox/w,oy/h).setScale(1/resolution);
      const holder=scene.add.container(site.x+part.pivot.x,site.y+part.pivot.y,[face]).setDepth(depth+.1);
      this.pieces.push({part,holder,face,x,y,w,h,ox,oy});
      this.end=Math.max(this.end,part.delay+part.duration+settle);
    }
    // Extrude the cut faces once, including the holes punched out of them.
    // Each atlas slot reserves space below and to the left for this lip.
    c.save();c.globalCompositeOperation='destination-over';
    c.shadowColor='#251d2b';c.shadowOffsetX=-2;c.shadowOffsetY=4;
    c.drawImage(tex.canvas,0,0);c.restore();
    tex.refresh();
  }

  // The exact plates and transforms from the final animation frame.
  rest(c:CanvasRenderingContext2D){
    for(const {part,x,y,w,h,ox,oy} of this.pieces){
      const pose=project(part,this.end);
      c.save();c.transform(pose.a,pose.b,pose.c,pose.d,pose.x,pose.y);
      c.scale(1/resolution,1/resolution);
      c.drawImage(this.atlas.canvas,x,y,w,h,-ox,-oy,w,h);
      c.restore();
    }
  }

  update(dt:number,base:Phaser.GameObjects.Image,shadow?:import('../sunlight').Shade){
    this.age+=dt;
    const phase=this.age/this.end;
    if(!this.partial){
      base.setAlpha(clamp((phase-.74)/.16));
      shadow?.setAlpha(clamp(1-(phase-.15)*1.8));
    }
    if(this.age>=this.end)return true;
    for(const {part,holder,face} of this.pieces){
      const pose=project(part,this.age);
      const r=rotations(pose);
      holder.setPosition(this.site.x+pose.x,this.site.y+pose.y)
        .setRotation(r.outer).setScale(r.sx,r.sy);
      const shade=255-Math.round(85*pose.travel);
      face.setRotation(r.inner).setTint(shade*0x010101);
      holder.setAlpha(clamp((1-phase)*(this.partial?6:11)));
    }
    return false;
  }

  destroy(){
    for(const p of this.pieces)p.holder.destroy();
    this.scene.textures.remove(this.atlas.key);
  }
}
