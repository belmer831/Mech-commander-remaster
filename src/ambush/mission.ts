import type {SurveyPatrol} from './survey';
import type {Unit} from '../sim';
import {line} from './airText';
import type {Coach,TutDef} from '../tutorials';
import {docks,field,move,xy} from './field';
import {Exercise,marks} from './rehearsal';
import {live} from './guide';
import {ambushPositions,CommandLesson} from './commandLesson';
import type {CoachView} from '../tutorials';

export const deadAir:TutDef={
  id:'tutAir',n:3,title:line('mission'),teaches:line('overview'),
  steps:[line('brief'),line('plan')],
  hint:line('hint'),
  squad:[{c:'Warden',at:docks[0]},{c:'Kestrel',at:docks[1]},{c:'Bastion',at:docks[2],load:['ac','ac','lrm']}],
  map:field,ratio:3,
  lesson:{name:line('lesson'),target:line('objective'),tip:line('tip')},
  lessonVal:(_,st)=>{
    const r:Exercise['report']=st.air.ex.report;
    const n=Number(r.smoke)+Number(r.jump);
    return {ok:n===2,v:n+' / 2'};
  },
  coach:(_,v,__,st)=>st.air.coach(v)
};

// Only an explicitly started, unscored demonstration may drive the squad.
// The lesson reads real selections, orders and events on the normal HUD.
export type AirMode='lesson'|'demo'|'free';
export type AirStart=AirMode|'bay';
export class AirMission {
  readonly ex:Exercise;
  mode:AirMode;
  lesson:CommandLesson;
  get liveDefeat(){
    return this.mode==='lesson' && this.lesson.beat==='jackalDown' ? this.ex.s.enemies[0] : undefined;
  }
  // The simulation has reached the next decision. Keep its instructions
  // off the battlefield until the player has seen the previous kill.
  defeat?:{unit:Unit;until:number};
  sweep=0;
  survey?:SurveyPatrol;
  constructor(readonly start:AirStart='lesson'){
    this.mode=start==='bay'?'free':start;
    this.ex=new Exercise();
    this.lesson=new CommandLesson(this.ex);
    if(this.mode==='demo')this.ex.begin();
    else for(const u of this.ex.s.player)u.holdFire=false;
  }
  checkpoint(at:'ambush'|'charge'|'smoke'='ambush'){
    // Review links only. Preserve the Sim already mounted by World.
    const {s}=this.ex;
    for(const u of s.player)s.setHoldFire(u,true);
    this.ex.begin();
    while(!s.result && s.tick<1800 && s.enemies[1].alive)this.ex.tick(true,false);
    this.lesson=new CommandLesson(this.ex,'stage');
    if(at!=='ambush'){
      // Review the same destinations and timing as the player's plan.
      const [w,k,b]=s.player;
      const advance=()=>{
        this.lesson.execute();
        while(!s.result && s.tick<1800 && !this.lesson.planning){
          this.ex.tick(false,false);
          this.lesson.observe();
        }
      };
      for(const u of s.player)s.setHoldFire(u,true);
      move(s,b,marks.rockets);
      move(s,k,ambushPositions.flank);
      move(s,w,ambushPositions.bait);
      advance();
      if(at==='smoke'){
        s.setHoldFire(w,false);
        s.setHoldFire(b,false);
        s.useAbility(b);
        move(s,b,ambushPositions.support);
        advance();
      }
    }
    s.updateVision();
    s.events.length=0;
    this.sweep=1;
  }
  tick(){
    this.ex.tick(this.mode==='demo',true,false);
    return this.mode==='lesson' && this.lesson.observe();
  }
  coach(v:CoachView):Coach{
    if(this.defeat)return {part:this.ex.s.objectives.filter(o=>o.done).length,parts:3,
      step:'defeat',title:'',text:'',powers:true,heat:true};
    if(this.mode==='lesson')return this.lesson.card(v);
    const part=this.ex.s.objectives.filter(o=>o.done).length+1;
    const base={part,parts:3,powers:true,heat:true,free:true};
    if(this.mode==='free')return {...base,title:'',text:''};
    const {phase,s}=this.ex,[w]=s.player;
    const info=live(this.ex);
    const focus=phase===0?[11,31]:phase<3?[9,29]:
      phase===3&&w.x<22?[Math.min(25,Math.floor(w.x/6)*6+5),32]:
      phase<6?[28,28]:phase===6?[21,22]:phase<10?[19,17]:[20,21];
    return {...base,step:'demo-'+phase+'-'+focus[0],title:'Demo · '+info.title,text:info.body,
      look:xy([focus[0],focus[1]]),combatTip:true};
  }
}
