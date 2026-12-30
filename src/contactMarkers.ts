import type Phaser from 'phaser';
import { toScreen } from './iso';
import { outlineAt, type Sighting } from './recon';
import { posePixels } from './poseUpload';
import type { Sim } from './sim';

type Image=Phaser.GameObjects.Image;
type View={high:Image;low:Image};
type Pin={report:Sighting; label:Phaser.GameObjects.Text; outline?:Image};
const AMBER=0xffcf83, INK=0x101b20;

// Read the last *rendered* pose once, at loss of shared vision. The mask
// never borrows a moving rig. Resuming without a pose uses the compact pin.
function snapshot(scene:Phaser.Scene,id:number,view:View) {
  const key='sighting-'+id, size=384;
  const texture=scene.textures.createCanvas(key,size,size);
  if(!texture)return;
  const g=texture.context;
  g.scale(2,2);
  for(const img of [view.low,view.high]) {
    if(!img.visible)continue;
    const src=img.frame.source, f=img.frame, pixels=posePixels(src);
    let image=src.image as CanvasImageSource;
    if(pixels) {
      const mask=document.createElement('canvas');
      mask.width=src.width;mask.height=src.height;
      const ctx=mask.getContext('2d')!, rgba=ctx.createImageData(src.width,src.height);
      rgba.data.set(pixels);ctx.putImageData(rgba,0,0);image=mask;
    }
    if(!image)continue;
    const w=img.displayWidth,h=img.displayHeight;
    g.drawImage(image,f.cutX,f.cutY,f.cutWidth,f.cutHeight,96-w*img.originX,138-h*img.originY,w,h);
  }
  g.globalCompositeOperation='source-in';
  g.fillStyle='#ffcf83';g.fillRect(0,0,192,192);
  const mask=document.createElement('canvas');mask.width=mask.height=size;
  mask.getContext('2d')!.drawImage(g.canvas,0,0);
  g.globalCompositeOperation='source-over';
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) g.drawImage(mask,dx,dy,192,192);
  g.globalCompositeOperation='destination-out';g.drawImage(mask,0,0,192,192);
  g.globalCompositeOperation='destination-over';g.globalAlpha=.75;
  for(let y=0;y<192;y+=4)g.drawImage(mask,0,y*2,size,2,0,y,192,1);
  g.globalCompositeOperation='source-over';g.globalAlpha=1;
  texture.refresh();
  return scene.add.image(0,0,key).setOrigin(.5,138/192).setScale(.5).setDepth(199998);
}

export function contactGlyph(g:Phaser.GameObjects.Graphics,kind:Sighting['kind'],color=AMBER) {
  g.lineStyle(3,INK).lineBetween(0,-10,0,0);
  g.lineStyle(1.5,color).lineBetween(0,-10,0,0).strokeEllipse(0,0,10,4);
  g.translateCanvas(0,-21);
  const pts=[{x:0,y:-13},{x:13,y:0},{x:0,y:13},{x:-13,y:0}];
  g.fillStyle(INK,.96).fillPoints(pts,true);
  g.lineStyle(3,INK).strokePoints(pts,true,true);
  g.lineStyle(1.7,color);
  for(let i=0;i<4;i++) {
    g.lineBetween(-5,-8,0,-13).lineBetween(0,-13,5,-8);
    g.rotateCanvas(Math.PI/2);
  }
  g.fillStyle(color);
  if(kind==='mech'){
    g.fillRect(-3.5,-4,7,6).fillRect(-6.5,-3,2,5).fillRect(4.5,-3,2,5);
    g.fillRect(-3.5,3,2.5,3).fillRect(1,3,2.5,3).fillStyle(INK).fillRect(-2,-2.5,4,1.5);
  }else if(kind==='tank'){
    g.fillRect(-6,-3,2,7).fillRect(4,-3,2,7).fillRect(-3,-2,6,5).fillRect(-1,-6,2,4);
  }else if(kind==='turret'){
    g.fillCircle(0,0,4).fillRect(-1,-7,2,7).fillRect(-5,4,10,1.5);
  }else g.strokeCircle(0,0,5).fillCircle(0,0,2);
}

export class ContactMarkers {
  private pins=new Map<number,Pin>();
  constructor(private scene:Phaser.Scene) {
    scene.events.once('shutdown',()=>{for(const pin of this.pins.values())this.release(pin);this.pins.clear();});
  }
  private dropPose(pin:Pin){
    if(pin.outline){
      const key=pin.outline.texture?.key;
      pin.outline.destroy();
      if(key && this.scene.textures.exists(key))this.scene.textures.remove(key);
      pin.outline=undefined;
    }
  }
  private release(pin:Pin){
    this.dropPose(pin);
    pin.label.destroy();
  }
  // Called before live images are hidden, so capture cannot see a later pose.
  sync(s:Sim,id:number,view:View) {
    const report=s.lastSeen.get(id), prev=this.pins.get(id);
    if(prev && prev.report!==report){this.release(prev);this.pins.delete(id);}
    if(report?.lostAt===undefined)return;
    if(prev?.report===report) {
      if(prev.outline && !outlineAt(report,s.time))this.dropPose(prev);
      return;
    }
    const outline=outlineAt(report,s.time) && view.high.visible && view.high.y!==0
      ? snapshot(this.scene,id,view) : undefined;
    const label=this.scene.add.text(0,0,'',{fontFamily:'sans-serif',fontSize:'11px',color:'#ffdc99',
      backgroundColor:'#111a20ed',padding:{x:5,y:3}}).setResolution(2).setOrigin(.5,1).setDepth(200001).setVisible(false);
    this.pins.set(id,{report,label,outline});
  }
  // Also accept a tap up on the frozen body. Test a small patch to bridge
  // the transparent scanlines without making the whole sprite a hit box.
  poseAt(point:{x:number;y:number}) {
    for(const {report,outline} of this.pins.values()) {
      if(!outline?.visible)continue;
      const x=Math.floor((point.x-outline.x+outline.displayOriginX*outline.scaleX)/outline.scaleX);
      const y=Math.floor((point.y-outline.y+outline.displayOriginY*outline.scaleY)/outline.scaleY);
      if(x<0 || y<0 || x>=outline.width || y>=outline.height)continue;
      const ctx=(outline.texture as Phaser.Textures.CanvasTexture).context;
      const rgba=ctx.getImageData(x-4,y-4,9,9).data;
      for(let i=3;i<rgba.length;i+=4)if(rgba[i]>20)return report;
    }
  }
  draw(g:Phaser.GameObjects.Graphics,time:number,plan:boolean,zoom:number) {
    const placed:{x:number;y:number}[]=[];
    for(const {report:r,label,outline} of this.pins.values()){
      const p=toScreen(r.x,r.y),ghost=!!outline && outlineAt(r,time);
      outline?.setPosition(p.x,p.y).setVisible(ghost);
      g.save().translateCanvas(p.x,p.y);
      if(ghost) g.lineStyle(1.3/zoom,AMBER,.85).strokeEllipse(0,0,50,24);
      else {g.scaleCanvas(1/zoom,1/zoom);contactGlyph(g,r.kind);}
      g.restore();
      // Display age inline in Plan. No inspection handler competes with orders.
      const labelY=p.y-(ghost?85+6/zoom:37/zoom);
      const show=plan && !placed.some(q=>Math.abs(q.x-p.x)*zoom<105 && Math.abs(q.y-labelY)*zoom<21);
      label.setVisible(show);
      if(show){
        placed.push({x:p.x,y:labelY});
        const sec=Math.max(0,Math.floor(time-r.t)),name=sec<60?sec+'s':Math.floor(sec/60)+'m';
        const text=r.name+'  ·  '+(sec?name+' ago':'just now');
        if(label.text!==text)label.setText(text);
        label.setScale(1/zoom).setPosition(p.x,labelY);
      }
    }
  }
}
