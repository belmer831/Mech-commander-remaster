import {move,start,type Pt} from './field';
import {type Unit,type Sim,TICK,SMOKE} from '../sim';

export const marks:Record<string,Pt>={
  scan:[7.5,19.5], west:[8.5,28.5], east:[27.5,28.5],
  hide:[33.5,28.5], drop:[29.5,25.5], retreat:[32.5,25.5],
  rockets:[15.5,29.5], flank:[24.5,15.5], bait:[17.5,24.5],
  exit:[25.5,17.5], screen:[9.5,31.5]
};
// Use the same lanes in the lesson and the demonstration. Draw the cannon
// west of center so its search for the rockets leaves the east gap clear.
export const wardenApproach:Pt[]=[[18.5,31.5],[18.5,25.5],marks.bait];
export const closeSupport:Pt[]=[[18.5,29.5],[18.5,25.5],[18.5,24.5]];
export const flankRoute:Pt[]=[[24.5,14.5],[18.5,14.5]];
export const raiderTrigger=marks.drop[1]+1.5;
export const screenTicks=1.15*TICK;
export type Decision='screen'|'east'|'eastJump'|'eastFire'|'deploy'|'launch'|'smoke'|'fire'|'jump'|'rally';

// Only a lost charge counts as a broken lock. A shot that misses or hits cover
// still fired. Keep the report independent of the order script for free play.
export class ContactReport {
  first=-1;
  rear=0;
  eastRear=0;
  hits=0;
  salvos=0;
  smoke=false;
  jump=false;
  fired=0;
  damage=0;
  private previous?:number;
  private previousHp=0;
  observe(s:Sim){
    const [w,k,b]=s.player,h=s.enemies[2];
    const lock=h.weapons[2].charge?.target;
    const hp=w.hp+k.hp+b.hp;
    if(this.first<0 && s.playerSees.has(h)){
      this.first=s.tick;
      this.previousHp=hp;
    }
    if(this.first<0){
      for(const ev of s.events)if(ev.e==='rear'&&ev.u===s.enemies[1]&&ev.src===k&&ev.ambush)this.eastRear+=ev.n;
      return;
    }
    this.damage+=Math.max(0,this.previousHp-hp);
    this.previousHp=hp;
    let discharged=false;
    for(const ev of s.events){
      if(ev.e==='rear'&&ev.u===h&&ev.src===k&&ev.ambush){this.hits++;this.rear+=ev.n}
      if(ev.e!=='fire')continue;
      if(ev.u===b&&ev.w.itemId==='lrm'&&ev.target===h&&!s.lof(b,b.x,b.y,h))this.salvos++;
      if(ev.u===h&&ev.w.itemId==='pc14'){this.fired++;discharged=true}
    }
    if(h.alive && !discharged && this.previous!==lock){
      if(this.previous===w.id && s.smokes.some(sm=>s.dist(w,sm)<=sm.r && sm.t>=SMOKE.duration-1)
        && !s.observes(h,w))this.smoke=true;
      if(this.previous===k.id && k.jump && !s.lof(h,h.x,h.y,k))this.jump=true;
    }
    this.previous=lock;
  }
}

// The tutorial pauses BEFORE a decision. The rehearsal makes the same decision
// on the same tick. A handoff stops issuing orders, leaving the simulation live.
export class Exercise {
  s:Sim;
  phase=0;
  since=0;
  smoked=false;
  escaped=false;
  eastJump=false;
  eastShot=-1;
  eastAway=false;
  report=new ContactReport();
  // The demonstration clears the east road on a different volley. Checkpoints
  // inherit its firing cadence, even after the player takes command.
  get flankTicks(){return (this.phase>0 ? .75 : .85)*TICK}
  private issued=false;
  private seed:number;
  constructor(seed=1){
    this.seed=seed;
    this.s=this.run(start);
  }
  private run<T>(fn:()=>T){
    const random=Math.random;
    Math.random=()=> (this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0)/2**32;
    try{return fn()}finally{Math.random=random}
  }
  begin(){
    const [w,,b]=this.s.player;
    if(!this.s.pings.length)this.s.usePing(...marks.scan);
    move(this.s,w,[8.5,33.5],marks.west);
    move(this.s,b,[18.5,31.5]);
  }
  tick(demo:boolean,paint=true,clear=true){
    this.run(()=>{
      if(clear)this.s.events.length=0;
      if(demo&&!this.issued){
        const action=this.decision();
        if(action)this.order(action);
        else this.support();
      }
      this.issued=false;
      this.s.step(paint);
      this.report.observe(this.s);
    });
  }
  checkpoint(){
    this.begin();
    while(this.s.tick<69*TICK && !this.s.result)this.tick(true,false);
    this.s.updateVision();
  }
  private next(){this.phase++;this.since=this.s.tick}
  private safe(...us:Unit[]){
    for(const u of us){this.s.orderStop(u);this.s.setHoldFire(u,true)}
  }
  private open(...us:Unit[]){for(const u of us)this.s.setHoldFire(u,false)}
  decision():Decision|undefined{
    if(this.issued||this.s.result)return;
    const s=this.s,[w,k]=s.player,[j,r,h]=s.enemies;
    const lock=h.weapons[2].charge;
    switch(this.phase){
      case 1: if(s.tick-this.since>=14)return 'screen';break;
      case 2: if(!j.alive)return 'east';break;
      case 5:
        if(!r.alive)return 'deploy';
        if(!this.eastJump&&r.y>=raiderTrigger&&s.canUse(k))return 'eastJump';
        if(this.eastJump&&this.eastShot<0&&!k.jump&&s.canAmbush(k,r)&&s.dist(k,r)<6&&s.lof(k,k.x,k.y,r))return 'eastFire';
        break;
      case 6: if(lock?.target===w.id)return 'launch';break;
      case 7: if(lock?.target===w.id && s.tick-lock.start>=screenTicks)return 'smoke';break;
      case 8:
        if(s.playerSees.has(h)&&s.dist(k,h)<=6&&s.canAmbush(k,h))return 'fire';
        break;
      case 9: if(k.flashUntil&&lock?.target===k.id)return 'jump';break;
      case 10: if(!k.jump && s.tick-this.since>=26)return 'rally';break;
    }
  }
  // Individual staging orders can be plotted in Plan before resuming.
  stage(slot:'rockets'|'flank'|'bait'){
    const s=this.s,[w,k,b]=s.player;
    if(slot==='rockets'){this.safe(b);move(s,b,marks.rockets)}
    if(slot==='flank'){s.setHoldFire(k,true);move(s,k,[26.5,32.5],marks.flank)}
    if(slot==='bait'){this.safe(w);move(s,w,...wardenApproach)}
  }
  order(action:Decision,plotted=false){
    if(this.decision()!==action)return false;
    const s=this.s,[w,k,b]=s.player;
    switch(action){
      case 'screen':
        s.useAbility(w,...marks.screen);this.open(b,w);s.useAbility(b);break;
      case 'east':
        this.safe(w,b);move(s,w,[27.5,33.5],marks.east);break;
      case 'eastJump':
        this.eastJump=s.useAbility(k,...marks.drop);
        return this.issued=this.eastJump;
      case 'eastFire':
        this.open(k);this.eastShot=s.time;return this.issued=true;
      case 'deploy':
        s.setHoldFire(k,true);
        if(!plotted){this.stage('flank');this.stage('rockets');this.stage('bait')}
        break;
      case 'launch':
        this.open(w,b);s.useAbility(b);
        move(s,b,...closeSupport);
        break;
      case 'smoke':
        this.smoked=s.useAbility(w,w.x,w.y);
        if(!this.smoked)return false;
        break;
      case 'fire':this.open(k);break;
      case 'jump':
        if(!s.useAbility(k,...marks.exit))return false;
        this.escaped=true;this.safe(k);break;
      case 'rally':move(s,k,[26.5,26.5]);break;
    }
    this.next();this.issued=true;
    return true;
  }
  private support(){
    const s=this.s,[w,k,b]=s.player,[j,r]=s.enemies;
    const age=s.tick-this.since;
    switch(this.phase){
      case 0:
        if(j.spotted?.includes(w.id)){move(s,w,[8.5,31.5],marks.screen);this.next()}
        break;
      case 3:
        if(age===2)move(s,k,marks.hide);
        if(r.spotted?.includes(w.id)){move(s,w,[27.5,31.5],[26.5,31.5]);this.next()}
        break;
      case 4:
        if(age>=14){this.open(w,b);s.useAbility(w,26.5,31.5);s.useAbility(b);this.next()}
        break;
      case 5:
        if(!this.eastAway&&this.eastShot>=0&&s.time-this.eastShot>=.45){
          move(s,k,marks.retreat);this.eastAway=true;
        }
        break;
      case 8:
        // Give the Warlord time to start searching for the rocket battery.
        if(age===this.flankTicks)move(s,k,...flankRoute);
        break;
      case 11:
        if(age>=55){move(s,k,[19.5,25.5]);this.open(k);this.next()}
        break;
    }
  }
}
