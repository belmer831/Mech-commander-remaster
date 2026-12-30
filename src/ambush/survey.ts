import {line} from './airText';
import {start, type Pt} from './field';
import {DT} from '../sim';

// Anchor the view to the cargo stacks and the central barricade. The
// patrolling mechs can turn and leave the center without dragging the lens.
export const landmarks:Pt[]=[
  [6.5,19.5], [29.5,19], [16.5,8.5]
];
export const shots=[
  {focus:2, label:line('gunLabel'),    speech:line('gunVoice')},
  {focus:0, label:line('westLabel'),   speech:line('westVoice')},
  {focus:1, label:line('eastLabel'),   speech:line('eastVoice')},
  {focus:2, label:line('trapLabel'),   speech:line('trapVoice')},
  {focus:3, label:line('squadLabel'),  speech:line('squadVoice')}
];
const ease=(x:number)=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,x)));
// A line gets its own read time at rest before the pan to the next landmark.
// Coming back from the Warlord covers the same distance as the opening.
export const approachTime=1.85;
// The final transition is the fog sweep alone. The return to the squad
// has already put the camera in its first playable position.
const transitions=[1.35,1.85,1.35,approachTime,1.35];
const durations=shots.map(({speech},i)=>Math.max(2.45,speech.trim().split(/\s+/).length*.28)+transitions[i]);
// The opening move has no radio line. The Warlord gets its full hold
// after the camera arrives, just like the other patrol shots.
export const tourTime=approachTime+durations.reduce((a,b)=>a+b,0);
export function surveyFrame(elapsed:number){
  if(elapsed<approachTime)return {i:-1,from:-1,to:shots[0].focus,blend:ease(elapsed/approachTime),sweep:0,opacity:0,cannon:0};
  let i=0,local=elapsed-approachTime;
  while(i<shots.length-1&&local>=durations[i])local-=durations[i++];
  const remaining=durations[i]-transitions[i]-local;
  const progress=ease(-remaining/transitions[i]);
  const last=i===shots.length-1;
  const blend=last?0:progress, sweep=last?progress:0;
  // Emphasize the PC-14 once, as Warden describes the first shot. Tie
  // the fade to this caption so it also works with edited radio lines.
  const cannon=i===0 ? ease((local-.28)/.45)*(.78+.22*ease((1.62-local)/.54))*ease(remaining/.45) : 0;
  const opacity=last ? ease(remaining/.26) : Math.max(0,1-4*blend);
  return {i,from:shots[i].focus,to:shots[i+1]?.focus??shots[i].focus,blend,sweep,opacity,cannon};
}

// Use the real movement, turning and stride code, on an isolated clock.
// Watching, skipping or editing a caption never spends a combat tick.
export class SurveyPatrol {
  readonly sim=start();
  readonly actors=new Map(this.sim.enemies.map(u=>[u.id,u]));
  alpha=0;
  dt=0;
  private elapsed=0;
  constructor(){
    // Stagger the east patrol along its second leg so it passes across
    // the foreground of its cargo stack during the short Raider line.
    const raider=this.sim.enemies[1];
    raider.x=raider.px=27.5;
    raider.y=raider.py=18.5;
    raider.face=raider.pface=raider.torso=raider.ptorso=Math.PI/2;
    raider.patrolI=1;
  }
  advance(seconds:number){
    this.dt=seconds;
    this.elapsed+=seconds;
    while(!this.sim.over && this.sim.time<=this.elapsed){
      this.sim.step(false);
      this.sim.events.length=0;
    }
    this.alpha=Math.max(0,1-(this.sim.time-this.elapsed)/DT);
  }
}
