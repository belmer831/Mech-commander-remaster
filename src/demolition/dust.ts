import type Phaser from 'phaser';
import { rng } from '../map';
import type { Point, Site } from './fracture';

const width=96,height=56,count=14;
const profiles=[[6,7,14,10,5],[5,11,8,13,7]];
const strips=profiles.map((_,n)=>Array.from({length:count},(_,i)=>'roll-'+n+'-'+i));
export const dustStrip={width:width*count,height:height*strips.length};

// A low, sunlit leading edge turns over a darker bed of dust. Bake the
// rotation of the small eddies once, keeping the contact shadow level.
export function paintDust(tex:Phaser.Textures.CanvasTexture,top:number){
  const c=tex.context;
  const haze=(x:number,y:number,w:number,h:number,color:string)=>{
    c.save();c.translate(x,y);c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  };
  // The empty end of the effects row holds a thin wake on the pavement.
  tex.add('wake',0,dustStrip.width-128,0,128,64);
  c.save();c.translate(dustStrip.width-64,32);
  const noise=rng(219);
  haze(0,0,63,31,'#b19083a6');
  for(let i=0;i<22;i++){
    const a=i*.286,r=26+noise()*11;
    haze(r*Math.cos(a),r*.5*Math.sin(a),26,13,'#dcb2949c');
  }
  c.restore();
  for(const [variant,frames] of strips.entries())for(const [i,name] of frames.entries()){
    const t=i/(count-1),left=i*width,y=top+variant*height;
    tex.add(name,0,left,y,width,height);
    c.save();c.beginPath();c.rect(left+1,y+1,width-2,height-2);c.clip();
    c.translate(left+width/2,y+36);
    haze(0,2,47,14,'#402c41bf');
    haze(-5,-3,42,13,'#b18c80');
    const rand=rng(276+variant*37);
    for(const [j,r] of profiles[variant].entries()){
      const x=-29+j*13+t*(j-2)*1.6;
      const a=j*2.3+t*(3+rand());
      // Offset lobes roll up the back, over the crest and down into the toe.
      for(let n=0;n<4;n++){
        const angle=a+Math.PI*.5*n;
        const cx=x+r*.61*Math.sin(angle),cy=-r*(.74+.41*Math.cos(angle));
        const size=r*(.45+rand()*.62);
        const g=c.createRadialGradient(cx+size*.16,cy-size*.4,0,cx,cy,size);
        g.addColorStop(0,'#ffdbb4');g.addColorStop(.44,'#e5bb9ce5');
        g.addColorStop(.72,'#be9584c4');g.addColorStop(.91,'#94747969');
        g.addColorStop(1,'#91727c00');
        c.fillStyle=g;c.fillRect(cx-size,cy-size,size*2,size*2);
      }
    }
    haze(1,0,46,10,'#b58c7fea');
    haze(-6,-6,41,14,'#e7c4a3cf');
    haze(13,-8,28,15,'#e4b99c96');
    c.restore();
  }
}

export type Plume=Point & {
  dx:number;dy:number;size:number;opacity:number;delay:number;life:number;
  frames?:string[];
};

// Trace the two V-shaped halves of the actual footprint. The far corner of
// a long depot is offset from the near one. Outflow fans around the corners
// in ground coordinates before the board's 2:1 projection halves its Y.
export function dustWave(s:Site,weakX:number,light:boolean,reduce:boolean){
  const small=s.kind==='cover',left=s.foot.x-s.x,right=s.width-left;
  const rand=rng(s.x*97+s.y*53),wave:Plume[]=[];
  const spread=(small?35:62+s.width*.14)*(reduce?.45:1);
  const arc=(n:number,rear:boolean,early:boolean)=>{
    const corner=rear?right:left,sign=rear?-1:1;
    for(let i=0;i<n;i++){
      const u=(i+.5+(rand()-.5)*.23)/n;
      const off=u*s.width-corner;
      const x=s.x+u*s.width;
      const y=s.foot.y-(rear?s.width*.5:0)-sign*Math.abs(off)*.5;
      const angle=off/(off<0?corner:s.width-corner)*Math.PI*.5;
      const range=spread*(early?.39:1)*(.81+rand()*.31);
      const lead=early?(small?.16:.22):(small?.42:.68);
      const delay=lead+Math.abs(x-s.x-weakX)/s.width*(small?.12:.22)+rand()*.04;
      wave.push({x,y,dx:Math.sin(angle)*range,dy:sign*.5*Math.cos(angle)*range,
        delay,life:(small?.89:1.28)*(early?.68:1)*(.91+rand()*.19),
        size:(small?.63:1.11)*(early?.67:1)*(light?1.15:1)*(.79+rand()*.39),
        opacity:(rear?.54:early?.56:.88)*(reduce?.65:1),frames:strips[i%2]});
    }
  };
  // Reserve the travelling front first when simultaneous impacts fill the pool.
  arc(light || small?4:7,false,false);
  wave.push({x:s.x+s.width/2,y:s.foot.y-s.width/4,dx:0,dy:0,
    size:(s.width+spread*2.35)/128,opacity:reduce?.28:.56,
    delay:small?.16:.22,life:small?1.46:2.04});
  arc(light?1:small?2:4,true,false);
  if(!light)arc(small?1:2,false,true);
  return wave;
}

export function startDust(sprite:Phaser.GameObjects.Image,p:Plume){
  sprite.setRotation(0).setFlipX(p.dx<0);
  // Receding dust stays between the wreckage (-39) and the feet (-30).
  // This also keeps it from crossing a standing barrier in the same row.
  if(p.frames)sprite.setFrame(p.frames[0]).setOrigin(.5,36/height).setDepth(p.dy<0?-35:p.y+1);
  else sprite.setFrame('wake').setOrigin(.5).setDepth(-36);
}

// Follow an absolute trajectory so long frames, pause and quarter speed
// don't change the distance covered. Only the crest lifts off the ground.
export function rollDust(sprite:Phaser.GameObjects.Image,p:Plume,t:number){
  if(!p.frames){
    const scale=p.size*(.29+.75*(1-(1-t)**2));
    sprite.setVisible(true).setPosition(p.x,p.y).setScale(scale)
      .setAlpha(p.opacity*4*t*(1-t)*(1-t*t));
    return;
  }
  const advance=1-(1-t)**2.5;
  const swell=1-(1-t)**5;
  const fade=Math.min(1,t*10)*(1-t*t)*(1-t);
  const frame=p.frames[Math.min(count-1,Math.floor((advance*.55+t*.45)*count))];
  if(sprite.frame.name!==frame)sprite.setFrame(frame);
  sprite.setVisible(true).setPosition(p.x+p.dx*advance,p.y+p.dy*advance)
    .setScale(p.size*(.45+.78*swell+.22*t),p.size*(.26+.77*swell)*(1-.47*t*t))
    .setAlpha(p.opacity*fade);
}
