import { friendlyRadius } from '../combatRules';
import { tankDelay, tankEntries } from './reinforcements';
import type { SpawnBeacon } from '../spawnBeacons';
import { tile } from '../crossing';
import { fortressDrill } from '../fortress/drill';
import type { Gate } from '../fortress/gate';
import { clearLine } from '../path';
import type { Sim } from '../sim';
import { Terminal } from '../terminal/drill';
import { Tripwire, type WireAlarm } from '../tripwire/wire';
import type { TutDef } from '../tutorials';
import { turnSeconds, warningSeconds } from './alarm';
import { SHAFT_HALF } from './sentry';

const bypassCell = tile(6,17);
const post = tile(4.5,15.5);
const consoleCell = tile(9,12);

export class Hatch {
  turningAt?: number;
  deployed?: number;
  constructor(readonly x: number, readonly y: number, readonly facing: number) {}

  step(s: Sim) {
    if (this.deployed !== undefined) return;
    const i=Math.floor(this.y)*s.map.w+Math.floor(this.x);
    if (this.turningAt===undefined) {
      // The tread stays passable until the warning ends. Never lift under
      // a hull or steal a landing spot already reserved by a jump.
      if (s.units.some(u=>u.alive && Math.max(Math.abs((u.jump?.tx??u.x)-this.x),
        Math.abs((u.jump?.ty??u.y)-this.y)) <= SHAFT_HALF+friendlyRadius(u))) return;
      this.turningAt=s.time;
      s.map.blocked[i]=1;
      for (const u of s.units) {
        if (!u.alive || u.jump) continue;
        if (u.path.some((p,j)=>{
          const a=u.path[j-1]??u;
          return !clearLine(s.map,a.x,a.y,p.x,p.y);
        })) s.goRound(u,true);
      }
    }
    if (s.time-this.turningAt+1e-7<turnSeconds) return;
    // The live S3 takes over collision, damage, traverse and target choice.
    const u=s.spawn({type:'turret',x:this.x,y:this.y,group:'checkpoint'});
    u.face=u.pface=u.torso=u.ptorso=this.facing;
    u.active=true;
    u.weapons[0].t=.7;
    u.maxRange=u.weapons[0].range=5;
    u.engage=4.5;
    this.deployed=u.id;
    s.map.blocked[i]=0;
    s.updateVision();
  }
}

export class Checkpoint {
  readonly wire: Tripwire;
  readonly terminal: Terminal;
  readonly bypass: Terminal;
  readonly entries = tankEntries();
  readonly gate: Gate;
  readonly hatches=[new Hatch(...coords(5.5,14.5),.7), new Hatch(...coords(11.5,13.5),2.2)];
  alarm?: WireAlarm;
  get open() { return this.gate.opening || this.gate.progress===1; }
  get lift() { return this.gate.progress; }

  constructor(s: Sim) {
    this.gate=s.map.fortress!;
    this.wire=new Tripwire(s.map,post,0,event=>{ this.alarm??=event; });
    this.terminal=new Terminal(consoleCell,3,()=>{ this.gate.opening=true; },true);
    this.bypass=new Terminal(bypassCell,3,()=>this.wire.disarm(s.time),true);
  }

  padAt(p: {x:number; y:number}) {
    if (!this.open && this.terminal.onPad(p)) return this.terminal;
    if (this.wire.state==='armed' && this.bypass.onPad(p)) return this.bypass;
  }

  step(s: Sim) {
    const squad=s.player;
    // A completed link wins a same-tick crossing. A spent charge cannot
    // cancel a dispatch, even if a second pilot was already on the pad.
    this.bypass.step(this.alarm ? [] : squad);
    this.terminal.step(squad);
    this.wire.step(s.map,squad,s.time,u=>s.events.some(e=>e.e==='land' && e.u===u));
    if (!this.alarm) return;
    const elapsed=s.time-this.alarm.time;
    for (const entry of this.entries) entry.step(s,elapsed);
    if (elapsed+1e-7<warningSeconds) return;
    for (const hatch of this.hatches) hatch.step(s);
  }
}

function coords(x: number, y: number): [number,number] {
  const p=tile(x,y);
  return [p.x,p.y];
}

export const checkpointDrill: TutDef = {
  id:'checkpoint', n:0, title:'Canal checkpoint', teaches:'Test the canal alarm and Gate 07.',
  steps:['Disarm or cross the laser.', 'Open Gate 07.'], hint:'',
  squad:[{c:'Kestrel',at:[8.85,18.4],hold:true},
    {...fortressDrill.squad[1],at:[13.4,19.25]},
    {...fortressDrill.squad[2],at:[10.4,21.1]}],
  ratio:0, lesson:{name:'Canal checkpoint',target:'Open Gate 07',tip:'The left console shuts down the laser. The right one opens the gate.'},
  map() {
    const map=fortressDrill.map();
    // Clear sightlines to the near pad and the west entrance, only in this drill.
    for (const corner of [tile(6,19),tile(4,13)]) {
      const b=map.buildings.find(b=>b.x===corner.x && b.y===corner.y);
      if (!b) continue;
      map.buildings=map.buildings.filter(other=>other!==b);
      for (let y=b.y; y<b.y+b.d; y++) for (let x=b.x; x<b.x+b.w; x++) {
        const i=y*map.w+x;
        map.height[i]=map.blocked[i]=0;
      }
    }
    for (const p of [post,consoleCell,bypassCell]) {
      const i=Math.floor(p.y)*map.w+Math.floor(p.x);
      map.blocked[i]=1;
      map.height[i]=1;
    }
    return map;
  },
  setup(s,st) {
    st.reviewed=true;
    st.checkpoint=new Checkpoint(s);
    for (const u of s.player) u.face=u.pface=u.torso=u.ptorso=-Math.PI/2;
  },
  track(s,st) { st.checkpoint.step(s); },
  beacons(_,st) {
    const {alarm,hatches,entries}: Checkpoint = st.checkpoint;
    const pending: SpawnBeacon[] = [];
    if (!alarm) return pending;
    hatches.forEach(({x,y,turningAt},i)=>{
      if (turningAt === undefined)
        pending.push({id:'hatch'+i,kind:'turret',x,y,due:alarm.time+warningSeconds});
    });
    for (const {side,point,tank} of entries) {
      if (!tank) pending.push({id:side,kind:'tank',...point,due:alarm.time+tankDelay});
    }
    return pending;
  },
  lessonVal:(_,st)=>({ok:st.checkpoint.open,v:st.checkpoint.open?'Open':'Closed'}),
};
