// Training 02. All spatial tests and inputs share the same coordinates.
import { airContact, beginRun, FLIGHT, flightLift, inLane } from './airRaid';
import { targetOf } from './intent';
import { MW, MH, TH } from './iso';
import { G, type GameMap } from './map';
import { BASTION_START } from './items';
import type { Sim, Unit } from './sim';
import type { Coach, CoachView, TutDef, TutState } from './tutorials';
import { line, opening } from './crossingCopy';

export const rescueArmor={la:0,ra:0,t:12,ll:0,rl:26};
// Local coordinates keep the canal road and firing solutions fixed.
// 23 × 33 less the canal's 57 water tiles gives 702 land tiles.
// First Contact has 706 including its six arrival platforms.
export const bounds={left:-4,right:19,top:-2,bottom:31};
export const tile = (x:number,y:number) => ({ x:x+10, y:y+14 });
type Point = ReturnType<typeof tile>;
export const marks = {
  R:tile(13,18), A:tile(5,12.25), B:tile(13,12.25), F:tile(10.8,12.5),
  G:tile(4.35,4.11), SOS:tile(6.15,3.5), D:tile(12.6,13.5),
  northA:tile(3.55,7.1), northB:tile(8.5,7.1), S:tile(3.45,12.3),
  H:tile(5.5,22.25), scout:tile(8.45,17.45), support:tile(3,17.5), flank:tile(3.1,25.1),
};
// The flyover supplies a single friendly report. It never gives the squad
// vision, participates in combat or follows Warden after the rescue.
export function strandedWarden(s:Sim, overview:boolean) {
  if (s.result || s.player[2]) return;
  // Use the same tile as the Canal fog so the model and marker switch together.
  const i = Math.floor(marks.SOS.y)*s.map.w + Math.floor(marks.SOS.x);
  return overview || s.vis[i] ? 'visible' : 'reported';
}
// The extraction deck is centered on playerStart. Its painted inner
// circle is the loading area. A tap anywhere on the deck targets its center.
const start:[number,number]=[6.5,28.4];
export const pad={...tile(...start), radius:1.72, deck:2.6};
export const zones = [
  { ...tile(5,12), center:tile(6.4,12.85), name:'Bridge' },
  { ...tile(3,19), center:tile(4.55,19.8), name:'Depot' },
  { x:pad.x-1.5,y:pad.y-1, center:pad, radius:pad.radius, name:'Extraction' },
];
export const inside = (p:Point,z:typeof zones[number]) => z.radius !== undefined
  ? Math.hypot(p.x-z.center.x,p.y-z.center.y)<=z.radius
  : p.x>=z.x && p.x<z.x+3 && p.y>=z.y && p.y<z.y+2;
// The warning and the actual arrivals share a location.
export const eastEntry = {x:18.35,y:5.5};
const near = (a:Point,b:Point,r=.85) => Math.hypot(a.x-b.x,a.y-b.y)<=r;
// Kestrel can stop on F during patrol. The planner reserves a nearby tile
// for Bastion until Kestrel moves, but the player already issued the order.
const headed = (u:Unit,p:Point) => near(u.dest ?? u,p) ||
  (!!u.dest && !!u.path.length && !u.loop && !!u.ask && near(u.ask,p));
const headedToWarden = (u:Unit) => headed(u,marks.G) || headed(u,marks.SOS);
const group = (s:Sim,id:string) => s.enemies.find(e=>e.group===id);
const targeting = (u:Unit,t:Unit) => u.target===t || u.queue?.some(a=>a.k==='attack' && a.t===t);
const lesson = 'Coordinate a patrol with Bastion’s covering fire and escort Warden home.';

function arena():GameMap {
  const w=MW,h=MH,n=w*h,ground=new Uint8Array(n),blocked=new Uint8Array(n).fill(1),
    height=new Uint8Array(n),island=new Uint8Array(n);
  const map:GameMap = {w,h,ground,blocked,height,island,theme:'garrison',noDrop:true,
    buildings:[],props:[],rocks:[],walls:[],sites:[],playerStart:{x:pad.x,y:pad.y},
    spawns:[{type:'turret',...tile(9,6),group:'gate'}],
    // Preserve the procedural crossing as a fallback if the city art fails to load.
    desert:{key:'crossing-4',lanes:[
        [5,12,18,12],[5,12,5,7],[5,7,19,7],[10,4,18,4],[-4,1,12,1],
        [-4,12,5,12],[13,31,13,12],[9,29,5,13],[4,19,19,19],
        [-4,27,9,27],[4,19,0,25],[18,12,18,24],[8,28,14,29]
      ].map(([x,y,u,v])=>[x+10,y+14,u+10,v+14]),
      aprons:[{...tile(9,6),radius:2.1},{...tile(13,18),radius:1.7}],
      tracks:[[tile(13,31),tile(14,14),tile(12,12),tile(3,12)],
        [tile(19,19),tile(11,20),tile(9,16),tile(4,19)],
        [tile(-4,27),tile(4,27),tile(5,20),tile(5,13)],
        [tile(19,7),tile(11,6),tile(4,9),tile(4,-2)]],
      dressing:[{...tile(2.6,7),style:0},{...tile(11,23),style:1},{...tile(12,3),style:2},
        {...tile(-2.3,16),style:1},{...tile(17.5,29),style:0},{...tile(16.5,.5),style:2}]}};
  const idx=(x:number,y:number)=>(y+14)*w+x+10;
  for(let y=bounds.top;y<bounds.bottom;y++)for(let x=bounds.left;x<bounds.right;x++){
    const i=idx(x,y),canal=y>=8 && y<11;
    if(canal && (x<3 || x>=7)){ground[i]=G.Water;continue;}
    blocked[i]=0; island[i]=1; ground[i]=canal?G.Bridge:G.Yard;
  }
  // Low barriers at Warden and waypoint A leave both markers visible.
  // Leave the deck clear and keep the break in
  // the southwest sight line. Leave the perimeter open for flank routes.
  const kit = [
    [0,0,2,2,3],[0,5,1,3,2],[7,0,3,1,2],[13,2,2,2,3],[6,5,3,1,1],[9,5,1,1,3],
    [1,14,2,1,1],[4,12,1,1,1],[4,13,1,1,3],[6,19,1,2,3],[3,26,1,3,3],
    [14,15,2,1,1],[0,17,2,1,2],[0,22,2,2,2],[3,22,1,2,3],[10,27,2,1,1],
    [-3,18,1,2,2],[2,29,1,2,2],[10,22,2,1,1],[16,23,2,2,3],[15,28,1,2,2],
    [10,30,2,1,1],[-4,24,2,1,1],
  ];
  for(const [x,y,width,d,z] of kit){
    if(z===3)map.buildings.push({...tile(x,y),w:width,d,h:3,kind:'block',hp:1000,maxHp:1000,
      alive:true,seed:x+y,banner:false});
    for(let j=y;j<y+d;j++)for(let i=x;i<x+width;i++){
      const k=idx(i,j);blocked[k]=1;height[k]=z;
      if(z===2 && (x===0 || y===0) && (i+j)%3===0)map.rocks.push(tile(i,j));
      else if(z===1||z===2)map.walls.push({...tile(i,j),h:z});
    }
  }
  return map;
}

function tank(s:Sim,id:string,x:number,y:number,hp:number,dx:number,dy:number,light=false){
  const u=s.spawn({type:'tank',...tile(x,y),group:id});
  u.active=true; u.hp=u.maxHp=hp;u.approach=tile(dx,dy);
  u.face=u.torso=x>8?Math.PI:0;
  if(light){u.name='Light tank';u.weapons[0].dmg=id==='sentry'?5:7;}
  s.updateVision();
  return u;
}

// Both defenders wait on the north road, beyond the initial patrol's sight.
// A crossing order changes their destination, never their position.
function bridgeGuards(s:Sim){
  const guard=group(s,'guard') ?? tank(s,'guard',12.25,1.35,95,12.25,1.35);
  const sentry=group(s,'sentry') ?? tank(s,'sentry',10.65,1.35,55,10.65,1.35,true);
  // One new encounter on the far bank, even if the turret just went down.
  // Either guard can appear first. The second joins the same fight.
  const seen=s.contactHistory.seen;
  guard.independentContact=sentry.independentContact=!seen.includes(guard.id) && !seen.includes(sentry.id);
  return {guard,sentry};
}

// All stage changes happen in simulation time. A player may stand still to
// read a live prompt or open Plan without spawning the next encounter.
function track(s:Sim,st:TutState){
  const [k,b,w]=s.player,gun=s.enemies[0];
  const lost=s.player.find(u=>!u.alive);
  if(lost){st.lost=lost.name;s.finish('lose');return;}
  if(gun.alive){
    if(k.loop && !k.held && s.events.some(e=>e.e==='fire' && e.u===b))st.paired=true;
    if(s.projs.some(p=>p.team==='enemy'))st.fired=true;
    return;
  }
  if(!w){
    // Older checkpoints taken before the crossing did not include these units.
    const {guard,sentry}=bridgeGuards(s);
    if(st.phase==='approach' && (k.y<25.9 || headedToWarden(k) || headed(b,marks.F) && !k.loop && k.path.length)){
      st.phase='crossing';
      guard.approach=tile(10,4);
      sentry.approach=tile(7.85,6.8);
    }
    if(!guard.alive && !sentry.alive && near(k,marks.SOS,1.95)){
      const u=s.mech('Warden','player',marks.SOS.x,marks.SOS.y);
      u.face=u.torso=u.pface=u.ptorso=Math.PI/2;
      u.beh=null; u.ability=null; u.weapons=[];
      const armor=rescueArmor;
      for(const key of Object.keys(armor) as (keyof typeof armor)[])u.parts![key].hp=armor[key];
      u.hp=Object.values(armor).reduce((a,b)=>a+b,0);
      st.phase='rescue';
      s.updateVision();
    }
    return;
  }
  if(st.phase==='rescue' && k.loop){
    tank(s,'lead',eastEntry.x,eastEntry.y,85,10.65,6.9,true);
    tank(s,'wing',18.35,7.35,85,13.25,7.3,true);
    st.phase='fight';
  }
  if(st.phase==='fight'){
    const lead=group(s,'lead')!,wing=group(s,'wing')!;
    let jackal=group(s,'flank');
    if(!jackal && (!lead.alive || !wing.alive)){
      jackal=s.spawn({type:'Jackal',...tile(.65,12.4),group:'flank',tough:.65});
      jackal.independentContact=true; jackal.active=true; jackal.face=jackal.torso=0;jackal.fixedRoute=true;
      s.orderMove(jackal,14.5,25.55);
      for(const wp of jackal.weapons)wp.dmg=6;
      s.updateVision();
    }
    if(!w.held && w.path.length)st.early=true;
    if(!lead.alive&&!wing.alive&&jackal&&!jackal.alive)st.phase='bridge';
  }
  if(w.y>=24.35 && !group(s,'west'))tank(s,'west',-3.65,12.4,90,1.1,12.4);
  if(st.phase==='depot'){
    if(w.path.length || !inside(w,zones[0]) || st.depotPlan)st.depart??=s.time;
    if(s.time-st.depart>=3.4&&!group(s,'east'))tank(s,'east',17.4,19.65,80,12.5,19.5,true);
  }
  if(st.phase==='air'){
    if(!s.raid?.ended)return;
    st.phase='pad';
  }
  const raid=s.raid;
  if(st.phase==='pad'){
    // The rear guard may still be off the map. Never treat an unspawned
    // tank as a kill, or let a passing route trigger an early recovery.
    const rear=group(s,'rear');
    if(!rear && (w.y>=zones[1].y+3.8||k.y>=zones[1].y+4||b.y>=zones[1].y+4))
      tank(s,'rear',-3.65,27.45,100,2.1,27.45);
    if(rear && !rear.alive && inside(w,zones[2]) && !w.path.length && !w.queue?.length &&
       (!raid || raid.ended) && !s.projs.some(p=>p.team==='enemy')){
      st.secured=3;
      s.finish('win');
      return;
    }
    if(raid?.ended && raid.drones.some(d=>d.alive) && s.time>=raid.ended+FLIGHT.returnAfter){
      // A returning pass already in progress has to clear the pad too.
      s.raid=beginRun(s,raid.entry,raid.exit,w.y,5,raid);
    }
    return;
  }
  const z=zones[st.secured];
  if(!z || !inside(w,z) || w.path.length || w.queue?.length)return;
  const threat=group(s,st.secured?'east':'west');
  // Wait for the final shell before offering the next plan. A checkpoint
  // cannot include a projectile that is still in flight.
  if(!threat || threat.alive || s.projs.some(p=>p.team==='enemy'))return;
  if(st.phase==='bridge'){st.phase='depot';st.secured=1;}
  else if(st.phase==='depot'){
    st.phase='air';st.secured=2;
    const delay=w.parts!.rl.hp>0?4.6:6.8;
    s.raid=beginRun(s,tile(bounds.left,0).x,tile(bounds.right,0).x,tile(0,20).y,delay);
    if(!st.reviewed)st.mark={base:61,phase:st.phase,secured:2,paired:st.paired,sim:s.save()};
  }
}

function coach(s:Sim,v:CoachView,_part:number,st:TutState):Coach {
  const [k,b,w]=s.player,gun=s.enemies[0];
  // Let the squad answer the last transmission before teaching controls.
  // The game is already in Plan. No timer, new pause or extra orders.
  if(st.radio && v.paused && s.time===0){
    return {part:1,parts:48,step:'radio',title:opening.speaker,text:opening.reply,
      pauseLesson:true,look:b,next:{label:opening.action,go:()=>{st.radio=false;}}};
  }
  const only=(u:Unit)=>v.selected.length===1&&v.selected[0]===u;
  const cue=(n:number,props:Partial<Coach>={}):Coach=>{
    let {title,body,action}=line(n);
    if(n===19 && strandedWarden(s,false)==='visible') body='Warden is in sight across the canal. The blue ring marks his position.';
    if ((n===3 || n===11 || n===26) && !b.weapons.some(weapon=>weapon.itemId==='lrm')) {
      if (n===3) body='Move Bastion to the ridge to support Kestrel.';
      if (n===11) body='Bastion will close to firing range while Kestrel keeps moving.';
      if (n===26) { title='Covering Fire'; body='Move Bastion east to cover the canal road.'; }
    }
    return {part:n,parts:48,title,text:action??body,description:action?body:undefined,
      combatTip:!action,step:String(n),...props,
      // Frame each patrol once through Execute. Only the tap marker changes.
      ...(n>=5 && n<=8 ? {look:marks.A,frameWaypoint:marks.B} : {}),
      ...(n>=28 && n<=31 ? {look:marks.northA,frameWaypoint:marks.northB} : {}),
      ...(st.phase==='rescue' && v.paused && n>=24 && n<=31
        ? {pin:'!',pinAt:tile(eastEntry.x,eastEntry.y)} : {})};
  };
  const card=(n:number,u:Unit)=>cue(n,{btn:'card'+s.player.indexOf(u),at:u,look:u});
  const mode=(n:number,look?:Point)=>cue(n,{btn:'mode',look});
  const move=(n:number,at:Point,label:string)=>cue(n,{at,look:at,groundMark:'move',label});
  const target=(n:number,at:Unit)=>cue(n,{at,look:at,frameTarget:true});
  const openFire=(u:Unit)=>only(u)
    ? cue(49,{title:u.name+' · Weapons on Hold',btn:'pause'})
    : {...card(49,u),text:'Tap '+u.name+' to select it.'};
  const run=(n:number,look?:Point)=>cue(n,{title:'Orders Ready',description:'Your squad is waiting in Plan.',
    text:'Tap Execute to resume.',btn:'mode',combatTip:false,step:'continue',look});
  const patrol=(north:boolean)=>{
    const [a,end]=north?[marks.northA,marks.northB]:[marks.A,marks.B],n=north?28:5;
    if(!only(k))return card(n-1,k);
    const pts=s.routePts(k);
    if(!pts.length && near(k,a,.4))return move(n+1,end,'B');
    if(!pts.some(p=>near(p,a)) && !near(k,a,.4))return move(n,a,'A');
    if(!pts.some(p=>near(p,end)))return move(n+1,end,'B');
    return move(n+2,a,'A');
  };
  // Store only stable identifiers in the tracker. Sim.load rebinds targets.
  const checkpoint=(base:number)=>{
    // Retry after a cleared wave even if the last friendly salvo is still airborne.
    if(st.reviewed||st.mark?.base===base||s.projs.some(p=>p.team==='enemy'))return;
    st.mark={sim:s.save(),base,phase:st.phase,secured:st.secured,paired:st.paired};
  };
  // Frame both ends of the tether, including the west entrance on a phone.
  const westRoad=tile(1.1,12.3);
  const contact=st.pauseContact && s.enemies.find(u=>u.id===st.pauseContact);
  if(v.paused && contact && contact!==gun && contact.group!=='flank'){
    if(contact.group==='sentry'||contact.group==='guard')return cue(52,{
      title:'Bridge Guard',description:'Your squad spotted enemy armor on the far bank. Tactical pause has engaged.',
      text:'Tap Execute to continue the crossing.',btn:'mode',step:'contact'+contact.id,look:contact});
    const sighting={look:contact,btn:'mode',step:'contact'+contact.id};
    if(contact.group==='west')return cue(52,{...sighting,look:westRoad});
    if(contact.group==='rear')return cue(52,{...sighting,title:'Clear the Pad',
      description:'The southwest tank has the pad in range. Destroy it so the transport can approach.'});
    const where:Record<string,string>={east:'east of the depot'};
    const body=where[contact.group]?'A tank has appeared '+where[contact.group]+'.':'Two light tanks are approaching from the east.';
    return cue(52,{...sighting,title:'Tank Spotted',description:body+' Tactical pause has engaged.'});
  }
  // An explicit structure order can be executed between lessons. Keep the
  // radio, new contacts and the drone warning ahead of this optional action.
  const raid=s.raid;
  if(v.paused && (!raid || raid.ended) && !contact){
    const shooter=v.selected.find(u=>u.alive && u.fire?.surface);
    if(shooter){
      if(shooter.holdFire)return openFire(shooter);
      return {part:_part,parts:48,step:'structure',title:'Force Fire',btn:'mode',
        text:'Tap Execute to fire at the marked section. Tap Stop to cancel.'};
    }
  }
  if(raid && !raid.ended && w){
    const first=st.phase==='air',look=first?tile(4,18):w;
    const pin=s.time<raid.start?{pin:'!',pinAt:{x:raid.entry,y:raid.center}}:{};
    const incoming=raid.start-s.time;
    const warning={...pin,look,alert:true,clock:incoming>0?incoming:undefined};
    const danger=inLane(raid,w);
    const leaving=w.path.length && w.dest && !inLane(raid,w.dest);
    if(first && danger && !leaving){
      if(!only(w))return cue(61,{...warning,btn:'card2',at:w});
      return cue(62,{...warning,at:marks.H,label:'H',groundMark:'move'});
    }
    if(v.paused)return cue(63,{...pin,btn:'mode',free:true,look});
    if(!first)return cue(66,{...warning});
    if(!raid.drones.some(d=>d.alive))return cue(64,{title:'Flight Down',text:'All three drones are down. Watch for bombs already in the air.',step:'down'});
    if(!danger && s.time<raid.start)return cue(64,{...pin,look,title:'Clear of the Lane',text:'Warden is clear. Kestrel will fire automatically when the drones come within range.',step:'clear'});
    if(danger)return cue(64,{...pin,look,title:'Leaving Cover',text:'Warden is moving out of the bombing lane.',step:'evading'});
    // Frame the approach once as the passive tip appears. Time keeps running.
    const lead=airContact(s);
    const offset=flightLift/TH;
    const focus=lead?{x:(lead.x+w.x-offset)/2,y:(lead.y+w.y-offset)/2}:undefined;
    return cue(64,{look:focus,step:lead?'intercept':'approach'});
  }
  if(gun.alive){
    if(!s.contactHistory.seen.includes(gun.id)){
      if(!headed(b,marks.R)){
        if(only(b))return move(3,marks.R,'R');
        // The radio beat has already framed Bastion.
        return _part===1?{...card(2,b),look:undefined}:card(2,b);
      }
      if(b.holdFire || b.held)return openFire(b);
      if(!k.loop)return patrol(false);
      if(k.holdFire || k.held)return openFire(k);
      return v.paused?mode(8):cue(8,{title:'On the Move',text:'Kestrel is heading for the canal. Bastion is moving into firing position.',description:undefined,combatTip:true,step:'advance'});
    }
    if(k.holdFire || k.held)return openFire(k);
    if(!k.loop && !st.fired){
      if(!v.paused)return cue(9,{btn:'mode',description:'Kestrel needs a patrol route.',text:'Tap Pause to plan the patrol.'});
      return patrol(false);
    }
    if(b.holdFire || b.held)return openFire(b);
    if(!targeting(b,gun) && !st.fired){
      if(!v.paused)return cue(9,{title:'Turret Spotted',description:'Kestrel has spotted a turret across the canal.',text:'Tap Pause to plan an attack.',btn:'mode',look:gun});
      if(!only(b))return {...card(9,b),description:st.pauseContact?line(9).body:'Kestrel has spotted a turret across the canal.',look:tile(10,11)};
      return target(10,gun);
    }
    if(v.paused)return mode(11,tile(9,10));
    if(!b.path.length && !targeting(b,gun) && !headed(b,marks.R))
      return only(b)?target(10,gun):card(9,b);
    if(!st.fired)return cue(11,{text:'Kestrel is drawing the turret’s fire. Watch where the shells land.',description:undefined,combatTip:true,step:'firstShot',look:tile(9,10)});
    return cue(12,{look:tile(9,10)});
  }
  if(!w){
    const guard=group(s,'guard');
    if(st.phase==='approach' || !guard){
      if(k.loop || k.path.length && !headedToWarden(k)){
        if(!only(k))return card(13,k);
        return cue(14,{btn:'stop'});
      }
      if(!v.paused && !k.path.length)return mode(15,marks.F);
      checkpoint(15);
      if(b.holdFire || b.held)return openFire(b);
      if(!headed(b,marks.F))return only(b)?move(17,marks.F,'F'):card(16,b);
      if(k.holdFire || k.held)return openFire(k);
      if(!headedToWarden(k))return only(k)?move(19,marks.G,'G'):card(18,k);
      return v.paused?mode(20,marks.G):cue(20,{text:'Kestrel is crossing the canal.',description:undefined,combatTip:true,step:'cross',look:tile(7,7)});
    }
    if(k.holdFire || k.held)return openFire(k);
    if(b.holdFire || b.held)return openFire(b);
    const defender=guard.alive?guard:group(s,'sentry');
    if(defender?.alive && !b.path.length && !s.canShoot(b,defender) && !targeting(b,defender) && !headed(b,marks.F))
      return only(b)?move(17,marks.F,'F'):card(16,b);
    if(!k.path.length && !near(k,marks.SOS,1.95))return only(k)?move(19,marks.G,'G'):card(18,k);
    if(v.paused)return run(20,marks.SOS);
    return cue(20,{text:defender?.alive?'Bastion is covering Kestrel’s crossing.':'The far bank is clear. Kestrel is closing in on Warden.',
      description:undefined,combatTip:true,step:'cross',look:tile(7,7)});
  }
  const route=inside(w.dest??w,zones[0]);
  // Warden stays in shelter without a movement order. Clear premature
  // orders and legacy held routes with Stop, never with the fire toggle.
  if(st.phase==='rescue')checkpoint(21);
  if(w.held || (st.phase==='rescue' && (w.path.length || w.queue?.length)))
    return only(w)?cue(23,{btn:'stop',look:w}):card(25,w);
  const blockade=()=>cue(31,{description:undefined,combatTip:true,step:'blockade',
    text:'Kestrel is patrolling the far bank. Keep Warden out of the tanks’ sight.'});
  if(st.phase==='rescue'){
    // Execute unpauses the view before the next tick starts the fight.
    if(!v.paused && k.loop)return blockade();
    if(!v.paused)return only(w)?mode(22,w):card(21,w);
    if(b.holdFire || b.held)return openFire(b);
    if(!headed(b,marks.D))return only(b)?move(26,marks.D,'D'):{...card(24,b),alert:true,look:tile(8,8),frameWith:b};
    if(!k.loop)return patrol(true);
    if(k.holdFire || k.held)return openFire(k);
    return mode(31);
  }
  if(st.phase==='fight'){
    const j=group(s,'flank');
    if(b.holdFire || b.held)return openFire(b);
    if(k.holdFire || k.held)return openFire(k);
    if(j?.alive && !targeting(b,j) && s.teamSees('player',j))
      return only(b)?target(33,j):{...card(32,b),look:j,frameWith:j,
        description:contact===j?'A Jackal is flanking the bridge from the west. Tactical pause has engaged.':line(32).body};
    if(v.paused)return run(34,j??marks.northB);
    if(st.early)return cue(50,{look:w});
    if(!j)return blockade();
    return cue(34,{look:tile(6,9)});
  }
  if(st.phase==='bridge'){
    if(!st.early && !st.released){
      checkpoint(35);
      if(!v.paused && !w.path.length)return mode(35,tile(5,10));
      if(k.holdFire || k.held)return openFire(k);
      if(k.loop)return only(k)?cue(37,{btn:'stop'}):card(36,k);
      if(!headed(k,marks.S))return only(k)?move(38,marks.S,'S'):card(36,k);
      if(!route)return only(w)?move(40,zones[0].center,'1'):card(39,w);
      if(v.paused)return mode(41,tile(5,11));
    }
    st.released=true;
    if(v.paused)return run(41,w);
    const west=group(s,'west');
    // Use the same visible lock as the red line. The tank may be spotted
    // before it picks a target, or switch targets as the escort moves.
    const lock=west && targetOf(s,west);
    if(!w.path.length && !inside(w,zones[0]))return only(w)?move(40,zones[0].center,'1'):card(39,w);
    if(lock===w)return cue(50,{title:'Warden Targeted',look:westRoad,step:'west-warden',
      text:'The red tether points to Warden. Use Kestrel to draw the tank’s fire.'});
    if(lock===k)return cue(53,{look:westRoad});
    if(!w.path.length)return cue(54,{look:tile(4,12)});
    if(!headed(k,marks.S) && !lock){st.solo=true;return cue(51,{look:tile(4,11)});}
    return cue(41,{text:lock?'The red tether points to '+lock.name+'. Keep Warden moving to Zone 1.':
      'Watch the west road as Kestrel moves to protect Warden.',
      description:undefined,combatTip:true,step:'escort',look:westRoad});
  }
  const depot=st.phase==='depot',n=depot?43:45,z=zones[st.secured];
  if(!st[st.phase+'Plan']){
    if(!v.paused)return mode(n-1,w);
    checkpoint(n);
    st[st.phase+'Plan']=true;
  }
  const foe=group(s,depot?'east':'rear');
  const safe=inside(w,z)&&!w.path.length&&!w.queue?.length;
  const look=depot?tile(6,18):pad;
  if(!depot){
    const clear=foe && !foe.alive;
    const status=safe ? (clear?'Warden is on the pad. Waiting for incoming fire to clear.':
      'Warden is on the pad. Destroy the southwest tank to call in the transport.') :
      clear ? 'The tank is down. Stop Warden inside the circle on the landing pad.' : line(45).body;
    if(v.paused){
      const ready=safe || w.path.length>0;
      return cue(45,{description:status,look,free:true,...(ready?{step:'ready',text:'Add orders or tap Execute.',btn:'mode'}:{})});
    }
    if(safe || w.path.length)return cue(57,{text:status,look,step:safe?'on-pad':clear?'inbound':'approach-pad',free:true});
    return cue(45,{description:status,text:'Send Warden to the round pad.',step:'reroute',look,free:true});
  }
  if(!v.paused){
    if(safe)return cue(56,{look});
    if(!w.path.length)return cue(n,{description:foe?.alive?line(55).body:'Warden needs a route into cover.',
      text:'Move Warden into Zone '+(st.secured+1)+'.',step:'reroute',look,free:true});
    if(foe?.alive)return cue(55,{look});
    return cue(n,{description:undefined,text:foe?'The road is clear. Bring Warden inside.':
      'The depot wall will shield Warden from the east.',
      combatTip:true,step:'travel',look});
  }
  if(safe || w.path.length)return cue(n,{description:safe?line(56).body:line(n).body,step:'ready',text:'Add orders or tap Execute.',btn:'mode',look,free:true});
  return cue(n,{look,free:true});
}

export const crossing:TutDef={
  id:'tut1',n:2,title:line(1).title,teaches:lesson,steps:[line(1).body],hint:lesson,
  squad:[{c:'Kestrel',at:start},{c:'Bastion',at:[13,29.5],load:[...BASTION_START]}],
  map:arena,ratio:2,lesson:{name:'Covering fire',target:'Patrol while Bastion fires',tip:'Keep Kestrel moving while Bastion fires.'},
  lessonVal:(_s,st)=>({ok:!!st.paired,v:st.paired?'Coordinated':'Missed'}),
  setup(s,st){
    for(const u of s.player){
      u.face=u.torso=u.pface=u.ptorso=-Math.PI/2;
      u.beh={range:'hold',cover:false,fallback:0};
    }
    const gun=s.enemies[0];gun.hp=gun.maxHp=94;gun.face=gun.torso=Math.PI/2;
    bridgeGuards(s);
    st.phase='approach';st.secured=0;st.radio=true;
  },
  resume(st,mark){
    const {sim,...state}=mark;
    Object.assign(st,state,{mark,radio:false});
  },
  track,coach
};
