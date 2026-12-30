import type {Coach,TutDef} from '../tutorials';
import {docks,field,xy,type Pt} from './field';
import {Exercise} from './rehearsal';
import {Guide,live} from './guide';

export const deadAir:TutDef={
  id:'tutAir',n:3,title:'Dead Air',teaches:'Break line of sight and coordinate an ambush at the container terminal.',
  steps:['A Warlord is bringing a new PC-14 cannon into range of the rail bridge. The last evacuation train is still crossing. Destroy the cannon here in the yard.',
    'Isolate the escorts. Draw the cannon south. Hit the Warlord from behind.'],
  hint:'Use Sat Ping to locate the patrols. Warden can spot from smoke while Bastion fires over cover. Keep Kestrel on Hold Fire until the rear is exposed.',
  squad:[{c:'Warden',at:docks[0]},{c:'Kestrel',at:docks[1]},{c:'Bastion',at:docks[2],load:['ac','ac','lrm']}],
  map:field,ratio:3,
  lesson:{name:'Break contact',target:'Evade both locks',tip:'Smoke Warden during the charge. Jump Kestrel behind the stacks when the cannon turns.'},
  lessonVal:(_,st)=>{
    const r:Exercise['report']=st.air.ex.report;
    const n=Number(r.smoke)+Number(r.jump);
    return {ok:n===2,v:n+' / 2'};
  },
  coach:(_,__,___,st)=>st.air.coach()
};

const buttons:Record<string,string>={'Sat ping':'ping','Execute':'mode','Open Fire':'pause'};
const instructions:Record<string,string>={
  ping:'Scan the west patrol route.',west:'Send Warden up the west road.',screen:'Smoke the marked retreat.',
  east:'Send Warden up the east road.',eastJump:'Jump behind the Raider.',deploy:'Place Bastion behind the wall.',
  flank:'Stage Kestrel below the gap.',bait:'Move Warden to the barricade.',smoke:'Screen Warden.',jump:'Jump over the stacks.'
};
const shots:Record<string,Pt>={
  west:[6.5,21.8],start:[12,32],resume:[19.5,22],ready:[19.5,23],launch:[18,23],fire:[18.5,16],eastFire:[28.5,26],rally:[19,22]
};

// One simulation for the field, the guided rehearsal and the free handoff.
// The live game retains events from player input until World handles them.
export class AirMission {
  readonly ex=new Exercise();
  readonly guide=new Guide(this.ex);
  guided=true;
  sweep=0;
  checkpoint(){
    this.ex.checkpoint();
    this.ex.s.events.length=0;
    this.guide.prompt='resume';
    this.sweep=1;
  }
  tick(){
    this.ex.tick(this.guided,true,false);
    return this.guided && this.guide.check();
  }
  coach():Coach{
    const ex=this.ex,g=this.guide,p=g.prompt,c=g.card(),phase=ex.phase;
    const part=(phase<3 && p!=='east')?1:phase<6 && !['deploy','flank','bait','ready'].includes(p??'')?2:3;
    const base={part,parts:3,powers:true};
    if(!this.guided)return {...base,heat:true,free:true,title:'',text:''};
    if(p&&c){
      const btn=c.button&&!g.aiming ? buttons[c.button]??'ab'+c.unit : undefined;
      const at=!btn&&c.mark?xy(c.mark.at):undefined;
      return {...base,step:p+(g.aiming?'-aim':''),title:c.title,description:c.body,
        text:at?'Tap the marker. '+instructions[p]:c.instruction!.replace('Jump jets','Jump Jets'),
        at,btn,groundMark:at?(c.button==='Jump jets'?'jump':'move'):undefined,
        look:xy(shots[p]??c.mark?.at??[18,24]),pause:true,
        select:ex.s.player[c.unit??0],rear:p==='fire'||p==='eastFire'};
    }
    const info=live(ex);
    const [w,k]=ex.s.player;
    // Keep the move across the yard in view, then hold on each encounter.
    const focus:Pt=phase===0?[11,31]:phase<3?[9,29]:
      phase===3&&w.x<22?[Math.min(25,Math.floor(w.x/6)*6+5),32]:
      phase<6?[28,28]:phase===6&&k.y>22?[24,26]:
      phase<8?[19.5,22]:phase<10?[19,17]:[20,21];
    return {...base,step:'live-'+phase+'-'+focus[0],title:info.title,text:info.body,
      look:xy(focus),combatTip:true,rear:phase===9};
  }
}
