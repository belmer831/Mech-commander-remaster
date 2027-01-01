import type Phaser from 'phaser';
import masks from '../assets/garrison/sight.json';
import { tile } from '../crossing';
import { SunLayer,sunlight,type Shade } from '../sunlight';
import { levelSun } from '../levelSun';
import { garrisonBuilding, garrisonCover, garrisonTextures, lightCanalCover } from '../garrisonArt';
import { toScreen } from '../iso';
import type { Building, GameMap } from '../map';
import { Collapse } from './collapse';
import { Debris } from './debris';
import { FacadeFires } from './fire';
import { HotEdges } from './heat';
import { Structure, type Damage, type Panel, type Point, type Scorch, type Site } from './fracture';
import { interior, paintDamage, paintRubble, paintStamp } from './masonry';
import { blockName, origin } from './combat';

type Image=Phaser.GameObjects.Image;
type StreetViews={
  blds:{b:Building;img:Image;shadow?:Shade}[];
  rocks:(Point & {img:Image})[];
};
type Sheet={source:HTMLImageElement; alpha:Uint8Array};
type Crop={x:number;y:number;width:number;height:number};
type Surface={
  site:Site;depth:number;atlas:Sheet;crop:Crop;original?:Image;shadow?:Shade;
  damage?:Structure;paint?:Phaser.Textures.CanvasTexture;result?:Image;loose?:Panel[];
  rooms?:HTMLCanvasElement;failure?:Point;
};
type Fall={surface:Surface;motion:Collapse};
type Stamp={image:Image;tex:Phaser.Textures.CanvasTexture};

// Read only the two small masks, once. There is no full-plate pixel read,
// per-tap readback from WebGL, or canvas per undamaged background building.
function sheet(scene:Phaser.Scene,key:string):Sheet{
  const source=scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const canvas=document.createElement('canvas');
  canvas.width=source.width;canvas.height=source.height;
  const c=canvas.getContext('2d',{willReadFrequently:true})!;
  c.drawImage(source,0,0);
  const image=c.getImageData(0,0,canvas.width,canvas.height);
  const w=source.width,alpha=new Uint8Array(w*source.height);
  for(let i=0;i<alpha.length;i++)alpha[i]=image.data[i*4+3];
  canvas.width=canvas.height=0;
  return {source,alpha};
}
function hitTest(atlas:Sheet,crop:Crop,scale:number){
  return (x:number,y:number)=>{
    const sx=Math.floor(x*scale),sy=Math.floor(y*scale);
    return sx>=0 && sy>=0 && sx<crop.width && sy<crop.height &&
      atlas.alpha[(sy+crop.y)*atlas.source.width+sx+crop.x]>61;
  };
}
function drawCrop(c:CanvasRenderingContext2D,s:Surface){
  const {crop,site}=s;
  c.drawImage(s.atlas.source,crop.x,crop.y,crop.width,crop.height,0,0,site.width,site.height);
}

export class City {
  readonly surfaces:Surface[]=[];
  private readonly dirty=new Set<Surface>();
  private readonly fresh=new Map<Surface,{stamps:Stamp[];age:number}>();
  private readonly spare:Stamp[]=[];
  private slots=0;
  private readonly active=new Map<Structure,Surface>();
  private readonly falls:Fall[]=[];
  private readonly debris:Debris;
  private readonly fires:FacadeFires;
  private readonly edges:HotEdges;
  get busy(){
    return this.falls.length>0 || this.debris.falling || this.fires.active || this.edges.active || this.dirty.size>0 || this.fresh.size>0;
  }

  constructor(private scene:Phaser.Scene,map:GameMap,private plate:HTMLImageElement,private views?:StreetViews){
    const shadows=views?sunlight(scene):new SunLayer(scene,map,toScreen,levelSun(map,'tut1'));
    this.debris=new Debris(scene,map);
    this.fires=new FacadeFires(scene);
    this.edges=new HotEdges(scene);
    const {kit,skyline}=garrisonTextures;
    scene.textures.get(kit).setFilter(0);
    const street=sheet(scene,kit),sky=sheet(scene,skyline);
    const add=(img:Image,foot:Point,kind:Site['kind'],name:string,building?:Building,shadow?:Shade)=>{
      const {cutX:x,cutY:y,cutWidth:width,cutHeight:height}=img.frame;
      const crop={x,y,width,height};
      const site:Site={kind,name,x:img.x-width/4,y:img.y-height/2,width:width/2,height:height/2,foot,
        building,contains:hitTest(street,crop,2)};
      this.surfaces.push({site,original:img,atlas:street,crop,depth:img.depth,shadow});
    };
    map.buildings.forEach((b,i)=>{
      const view=views?.blds.find(v=>v.b===b);
      if(views && !view)return;
      const img=view?.img??garrisonBuilding(scene,b);
      add(img,toScreen(b.x+b.w,b.y+b.d),'block',blockName(i),b,
        view?view.shadow:shadows.add(b,b.w===2?106:82,img));
    });
    [...map.walls,...map.rocks.map(p=>({...p,h:2 as const}))].forEach(({x,y,h},i)=>{
      const view=views?.rocks.find(v=>v.x===x && v.y===y);
      const img=view?.img??garrisonCover(scene,x,y,h);
      add(img,toScreen(x+1,y+1),'cover','Barrier '+String(i+1).padStart(2,'0'),undefined,
        view?shadows.forSprite(img):shadows.add({x,y,w:1,d:1},h===2?54:36,img));
    });
    for(const [key,rect] of Object.entries(masks)){
      if(!/^(block|rail)\d+$/.test(key) && key!=='bend' && key!=='portal')continue;
      const [col,row,cols,rows,dx,dy,x,y,width,height]=rect;
      const crop={x,y,width,height},p=tile(col+cols,row+rows),rail=!key.startsWith('block');
      const index=Number(key.replace(/\D+/g,''))+(rail?0:1);
      const name=key==='bend'?'Transit bend':key==='portal'?'Station roof':
        (rail?'Transit ':'Tower ')+String(index).padStart(2,'0');
      const site:Site={kind:rail?'rail':'tower',name,
        x:origin.x+2*dx,y:origin.y+2*dy,width:2*width,height:2*height,foot:toScreen(p.x,p.y),
        contains:hitTest(sky,crop,.5)};
      this.surfaces.push({site,atlas:sky,crop,depth:rail?-81:-82});
    }
    this.surfaces.sort((a,b)=>b.depth-a.depth);
    scene.events.once('shutdown',()=>{
      for(let i=0;i<this.slots;i++)scene.textures.remove('garrison-soot-'+i);
      for(const s of this.surfaces)if(s.paint)scene.textures.remove(s.paint.key);
      for(const f of this.falls)f.motion.destroy();
    });
  }

  private activate(s:Surface){
    if(!s.damage){
      s.damage=new Structure(s.site);
      this.active.set(s.damage,s);
    }
    return s.damage;
  }
  find(key:string){
    const s=this.surfaces.find(q=>q.site.name===key);
    if(s)return this.activate(s);
  }
  restore(target:Structure){
    const s=this.active.get(target);
    if(!s)return;
    this.redraw(s);
    if(!target.standing)this.update(10);
  }
  surfaceAt(p:Point){
    for(const s of this.surfaces){
      const {x,y,contains}=s.site;
      if(s.site.building?.alive===false || s.damage && !s.damage.standing)continue;
      if(!contains(p.x-x,p.y-y))continue;
      return s;
    }
  }
  pick(p:Point){
    const s=this.surfaceAt(p);
    if(s)return {target:this.activate(s),point:{x:p.x-s.site.x,y:p.y-s.site.y}};
  }
  mark(target:Structure,d:Damage){
    if(!d.repaint && !d.scorch)return;
    const s=this.active.get(target);
    if(!s)return;
    if(!d.repaint){
      if(!this.dirty.has(s) && !this.stamp(s,d.scorch!))this.dirty.add(s);
      return;
    }
    // Capture the surface before the redraw takes it away. On the perimeter
    // the atlas provides only coverage. The colour lives on the city plate.
    if(d.chip || d.removed.length)this.debris.hit(s.site,d,s.depth,(c,x,y,size)=>{
      const {site}=s;
      if(!s.original){
        const sx=this.plate.naturalWidth/2080,sy=this.plate.naturalHeight/1312;
        const left=site.x-origin.x+1280+x,top=site.y-origin.y+432+y;
        c.drawImage(this.plate,left*sx,top*sy,size*sx,size*sy,x,y,size,size);
        c.globalCompositeOperation='destination-in';
        drawCrop(c,s);
        c.globalCompositeOperation='source-over';
      }else drawCrop(c,s);
      // The loose piece carries some charring, while its broken interior
      // still reflects the colour of the original panel.
      if(s.paint){
        c.globalAlpha=.28;
        c.drawImage(s.paint.canvas,0,0,site.width,site.height);
      }
    });
    this.edges.breach(target,s,d.removed);
    this.fires.breach(target,s,d.removed);
    if(d.failure)s.failure=d.failure;
    if(!d.collapsed && d.unsupported>=3)(s.loose??=[]).push(...d.removed.slice(-d.unsupported));
    this.dirty.add(s);
  }
  // A round that only leaves soot needs a 32px upload. Share a bounded pool
  // across the squad and bake the marks on the next structural change.
  private stamp(s:Surface,b:Scorch){
    let slot=this.spare.pop();
    if(!slot){
      if(this.slots>=12)return false;
      const tex=this.scene.textures.createCanvas('garrison-soot-'+this.slots++,32,32)!;
      slot={tex,image:this.scene.add.image(0,0,tex.key)};
    }
    const {tex,image}=slot,c=tex.context;
    c.save();
    const size=paintStamp(c,b,s.damage!);
    c.globalCompositeOperation='destination-in';
    drawCrop(c,s);
    c.restore();
    tex.refresh();
    image.setPosition(s.site.x+b.x,s.site.y+b.y).setDisplaySize(size,size).setDepth(s.depth+.01)
      .setAlpha(s.result?.alpha??1).setVisible(true);
    const batch=this.fresh.get(s);
    if(batch){batch.stamps.push(slot);batch.age=0;}
    else this.fresh.set(s,{stamps:[slot],age:0});
    return true;
  }
  private texture(s:Surface){
    // Only the struck building is uploaded, never the district. One logical
    // pixel per texel is enough for the larger, already baked skyline.
    const scale=s.original?1.5:1;
    const tex=this.scene.textures.createCanvas('demolition-'+s.site.name,
      Math.ceil(s.site.width*scale),Math.ceil(s.site.height*scale))!;
    tex.setFilter(0);
    tex.context.scale(scale,scale);
    return tex;
  }
  private collapse(s:Surface,loose?:Panel[]){
    // A whole-building failure takes precedence over any falling storeys.
    const old=this.falls.findIndex(f=>f.surface===s);
    if(old>=0){
      if(loose)return;
      this.falls.splice(old,1)[0].motion.destroy();
    }
    const {site}=s,source=s.paint!,result=s.result!;
    if(!result.visible)drawCrop(source.context,s);
    const weak=s.failure??loose?.[0]??{x:site.width/2,y:site.height/2};
    const motion=new Collapse(this.scene,site,s.depth,source.canvas,weak,loose);
    this.falls.push({surface:s,motion});
    if(loose)return;

    // A short padded ground crop can fit the toppled edges and still
    // discard the empty space where the upper storeys used to be.
    const pad=24,width=site.width+pad*2,height=site.width*.5+pad+52;
    const tex=this.scene.textures.createCanvas('demolition-'+site.name+'-ruin',width*2,height*2)!;
    tex.setFilter(0);
    tex.context.scale(2,2);
    tex.context.translate(pad,height-pad-site.height);
    paintRubble(tex.context,site,weak,c=>motion.rest(c));
    tex.refresh();
    result.setTexture(tex.key).setDisplaySize(width,height).setOrigin(0)
      .setPosition(site.x-pad,site.y+site.height+pad-height).setDepth(-39).setAlpha(0).setVisible(true);
    s.paint=tex;
    this.scene.textures.remove(source.key);
    s.rooms=undefined;
    s.loose=undefined;
    this.active.delete(s.damage!);
  }
  private redraw(s:Surface){
    const {site,original,damage}=s;
    const batch=this.fresh.get(s);
    if(batch){
      for(const slot of batch.stamps){slot.image.setVisible(false);this.spare.push(slot);}
      this.fresh.delete(s);
    }
    if(!s.paint){
      s.paint=this.texture(s);
      // Keep the mission's image identity for fog, occlusion and targeting.
      let image:Image;
      if(this.views && original){
        const lit=original.texture.key===garrisonTextures.kit;
        image=original.setTexture(s.paint.key);
        lightCanalCover(image,lit);
      }else image=this.scene.add.image(site.x,site.y,s.paint.key).setOrigin(0);
      s.result=image.setDisplaySize(site.width,site.height).setDepth(s.depth).setVisible(false);
    }
    if(original!==s.result)original?.setVisible(false);
    if(!damage!.standing){
      this.collapse(s);
      return;
    }
    if(s.loose)this.collapse(s,s.loose);
    s.loose=undefined;
    const c=s.paint.context;
    c.save();
    c.clearRect(0,0,site.width,site.height);
    if(original)drawCrop(c,s);
    if(damage!.breached && site.kind!=='cover')s.rooms??=interior(site);
    paintDamage(c,damage!,s.rooms);
    c.globalCompositeOperation='destination-in';
    drawCrop(c,s);
    c.restore();
    s.paint.refresh();
    s.result!.setVisible(true);
  }
  update(dt:number){
    this.debris.update(dt);
    this.edges.update(dt);
    this.fires.update(dt);
    // Bake any remaining marks when the volley stops or the game pauses.
    for(const [s,batch] of this.fresh)if(!dt || (batch.age+=dt)>.8)this.dirty.add(s);
    if(dt)for(let i=this.falls.length-1;i>=0;i--){
      const {surface,motion}=this.falls[i];
      if(motion.update(dt,surface.result!,surface.shadow)){
        motion.destroy();
        this.falls.splice(i,1);
        if(!surface.damage!.standing)surface.shadow?.setVisible(false);
      }
    }
    if(!this.dirty.size)return;
    // Coalesce impacts on the same wall. Spread expensive uploads across
    // frames if several independent targets are breaking at once.
    const start=performance.now();
    for(const s of this.dirty){
      this.redraw(s);
      this.dirty.delete(s);
      if(performance.now()-start>3)break;
    }
  }
  fade(positions:Point[]){
    for(const s of this.surfaces){
      if(!s.original || s.damage && !s.damage.standing)continue;
      const {site}=s;
      const occluding=positions.some(p=>p.y<s.depth && site.contains(p.x-site.x,p.y-site.y-24));
      (s.result??s.original).setAlpha(occluding?.36:1);
    }
    for(const [s,batch] of this.fresh)if(s.original){
      for(const {image} of batch.stamps)image.setAlpha(s.result!.alpha);
    }
  }
}
