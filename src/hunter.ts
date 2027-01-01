import { HARDPOINTS, PC14 } from './items';
import { boreFrame, chargeSize } from './pc14Charge';
import { overloadLight, type Contacts } from './pc14Fields';
import { SLIDE_TIME } from './evade';
import { posePixels } from './poseUpload';
import { lens, type BayPlacement, drawContacts, bayFrame, bayAnchor, bayPixels, rigScale } from './discovery/bay';
import { swapFrame, moveWeapon, type WeaponSwap, type SwapLight } from './discovery/weaponSwap';
import { pilotKey } from './discovery/pilot';
import Phaser from 'phaser';
import { SPR } from './art';
import { braceWarden, recoveryState, recoveryYaw, type Recovery } from './discovery/wardenRecovery';
import { CHASSIS, DT, chargeFraction, type Unit, type Loc, type WKind, type Sim } from './sim';
import { angDiff } from './iso';
import { preloadHunter, RAIDER, renderer, type FieldAttachment, type HunterRenderer, type ModelKey, type TriangleRange } from './hunterRenderer';

const PI = Math.PI;
const BASTION = 'bastion/h1-07a';
// Use the mounted design on the same side in battle and in the Bay. The
// sim omits empty slots, so resolve by part instead of weapon array order.
function fieldMounts(u:Unit) {
  if (u.name==='Warlord'&&u.weapons.some(w=>w.itemId===PC14.id))return ['ac','ac',PC14.id];
  if (u.team !== 'player') return;
  const hp = HARDPOINTS[u.name];
  if (!hp) return;
  const mounts = hp.slots.map(slot=>u.weapons.find(w=>w.loc===slot.loc)?.itemId ?? null);
  if (mounts.some(id=>id==='focus' || id==='drum' || id===PC14.id)) return mounts;
}
const COMMANDER = 'warlord/pc14';
const WARLORD = 'warlord/w1';
const clamp = (x:number) => Math.max(0, Math.min(1,x));
let serial=0;

// Both the target preview and the flight renderer use this vertical profile.
// The simulation still owns duration, horizontal travel and landing damage.
export function jumpHeight(phase:number) {
  const t=clamp((phase-.035)/.965);
  if(t<.415) return 1-Math.pow(1-t/.415,2.28);
  return 1-Math.pow((t-.415)/.585,2.24);
}
export function jumpPhase(j:NonNullable<Unit['jump']>,alpha:number) {
  return clamp((j.t+DT*alpha)/(Math.ceil(j.dur/DT)*DT));
}

type Debris = {
  image:Phaser.GameObjects.Image; texture:Phaser.Textures.CanvasTexture;
  rig:Rig; time:number; heading:number; side:'Left'|'Right'; armed:boolean; next:number;
};

// Column-major 3x4 affine keys. Composite children after sampling so that
// aiming and recoil never replace a leg or turn the feet with the turret.
export class Rig {
  local = new Float32Array(64*12);
  world = new Float32Array(64*16);
  constructor(readonly model:HunterRenderer) {}
  reset() {
    for(let i=0;i<this.model.layout.names.length*12;i++) this.local[i]=this.model.samples[i]/4096;
  }
  clip(name:string, time:number, weight=1, only?:number) {
    const [start,count,joints]=this.model.layout.clips[name];
    const frame=Math.max(0, Math.min(count-1,time)), mix=frame%1;
    const stride=joints.length*12, a=start+Math.floor(frame)*stride, b=start+Math.ceil(frame)*stride;
    const src=this.model.samples;
    joints.forEach((j,k)=>{
      if(only!==undefined && j!==only) return;
      for(let n=0;n<12;n++) {
        const p=k*12+n, q=j*12+n;
        const v=(src[a+p]+mix*(src[b+p]-src[a+p]))/4096;
        this.local[q]+=weight*(v-this.local[q]);
      }
    });
  }
  yaw(j:number, angle:number) {
    const c=Math.cos(angle), s=Math.sin(angle), m=this.local;
    for(let p=12*j;p<12*j+9;p+=3) {
      const x=m[p], z=m[p+2]; m[p]=x*c-z*s; m[p+2]=x*s+z*c;
    }
  }
  // Local pitch, preserving joint position and the lengths of both links.
  pitch(j:number,angle:number) {
    const c=Math.cos(angle), s=Math.sin(angle), m=this.local;
    for(let i=j*12+3;i<j*12+6;i++) {
      const y=m[i], z=m[i+3];
      m[i]=y*c-z*s; m[i+3]=y*s+z*c;
    }
  }
  cannon(frame:number) {
    const id=this.model.id;
    this.clip('Autocannon',frame);
    // The approved barrel travels .28 model units. Drive the rest of
    // the assembly from that curve so the kick follows the same shot.
    const barrel=id.Barrel*12+11;
    const k=(this.model.samples[barrel]/4096-this.local[barrel])/.28;
    this.local[barrel]-=.16*k;
    this.pitch(id.R_Shoulder,-.205*k);
    this.pitch(id.R_Weapon_Hardpoint,.335*k);
    this.pitch(id.Torso_Yaw,.035*k);
  }
  hide(j:number) { this.local.fill(0,j*12,j*12+9); }
  compose() {
    const a=this.world, b=this.local;
    this.model.layout.parents.forEach((parent,j)=>{
      const p=parent*16;
      for(let col=0;col<4;col++) {
        const src=j*12+col*3, dst=j*16+col*4;
        for(let row=0;row<3;row++) {
          const i=p+row;
          a[dst+row]=parent<0 ? b[src+row] :
            a[i]*b[src]+a[i+4]*b[src+1]+a[i+8]*b[src+2]+(col===3?a[i+12]:0);
        }
        a[dst+3]=col===3?1:0;
      }
    });
  }
  // Project a socket along with its parent, including the light chassis scale.
  socket(j:number, scale:number, x=0, y=0, z=0) {
    const m=this.world, a=j*16;
    const row=(i:number)=>m[a+i]*x+m[a+4+i]*y+m[a+8+i]*z+m[a+12+i];
    const X=row(0), Y=row(1), Z=row(2);
    return {x:(X+Z)*Math.SQRT1_2*12.5*scale,y:-(.8660254*Y+.35355339*(X-Z))*12.5*scale};
  }
  muzzle(kind:WKind,slot?:number) {
    const id=this.model.id;
    if (id.Raider_Rack!==undefined) {
      return this.socket(kind==='missile' ? id['Cell'+((slot??0)%4)] : id.R_Muzzle,1);
    }
    if (id.Missile_Bay!==undefined) {
      if (kind==='energy' && slot===2) return this.socket(id.Missile_Bay,1.18,0,PC14.lift,PC14.forward+PC14.muzzle);
      if(kind==='missile') {
        const ports=id.Cell4===undefined ? 4 : 6;
        return this.socket(id['Cell'+((slot??0)%ports)],1.18);
      }
      return this.socket(slot===1 ? id.R_Muzzle : id.L_Muzzle ?? id.R_Muzzle,1.18);
    }
    if (id.L_Muzzle!==undefined) return this.socket(slot===1?id.R_Muzzle:id.L_Muzzle,.85);
    // Warden carries muzzle sockets on the recoiling parts. The missile
    // ports are fixed to the launcher while their caps retract on firing.
    if (kind==='missile') {
      const j=[id.Cell1,id.Cell3,id.Cell0,id.Cell2][(slot??0)%4];
      const bind=this.model.samples, p=j*12+9;
      return this.socket(id.Dorsal_Launcher_Tilt,1,bind[p]/4096,bind[p+1]/4096,bind[p+2]/4096);
    }
    return this.socket(kind==='energy'?id.Emitter:id.Ballistic_Socket,1);
  }
}

// Reject misses before requesting an exact silhouette.
export function poseCovers(image:Phaser.GameObjects.Image,x:number,y:number) {
  const src=image.texture.source[0];
  const i=Math.floor((x-image.x)/image.scaleX+image.originX*src.width);
  const j=Math.floor((y-image.y)/image.scaleY+image.originY*src.height);
  if (i<0 || j<0 || i>=src.width || j>=src.height) return false;
  return (posePixels(src)?.[(j*src.width+i)*4+3] ?? 0)>127;
}

type Armor=Record<Loc,number>;

// Fractures are assembled synchronously. Share the scratch surfaces across
// all waves and units; only the cropped fragments become Phaser textures.
function scratch() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  return canvas.getContext('2d',{willReadFrequently:true})!;
}
let partsSurface: CanvasRenderingContext2D, splitSurface: CanvasRenderingContext2D;
export function prepareFragments() {
  partsSurface ??= scratch();
  splitSurface ??= scratch();
}

// The model loader exposes ready poses only. Check completed requests on
// slow starts without issuing a second download. The mesh and its paint
// can finish in either order, and both may have version query strings.
function modelLoadFailed(key:ModelKey) {
  const asset=key==='hunter/d1' ? 'warden/03c-p1' : key;
  const mesh=new URL(asset+'.bin',document.baseURI).href;
  const paint=new URL((key===RAIDER?'jackal/g2':asset)+'.webp',document.baseURI).href;
  let geometry:PerformanceResourceTiming|undefined, atlas:PerformanceResourceTiming|undefined;
  for (const entry of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
    const url=entry.name.split('?')[0];
    if (url===mesh) geometry=entry;
    if (url===paint) atlas=entry;
  }
  for (const file of [geometry,atlas]) {
    if (file && (file.responseStatus>=400 || (file.responseStatus===0 && !file.decodedBodySize))) return true;
  }
  // Allow time for decompression, image decoding and GPU initialization
  // after the last response. Never time out a download still in flight.
  return !!geometry && !!atlas && performance.now()-Math.max(geometry.responseEnd,atlas.responseEnd)>3000;
}

export class Hunter {
  private contacts?: Phaser.GameObjects.Graphics;
  private contactsDirty=false;
  private recovery?:Recovery;
  private swap?:WeaponSwap;
  private swapLight?:SwapLight;
  private displayedSlots?:(string|null)[];
  private readonly reduceMotion?: MediaQueryList;
  private readonly tint: number;
  private rig?:Rig;
  private fieldTool?:FieldAttachment;
  setFieldTool(tool?:FieldAttachment) {
    if (this.fieldTool===tool) return;
    this.fieldTool=tool;
    this.next=-1;
  }
  private texture?: Phaser.Textures.Texture;
  private intake?:{image:Phaser.GameObjects.Image; texture:Phaser.Textures.CanvasTexture; x:number; y:number};
  private paintedCharge=-1;
  private failed=0;
  private key='hunter-d1-'+(++serial);
  private elapsed=0;
  private next=-1;
  private settled = false;
  private culled = false;
  private requested = false;
  private checkLoadAt?: number;
  private unavailable=false;
  private lastFace?:number;
  private turn=0;
  private inMotion=false;
  private change=0;
  private reverse=false;
  private lastGait = 'Patrol';
  private lastPhase = 0;
  private walkWeight = 0;
  private cold=false;
  private restart=-100;
  private rack=0;
  private shot:Record<WKind,number>={ballistic:-100,energy:-100,missile:-100};
  private armShot=[-100,-100];
  private landing=-100;
  private airborne=false;
  private debris:Debris[]=[];
  private lost:Partial<Record<Loc,number>>={};
  private hitAt=-100;
  private hitClip='Hit_Front';
  private cached=false;
  private scan?:{u:number;height:number;flash:number};
  setScan(u:number,flash=0) {
    if ((u<0 && !this.scan) || (this.scan?.u===u && this.scan.flash===flash)) return;
    this.scan=u<0 ? undefined : {u,height:this.light?7:7.13,flash};
    this.next=-1; // Repaint stationary armor, including the first clean frame.
  }
  private radius=0;
  private visibleTriangles?: TriangleRange[];
  private fractureRanges: TriangleRange[]=[];
  constructor(private scene:Phaser.Scene, private low:Phaser.GameObjects.Image,
    private high:Phaser.GameObjects.Image, private bay:BayPlacement|false=false, private asset:ModelKey='hunter/d1') {
    this.tint = high.tintTopLeft;
    // A neighbouring bay may be on screen before its first update.
    this.low.setVisible(false);
    this.high.setVisible(false);
    if (bay) this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    else preloadHunter(asset);
    // Direct uploads may have newer pixels than Phaser's recovery copy.
    const repaint=()=>{ this.next=-1; this.settled=false; };
    scene.game.canvas.addEventListener('webglcontextrestored',repaint);
    scene.events.once('shutdown',()=>scene.game.canvas.removeEventListener('webglcontextrestored',repaint));
    scene.events.once('shutdown',()=>{
      if(this.intake)scene.textures.remove(this.intake.texture.key);
      if(this.texture && scene.textures.exists(this.key)) scene.textures.remove(this.key);
      for(const d of this.debris) this.scene.textures.remove(d.texture.key);
      this.debris=[];
      this.texture=undefined;
    });
  }
  private get light() { return this.asset==='kestrel/k02' || this.asset==='jackal/g2'; }
  private get heavy() { return this.asset===BASTION || this.asset===WARLORD || this.asset===COMMANDER; }
  get modelReady() { return this.cached && !!this.rig; }
  get bayVisible() { return this.high.visible; }
  restoreArmor() { this.visibleTriangles=undefined; this.fractureRanges=[]; this.next=-1; }
  // Extract textured, isolated geometry from the current pose. The selected
  // triangles are also omitted from subsequent wreck draws, not duplicated.
  fracture(pieces: readonly {name:string; ranges:readonly TriangleRange[];split?:4}[]) {
    const rig=this.rig, model=rig?.model;
    if (!rig || !model || !this.cached) return [];
    prepareFragments();
    const temp=partsSurface, cutCtx=splitSurface;
    const out: {name:string;source:string;image:Phaser.GameObjects.Image;key:string}[]=[];
    const removed:TriangleRange[]=[];
    const bounds=(ctx:CanvasRenderingContext2D,x0=0,y0=0,w=256,h=256)=>{
      const data=ctx.getImageData(x0,y0,w,h).data;
      let l=w,r=-1,t=h,b=-1;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>24) {
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      }
      return r>=l&&b>=t?{l:l+x0,r:r+x0,t:t+y0,b:b+y0}:undefined;
    };
    const add=(source:HTMLCanvasElement,box:{l:number;r:number;t:number;b:number},name:string,group:string)=>{
      const {l,r,t,b}=box,key=this.key+'-fragment-'+name,w=r-l+1,h=b-t+1;
      if(this.scene.textures.exists(key))this.scene.textures.remove(key);
      const tex=this.scene.textures.createCanvas(key,w,h);
      if(!tex)return;
      tex.context.drawImage(source,l,t,w,h,0,0,w,h);tex.refresh();
      tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const k=this.high.scaleX;
      const image=this.scene.add.image(this.high.x+(l+w/2-256*this.high.originX)*k,
        this.high.y+(t+h/2-256*this.high.originY)*k,key)
        .setScale(k).setDepth(this.high.depth+1).setName(name);
      out.push({name,source:group,image,key});
    };
    for (const part of pieces) {
      if(!part.ranges.length||part.ranges.some(([first,count])=>first<0||count<=0||(first+count)*3>model.layout.indices))continue;
      if(!model.draw(rig.world,temp,0,part.ranges))continue;
      const box=bounds(temp);
      if(!box)continue;
      const first=out.length;
      if(part.split===4) {
        // Oversized roof and pressure shell projections are fractured
        // along irregular shared cut lines. Intact source geometry is
        // removed from the wreck; these compact shards do not duplicate it.
        const {l,t}=box,r=box.r+1,b=box.b+1,w=r-l,h=b-t;
        const c=[l+w*.51,t+h*.52],top=[l+w*.43,t],bottom=[l+w*.57,b],
          left=[l,t+h*.61],right=[r,t+h*.42];
        const polys=[[[l,t],top,c,left],[top,[r,t],right,c],[left,c,bottom,[l,b]],[c,right,[r,b],bottom]];
        for(let i=0;i<polys.length;i++){
          cutCtx.clearRect(0,0,256,256);cutCtx.save();cutCtx.beginPath();
          polys[i].forEach(([x,y],j)=>j?cutCtx.lineTo(x,y):cutCtx.moveTo(x,y));
          cutCtx.closePath();cutCtx.clip();cutCtx.drawImage(temp.canvas,0,0);cutCtx.restore();
          const shard=bounds(cutCtx,l,t,w,h);
          if(shard)add(cutCtx.canvas,shard,part.name+' '+(i+1),part.name);
        }
      } else add(temp.canvas,box,part.name,part.name);
      if(out.length>first)removed.push(...part.ranges);
    }
    this.removeArmor(removed);
    return out;
  }
  // A resumed, unseen or late-loading wreck needs the same missing armor
  // without re-emitting the fragments or replaying the death.
  removeArmor(removed:readonly TriangleRange[],replace=false) {
    const model=renderer(this.asset);
    if(!model||!removed.length)return false;
    if(replace)this.fractureRanges=[];
    this.fractureRanges.push(...removed);
    const visible:TriangleRange[]=[];
    let at=0;
    for(const [first,count] of this.fractureRanges.sort((a,b)=>a[0]-b[0])) {
      if(first>at)visible.push([at,first-at]);
      at=Math.max(at,first+count);
    }
    if(at<model.layout.indices/3)visible.push([at,model.layout.indices/3-at]);
    this.visibleTriangles=visible;
    this.next=-1;
    return true;
  }
  muzzle(kind:WKind,slot?:number) { return this.cached && renderer(this.asset)===this.rig?.model ? this.rig?.muzzle(kind,slot) : undefined; }
  // Project the actual displayed pose, including the walk and torso yaw.
  cannonFrame() {
    const rig=this.rig;
    if(this.asset!==COMMANDER || !this.cached || !rig || this.high.texture!==this.texture)return;
    return boreFrame(rig.world,rig.model.id.Missile_Bay);
  }
  // World applies movement and lift after sampling the rig. Move the field
  // with the final sprite and keep foreground mechs and scenery above both.
  placeCharge() {
    const field=this.intake;
    if(!field || this.paintedCharge<0 || this.high.texture!==this.texture)return false;
    field.image.setPosition(this.high.x+field.x,this.high.y+field.y)
      .setDepth(this.high.depth+.01).setVisible(true);
    return true;
  }
  contactsForOverload():[Contacts,Contacts]|undefined {
    const rig=this.rig;
    if(!this.cached || !rig || this.high.texture!==this.texture)return;
    const id=rig.model.id;
    const at=(bone:string)=>rig.socket(id[bone],1);
    const core=rig.socket(id.Torso_Yaw,1,0,.50);
    const side=(s:'R'|'L')=>({
      core,shoulder:at(s+'_Shoulder'),opposite:at((s==='L'?'R':'L')+'_Shoulder'),
      knee:at(s+'_Knee'),foot:at(s+'_Ankle')
    });
    return [side('R'),side('L')];
  }
  // The roof can sit well above the original sprite hit radius.
  covers(x:number,y:number) {
    return this.cached && this.high.texture===this.texture && poseCovers(this.high,x,y);
  }
  fire(kind:WKind,arm=0) {
    if(kind!=='missile' && arm!==2)this.armShot[arm]=this.elapsed;
    this.shot[kind]=this.elapsed;
    // A new target can be acquired and fired upon within the same sim tick.
    if (kind==='missile') this.rack=1;
    this.next=-1;
  }
  lose(loc:Loc) {
    this.lost[loc]=this.elapsed;
    if(this.asset==='hunter/d1'||(loc!=='la'&&loc!=='ra')||!this.rig||!this.cached)return;
    // The severed arm gets its own world anchor. It cannot follow a running
    // mech or swing around the chassis when the pilot turns to track a foe.
    const model=this.rig.model, left=loc==='la', side=left?'Left':'Right';
    const texture=this.scene.textures.createCanvas(this.key+'-'+side,256,256);
    if(!texture)return;
    const image=this.scene.add.image(this.high.x,this.high.y,texture.key)
      .setOrigin(this.high.originX,this.high.originY).setScale(this.high.scaleX)
      .setDepth(this.high.depth+.1).setVisible(false);
    const m=this.rig.world, t=model.id.Torso_Yaw*16;
    const gun=model.id[(left?'L_':'R_')+(this.light?'Laser':'Cannon')];
    this.debris.push({image,texture,rig:new Rig(model),time:this.elapsed,side,next:0,
      heading:Math.atan2(m[t+2],m[t]),armed:gun!==undefined && Math.hypot(m[gun*16],m[gun*16+1],m[gun*16+2])>.1});
    this.next=-1;
  }
  // The enemy rig stops ticking when it leaves vision. Drop detached parts
  // rather than leaving them suspended in unexplored ground.
  leaveVision() {
    // The charge is a separate image. Hidden units skip battle() entirely.
    this.intake?.image.setVisible(false);
    this.paintedCharge=-1;
    for (const d of this.debris) {
      d.image.destroy();
      this.scene.textures.remove(d.texture.key);
    }
    this.debris.length=0;
    this.next=-1;
  }
  private drawDebris() {
    for(let i=this.debris.length-1;i>=0;i--) {
      const d=this.debris[i], age=this.elapsed-d.time;
      if(age>=.85 || d.rig.model!==this.rig?.model) {
        d.image.destroy(); this.scene.textures.remove(d.texture.key);
        this.debris.splice(i,1); continue;
      }
      d.image.setAlpha(clamp((.85-age)/.23));
      if(age<d.next) continue;
      const r=d.rig, model=r.model, name='Loss_'+d.side, prefix=d.side[0]+'_';
      r.reset(); r.clip(name,clamp(age/.555)*(model.layout.clips[name][1]-1));
      r.yaw(0,d.heading); r.compose();
      // Mask after composing so the shoulder retains its original transform.
      const weapon=this.light?'Laser':'Cannon';
      model.layout.names.forEach((bone,j)=>{
        if(!bone.startsWith(prefix)||!['Shoulder','Weapon_Hardpoint',weapon].includes(bone.slice(2))
           ||(!d.armed&&(bone.endsWith(weapon)||!this.light&&bone.endsWith('Hardpoint')))) r.world.fill(0,j*16,j*16+16);
      });
      if(model.draw(r.world,d.texture,this.radius)) d.image.setVisible(true);
      d.next=age+(age>=.555?1:.032);
    }
  }
  hit(bearing:number) {
    this.hitClip='Hit_'+['Front','Right','Rear','Left'][(Math.round(bearing/(PI/2))+4)%4];
    this.hitAt=this.elapsed;
  }
  groundShadow(g:Phaser.GameObjects.Graphics) {
    if (!this.rig || !this.cached || this.high.texture!==this.texture) return;
    const {x,y}=this.high;
    // Feather each boot separately in the live ankle frame. No fixed pool
    // under the body. Raised soles leave less contact on the ground.
    const scout=this.asset==='kestrel/k02', heavy=this.heavy, k=this.light ? .85 : heavy ? 1.18 : 1;
    // The Jackal's compact split feet have a higher ankle and a shorter heel.
    const jackal=this.asset==='jackal/g2';
    const warlord=this.asset===WARLORD||this.asset===COMMANDER;
    const raider=this.asset===RAIDER;
    const ankleY=raider ? .40 : warlord ? .51 : jackal ? .49 : scout ? .30 : .37;
    const m=this.rig.world,id=this.rig.model.id;
    for (const ankle of [id.L_Ankle,id.R_Ankle]) {
      const i=16*ankle;
      const contact=1-.94*clamp((m[i+13]-ankleY)/.47);
      for (const [pad,opacity] of [[.29,.08],[.15,.16],[.02,.31]]) {
        const half=(warlord ? .825 : jackal ? .46 : scout ? .38 : heavy ? .53 : .55)+pad;
        const heel=(jackal ? -.51 : scout ? -.75 : heavy ? -1.03 : -.66)-pad;
        const toe=(raider ? 1.26 : warlord ? 1.58 : scout ? 1.14 : heavy ? 1.21 : 1.07)+pad;
        const corners=[[-half,heel],[half,heel],[half,toe-.23],[half-.2,toe],[-half+.2,toe],[-half,toe-.23]];
        const pts=corners.map(([side,fwd])=>{
          const a=m[i+12]+side*m[i]+fwd*m[i+8], b=m[i+14]+side*m[i+2]+fwd*m[i+10];
          return {x:x+(a+b)*8.8388*k, y:y+(b-a)*4.4194*k+1};
        });
        g.fillStyle(0x070d11,opacity*contact).fillPoints(pts,true);
      }
    }
  }
  jumpJets(g:Phaser.GameObjects.Graphics,x:number,y:number,phase:number) {
    const rig=this.rig;
    if(!rig || this.asset!=='kestrel/k02') return;
    for(const side of [-1,1]) {
      // Both nozzles are part of the torso, independent of weapon damage.
      const jet=side<0 ? rig.model.id.R_Jet : rig.model.id.L_Jet;
      // Older cached rigs predate the dedicated exhaust sockets.
      const mount=jet===undefined ? rig.socket(rig.model.id.Torso_Yaw,.85,side*1.395,.14,-1.025) : rig.socket(jet,.85);
      const px=x+mount.x,py=y+mount.y;
      const burst=clamp(1-phase/.29)**2;
      const length=(16+39*burst+3*Math.sin(this.elapsed*89+side))*clamp((1-phase)/.18);
      if(burst>0)g.fillStyle(0xffaa37,.30*burst).fillCircle(px,py,9+5*burst);
      g.fillStyle(0xff6b23,.39).fillTriangle(px-5,py,px+5,py,px,py+length);
      g.fillStyle(0xffb02a,.97).fillTriangle(px-3,py,px+3,py,px,py+length*.81);
      g.fillStyle(0xfff6c2,1).fillTriangle(px-2,py,px+2,py,px,py+length*.51);
    }
  }
  private keepPose(drawFailed=false) {
    // Keep the last good pose across context recovery. Only inspect
    // resource timing for a missing first pose, at most twice a second.
    if (!this.cached && !this.unavailable && !drawFailed) {
      const now=this.scene.time.now;
      this.checkLoadAt ??= now+500;
      if (now>=this.checkLoadAt) {
        this.unavailable=modelLoadFailed(this.asset);
        this.checkLoadAt=now+500;
      }
    }
    if (drawFailed) this.failed++;
    const fallback=!this.cached && (this.failed>6 || this.unavailable);
    this.low.setVisible(fallback);
    this.high.setVisible(this.cached || fallback);
    return this.cached;
  }
  private paint(dt:number,pose:(rig:Rig)=>void, baySlots?:(string|null)[], fieldSlots?:(string|null)[],surge=0,charge=-1) {
    this.elapsed+=dt;
    const model=renderer(this.asset);
    if (!model) return this.keepPose();
    if (this.rig?.model!==model) { this.rig=new Rig(model); this.next=-1; }
    if (this.elapsed>=this.next || (charge>=0 && (this.paintedCharge<0 || Math.abs(charge-this.paintedCharge)>=1/60))) {
      if (!this.texture) {
        const size=this.bay
          ? bayPixels(rigScale * this.low.parentContainer.scaleX,this.scene.cameras.main.zoom) : 256;
        const tex=!this.bay && this.scene.game.renderer.type===Phaser.WEBGL
          ? this.scene.textures.addUint8Array(this.key,new Uint8Array(size*size*4),size,size)
          : this.scene.textures.createCanvas(this.key,size,size);
        if (!tex) return this.keepPose(true);
        this.texture=tex; tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
      this.rig.reset(); pose(this.rig); this.rig.compose();
      const bay = baySlots ? {
        slots:baySlots, swap:this.swapLight, recovery:this.recovery,
        // Repairs can finish without recreating the bay. Only a wreck should
        // keep Warden's original sprite tint, even after the last top-off.
        tint:this.asset==='hunter/d1' && !this.recovery?.wrecked ? 0xffffff : this.tint,
        pilot:this.scene.cache.binary.get(pilotKey),
        time: this.reduceMotion?.matches ? 0 : this.elapsed + (this.light ? 0 : this.heavy ? 4 : 8)
      } : undefined;
      if (!model.draw(this.rig.world,this.texture,this.radius,this.visibleTriangles,bay,fieldSlots,surge,this.scan,this.fieldTool)) return this.keepPose(true);
      this.paintedCharge=-1;
      if(charge>=0) {
        const frame=boreFrame(this.rig.world,model.id.Missile_Bay);
        if(!this.intake) {
          const size=this.texture.source[0].width;
          const texture=this.scene.textures.createCanvas('pc14-field-'+this.key,size,size)!;
          texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
          const image=this.scene.add.image(0,0,texture.key).setScale(chargeSize/size).setVisible(false);
          this.intake={image,texture,x:0,y:0};
        }
        if(model.drawCharge(this.rig.world,frame,charge,this.intake.texture)) {
          this.paintedCharge=charge;
          this.intake.x=frame.origin.x;
          this.intake.y=frame.origin.y;
        }
      }
      if (baySlots && (!this.contacts || this.contactsDirty)) {
        if (!this.contacts) {
          this.contacts=this.scene.add.graphics().setDepth(-1.5).setPosition(this.low.x,this.low.y).setScale(rigScale);
          this.low.parentContainer.add(this.contacts).sort('depth');
        }
        drawContacts(this.contacts,this.asset,this.rig.world,model.id,!!bay?.pilot);
        this.contactsDirty=false;
      }
      this.failed=0;
      // Respect the stepped rate at rest. A moving scout needs more than
      // 20 draws/s to show the short swing and both contact intervals.
      if (baySlots && (!this.displayedSlots || baySlots.some((id,i)=>id!==this.displayedSlots![i])))
        this.displayedSlots=baySlots.slice();
      const fps=this.bay?(this.swap?36:19):this.asset!=='hunter/d1' && this.inMotion?36:27;
      this.next=this.elapsed+1/fps-.002;
      this.cached=true;
    }
    if (!this.cached || !this.texture) return false;
    this.low.setVisible(false);
    if (this.high.texture!==this.texture) {
      const bay=this.bay;
      const width = bay ? rigScale * bayFrame : this.low.scaleX * SPR;
      this.high.setTexture(this.key).setScale(width/this.texture.source[0].width).setVisible(true);
      // The rig has its own collapse pose and damage tint. Keep the pilot upright.
      if (bay) {
        this.high.setOrigin(.5,bayAnchor/bayFrame).clearTint().setAngle(0);
        if (this.checkLoadAt!==undefined && !this.reduceMotion?.matches) {
          this.scene.tweens.add({targets:this.high.setAlpha(0),alpha:1,duration:140,ease:'Quad.Out'});
        }
      }
    }
    return true;
  }
  // Project the 03C's loose shoulder lead into station-pad coordinates.
  bayCable(left:boolean){
    const r=this.rig;
    if(!this.bay || !r || !this.cached || this.asset!=='hunter/d1')return;
    const m=r.world,j=r.model.id.Torso_Yaw*16;
    const x=(left?169:-169)/108, y=-16/108, z=29/108;
    const axis=(i:number)=>m[j+i]*x+m[j+i+4]*y+m[j+i+8]*z+m[j+i+12];
    const a=axis(0),b=axis(1),c=axis(2),depth=(c-a)*Math.SQRT1_2/lens.distance;
    const k=lens.pixelsPerUnit/(1-depth);
    return {x:(a+c)*Math.SQRT1_2*k,y:-(b-lens.eyeHeight*depth)*k};
  }
  weaponAt(x:number,y:number,slots:(string|null)[],reach:number) {
    if (!this.bay || !this.rig || !this.cached || this.high.texture!==this.texture) return -1;
    const pad = this.high.parentContainer;
    const size=this.high.displayWidth * pad.scaleX;
    const u=(x-pad.x)/size+this.high.originX, v=(y-pad.y)/size+this.high.originY;
    return this.rig.model.pickBayWeapon(this.rig.world,this.displayedSlots??slots,u,v,reach/size,this.swapLight);
  }
  // A stranded ally has a pose but cannot be targeted, spot enemies or
  // receive orders until contact. Match the disarmed rescue pose exactly.
  stranded(screenScale:number) {
    const radius=1/(SPR*screenScale);
    if(radius!==this.radius){this.radius=radius;this.next=-1;}
    this.paint(0,rig=>{
      rig.clip('Ready',0);
      rig.yaw(0,PI/2);
      const id=rig.model.id;
      rig.hide(id.L_Shoulder);
      rig.hide(id.R_Shoulder);
      rig.hide(id.Dorsal_Launcher_Tilt);
    });
  }
  swapWeapon(slot:number,previous:string|null) {
    this.next=-1;
    this.swap=this.bay && this.cached && !this.reduceMotion?.matches
      ? {slot,previous,start:performance.now()} : undefined;
  }
  hangar(dt:number,armor:Armor,slots:(string|null)[]) {
    if (!this.bay) return;
    const {yaw, size, side} = this.bay;
    // Only the rendered pose lags the saved order. A newer order supersedes it.
    const frame=this.swap && !this.reduceMotion?.matches
      ? swapFrame(this.swap,slots[this.swap.slot],performance.now()) : undefined;
    if (this.swap && !frame) { this.swap=undefined; this.next=-1; }
    if (frame?.departing) {
      slots=slots.slice();
      slots[frame.slot]=this.swap!.previous;
    }
    if (!this.requested) { this.requested=true; preloadHunter(this.asset); }
    this.paint(dt,rig=>{
      const previous=this.recovery;
      this.recovery=this.asset==='hunter/d1'
        ? recoveryState(armor,CHASSIS.Warden.parts,this.reduceMotion?.matches ? 0 : this.elapsed) : undefined;
      // A rebuild can turn the chassis or change leg compression in place.
      if (previous?.strain!==this.recovery?.strain || previous?.leftSocket!==this.recovery?.leftSocket ||
          previous?.rightSocket!==this.recovery?.rightSocket || previous?.wrecked!==this.recovery?.wrecked)
        this.contactsDirty=true;
      if (this.recovery?.strain && armor.t>0) braceWarden(rig,this.recovery);
      else rig.clip(armor.t<=0?'Collapse':'Hangar',armor.t<=0?84:(this.elapsed*24)%120);
      rig.yaw(0,recoveryYaw(yaw,this.recovery));
      // Chassis proportions and lateral centring belong in world space.
      // Scaling the resolved image would give each rig its own horizon.
      const shift = side * Math.SQRT1_2;
      for (let j = 0; j < 12; j++) rig.local[j] *= size;
      rig.local[9] += shift;
      rig.local[11] += shift;
      const id=rig.model.id;
      this.swapLight=frame ? moveWeapon(rig,frame,slots[frame.slot]!,size) : undefined;
      if(armor.la<=0) rig.hide(id.L_Shoulder);
      if(armor.ra<=0) rig.hide(id.R_Shoulder);
      if(this.light) {
        if(!slots[0])rig.hide(id.L_Laser);
        if(!slots[1])rig.hide(id.R_Laser);
        return;
      }
      if(this.asset===BASTION) {
        if(!slots[0])rig.hide(id.R_Weapon_Hardpoint);
        if(!slots[1])rig.hide(id.L_Weapon_Hardpoint);
        if(!slots[2])rig.hide(id.Missile_Bay);
        return;
      }
      if(!slots[2])rig.hide(id.Dorsal_Launcher_Tilt);
      if(!slots[0])rig.hide(id.R_Autocannon_Module);
      if(!slots[1])rig.hide(id.L_A2_Laser_Module);
    },slots);
  }
  private articulatedPose(rig:Rig,u:Unit,face:number,torso:number,deathAge:number,delta:number,distance:number,flight:number) {
    const id=rig.model.id, now=this.elapsed, parts=u.parts!, age=now-this.change;
    const heavy=this.heavy;
    if(!this.light) this.lastFace=face;
    const clip=(name:string,phase:number,weight=1)=>rig.clip(name,clamp(phase)*(rig.model.layout.clips[name][1]-1),weight);
    if(!u.alive) clip('Collapse',deathAge/1.35);
    else if(this.cold) clip('Shutdown',((u.down??5)-u.shutdown)/.7);
    else if(u.jump&&!heavy) clip('Jump',flight);
    else if(u.rise) clip('Power_Up',(.7-u.rise)/.7);
    else if(now-this.restart<.85&&!u.moving) clip('Restart',(now-this.restart)/.85);
    else {
      if(u.moving) {
        const limp=parts.ll.hp<=0?'Limp_Left':parts.rl.hp<=0?'Limp_Right':null;
        // Jackal has separate backward limps. Older meshes only carry the forward pair.
        if(limp) {
          const back='Reverse_'+limp;
          this.lastGait=this.reverse && rig.model.layout.clips[back] ? back : limp;
        } else this.lastGait=this.reverse?'Reverse':'Patrol';
        this.lastPhase=(distance/(rig.model.layout.cycleTiles??1.31))%1;
        this.walkWeight=clamp(age/.105);
        clip(this.lastGait,this.lastPhase,this.walkWeight);
        this.turn=0;
      } else if(Math.abs(delta)>.00001) {
        if(!this.light && this.turn*delta<0) this.turn=0;
        this.turn+=delta;
        clip(delta>0?'Pivot_Right':'Pivot_Left',Math.abs(this.turn)/(PI/2)%1);
        // Live steering already leads the legs. Cancel the extra yaw in the pivot clip.
        const t=id.Torso_Yaw*12;
        rig.yaw(id.Torso_Yaw,-Math.atan2(rig.local[t+2],rig.local[t]));
      } else {
        this.turn=0;
        clip('Ready',(now%2)/2);
        if(age<.15 && this.walkWeight>0) {
          const t=clamp(age/.15);
          clip(this.lastGait,this.lastPhase,this.walkWeight*(1-t*t*(3-2*t)));
        } else this.walkWeight=0;
      }
      const settle=(now-this.landing)/.42;
      if(!heavy&&settle<1) clip('Land',settle,clamp((1-settle)/(u.moving ? .66 : .21)));
    }
    if(u.alive && !this.cold && now-this.hitAt<.52)
      rig.clip(this.hitClip,(now-this.hitAt)*36,1,id.Torso_Yaw);
    // Brace with the existing landing compression without leaving the ground.
    if(u.slip && u.alive) {
      const phase=u.slip.elapsed/SLIDE_TIME;
      clip('Land',.12+phase*.48,.82*Math.sin(phase*PI));
    }
    rig.yaw(0,face);
    // The wreck spreads in chassis space. Release aim before the arms break free.
    rig.yaw(id.Torso_Yaw,angDiff(face,torso)*(u.alive?1:clamp(1-deathAge/.2)));
    if(this.asset===RAIDER) {
      // The SRM is attached directly to the torso, above a sacrificial
      // blank left arm. Only the first encounter omits the launcher.
      if(!u.weapons.some(w=>w.kind==='missile')) rig.hide(id.Raider_Rack);
      else if(u.alive && now-this.shot.missile<.93) {
        const t=now-this.shot.missile;
        clip('SRM4',t/.93);
        for(let i=0;i<4;i++) if(t>=i*.12 && t<.78) rig.hide(id['Cell'+i]);
      }
      if(parts.la.hp<=0) rig.hide(id.L_Shoulder);
      if(parts.ra.hp<=0) rig.hide(id.R_Shoulder);
      else if(!u.weapons.some(w=>w.loc==='ra')) rig.hide(id.R_Weapon_Hardpoint);
      else if(u.alive && now-this.shot.ballistic<.39) clip('Cannon_Right',(now-this.shot.ballistic)/.39);
      return;
    }
    // The bay lives under the turret. Losing either gun leaves it intact.
    if(heavy) {
      const rack=u.weapons.find(w=>w.kind==='missile');
      if(u.weapons.some(w=>w.itemId===PC14.id)) {
        // The rack joint carries the fitted weapon. Its default launcher and
        // caps are masked in the draw pass, leaving the live socket intact.
        if(!u.alive && this.fractureRanges.length)rig.hide(id.Missile_Bay);
        const age=now-this.shot.energy;
        if(age<.32) rig.pitch(id.Missile_Bay,-.082*Math.sin(Math.PI*age/.32));
      } else if(!rack)rig.hide(id.Missile_Bay);
      else if(u.alive && now-this.shot.missile<1.12) {
        const t=now-this.shot.missile;
        // Keep the ports on the face. Retract only caps for actual launches.
        // Warlord has a fixed four-port cassette under the left armor.
        if(this.asset===BASTION)rig.clip('SRM6',clamp((t+.14)/1.26)*30,1,id.Missile_Bay);
        for(let i=0;i<Math.min(rack.shots,this.asset===BASTION?6:4);i++)
          if(t>=i*.12 && t<.85)rig.hide(id['Cell'+i]);
      }
    }
    for(const loc of ['la','ra'] as const) {
      const left=loc==='la', side=left?'Left':'Right';
      const fire=now-this.armShot[left?0:1], duration=heavy ? .44 : .31;
      if(parts[loc].hp<=0) {
        rig.hide(left?id.L_Shoulder:id.R_Shoulder);
        continue;
      }
      if(left && this.asset===WARLORD)continue; // armor only, no arm weapon
      if(fire<duration&&u.alive)clip((heavy?'Cannon_':'Laser_')+side,fire/duration);
      if(!u.weapons.some(w=>w.loc===loc)) {
        rig.hide(heavy ? (left?id.L_Weapon_Hardpoint:id.R_Weapon_Hardpoint) : (left?id.L_Laser:id.R_Laser));
      }
    }
  }
  private mountedWeapons?: Unit['weapons'];
  private mounts?: (string|null)[];
  battle(sim:Sim,u:Unit,dt:number,face:number,torso:number,deathAge:number,screenScale:number,alpha=1,outside=false) {
    this.intake?.image.setVisible(false);
    if (outside && !this.debris.length && !u.rise && !u.jump) {
      this.elapsed += dt;
      this.culled = true;
      this.low.setVisible(false);
      this.high.setVisible(this.modelReady);
      return this.modelReady;
    }
    if (this.culled) { this.next=-1; this.lastFace=face; this.culled=false; }
    // One CSS pixel, independent of backing resolution and UI size.
    if (this.mountedWeapons!==u.weapons) {
      this.mountedWeapons=u.weapons;
      this.mounts=fieldMounts(u);
    }
    const scout=this.light;
    const radius=(scout ? .88 : 1)/(SPR*screenScale);
    if(radius!==this.radius) { this.radius=radius; this.next=-1; }
    // Bake the last collapse pose, then reuse it until the model, scale,
    // armor mask or context changes. A newly visible wreck still paints once.
    const settled = !u.alive && deathAge >= 2.3 && !this.debris.length;
    if (settled && this.settled && this.next >= 0 && this.modelReady && renderer(this.asset)===this.rig?.model) {
      this.low.setVisible(false);
      return true;
    }
    if (settled) this.next=-1;
    this.settled = settled;
    const delta=angDiff(this.lastFace??face,face);
    // A planted foot compensates for every degree turned
    // since its previous pose, including skipped draws at high refresh.
    if(scout || this.asset==='hunter/d1') this.lastFace=face;
    if (u.moving!==this.inMotion) { this.change=this.elapsed; this.inMotion=u.moving; this.turn=0; }
    if (u.moving && Math.hypot(u.x-u.px,u.y-u.py)>.0001)
      this.reverse=(u.x-u.px)*Math.cos(face)+(u.y-u.py)*Math.sin(face)<0;
    if(this.cold && !u.shutdown) this.restart=this.elapsed;
    this.cold=u.shutdown>0;
    // Pose the feet at the same interpolated distance as the unit.
    const step=u.moving ? Math.hypot(u.x-u.px,u.y-u.py) : 0;
    const distance=Math.max(0,u.stride-(1-clamp(alpha))*step);
    if(scout || this.heavy || this.asset===RAIDER) {
      if(this.airborne&&!u.jump) this.landing=this.elapsed;
      if(this.airborne!==!!u.jump || (!u.alive&&deathAge<1.4)) this.next=-1;
      this.airborne=!!u.jump;
      const flight=u.jump?jumpPhase(u.jump,alpha):0;
      const fitted=this.heavy && u.weapons.find(w=>w.itemId===PC14.id);
      const charge=fitted && fitted.charge && u.alive ? chargeFraction(fitted,sim.tick+alpha) : -1;
      const surge=u.overloadUntil ? overloadLight(PC14.overload-(u.overloadUntil-sim.tick-alpha)*DT) : 0;
      const ready=this.paint(dt,rig=>this.articulatedPose(rig,u,face,torso,deathAge,delta,distance,flight),
        undefined, u.alive || !this.fractureRanges.length ? this.mounts : undefined,surge,charge);
      if(this.debris.length)this.drawDebris();
      return ready;
    }
    const missile=u.weapons.find(w=>w.kind==='missile'&&!w.off&&!w.rest);
    const target=u.fire??u.aim;
    const status=target && missile && missile.t<.8 ? sim.shotStatus(u,missile,target) : null;
    const aimed=status==='ok'||status==='aim';
    const firing=this.elapsed-this.shot.missile<.52;
    this.rack=clamp(this.rack+dt*(firing?10:aimed?2.8:-2.2));
    if(!u.moving) this.turn+=delta;
    if(u.alive && !this.cold && Math.abs(delta)<.00001) this.turn=0;
    if(!u.alive && deathAge<2.2) this.next=-1;
    return this.paint(dt,rig=>{
      const id=rig.model.id,now=this.elapsed,age=now-this.change,parts=u.parts!;
      let base=face;
      if(!u.alive) {
        rig.clip('Collapse',deathAge*36);
      } else if(this.cold) {
        rig.clip('Shutdown',Math.max(0,(u.down??5)-u.shutdown)*24);
      } else if(now-this.restart<1.1 && !u.moving) {
        rig.clip('Restart',(now-this.restart)*44);
      } else if(u.rise) {
        rig.clip('Power_Up',clamp((.7-u.rise)/.7)*60);
      } else if(u.moving) {
        const hurt=parts.ll.hp<=0||parts.rl.hp<=0;
        const gait=hurt?(parts.ll.hp<=0?'Limp_Left':'Limp_Right'):this.reverse?'Reverse':'Patrol';
        // The authored clips already solve the shin and toe linkages.
        // A second procedural knee bend would pull their pins apart.
        const phase=(distance/rig.model.layout.cycleTiles!)%1;
        rig.clip(gait,phase*(gait==='Patrol'?48:60));
        if(age<.22 && !hurt) rig.clip('Start',35+age*154,1-age/.22);
      } else if(Math.abs(this.turn)>.002) {
        const frame=1+(Math.abs(this.turn)/(PI/2)%1)*52;
        rig.clip(this.turn>0?'Pivot_Right':'Pivot_Left',frame);
        // Remove the baked net yaw. The simulation supplies actual heading.
        const i=id.Pelvis*12;
        base-=Math.atan2(rig.local[i+2],rig.local[i]);
      } else if(age<.42 && this.change>0) {
        rig.clip('Stop',age*86);
      } else rig.clip('Ready',(now*24)%48);
      rig.yaw(0,base);
      if(u.alive && !this.cold && now-this.hitAt<20/24)
        rig.clip(this.hitClip,(now-this.hitAt)*24,1,id.Torso_Yaw);
      // The authored pivot anticipates its turn. The live aiming angle
      // already includes lead, so remove the authored yaw while tracking.
      const t=id.Torso_Yaw*12;
      const lead=target || this.turn ? Math.atan2(rig.local[t+2],rig.local[t]) : 0;
      rig.yaw(id.Torso_Yaw,angDiff(face,torso)-lead);
      if(u.alive&&!this.cold) {
        const ac=(now-this.shot.ballistic)*24,laser=(now-this.shot.energy)*24;
        // Reach peak recoil quickly, hold it across a render tick, then
        // let the original damped return play out before the next shot.
        if(ac<14) rig.cannon(ac<2 ? 3+ac*1.65 : 6.3+(ac-2)*.89);
        if(laser<28) {
          rig.clip('Laser',laser+5);
          rig.pitch(id.L_Weapon_Hardpoint,.06*clamp(1-laser/10));
        }
        if(this.rack>0) {
          const since=now-this.shot.missile;
          // Hold the loaded launcher until the first actual discharge.
          const frame=firing ? 33+Math.min(15,since*33) : aimed ? 32*this.rack : 64-15*this.rack;
          rig.clip('SRM4',frame);
        }
      }
      for(const loc of ['la','ra'] as const) if(parts[loc].hp<=0) {
        const j=loc==='la'?id.L_Shoulder:id.R_Shoulder, loss=(now-(this.lost[loc]??-100))*32;
        if(loss<42 && u.alive) rig.clip(loc==='la'?'Loss_Left':'Loss_Right',loss+6,1,j);
        else rig.hide(j);
      }
      if(!u.weapons.some(w=>w.loc==='t'))rig.hide(id.Dorsal_Launcher_Tilt);
      if(!u.weapons.some(w=>w.loc==='la'))rig.hide(id.L_A2_Laser_Module);
      if(!u.weapons.some(w=>w.loc==='ra'))rig.hide(id.R_Autocannon_Module);
    },undefined,this.mounts);
  }
}
