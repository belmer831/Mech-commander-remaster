import {line} from './airText';
import type {Coach,CoachView} from '../tutorials';
import {TICK,PING, type Unit} from '../sim';
import {targetOf} from '../intent';
import {marks,raiderTrigger,type Exercise} from './rehearsal';
import {xy,type Pt} from './field';

type Beat='west'|'screenWest'|'jackalDown'|'east'|'screenEast'|'land'|'withdraw'
  |'stage'|'launch'|'screen'|'escape'|'independent';
const eastScreen:Pt=[26.5,31.5];
const runway={x:18.5,y:10.5};
// Start Kestrel farther inside the lane. The walk to the gap now gives
// the cannon time to lose its lock while the smoke and flank run together.
export const ambushPositions={
  bait:[18.5,24.5], flank:[24.5,17.5], support:[17.5,24.5], volley:[20,14.5]
} satisfies Record<string,Pt>;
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
  private jackalContact=0;
  private reviewed?:Beat;
  private readonly acknowledge=()=>{this.reviewed=this.beat};
  private fallback='';
  constructor(private ex:Exercise,public beat:Beat='west'){}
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
    switch(this.beat){
      case 'west':
        // Let the player see the tether for half a second before Plan.
        this.jackalContact=!w.path.length && targetOf(s,j)===w ? this.jackalContact+1 : 0;
        if(this.jackalContact>TICK/2)return this.prompt('screenWest');
        break;
      case 'east':
        // Leave the targeting line visible on the approach. Smoke makes
        // the Raider keep moving instead of stopping to fire down the road.
        if(!w.path.length && !k.path.length && targetOf(s,r)===w && s.dist(r,w)<=7)
          return this.prompt('screenEast');
        break;
      case 'screenEast':
        if(r.y>=raiderTrigger && s.playerSees.has(r) && s.canUse(k))return this.prompt('land');
        break;
      case 'land':
        // Jump Jets suppress fire in flight. Let both lasers resolve before
        // stopping for the actual change of target, never just for landing.
        if(k.jump)break;
        if(report.eastRear && targetOf(s,r)===k && k.volley?.target===r.id &&
           k.volley.weapons.length===k.weapons.length)return this.prompt('withdraw');
        if(age>3*TICK)return this.prompt('withdraw');
        break;
      case 'stage':
        if(lock?.target===w.id)return this.prompt('launch');
        if(lock?.target===k.id)return this.prompt('escape');
        break;
      case 'launch':
        // There are 0.4 seconds left on the 1.5-second charge. The squad
        // needs a fresh decision here because smoke would prevent the lock.
        if(lock?.target===w.id && s.tick-lock.start>=1.1*TICK)
          return this.prompt('screen');
        if(report.fired || (!lock && age>2*TICK))return this.prompt('screen');
        break;
      case 'screen':
        // A lock can start on the last stride. Give Kestrel time to plant
        // his feet so that the next order can be Jump, without a Stop tap.
        if(lock?.target===k.id && (!k.path.length || s.tick-lock.start>=.25*TICK))
          return this.prompt('escape');
        if(age>5*TICK)return this.release(line('recoveryTheWarlordTurnedHide'));
        break;
      case 'escape':
        if(!k.jump)this.beat='independent';
        break;
    }
    if(age>35*TICK)return this.release(line('recoveryThePatrolHasMoved'));
    return false;
  }
  get part(){
    if(this.free)return Math.min(3,1+this.ex.s.objectives.filter(o=>o.done).length);
    if(['west','screenWest','jackalDown'].includes(this.beat))return 1;
    return ['east','screenEast','land','withdraw'].includes(this.beat)?2:3;
  }
  card(v:CoachView):Coach{
    if(this.planning && this.reviewed!==this.beat){
      const recap=this.observation();
      if(recap)return recap;
    }
    const c=this.planning?this.plan(v):this.watch(v);
    const step=[this.beat,c.btn||c.step||c.title,c.at?.x,c.at?.y].join('-');
    return {part:this.part,parts:3,powers:true,heat:true,...c,step,...(!v.paused||this.planning||c.at?{}:{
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
      case 'escape':
        if(report.rear && s.playerSees.has(h) && h.weapons[2].charge?.target===k.id)
          return hold(line('ambush',{damage:report.rear}),line('warlordSecondLock'),line('planEscape'),between(h,k));
    }
  }
  private plan(v:CoachView):Cue{
    const {s}=this.ex,[w,k,b]=s.player;
    const only=(u:Unit)=>v.selected.length===1&&v.selected[0]===u;
    const select=(u:Unit,title:string,description:string):Cue=>({title,description,btn:'card'+s.player.indexOf(u),
      text:line('select',{unit:u.name})});
    const ready=(title:string,description:string,text=line('sharedTapExecute')):Cue=>({title,description,text,btn:'mode'});
    const silence=(u:Unit,on:boolean,title:string,description:string):Cue|undefined=>{
      if(!!u.holdFire===on)return;
      if(!only(u))return select(u,title,description);
      return {title,description,btn:'pause',text:on?line('sharedTapHoldFire'):line('sharedTapOpenFire')};
    };
    const squad=(title:string,description:string):Cue|undefined=>{
      if(!s.player.every(u=>v.selected.includes(u)))return {title,description,btn:'allbtn',text:line('sharedSelectAll')};
    };
    const holdSquad=(title:string,description:string):Cue|undefined=>{
      if(s.player.every(u=>u.holdFire))return;
      return squad(title,description) ?? {title,description,btn:'pause',text:line('sharedTapHoldFire')};
    };
    const stop=(u:Unit,title:string,description:string):Cue=>only(u)?
      {title,description,btn:'stop',text:line('clear',{unit:u.name})}:select(u,title,description);
    const route=(u:Unit,title:string,description:string,dest:Pt):Cue|undefined=>{
      // Let the pathfinder own the bends. Accept an existing route that
      // ends at the marker even when the player chose their own waypoints.
      const points=s.routePts(u),end=points[points.length-1];
      if(u.loop||u.queue?.length||u.order==='attack'||(end&&!near(u.ask??end,dest,.8)))
        return stop(u,title,description);
      if(end||near(u,dest))return;
      if(!only(u))return select(u,title,description);
      const at=xy(dest);
      return {title,description,at,groundMark:'move',look:at,text:line('move',{unit:u.name})};
    };
    const power=(u:Unit,title:string,description:string,pt?:Pt):Cue|undefined=>{
      const smoke=u===w;
      if(u.jump || u.over>0 || (smoke && s.smokes.some(a=>s.dist(u,a)<a.r)) || u.queue?.some(q=>q.k==='ability'))return;
      if(!s.canUse(u))return;
      if(!v.selected.includes(u))return select(u,title,description);
      if(v.armed!==u)return {title,description,text:line('ability',{ability:smoke?'Smoke':pt?'Jump Jets':'Overcharge'}),btn:'ab'+s.player.indexOf(u)};
      const at=pt?xy(pt):w;
      return {title,description,at,look:at,frameTarget:!pt,groundMark:pt?'jump':undefined,
        text:pt?line('sharedTapTheGoldRing'):line('sharedTapWardenHimselfTo')};
    };
    const boost=()=>power(b,line('escortsOvercharge'),line('escortsBastionCanFireTwice'));
    switch(this.beat){
      case 'west':
        if(s.ping.left===PING.charges){
          const title=line('jackalLostContact'),description=line('jackalWeVeLostSight');
          // Stay with the squad until the player actually arms the scan.
          return v.scanning?{title,description,at:xy(marks.scan),look:xy(marks.scan),groundMark:'move',text:line('jackalTapTheGoldMarker')}:
            {title,description,btn:'ping',text:line('jackalTapSatPing')};
        }
        return (!s.pips.size?holdSquad(line('jackalEmptyScan'),line('jackalThatScanMissedThe')):
          holdSquad(line('jackalFireDiscipline'),line('jackalFiringRevealsWardenHold'))) ??
          route(b,line('jackalRocketSupport'),line('jackalBastionCanFireOver'),[18.5,29.5]) ??
          route(w,line('jackalWestApproach'),line('jackalFollowTheSouthRoad'),marks.screen) ??
          ready(line('jackalOneAtATime'),line('jackalWardenWillDrawThe'),line('jackalTapExecuteToStart'));
      case 'screenWest':
        return power(w,line('escortsCoverTheRetreat'),line('escortsWardenCanSeeOut')) ??
          silence(w,false,line('escortsReturnFire'),s.smokes.some(a=>s.dist(w,a)<a.r) && !s.enemySees.has(w)
            ?line('wardenConcealed'):line('escortsWardenCanFireFrom')) ??
          silence(b,false,line('escortsIndirectFire'),line('escortsBastionCanLaunchRockets')) ??
          boost() ?? ready(line('escortsConcentrateFire'),line('escortsBothMechsCanEngage'));
      case 'jackalDown':return this.watch(v);
      case 'east':
        return holdSquad(line('raiderHideTheScout'),line('raiderKestrelNeedsToGet')) ??
          route(k,line('raiderBehindTheWarehouse'),line('raiderTheWarehouseBlocksSight'),marks.hide) ??
          route(w,line('raiderEastApproach'),line('raiderMoveAlongTheSouthern'),eastScreen) ??
          ready(line('raiderSetTheTrap'),line('raiderKestrelHidesBehindThe'));
      case 'screenEast':
        return power(w,line('escortsScreenTheEastRoad'),line('raiderSmoke')) ??
          ready(line('raiderDrawTheRaiderSouth'),line('raiderLetWardenDrawThe'));
      case 'land':{
        const title=line('raiderVolley'),description=line('raiderFireTogether');
        // In a mixed selection the HUD offers Hold Fire first. Keep the
        // displayed button and the instruction in sync after manual edits.
        const held=s.player.filter(u=>u.holdFire).length;
        return squad(title,description) ??
          power(k,line('raiderEnemyVision'),line('raiderRedTilesShowWhere'),marks.drop) ??
          boost() ??
          (held?{title,description,btn:'pause',
            text:held===s.player.length?line('sharedTapOpenFire'):line('sharedTapHoldFire')}:undefined) ??
          ready(title,line('raiderJumpAndFire'));
      }
      case 'withdraw':
        return route(k,line('raiderBreakContact'),
          line('raiderGetBehindTheWarehouse'),marks.retreat) ??
          ready(line('raiderWithdraw'),line('raiderTheWarehouseWillBlock'));
      case 'stage':
        return holdSquad(line('warlordSetTheCrossfire'),line('warlordThePc14Needs')) ??
          route(b,line('warlordRocketPosition'),line('warlordPutBastionBehindThe'),marks.rockets) ??
          route(k,line('warlordTheEasternGap'),line('warlordFollowTheOutsideLane'),ambushPositions.flank) ??
          route(w,line('warlordTheBarricade'),line('warlordTakeTheCenterLane'),ambushPositions.bait) ??
          ready(line('warlordThreeRoutesReady'),line('warlordCheckTheFiringPositions'));
      case 'launch':
        return silence(w,false,line('warlordCannonCharging'),line('warlordTheRedTetherPoints')) ??
          silence(b,false,line('warlordLaunchTheBarrage'),line('warlordBastionCanFireRockets')) ??
          boost() ??
          route(b,line('warlordCloseUnderCover'),line('warlordBringBastionThroughThe'),ambushPositions.support) ??
          ready(line('warlordStartTheBarrage'),line('warlordWatchTheChargeOn'));
      case 'screen':
        return power(w,line('warlordBreakTheLock'),line('warlordTheCannonIsTracking')) ??
          route(k,line('warlordFlankTheWarlord'),line('warlordBringKestrelThroughThe'),ambushPositions.volley) ??
          silence(k,false,line('raiderAmbushReady'),line('bonus',{enemy:'Warlord'})) ??
          ready(line('warlordGetBehindTheWarlord'),line('warlordKeepTheLasersSilent'));
      case 'escape':
        return (k.path.length && !k.jump?stop(k,line('warlordBreakContact'),line('warlordClearTheRestOf')):undefined) ??
          silence(k,true,line('warlordDisengage'),line('warlordStopFiringSoKestrel')) ??
          power(k,line('warlordJumpClear'),line('warlordPutTheStacksBetween'),marks.exit) ??
          ready(line('warlordEscape'),line('warlordWatchTheCannonLose'));
      case 'independent':return {title:line('warlordYourCommand'),text:this.fallback,free:true,combatTip:true};
    }
  }
  private watch(v:CoachView):Cue{
    const {s,report}=this.ex;
    const tip=(title:string,text:string,pt?:Pt):Cue=>({title,text,combatTip:true,look:pt?xy(pt):undefined});
    switch(this.beat){
      case 'west':return tip(line('jackalWestRoad'),line('jackalWatchForTheJackal'),[9,29]);
      case 'jackalDown':return tip('',s.tick-this.since>=collapseTicks?line('jackalDown'):'');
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
      case 'land':return tip(line('raiderVolley'),line('raiderTheFirstVolleyReveals'),[29,26]);
      case 'withdraw':return tip(line('raiderBreakContact'),line('raiderWardenAndBastionCover'),[28,28]);
      case 'stage':{
        const [w,k,b]=s.player,h=s.enemies[2];
        if(s.player.some(u=>s.busy(u)) || !near(w,ambushPositions.bait) ||
           !near(k,ambushPositions.flank) || !near(b,marks.rockets))
          return tip(line('warlordSetTheAmbush'),line('warlordWatchTheGapThe'),[21,22]);
        // A scan on arrival would expire at the far turn. Cue the player
        // on the return leg, when one live scan covers the rest of the run.
        if(!s.playerSees.has(h) && Math.abs(h.x-runway.x)<1 && h.y>=6 && s.dist(h,runway)<=PING.r){
          // Keep one camera frame through the button, marker and live pip.
          const frame={look:runway,frameWaypoint:runway};
          const pip=s.pips.get(h.id);
          if(pip && s.pipState(pip).live)
            return {...frame,title:line('warlordTracking'),text:line('warlordWatchDiamond'),combatTip:true};
          if(s.canPing()){
            const cue={...frame,title:line('warlordScanRunway'),description:line('warlordScanReason')};
            return v.scanning?
              {...cue,at:runway,groundMark:'move',text:line('jackalTapTheGoldMarker')}:
              {...cue,btn:'ping',text:line('jackalTapSatPing')};
          }
        }
        return tip(line('warlordInPosition'),line('warlordHoldPosition'));
      }
      case 'launch':return tip(line('warlordCannonCharging'),line('warlordWatchTheRedTether'),[19,21]);
      case 'screen':return tip(report.smoke?line('warlordLockBroken'):line('warlordSmokeDeployed'),line('warlordKestrelIsMovingBehind'),[20,17]);
      case 'escape':return tip(line('warlordBreakContact'),line('warlordWatchTheRedTetherText'),[22,17]);
      default:return {...tip(line('warlordYourCommand'),this.fallback || (report.jump&&report.smoke?line('warlordBothLocksBrokenFinish'):line('warlordFinishTheWarlordFromText')),[19,23]),free:true};
    }
  }
}
