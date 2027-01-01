import type { UI } from './ui';
import { UIS, DPR } from './world';
import { HW, HH, toScreen } from './iso';
import { BeaconLayout, edgeHit, type Pin, type SpawnBeacon, type Viewport } from './spawnBeacons';

const paths = {
  turret:'M15 0H19V6A8 8 0 0 1 21.8 20H28V23H6V20H12.2A8 8 0 0 1 15 6Z',
  tank:'M1 16L4 13H29L32 16L28 21H5ZM3 11V9L8 8L11 3H21L23 6H34V9H23L21 11ZM6 16V18H27L28 16Z',
  mech:'M10 0H24V13H10ZM3 3H8V15H3ZM26 3H31V15H26ZM10 15H15V23H10ZM19 15H24V23H19Z'
};
type Ink = CanvasRenderingContext2D;

function glyph(g:Ink, path:Path2D, x:number, y:number, width:number) {
  g.save();
  g.translate(x,y);
  g.scale(width/34,width/34);
  g.translate(-17,-11.5);
  g.fillStyle='#fffaf2';
  g.fill(path,'evenodd');
  g.restore();
}

function timer(g:Ink, label:string, x:number, y:number, size:number, max:number) {
  g.font='bold '+size+'px Arial, sans-serif';
  g.textAlign='center';
  g.textBaseline='alphabetic';
  const m=g.measureText(label);
  g.fillStyle='#fffaf2';
  g.fillText(label,x,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2,max);
}

// Reuse a small texture per simultaneous marker. Panning only moves the image.
// No per-frame uploads, full-screen canvas or separate animation clock.
function marker(ui:UI, index:number) {
  const key='spawn-beacon-'+index;
  const texture=ui.textures.createCanvas(key,240,144)!;
  const image=ui.add.image(0,0,key).setDepth(2);
  ui.events.once('shutdown',()=>ui.textures.remove(key));
  const g=texture.context;
  let stamp='';
  return {
    hide(){ image.setVisible(false); },
    show(p:Pin,z:number,icon:Path2D) {
      const {event:{kind},label,floor,r,h}=p;
      const scale=floor ? Math.max(1,z) : 1;
      image.setPosition(p.x/UIS,p.y/UIS).setScale(scale/(3*UIS)).setVisible(true);
      const next=kind+':'+label+':'+(floor?'tile'+z:'edge'+r);
      if(next===stamp)return;
      stamp=next;
      g.resetTransform();
      g.clearRect(0,0,240,144);
      g.translate(120,72);
      g.scale(3/scale,3/scale);
      if(floor) {
        g.beginPath();
        g.moveTo(0,-HH*z); g.lineTo(HW*z,0); g.lineTo(0,HH*z); g.lineTo(-HW*z,0);
        g.closePath();
        g.fillStyle='rgba(194,16,29,.57)';
        g.fill();
        const k=Math.max(.78,Math.min(z,1.95));
        const width=kind==='tank'?16.7:kind==='mech'?13.3:14.1;
        glyph(g,icon,0,-6.2*k,width*k);
        timer(g,label,0,5.2*k,(label==='HOLD'?8.6:13.3)*k,16.7*k);
      } else {
        g.fillStyle='rgba(154,22,34,.88)';
        g.fillRect(-r,-h,2*r,2*h);
        glyph(g,icon,-r*.52,0,r*(kind==='tank'?.74:kind==='mech'?.69:.8));
        timer(g,label,r*.40,0,Math.round(r*(label==='HOLD'?.41:.57)),r*.99);
      }
      texture.refresh();
    }
  };
}

export class SpawnBeaconView {
  private readonly layout=new BeaconLayout();
  private readonly icons={tank:new Path2D(paths.tank), mech:new Path2D(paths.mech), turret:new Path2D(paths.turret)};
  private readonly markers:ReturnType<typeof marker>[]=[];
  private pins:Pin[]=[];
  private centerY=0;
  constructor(private ui:UI) {}

  get active(){ return this.pins.length>0; }

  draw(events:SpawnBeacon[],area:Viewport) {
    const w=this.ui.world, z=w.zoom*UIS;
    this.centerY=area.top+area.height/2;
    this.pins=this.layout.place(events,area,w.toWorldPx(0,0),z,w.sim.time+w.acc);
    this.pins.forEach((pin,i)=>{
      const slot=this.markers[i]??=marker(this.ui,i);
      slot.show(pin,z,this.icons[pin.event.kind]);
    });
    for(let i=this.pins.length;i<this.markers.length;i++) this.markers[i].hide();
  }

  hit(x:number,y:number){ return edgeHit(this.pins,x*UIS/DPR,y*UIS/DPR); }

  focus(id:string) {
    const pin=this.pins.find(p=>p.event.id===id);
    if(!pin)return;
    const w=this.ui.world, camera=w.cameras.main;
    const p=toScreen(pin.event.x,pin.event.y);
    camera.pan(p.x,p.y+(camera.height/(2*DPR)-this.centerY/UIS)/w.zoom,300,'Sine.easeOut',true);
  }
}
