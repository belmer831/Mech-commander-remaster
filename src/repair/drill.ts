import { crossing, tile } from '../crossing';
import { engageContact } from '../enemyAwareness';
import { angDiff } from '../iso';
import { BASE_SPEED, DT, LOCS, type Sim, type Unit } from '../sim';
import type { TutDef } from '../tutorials';

// The station sits on a grid intersection. None of its four cells block travel.
export const pad = tile(10, 15);
export const heading = Math.PI / 4;
export const capacity = .35;
export const passes = [[2.65,4.35,.11],[5.55,7.10,.12],[9.58,11.32,.12]] as const;
const start = 1.4, end = 14.45, clamp = (x:number) => Math.min(1,Math.max(0,x));
type Position = {x:number;y:number};

// Only a live arc delivers armor. Interruption preserves both the weld position
// and any unspent budget, even if a tick straddles the end of a seam.
export function charge(t:number) {
  return passes.reduce((total,[a,b,n]) => total+n*clamp((t-a)/(b-a)),0);
}
function missing(u:Unit) {
  if (!u.alive || !u.parts) return 0;
  return LOCS.reduce((total,l) => {
    const p=u.parts![l];
    return total + (p.hp>0 ? Math.max(0,p.max-p.hp) : 0);
  },0);
}

export function restore(u:Unit,amount:number) {
  const room=missing(u);
  if (room<1e-7 || amount<=0) return 0;
  const share=Math.min(1,amount/room), before=u.hp;
  let total=0;
  for (const l of LOCS) {
    const p=u.parts![l];
    if (p.hp>0) p.hp=Math.min(p.max,p.hp+(p.max-p.hp)*share);
    total+=p.hp;
  }
  u.hp=total;
  return Math.max(0,total-before);
}

export class RepairStation {
  time=start;
  extension=0;
  reserve=capacity;
  working=false;
  docked=false;
  parked?:Unit;
  private advancing=false;
  constructor(readonly center=pad) {}
  near(p:Position,radius=1.03) {
    return Math.hypot(p.x-this.center.x,p.y-this.center.y)<=radius;
  }
  get spent(){ return this.reserve<=1e-7; }
  get delivered(){ return Math.floor((capacity-this.reserve)*100+1e-6); }
  clock(extra:number) {return Math.min(end,this.time+(this.advancing ? extra/BASE_SPEED : 0));}
  step(sim:Sim) {
    this.working=this.docked=this.advancing=false;
    const u=this.parked=sim.player.find(v=>v.alive && v.name==='Kestrel' && this.near(v,.12) &&
      !v.moving && !v.dest && !v.jump && !v.shutdown && !v.rise);
    if (this.spent) {
      this.advancing=this.time<end;
      this.time=this.clock(DT);
      return;
    }
    if (!u || missing(u)<1e-7 || u.fire) {
      this.extension=Math.max(0,this.extension-DT/.50);
      return;
    }
    this.docked=true;
    // Face the service lane before the tool enters the mech's envelope.
    const turn=u.turn*DT, bearing=u.watch??heading;
    u.face+=Math.max(-turn,Math.min(turn,angDiff(u.face,bearing)));
    if (Math.abs(angDiff(u.face,bearing))>.02 || Math.abs(angDiff(u.torso,bearing))>.08) {
      this.extension=Math.max(0,this.extension-DT/.50);
      return;
    }
    // Only a resumed pass needs a separate extension. The initial deployment
    // and the final return lap are part of the animation itself.
    if (this.extension<1 && this.time>start) {
      this.extension=Math.min(1,this.extension+DT/.60);
      return;
    }
    this.extension=1;
    this.advancing=true;
    const next=this.clock(DT);
    const delta=Math.min(this.reserve,charge(next)-charge(this.time));
    this.time=next;
    const gain=restore(u,delta*u.maxHp)/u.maxHp;
    this.working=gain>0;
    this.reserve=Math.max(0,this.reserve-gain);
    if (this.spent) this.reserve=0;
    else if (gain+1e-8<delta) {
      // A nearly full chassis can use just part of the last tick.
      const [a,b,share]=passes.find(([a,b])=>next>=a && next<=b+DT/BASE_SPEED)!;
      this.time=Math.min(b,next)-(delta-gain)*(b-a)/share;
    }
  }
  get title(){
    if (this.spent) return 'Repair complete';
    if (this.docked) return this.delivered || this.working ? 'Repairing armor' : 'Docking';
    if (this.parked && missing(this.parked)<1e-7) return 'Armor serviced';
    return 'Field repair';
  }
  prompt(paused:boolean,u:Unit){
    if (this.spent) return '+35% armor · Pad empty';
    if (u.dest && this.near(u.dest)) return paused?'Tap Execute':'Approaching plate';
    if (this.docked && !u.dest) return paused?'Execute to resume':'Hold position · +'+this.delivered+'%';
    if (this.parked && !u.dest) return missing(u)<1e-7?'No damage to repair':'Clear orders to repair';
    return this.reserve<capacity?'Return · '+Math.ceil(this.reserve*100-1e-6)+'% left':'Tap cross · +35% armor';
  }
}

export function repairMap(underFire:boolean) {
  const m=crossing.map();
  m.spawns=underFire ? [{...tile(16.5,18.5),type:'turret',group:'sentry'}] : [];
  m.reveal=true;
  return m;
}

export const repairDrill:TutDef = {
  id:'repair', n:0, title:'Field repair', teaches:'Restore armor while stationary.',
  steps:['Move onto the plate','Hold until repairs finish'],
  hint:'Tap the white cross and execute. Move away to interrupt repairs.',
  squad:[{c:'Kestrel',at:[13.5,18.5],hold:true}],
  ratio:0, lesson:{name:'Repair',target:'Restore armor',tip:'Stand still on the plate.'},
  map(){ return repairMap(typeof location!=='undefined' && new URLSearchParams(location.search).get('fire')==='1'); },
  setup(s,st){
    st.reviewed=true;
    st.repair=new RepairStation();
    const u=s.player[0], gun=s.enemies[0];
    for (const l of LOCS) u.parts![l].hp=u.parts![l].max*.42;
    u.hp=LOCS.reduce((sum,l)=>sum+u.parts![l].hp,0);
    u.face=u.pface=u.torso=u.ptorso=-Math.PI/2;
    if (gun) {
      gun.active=true;
      gun.face=gun.pface=gun.torso=gun.ptorso=Math.atan2(u.y-gun.y,u.x-gun.x);
      engageContact(s,gun,[u],u);
      s.orderAttack(gun,u,true);
      s.updateVision();
    }
  },
  track(s,st){ st.repair.step(s); },
  lessonVal:(_,st)=>({ok:st.repair.spent,v:'+'+st.repair.delivered+'% armor'}),
};
