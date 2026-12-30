import {type Exercise,type Decision,marks} from './rehearsal';
import {type Pt} from './field';
import {SMOKE,PING} from '../sim';

export type Mark={at:Pt;id:string;radius?:number};
type Prompt=Decision|'ping'|'west'|'flank'|'bait'|'ready'|'start'|'resume';
export type Card={title:string;body:string;instruction?:string;button?:string;mark?:Mark;unit?:number};
const pin=(at:Pt,id:string,radius?:number):Mark=>({at,id,radius});

// Only the highlighted order is gated. There is no wall clock deadline and
// leaving the lesson hands the same squad and its pending orders to the player.
export class Guide {
  prompt:Prompt|null;
  aiming=false;
  constructor(private ex:Exercise,checkpoint=false){
    this.prompt=checkpoint?'resume':'ping';
  }
  check(){
    this.prompt=this.ex.decision()??null;
    return !!this.prompt;
  }
  card():Card|undefined{
    const {s,report}=this.ex,[w]=s.player;
    switch(this.prompt){
      case 'ping':return {title:'Lost contact',body:'We know the Jackal’s patrol route. A satellite ping will show us where it is now.',
        button:'Sat ping',instruction:'Tap Sat ping.',mark:pin(marks.scan,'A',PING.r)};
      case 'west':return {title:'Draw out the Jackal',body:'That red diamond is a contact. Warden can draw it south on Hold Fire while Bastion covers the road.',
        unit:0,instruction:'Tap W to plot the west approach.',mark:pin(marks.west,'W')};
      case 'start':return {title:'One at a time',body:'Warden will fall back as soon as the Jackal spots him. Kestrel stays hidden on Hold Fire.',
        button:'Execute',instruction:'Tap Execute to start the lure.'};
      case 'screen':return {title:'Cover the retreat',body:'The Jackal has spotted Warden. Smoke hides Warden while he spots for Bastion.',
        unit:0,button:'Smoke',instruction:'Tap Smoke.',mark:pin(marks.screen,'S',SMOKE.radius)};
      case 'east':return {title:'Jackal down',body:'Warden will lure the Raider south. Kestrel will slip behind the east warehouse on Hold Fire.',
        unit:0,instruction:'Tap E to draw out the Raider.',mark:pin(marks.east,'E')};
      case 'eastJump':return {title:'Behind the Raider',body:'The Raider followed Warden past the warehouse. Jump behind it on Hold Fire, outside the red sight tiles.',
        unit:1,button:'Jump jets',instruction:'Tap Jump jets.',mark:pin(marks.drop,'J')};
      case 'eastFire':return {title:'One volley, then out',body:'Kestrel has a rear shot. Fire once. He’ll slip back behind the warehouse while Warden and Bastion finish the Raider.',
        unit:1,button:'Open Fire',instruction:'Tap Open Fire.'};
      case 'deploy':return {title:'Set the crossfire',body:'Both escorts are down. Bastion can fire rockets over the blast wall as long as a teammate sees the Warlord.',
        unit:2,instruction:'Tap B to position Bastion.',mark:pin(marks.rockets,'B')};
      case 'flank':return {title:'Keep Kestrel hidden',body:'Stop one tile below the gap on Hold Fire. Step out early and the cannon will turn. Save the jets for the escape.',
        unit:1,instruction:'Tap K to stage Kestrel.',mark:pin(marks.flank,'K')};
      case 'bait':return {title:'Give it a target',body:'Warden takes the low barricade. When the Warlord turns south, its back will be open to Kestrel.',
        unit:0,instruction:'Tap W to place Warden.',mark:pin(marks.bait,'W')};
      case 'ready':return {title:'All three routes set',body:'Hold fire until the cannon commits to Warden. The red tether will show who it’s tracking.',
        button:'Execute',instruction:'Tap Execute to move into position.'};
      case 'resume':return {title:'Spring the trap',body:'The escorts are down. Kestrel is hidden on the right. Let Warden draw the red tether while Bastion waits behind the wall.',
        button:'Execute',instruction:'Tap Execute to draw the lock.'};
      case 'launch':return {title:'Warden spotted',body:'The cannon needs 1.5 seconds of clear sight. Overcharge Bastion now so the rockets launch as soon as we spot the Warlord.',
        unit:2,button:'Overcharge',instruction:'Tap Overcharge to start the barrage.'};
      case 'smoke':return {title:'Break the lock',body:'The rockets are away. The red tether shows the cannon tracking Warden. Put smoke on him to break the lock.',
        unit:0,button:'Smoke',instruction:'Tap Smoke.',mark:pin([w.x,w.y+.75],'W',SMOKE.radius)};
      case 'fire':return {title:report.smoke?'Lock broken':'Rear exposed',body:'The Warlord is facing south. Kestrel is unseen and in range. His opening volley gets 2.5× damage.',
        unit:1,button:'Open Fire',instruction:'Tap Open Fire for the rear shot.'};
      case 'jump':return {title:report.hits?'Rear hit  ·  '+report.rear+' damage':'New lock',body:'The cannon has switched to Kestrel. Another shot will cost him the escape. Put the east wall between them.',
        unit:1,button:'Jump jets',instruction:'Tap Jump jets.',mark:pin(marks.exit,'J')};
      case 'rally':return {title:report.jump?'Kestrel is clear':'Regroup',body:'Bastion has moved up under smoke. Bring Kestrel around the wall to join him while the screen lasts.',
        button:'Execute',instruction:'Tap Execute to close the trap.'};
    }
  }
  // Handle active ability first, then its map destination. Return true only
  // for the action that releases the tactical pause.
  input(kind:'button'|'map'){
    const c=this.card(),p=this.prompt;
    if(!p||!c)return false;
    if(c.mark&&c.button&&!this.aiming){
      if(kind==='button')this.aiming=true;
      return false;
    }
    if(kind!==(c.mark?'map':'button'))return false;
    this.aiming=false;
    switch(p){
      case 'ping':
        this.ex.s.usePing(...marks.scan);this.prompt='west';return false;
      case 'west':
        this.ex.begin();this.prompt='start';return false;
      case 'deploy':
        this.ex.stage('rockets');this.prompt='flank';return false;
      case 'flank':
        this.ex.stage('flank');this.prompt='bait';return false;
      case 'bait':
        this.ex.stage('bait');this.prompt='ready';return false;
      case 'ready':if(!this.ex.order('deploy',true))return false;break;
      case 'start':case 'resume':break;
      default:if(!this.ex.order(p))return false;
    }
    this.prompt=null;
    return true;
  }
}

// Narrate observations once the simulated shots, sightings and lock changes
// occur. The regular command mode never inherits the rehearsal's claims.
export function live(ex:Exercise):Card{
  const {s,report:r,phase,smoked}=ex;
  if(r.first>=0){
    if(r.jump&&phase<12)return {title:'Two locks broken',body:'Kestrel is safe behind the wall. Bastion is in position. The squad can finish the fight under Warden’s smoke.'};
    if(ex.escaped&&phase<12)return {title:'Jump clear',body:'Kestrel is crossing the wall. Watch the red tether disappear when the Warlord loses sight.'};
    if(r.hits&&phase<12)return {title:'Ambush  ·  '+r.rear+' damage',body:'Kestrel hit the exposed rear for 2.5× damage. As soon as the cannon turns, he needs to jump.'};
    if(phase>=12)return {title:'Close the trap',body:'The squad is firing from the smoke. The Warlord needs a clear line of sight to fire back.'};
    if(r.smoke)return {title:'Lock broken',body:'Warden’s smoke cut the red tether. Kestrel has a clear shot through the gap.'};
    if(smoked)return {title:'Smoke deployed',body:'Watch the red tether on Warden.'};
    if(r.salvos)return {title:'Rockets away',body:'Warden is spotting for Bastion. Drop smoke on Warden before the cannon fires.'};
    return {title:'Cannon charging',body:'The red tether points to Warden. Bastion can launch from behind the wall.'};
  }
  if(phase===7)return {title:'Bastion ready',body:'The Warlord has spotted Warden. Bastion will launch the moment we get eyes on it.'};
  if(phase>=6)return {title:'Set the ambush',body:'Warden draws the lock. Bastion takes the blast wall. Kestrel stays below the east gap on Hold Fire.'};
  if(ex.eastAway)return {title:r.eastRear?'Rear hit  ·  '+r.eastRear+' damage':'Back behind cover',body:'Kestrel is pulling back behind the warehouse. Warden and Bastion have the road covered.'};
  if(ex.eastJump)return {title:'Hold fire',body:'Wait for Kestrel to land behind the Raider.'};
  if(phase>=5)return {title:'Clear the east road',body:'Warden and Bastion are concentrating fire on the Raider. Kestrel keeps his jets ready.'};
  if(phase>=3)return {title:'Draw out the Raider',body:'Warden stays south of the workshops. The center road would expose him to the Warlord.'};
  if(phase===2)return {title:'One isolated target',body:s.smokes.length?'Smoke covers Warden’s retreat. Bastion can fire rockets using Warden’s sight.':'Keep the fight on the west road, away from the Raider.'};
  return {title:'Draw out the Jackal',body:'The satellite ping marks movement. Warden approaches on Hold Fire and falls back as soon as he’s seen.'};
}
