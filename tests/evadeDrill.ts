import type { TutDef } from '../src/tutorials';

// Test the original review encounter with actual training terrain,
// weapons, spread, pathing and hit resolution. Never script an outcome.
export function drill(t:TutDef, state:{run:boolean;armed:boolean}) {
  const yard=t.map;
  t.title='Evasive jets';
  t.squad=[{c:'Kestrel',at:[9.5,22],hold:true}];
  t.hint='';
  t.coach=undefined;
  t.map=()=>{
    const m=yard();
    m.reveal=true;
    m.spawns=[{type:'tank',x:17.5,y:30.7,group:'gun'}];
    m.sites=[{...m.sites[0],id:'G',kind:'kill',name:'Dodge the heavy tank',grp:'gun',x:17.5,y:30.7}];
    return m;
  };
  t.setup=(s,st)=>{
    st.reviewed=true;
    const k=s.player[0],e=s.enemies[0];
    if(state.run){k.x=k.px=17.25;k.y=k.py=36.85;}
    const a=Math.atan2(k.y-e.y,k.x-e.x);
    Object.assign(e,{name:'Heavy tank',cls:'Heavy',active:true,speed:0,face:a,pface:a,torso:a,ptorso:a});
    k.evadeArmed=state.armed;
    k.face=k.pface=state.run?-.36:a-Math.PI;
    k.torso=k.ptorso=a-Math.PI;
    // A single live shot. Keep the other weapons quiet for comparison.
    for(const w of [...k.weapons,...e.weapons])w.t=30;
    if(state.run)s.orderMove(k,21.5,35.25);
  };
  t.track=(s,st)=>{
    const k=s.player[0],e=s.enemies[0];
    if(!st.fired && s.time>=.85){
      st.fired=true;
      if(s.dist(e,k)<=e.weapons[0].range) s.fire(e,e.weapons[0],k.x,k.y,k);
      else {st.result='Out of range';st.at=s.time;}
    }
    for(const ev of s.events) {
      if(ev.e==='impact' && ev.projectile.team==='enemy'){
        st.at=s.time;
        st.result=ev.target===k?'Hit':'Miss';
      }
      if(ev.e==='thrust')st.burn=ev.slide;
      if(ev.e==='avoided')st.result=ev.boosted?'Evaded':'Near miss';
    }
  };
}
