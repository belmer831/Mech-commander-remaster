import type Phaser from 'phaser';
import masks from '../assets/garrison/sight.json';
import { tile } from '../crossing';
import { desertBuildingShadow } from '../desertArt';
import { garrisonBuilding, garrisonCover, garrisonTextures } from '../garrisonArt';
import { toScreen } from '../iso';
import type { GameMap } from '../map';
import { Structure, type Damage, type Panel, type Point, type Site } from './fracture';
import { interior, paintDamage, paintRubble } from './masonry';
import { origin } from './range';

type Image=Phaser.GameObjects.Image;
type Sheet={source:HTMLImageElement; alpha:Uint8Array; edge?:HTMLCanvasElement};
type Crop={x:number;y:number;width:number;height:number};
type Surface={
  site:Site;depth:number;atlas:Sheet;crop:Crop;original?:Image;shadow?:Image;
  damage?:Structure;paint?:Phaser.Textures.CanvasTexture;result?:Image;loose?:Panel[];
  rooms?:HTMLCanvasElement;
};
type Slab={image:Image;x:number;y:number;dx:number;dy:number;tilt:number;delay:number;scale:number};
type Fall={texture:Phaser.Textures.CanvasTexture;age:number;slabs:Slab[]};

// Read only the two small masks, once. There is no full-plate pixel read,
// per-tap readback from WebGL, or canvas per undamaged background building.
function sheet(scene:Phaser.Scene,key:string,expand=false):Sheet{
  const source=scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const canvas=document.createElement('canvas');
  canvas.width=source.width;canvas.height=source.height;
  const c=canvas.getContext('2d',{willReadFrequently:true})!;
  c.drawImage(source,0,0);
  const image=c.getImageData(0,0,canvas.width,canvas.height);
  const w=source.width,alpha=new Uint8Array(w*source.height);
  for(let i=0;i<alpha.length;i++)alpha[i]=image.data[i*4+3];
  if(expand){
    // The sight atlas is sampled at half resolution. Bleed the replacement
    // by one texel so the original antialiased roof can't sparkle through.
    // Keep hit detection on the unexpanded mask.
    for(let i=w;i<alpha.length-w;i++)image.data[i*4+3]=Math.max(
      alpha[i],alpha[i-1],alpha[i+1],alpha[i-w],alpha[i+w]);
    c.putImageData(image,0,0);
    return {source,alpha,edge:canvas};
  }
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
function drawCrop(c:CanvasRenderingContext2D,s:Surface,edge=false){
  const {crop,site}=s;
  c.drawImage(edge && s.atlas.edge || s.atlas.source,crop.x,crop.y,crop.width,crop.height,0,0,site.width,site.height);
}

export class City {
  readonly surfaces:Surface[]=[];
  private readonly dirty=new Set<Surface>();
  private readonly active=new Map<Structure,Surface>();
  private readonly falls:Fall[]=[];
  get falling(){return this.falls.length>0;}

  constructor(private scene:Phaser.Scene,map:GameMap,private plate:HTMLImageElement){
    const {kit,skyline}=garrisonTextures;
    scene.textures.get(kit).setFilter(0);
    const street=sheet(scene,kit),sky=sheet(scene,skyline,true);
    const add=(img:Image,foot:Point,kind:Site['kind'],name:string,building?:Site['building'])=>{
      const {cutX:x,cutY:y,cutWidth:width,cutHeight:height}=img.frame;
      const crop={x,y,width,height};
      const site:Site={kind,name,x:img.x-width/4,y:img.y-height/2,width:width/2,height:height/2,foot,
        building,contains:hitTest(street,crop,2)};
      this.surfaces.push({site,original:img,atlas:street,crop,depth:img.depth,
        shadow:building?desertBuildingShadow(scene,map,building):undefined});
    };
    map.buildings.forEach((b,i)=>add(garrisonBuilding(scene,b),toScreen(b.x+b.w,b.y+b.d),
      'block','Block '+String(i+1).padStart(2,'0'),b));
    [...map.walls,...map.rocks.map(p=>({...p,h:2 as const}))].forEach(({x,y,h},i)=>
      add(garrisonCover(scene,x,y,h),toScreen(x+1,y+1),'cover','Barrier '+String(i+1).padStart(2,'0')));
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
      for(const s of this.surfaces)if(s.paint)scene.textures.remove(s.paint.key);
      for(const f of this.falls)scene.textures.remove(f.texture.key);
    });
  }

  pick(p:Point){
    for(const s of this.surfaces){
      const {x,y,contains}=s.site;
      if(s.damage && !s.damage.standing)continue;
      if(!contains(p.x-x,p.y-y))continue;
      if(!s.damage){
        s.damage=new Structure(s.site);
        this.active.set(s.damage,s);
      }
      return {target:s.damage,point:{x:p.x-x,y:p.y-y}};
    }
  }
  mark(target:Structure,d?:Damage){
    const s=this.active.get(target);
    if(!s)return;
    if(d && !d.collapsed && d.unsupported>=3)(s.loose??=[]).push(...d.removed.slice(-d.unsupported));
    this.dirty.add(s);
  }
  private texture(s:Surface,fall=false){
    // Only the struck building is uploaded, never the district. One logical
    // pixel per texel is enough for the larger, already baked skyline.
    const scale=s.original?1.5:1;
    const tex=this.scene.textures.createCanvas('demolition-'+s.site.name+(fall?'-fall':''),
      Math.ceil(s.site.width*scale),Math.ceil(s.site.height*scale))!;
    tex.setFilter(0);
    tex.context.scale(scale,scale);
    return tex;
  }
  private collapse(s:Surface,loose?:Panel[]){
    const {site,paint,original}=s;
    const {width,height,x,y}=site;
    const key='demolition-'+site.name+'-fall';
    // At most one falling snapshot per surface. The final failure takes
    // precedence over a smaller section already falling from this wall.
    const old=this.falls.findIndex(f=>f.texture.key===key);
    if(old>=0){
      if(loose)return;
      this.release(old);
    }
    const texture=this.texture(s,true),c=texture.context;
    const final=s.result!;
    if(loose){
      c.beginPath();
      for(const p of loose){
        c.moveTo(p.rim[0].x,p.rim[0].y);
        for(const v of p.rim)c.lineTo(v.x,v.y);
        c.closePath();
      }
      c.clip();
    }
    if(!original){
      const ratio=this.plate.naturalWidth/2080;
      c.drawImage(this.plate,(x-origin.x+1280)*ratio,(y-origin.y+432)*ratio,
        width*ratio,height*ratio,0,0,width,height);
      c.globalCompositeOperation='destination-in';drawCrop(c,s);c.globalCompositeOperation='source-over';
    }
    if(paint && final.visible)c.drawImage(paint.canvas,0,0,width,height);
    else if(original)drawCrop(c,s);
    texture.refresh();
    // A few independent bays buckle on slightly different beats. They all
    // share the one pre-collapse snapshot, released after the last lands.
    const slabs:Slab[]=[],n=Math.max(2,Math.ceil(width/45));
    const scale=width/texture.canvas.width;
    for(let i=0;i<n;i++){
      const a=Math.round(i*texture.canvas.width/n),b=Math.round((i+1)*texture.canvas.width/n);
      texture.add(String(i),0,a,0,b-a,texture.canvas.height);
      const px=x+(a+b)/2*scale,py=y+height;
      const image=this.scene.add.image(px,py,texture.key,String(i)).setOrigin(.5,1).setScale(scale).setDepth(s.depth+.1);
      const dir=(i+.5)/n-.5;
      slabs.push({image,x:px,y:py,dx:dir*width*(loose?.4:.22),dy:height*(loose?.18:.06),
        tilt:dir*(loose?.7:.34),delay:(i*7%5)*.034,scale});
    }
    this.falls.push({texture,age:0,slabs});
  }
  private release(i:number){
    const [f]=this.falls.splice(i,1);
    for(const slab of f.slabs)slab.image.destroy();
    this.scene.textures.remove(f.texture.key);
  }
  private redraw(s:Surface){
    const {site,original,damage}=s;
    if(!s.paint){
      s.paint=this.texture(s);
      s.result=this.scene.add.image(site.x,site.y,s.paint.key).setOrigin(0)
        .setDisplaySize(site.width,site.height).setDepth(s.depth).setVisible(false);
    }
    const c=s.paint.context;
    if(!damage!.standing)this.collapse(s);
    else if(s.loose)this.collapse(s,s.loose);
    s.loose=undefined;
    c.save();
    c.clearRect(0,0,site.width,site.height);
    if(damage!.standing){
      if(original)drawCrop(c,s);
      if(site.kind!=='cover')s.rooms??=interior(site);
      paintDamage(c,damage!,!original,s.rooms);
    }else{
      s.rooms=undefined;
      this.active.delete(damage!);
      paintRubble(c,site,!original);
      s.shadow?.setVisible(false);
      if(original)s.result!.setDepth(-39);
    }
    if(!original || damage!.standing){
      c.globalCompositeOperation='destination-in';
      drawCrop(c,s,true);
    }
    c.restore();
    s.paint.refresh();
    original?.setVisible(false);
    s.result!.setVisible(true);
  }
  update(dt:number){
    for(let i=this.falls.length-1;i>=0;i--){
      const f=this.falls[i];
      f.age+=dt;
      if(f.age>.95){
        this.release(i);
        continue;
      }
      for(const slab of f.slabs){
        const t=Math.min(1,Math.max(0,(f.age-slab.delay)/.78)),k=t*t;
        slab.image.setScale(slab.scale*(1-.11*k),slab.scale*(1-.88*k))
          .setRotation(slab.tilt*t).setPosition(slab.x+k*slab.dx,slab.y+k*slab.dy)
          .setAlpha(Math.min(1,(1-t)*5));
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
  }
}
