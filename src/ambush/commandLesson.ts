import {line} from './airText';
import type {Coach,CoachView} from '../tutorials';
import {TICK,PING,SMOKE, type Unit} from '../sim';
import {targetOf} from '../intent';
import {marks,wardenApproach,closeSupport,flankRoute,raiderTrigger,screenTicks,type Exercise} from './rehearsal';
import {xy,type Pt} from './field';

type Beat='west'|'pullWest'|'screenWest'|'jackalDown'|'east'|'pullEast'|'screenEast'|'land'|'strike'|'withdraw'
  |'stage'|'launch'|'screen'|'flank'|'fire'|'escape'|'rally'|'finish'|'independent';
const eastScreen:Pt=[26.5,31.5];
// Keep the patrols moving through the collapse and radio line. Using combat
// ticks keeps the Raider in the same place at every playback speed.
const collapseTicks=1.75*TICK, radioTicks=1.75*TICK;
const near=(a:{x:number;y:number},b:Pt,r=.48)=>Math.hypot(a.x-b[0],a.y-b[1])<r;
type Cue=Pick<Coach,'title'|'text'> & Partial<Coach>;

// Read-only with respect to combat. Each plan is a list of desired states,
// re-evaluated even when the player gives orders out of the suggested order.
// Only Execute commits the plan. No guide callback selects or orders a unit.
export class CommandLesson {
  planning=true;
  private since=0;
  private jackalVisible=0;
  private reviewed?:Beat;
  private readonly acknowledge=()=>{this.reviewed=this.beat};
  private fallback='';
  constructor(private ex:Exercise,public beat:Beat='west'){}
  get wide(){return this.beat==='stage' && !this.planning}
  get free(){return this.beat==='independent'}
  execute(){
    if(!this.planning)return;
    this.planning=false;
    this.since=this.ex.s.tick;
  }
  private prompt(beat:Beat){
    this.beat=beat;
    this.planning=true;
    return true;
  }
  private release(why:string){
    this.fallback=why;
    return this.prompt('independent');
  }
  // Test the same contacts, shot events and charge targets used by combat.
  // The player can pause or change speed without moving a decision boundary.
  observe(){
    const {s,report}=this.ex;
    if(this.planning||this.free||s.result)return false;
    const [w,k]=s.player,[j,r,h]=s.enemies;
    const age=s.tick-this.since, lock=h.weapons[2].charge;
    if(s.player.some(u=>!u.alive))return this.release(line('recoveryRegroupTheSurvivingMechs'));
    if(this.beat==='jackalDown')return age>=collapseTicks+radioTicks && this.prompt('east');
    if(!j.alive && this.part===1){
      this.beat='jackalDown';
      this.since=s.tick;
      return false;
    }
    if(!r.alive && this.part===2)return this.prompt('stage');
    if(this.part===3 && !h.alive)return this.release(line('recoveryTheCannonIsDown'));
    const opening=(t:Unit)=>s.canAmbush(k,t)&&s.dist(k,t)<=6&&s.lof(k,k.x,k.y,t);
    switch(this.beat){
      case 'west':if(j.spotted?.includes(w.id))return this.prompt('pullWest');break;
      case 'pullWest':case 'pullEast':{
        const west=this.beat==='pullWest';
        // The Jackal spots Warden before our own sensors pick it up.
        // Confirm sight for a full tick before teaching the target tether.
        // Still offer smoke if a different route leaves us in the dark.
        if(west){
          this.jackalVisible=s.playerSees.has(j)?this.jackalVisible+1:0;
          if(this.jackalVisible<2 && age<2*TICK)break;
        }
        if(age>=.7*TICK && near(w,west?marks.screen:eastScreen,SMOKE.radius))
          return this.prompt(west?'screenWest':'screenEast');
        break;
      }
      case 'east':if(r.spotted?.includes(w.id))return this.prompt('pullEast');break;
      case 'screenEast':
        // Leave a mech's length behind the Raider for Kestrel to land in.
        if(r.y>=raiderTrigger && s.playerSees.has(r)&&s.canUse(k))return this.prompt('land');
        break;
      case 'land':
        if(!k.jump && opening(r))return this.prompt('strike');
        if(!k.jump && (s.enemySees.has(k)||age>4*TICK))return this.prompt('withdraw');
        break;
      case 'strike':
        if((k.flashUntil && age>=TICK/2)||age>2*TICK)return this.prompt('withdraw');
        break;
      case 'stage':
        if(lock?.target===w.id)return this.prompt('launch');
        if(lock?.target===k.id)return this.prompt('escape');
        break;
      case 'launch':
        if(lock?.target===w.id && s.tick-lock.start>=screenTicks)
          return this.prompt('screen');
        if(report.fired || (!lock && age>2*TICK))return this.prompt('flank');
        break;
      case 'screen':
        // Let the tether disappear and the Warlord turn toward the barrage
        // before asking the player to move Kestrel through the gap.
        if(lock?.target===k.id)return this.prompt('escape');
        if(age>=this.ex.flankTicks)return this.prompt('flank');
        break;
      case 'flank':
        if(lock?.target===k.id)return this.prompt('escape');
        // Authorize the volley at the edge of the arc so the lasers fire
        // as Kestrel clears the wall, before the Warlord has time to turn.
        if(s.canAmbush(k,h)&&s.dist(k,h)<=6)return this.prompt('fire');
        if(age>5*TICK)return this.release(line('recoveryTheWarlordTurnedHide'));
        break;
      case 'fire':
        if(lock?.target===k.id)return this.prompt('escape');
        if(age>3*TICK)return this.prompt('escape');
        break;
      case 'escape':
        if(!k.jump && age>=1.3*TICK)return this.prompt('rally');
        break;
      case 'rally':
        if(k.y>=24.4 || age>4*TICK)return this.prompt('finish');
        break;
      case 'finish':this.beat='independent';return false;
    }
    if(age>35*TICK)return this.release(line('recoveryThePatrolHasMoved'));
    return false;
  }
  get part(){
    if(this.free)return Math.min(3,1+this.ex.s.objectives.filter(o=>o.done).length);
    if(['west','pullWest','screenWest','jackalDown'].includes(this.beat))return 1;
    return ['east','pullEast','screenEast','land','strike','withdraw'].includes(this.beat)?2:3;
  }
  card(v:CoachView):Coach{
    if(this.planning && this.reviewed!==this.beat){
      const recap=this.observation();
      if(recap)return recap;
    }
    const c=this.planning?this.plan(v):this.watch();
    const step=[this.beat,c.btn||c.step||c.title,c.at?.x,c.at?.y].join('-');
    return {part:this.part,parts:3,powers:true,heat:true,...c,step,...(!v.paused||this.planning?{}:{
      step:'resume-'+this.beat,btn:'mode',title:line('sharedPlan'),text:line('sharedTapExecuteToResume'),combatTip:false
    })};
  }
  // Hold the actual tactical situation until the player is ready. Reading
  // a card never casts an ability, selects a mech or advances combat.
  private observation():Coach|undefined{
    const {s,report}=this.ex,[w,k]=s.player,[j,r,h]=s.enemies;
    const between=(a:Unit,b:Unit)=>({x:(a.x+b.x)/2-1,y:(a.y+b.y)/2-1});
    const hold=(title:string,text:string,label:string,look?:Coach['look']):Coach=>({
      part:this.part,parts:3,step:'observe-'+this.beat,powers:true,heat:true,
      title,text,look,pauseLesson:true,next:{label,go:this.acknowledge}
    });
    switch(this.beat){
      case 'west':
        if(s.ping.left<PING.charges && s.pips.has(j.id))
          return hold(line('jackalEnemyContact'),line('jackalTheRedDiamondTracks',{seconds:PING.live}),line('planLure'));
        break;
      case 'screenWest':
        if(targetOf(s,j)===w)
          return hold(line('jackalVisual'),line('jackalTargeting'),line('planSmoke'),between(j,w));
        break;
      case 'land':
        if(s.playerSees.has(r) && !s.enemySees.has(k))
          return hold(line('raiderBlindSpot'),line('raiderFieldOfView'),line('planJump'),between(r,k));
        break;
      case 'withdraw':
        if(report.eastRear && targetOf(s,r)===k)
          return hold(line('rearHit',{damage:report.eastRear}),line('raiderRetargeted'),line('planRetreat'),between(r,k));
        break;
      case 'launch':
        if(s.playerSees.has(h) && h.weapons[2].charge?.target===w.id)
          return hold(line('warlordTookBait'),line('warlordFirstLock'),line('planBarrage'),between(h,w));
        break;
      case 'fire':
        if(report.smoke && s.playerSees.has(h) && s.canAmbush(k,h))
          return hold(line('warlordLockBroken'),line('warlordSmokeWorked'),line('planVolley'),between(h,k));
        break;
      case 'escape':
        if(report.rear && s.playerSees.has(h) && h.weapons[2].charge?.target===k.id)
          return hold(line('ambush',{damage:report.rear}),line('warlordSecondLock'),line('planEscape'),between(h,k));
    }
  }
  private plan(v:CoachView):Cue{
    const {s,report}=this.ex,[w,k,b]=s.player;
    const only=(u:Unit)=>v.selected.length===1&&v.selected[0]===u;
    const select=(u:Unit,title:string,description:string):Cue=>({title,description,btn:'card'+s.player.indexOf(u),
      text:line('select',{unit:u.name})});
    const ready=(title:string,description:string,text=line('sharedTapExecute')):Cue=>({title,description,text,btn:'mode'});
    const silence=(u:Unit,on:boolean,title:string,description:string):Cue|undefined=>{
      if(!!u.holdFire===on)return;
      if(!only(u))return select(u,title,description);
      return {title,description,btn:'pause',text:on?line('sharedTapHoldFire'):line('sharedTapOpenFire')};
    };
    const stop=(u:Unit,title:string,description:string):Cue=>only(u)?
      {title,description,btn:'stop',text:line('sharedTapStopToClear')}:select(u,title,description);
    const route=(u:Unit,title:string,description:string,...path:Pt[]):Cue|undefined=>{
      const route=s.routePts(u);
      if(u.loop||u.queue?.length||u.order==='attack'||route.some((p,i)=>!path[i]||!near(i===route.length-1 ? (u.ask??p):p,path[i],.8))){
        // An intentional course change is part of the maneuver. Keep its
        // reason on screen even when the first control needed is Stop.
        const turn=this.beat==='pullWest' && !s.playerSees.has(s.enemies[0]);
        const cue=stop(u,turn?line('sharedChangeCourse'):title,turn?line('jackalTurn'):description);
        return cue.btn==='stop'?{...cue,text:line('clear',{unit:u.name})}:cue;
      }
      const dest=path[route.length];
      if(!dest || (!route.length && near(u,path[path.length-1])))return;
      if(!only(u))return select(u,title,description);
      const at=xy(dest);
      return {title,description,at,groundMark:'move',look:at,
        text:route.length?line('sharedTapTheNextMarker'):line('move',{unit:u.name})};
    };
    const power=(u:Unit,title:string,description:string,pt?:Pt):Cue|undefined=>{
      const jump=u===k, smoke=u===w;
      if(u.jump || u.over>0 || (smoke && s.smokes.some(a=>s.dist(u,a)<a.r)) || u.queue?.some(q=>q.k==='ability'))return;
      if(!s.canUse(u))return;
      if(!only(u))return select(u,title,description);
      if(v.armed!==u)return {title,description,text:line('ability',{ability:jump?'Jump Jets':smoke?'Smoke':'Overcharge'}),btn:'ab'+s.player.indexOf(u)};
      const at=pt?xy(pt):w;
      return {title,description,at,look:at,frameTarget:!pt,groundMark:pt?(jump?'jump':'move'):undefined,
        text:jump?line('sharedTapTheGoldRing'):pt?line('sharedTapTheMarkerTo'):line('sharedTapWardenHimselfTo')};
    };
    const boost=()=>power(b,line('escortsOvercharge'),line('escortsBastionCanFireTwice'));
    const retreat=(west:boolean)=>{
      const title=west?line('escortsDrawOutTheJackal'):line('escortsLureTheRaider');
      const description=west?(s.playerSees.has(s.enemies[0])?line('escortsTheJackalSpottedWarden'):line('jackalTurnRoute')):
        line('escortsTheRaiderHasSpotted');
      return route(w,title,description,...(west?[[8.5,31.5],marks.screen]:[[27.5,31.5],eastScreen]) as Pt[]) ??
        ready(line('escortsDrawThemSouth'),line('escortsKeepWardenMovingWatch'));
    };
    const screen=(west:boolean)=>power(w,west?line('escortsCoverTheRetreat'):line('escortsScreenTheEastRoad'),
        west?line('escortsWardenCanSeeOut'):line('raiderSmoke'),west?marks.screen:eastScreen) ??
      silence(w,false,line('escortsReturnFire'),s.smokes.some(a=>s.dist(w,a)<a.r) && !s.enemySees.has(w)
        ?line('wardenConcealed'):line('escortsWardenCanFireFrom')) ??
      silence(b,false,line('escortsIndirectFire'),line('escortsBastionCanLaunchRockets')) ??
      boost() ?? ready(line('escortsConcentrateFire'),line('escortsBothMechsCanEngage'));
    switch(this.beat){
      case 'west':
        if(s.ping.left===PING.charges){
          const title=line('jackalLostContact'),description=line('jackalWeVeLostSight');
          // Stay with the squad until the player actually arms the scan.
          return v.scanning?{title,description,at:xy(marks.scan),look:xy(marks.scan),groundMark:'move',text:line('jackalTapTheGoldMarker')}:
            {title,description,btn:'ping',text:line('jackalTapSatPing')};
        }
        return (!s.pips.size&&!only(b)&&!b.dest?select(b,line('jackalEmptyScan'),line('jackalThatScanMissedThe')):undefined) ??
          silence(b,true,line('jackalWaitForTheLure'),line('jackalKeepBastionSilentUntil')) ??
          route(b,line('jackalRocketSupport'),line('jackalBastionCanFireOver'),[18.5,31.5]) ??
          silence(w,true,line('jackalFireDiscipline'),line('jackalFiringRevealsWardenHold')) ??
          route(w,line('jackalWestApproach'),line('jackalFollowTheSouthRoad'),[8.5,33.5],marks.west) ??
          ready(line('jackalOneAtATime'),line('jackalWardenWillDrawThe'),line('jackalTapExecuteToStart'));
      case 'pullWest':return retreat(true);
      case 'screenWest':return screen(true);
      case 'jackalDown':return this.watch();
      case 'east':
        return silence(k,true,line('raiderHideTheScout'),line('raiderKestrelNeedsToGet')) ??
          route(k,line('raiderBehindTheWarehouse'),line('raiderTheWarehouseBlocksSight'),marks.hide) ??
          silence(b,true,line('raiderKeepTheRoadQuiet'),line('raiderLetWardenDrawThe')) ??
          silence(w,true,line('raiderDrawOutTheRaider'),line('raiderKeepWardenSilentOn')) ??
          route(w,line('raiderEastApproach'),line('raiderMoveAlongTheSouthern'),[27.5,33.5],marks.east) ??
          ready(line('raiderSetTheTrap'),line('raiderKestrelHidesBehindThe'));
      case 'pullEast':return retreat(false);
      case 'screenEast':return screen(false);
      case 'land':
        return power(k,line('raiderEnemyVision'),line('raiderRedTilesShowWhere'),marks.drop) ??
          ready(line('raiderStayQuiet'),line('raiderHoldFireKeepsThe'));
      case 'strike':case 'fire':{
        const rear=this.beat==='fire'?'Warlord':'Raider';
        return silence(k,false,this.beat==='strike'?line('raiderLanded'):line('raiderAmbushReady'),line('bonus',{enemy:rear})) ??
          ready(line('raiderOneVolley'),line('raiderFiringGivesKestrelAway'));
      }
      case 'withdraw':
        return route(k,line('raiderBreakContact'),
          line('raiderGetBehindTheWarehouse'),marks.retreat) ??
          ready(line('raiderWithdraw'),line('raiderTheWarehouseWillBlock'));
      case 'stage':
        return silence(b,true,line('warlordSetTheCrossfire'),line('warlordThePc14Needs')) ??
          route(b,line('warlordRocketPosition'),line('warlordPutBastionBehindThe'),marks.rockets) ??
          silence(k,true,line('warlordKeepKestrelHidden'),line('warlordSaveJumpJetsFor')) ??
          route(k,line('warlordTheEasternGap'),line('warlordFollowTheOutsideLane'),[26.5,32.5],marks.flank) ??
          silence(w,true,line('warlordGiveItATarget'),line('warlordWardenWillDrawThe')) ??
          route(w,line('warlordTheBarricade'),line('warlordTakeTheCenterLane'),...wardenApproach) ??
          ready(line('warlordThreeRoutesReady'),line('warlordCheckTheFiringPositions'));
      case 'launch':
        return silence(w,false,line('warlordCannonCharging'),line('warlordTheRedTetherPoints')) ??
          silence(b,false,line('warlordLaunchTheBarrage'),line('warlordBastionCanFireRockets')) ??
          boost() ??
          route(b,line('warlordCloseUnderCover'),line('warlordBringBastionThroughThe'),...closeSupport) ??
          ready(line('warlordStartTheBarrage'),line('warlordWatchTheChargeOn'));
      case 'screen':
        return power(w,line('warlordBreakTheLock'),line('warlordTheCannonIsTracking')) ??
          ready(line('warlordSmokeDeployed'),line('warlordWatchTheRedTether'));
      case 'flank':
        return route(k,line('warlordFlankTheWarlord'),line('warlordBringKestrelThroughThe'),...flankRoute) ??
          ready(line('warlordGetBehindTheWarlord'),line('warlordKeepTheLasersSilent'));
      case 'escape':
        return (k.path.length && !k.jump?stop(k,line('warlordBreakContact'),line('warlordClearTheRestOf')):undefined) ??
          silence(k,true,line('warlordDisengage'),line('warlordStopFiringSoKestrel')) ??
          power(k,line('warlordJumpClear'),line('warlordPutTheStacksBetween'),marks.exit) ??
          ready(line('warlordEscape'),line('warlordWatchTheCannonLose'));
      case 'rally':
        return route(k,report.jump?line('warlordKestrelIsClear'):line('warlordFallBack'),report.jump?line('warlordJumpWorked'):line('warlordMoveSouthBehindThe'),[26.5,26.5]) ??
          ready(line('warlordRegroup'),line('warlordLetBastionCoverKestrel'));
      case 'finish':
        return silence(k,false,line('warlordFinishTheFight'),line('warlordWardenAndBastionAre')) ??
          {title:line('warlordYourCommand'),description:line('warlordFinishTheWarlordFrom'),text:line('warlordSetYourOrdersThen'),btn:'mode',free:true};
      case 'independent':return {title:line('warlordYourCommand'),text:this.fallback,free:true,combatTip:true};
    }
  }
  private watch():Cue{
    const {s,report}=this.ex;
    const tip=(title:string,text:string,pt?:Pt):Cue=>({title,text,combatTip:true,look:pt?xy(pt):undefined});
    switch(this.beat){
      case 'west':return tip(line('jackalWestRoad'),line('jackalWatchForTheJackal'),[9,29]);
      case 'jackalDown':return tip('',s.tick-this.since>=collapseTicks?line('jackalDown'):'');
      case 'pullWest':case 'pullEast':return tip(line('jackalDrawThemOut'),line('jackalKeepThePatrolAway'));
      case 'screenWest':{
        const w=s.player[0],j=s.enemies[0];
        if(!s.smokes.some(a=>s.dist(w,a)<a.r))return tip(line('jackalWestRoad'),line('jackalKeepTheFightOn'),[9,29]);
        if(targetOf(s,j)===w)return tip(line('jackalClose'),line('jackalCloseContact'));
        return tip(line('jackalIndirectFire'),line('jackalWardenSpotsFromSmoke'),[9,29]);
      }
      case 'east':{
        const x=s.player[0].x;
        return x<22?{...tip(line('raiderCrossTheYard'),line('raiderStaySouthOfThe'),[Math.min(25,Math.floor(x/6)*6+5),32]),step:'road'+Math.floor(x/6)}:
          tip(line('raiderWaitForContact'),line('raiderLetTheRaiderCome'),[29,27]);
      }
      case 'screenEast':return tip(line('raiderDrawTheRaiderSouth'),line('raiderWaitUntilTheRaider'),[28,26]);
      case 'land':return tip(line('raiderHoldFire'),line('raiderWaitForKestrelTo'),[29,26]);
      case 'strike':case 'fire':return tip(line('raiderWatchTheTether'),line('raiderTheFirstVolleyReveals'));
      case 'withdraw':return tip(line('raiderBreakContact'),line('raiderWardenAndBastionCover'),[28,28]);
      case 'stage':return tip(line('warlordSetTheAmbush'),line('warlordWatchTheGapThe'),[21,22]);
      case 'launch':return tip(line('warlordCannonCharging'),line('warlordWatchTheRedTether'),[19,21]);
      case 'screen':return tip(report.smoke?line('warlordLockBroken'):line('warlordSmokeDeployed'),line('warlordWatchTheRedTether'),[19,21]);
      case 'flank':return tip(report.smoke?line('warlordLockBroken'):line('warlordTheEastGap'),line('warlordKestrelIsMovingBehind'),[20,17]);
      case 'escape':return tip(line('warlordBreakContact'),line('warlordWatchTheRedTetherText'),[22,17]);
      case 'rally':return tip(line('warlordRegroup'),line('warlordBringKestrelBackTo'),[21,22]);
      default:return {...tip(line('warlordYourCommand'),this.fallback || (report.jump&&report.smoke?line('warlordBothLocksBrokenFinish'):line('warlordFinishTheWarlordFromText')),[19,23]),free:true};
    }
  }
}
