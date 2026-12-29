import {runnerImport} from 'vite';
import assert from 'node:assert/strict';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim}=await load('sim');
const {TUTS,tutSquad,setupTut,grade,retryFrom,takeCheckpoint}=await load('tutorials');
const {marks,zones,inside,bounds,tile,eastEntry}=await load('crossing');
const {observeContacts}=await load('tacticalPause');
const t=TUTS.tut1;
// Count actual walkable area as well as the exterior footprint.
const field=t.map();
const walkable=m=>m.blocked.filter(block=>!block).length;
const first=TUTS.tut0.map();
const land=m=>m.island.reduce((n,on)=>n+on,0);
const footprint=(bounds.right-bounds.left)*(bounds.bottom-bounds.top);
assert.equal(land(field),footprint-3*(bounds.right-bounds.left-4));
// Keep both the visible land area and usable area close to First Contact.
for(const metric of [land,walkable]){
  assert(Math.abs(metric(field)/metric(first)-1)<.05);
  console.log(metric.name,metric(field),'First Contact',metric(first));
}
for(const [i,height] of field.height.entries()){
  if(height)assert(field.island[i],'Cover must stand on land');
}
for(const p of [...Object.values(marks),...t.squad.map(u=>tile(...u.at)),...zones.map(z=>z.center)]){
  assert.equal(field.blocked[Math.floor(p.y)*field.w+Math.floor(p.x)],0);
}
for(const [i,z] of zones.entries()){
  if(i===2){
    assert.equal(z.center.x,field.playerStart.x);
    assert.equal(z.center.y,field.playerStart.y);
    assert(!inside(tile(8.5,28),z),'former rectangle must not extract Warden');
    for(let x=-1.7;x<1.71;x+=.1)for(let y=-1.7;y<1.71;y+=.1){
      const p={x:z.center.x+x,y:z.center.y+y};
      if(inside(p,z))assert.equal(field.blocked[Math.floor(p.y)*field.w+Math.floor(p.x)],0,'clear loading circle');
    }
  }else for(let y=z.y;y<z.y+2;y++)for(let x=z.x;x<z.x+3;x++)assert.equal(field.blocked[y*field.w+x],0);
  if(i)assert(z.y-zones[i-1].y>=7);
}

let seed=0;
Math.random=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32;
function run(seed0,auto=true,delay=0){
  seed=seed0;
  let s=new Sim(t.map(),tutSquad(t)),st={},v={paused:true,selected:[]};
  setupTut(s,t,st);observeContacts(s);
  let [k,b]=s.player,c,prev='',acts=0,wait=0;
  const beats=new Set();
  const guards=['guard','sentry'].map(id=>s.enemies.find(e=>e.group===id));
  for(const g of guards)assert(g && !s.teamSees('player',g));
  const start=guards.map(({x,y})=>({x,y}));
  let jackalContacts=0;
  const pause=(on)=>{v.paused=on;if(!on)delete st.pauseContact};
  for(let it=0;it<5000 && !s.result;it++){
    c=t.coach(s,v,st.part??0,st);st.part=c.part;
    const key=c.part+c.step+c.text;
    if(key!==prev){
      beats.add(c.part);
      if(process.env.LOG)console.log(seed0,s.time.toFixed(2),st.phase,c.part,c.step,c.text,v.selected[0]?.name, s.player.map(u=>[u.x.toFixed(1),u.y.toFixed(1),u.hp]));
      prev=key;wait=delay;
    }
    if(c.label && /^[A-Z]$/.test(c.label))assert(c.text.includes('waypoint '+c.label),c.text);
    if(c.part===19){assert.deepEqual(c.at,marks.G);assert.equal(s.player.length,2);}
    if(c.part===20 && st.phase==='approach'){
      guards.forEach((g,i)=>assert.equal(s.dist(g,start[i]),0));
    }
    if(c.part===21){
      guards.forEach((g,i)=>assert(s.dist(g,start[i])>.5));
      assert.equal(s.player.length,3);
      for(const id of ['guard','sentry'])assert.equal(s.enemies.find(u=>u.group===id)?.alive,false);
    }
    if(c.part===23)assert.doesNotMatch(c.description,/tanks|east/i);
    if(c.part===24){
      assert(c.alert && c.description.startsWith('Hold on!'));
      assert.match(c.text,/Wait.*cover/);
      assert(inside(s.player[2].dest,zones[0]));
      assert(v.paused && c.btn==='pause');
      assert.match(c.description,/two tanks.*east/);
    }
    if(st.phase==='rescue' && v.paused && c.part>=24 && c.part<=31){
      assert.equal(c.pin,'!');
      assert.deepEqual(c.pinAt,tile(eastEntry.x,eastEntry.y));
    }else if(st.phase==='air' && s.time<s.raid.start){assert.equal(c.pin,'!');}else assert.equal(c.pin,undefined);
    if(c.part===25){assert(s.player[2].held);assert(inside(s.player[2].dest,zones[0]));}
    if(c.part===32 && auto)assert(v.paused && st.pauseContact===s.enemies.find(u=>u.group==='flank')?.id);
    if(c.part===52 && s.enemies.find(u=>u.id===st.pauseContact)?.group==='west'){
      assert.match(c.description,/focus fire.*west road/);
      assert.match(c.description,/Keep Warden/);
    }
    if(c.part===45 && v.paused)assert.equal(st.mark.base,45,'extraction retry starts at depot');
    const u=v.selected[0];
    if(c.step==='radio'){
      assert.equal(it,0);
      assert.equal(s.time,0);
      assert(!c.btn && !c.at && v.paused);
      c.next.go();
      assert.equal(t.coach(s,v,c.part,st).btn,'card1');
      continue;
    }
    if(!v.paused && wait>0)wait--;
    else if(c.btn==='mode'){pause(!v.paused);if(v.paused)continue;}
    else if(c.btn?.startsWith('card')){v.selected=[s.player[Number(c.btn.slice(4))]];continue;}
    else if(c.btn==='stop'){s.orderStop(u);continue;}
    else if(c.btn==='pause'){s.setHeld(u,!u.held);continue;}
    else if(c.at){
      if([7,30].includes(c.part))assert(s.loopFrom(u,0));
      else if('hp' in c.at){
        if(v.paused)s.plan(u,{k:'attack',t:c.at});else s.orderAttack(u,c.at);
        c.at.active=true;
      }else s.plan(u,{k:'move',...c.at});
      continue;
    }else if(c.free && v.paused){
      if(st.phase==='depot')s.orderMove(b,marks.support.x,marks.support.y);
      const p=st.phase==='depot'?marks.scout:marks.flank;
      s.orderMove(k,p.x,p.y);
      const z=zones[st.secured].center;
      s.orderMove(s.player[2],z.x,z.y);
      pause(false);
    }
    assert(!v.paused,'Stuck in Plan '+key);
    s.events.length=0;s.step();
    if(!s.result)t.track(s,st);
    if(st.phase==='crossing'){
      for(const g of guards){
        assert(s.units.includes(g));
        assert(Math.hypot(g.x-g.px,g.y-g.py)<.2,'bridge guard teleported');
      }
    }
    const contact=observeContacts(s);
    if(contact?.group==='flank')jackalContacts++;
    if(auto&&contact){st.pauseContact=contact.id;pause(true);}
  }
  assert(beats.has(1));
  if(beats.has(32))assert.equal(jackalContacts,1);
  if(!s.result)throw Error('Stalled '+seed0+' '+prev+' '+JSON.stringify(s.units.map(u=>[u.name,u.hp,u.x,u.y,u.order,u.held])));
  for(const u of s.units)assert(field.island[Math.floor(u.y)*field.w+Math.floor(u.x)],u.name+' outside field');
  return {s,st,beats};
}
const touched=new Set();
let won=0,successful;
for(let i=1;i<=+(process.env.N??10);i++){
 const result=run(i,i%3!==0,i%2?0:15);
 const {s,st,beats}=result;
 if(s.result==='lose')console.log('Loss',i,st.phase,st.lost);
 if(st.phase==='pad' && st.secured===3)assert(s.raid?.ended,'first air raid finished before extraction');
 if(s.result==='win'){
   assert(inside(s.player[2],zones[2]));
   assert.equal(s.enemies.find(e=>e.group==='rear')?.alive,false);
   assert(!s.projs.some(p=>p.team==='enemy'));
   assert(!s.player[2].path.length);
   assert.equal(st.secured,3);
   assert(grade(s,t,st).lesson.ok);
   won++;successful=result;
 }
 for(const n of beats)touched.add(n);
}
console.log('wins',won,'skipped',Array.from({length:44},(_,i)=>i+2).filter(i=>!touched.has(i)));
assert(successful);
// The final checkpoint must reconstruct the living units and their orders,
// including the disabled equipment and the direction of enemy contact.
const {s,st}=successful;
assert.equal(st.mark.base,45);
const again=new Sim(t.map(),tutSquad(t)), restored={};
setupTut(again,t,restored);
retryFrom(t.id,st);
assert(takeCheckpoint(again,t,restored));
assert.equal(restored.phase,'pad');
assert.equal(restored.radio,false);
assert.equal(restored.secured,2);
assert.equal(again.player[2].ability,null);
assert.equal(again.player[2].weapons.length,0);
assert.equal(again.player[2].beh,null);
// Play both orders from the actual retry checkpoint. Arrival alone, a live
// tank, a last shell, and a drone pass must each prevent a premature win.
function finalLeg(){
  const sim=new Sim(t.map(),tutSquad(t)),state={};
  setupTut(sim,t,state);
  retryFrom(t.id,st);
  assert(takeCheckpoint(sim,t,state));
  const w=sim.player[2];
  sim.orderStop(w);
  const place=p=>{w.x=w.px=p.x;w.y=w.py=p.y;};
  const tick=()=>{t.track(sim,state);return sim.result;};
  const rear=()=>sim.enemies.filter(u=>u.group==='rear');
  assert.equal(rear().length,0);
  place(field.playerStart);
  assert.equal(tick(),null,'an unspawned tank is not a kill');
  assert.equal(tick(),null,'arrival before the kill');
  assert.equal(rear().length,1);
  assert.equal(state.secured,2);
  const kill=()=>{rear()[0].hp=0;rear()[0].alive=false;};
  return {sim,w,place,tick,kill,state};
}
{
  const {sim,w,tick,kill,state}=finalLeg();
  const cue=t.coach(sim,{paused:false,selected:[w]},45,{...state,padPlan:true});
  assert.match(cue.text,/destroy.*tank/i);
  kill();
  sim.projs.push({team:'enemy'});
  assert.equal(tick(),null,'a shell is in flight');
  sim.projs.pop();
  const raid=sim.raid;
  sim.raid={...raid,ended:undefined};
  assert.equal(tick(),null,'another raid is in flight');
  sim.raid=raid;
  assert.equal(tick(),'win');
  assert.equal(state.secured,3);
}
{
  const {w,place,tick,kill}=finalLeg();
  place(tile(8.5,28));
  kill();
  assert.equal(tick(),null,'old rectangle no longer counts');
  place(field.playerStart);
  w.path=[marks.S];
  assert.equal(tick(),null,'walking through the pad');
  w.path=[];w.queue=[{k:'move',...marks.S}];
  assert.equal(tick(),null,'leaving on a queued order');
  w.queue=[];
  assert.equal(tick(),'win');
}
{
  const {w,tick,kill}=finalLeg();
  kill();w.alive=false;
  assert.equal(tick(),'lose','a lethal final shot still counts');
}
const memory = new Map();
globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
const c=await load('campaign');
const account=c.campaign();
c.unlockMechs('Bastion');
const before=structuredClone(account.roster);
assert.equal(c.finishCrossing(again),false);
s.salvage=0;
account.salvage=100;
const quote=c.finishCrossing(s);
assert(quote);
const w=account.roster[0];
assert.equal(w.chassis,'Warden');
assert(w.rescued);
assert.deepEqual(account.roster.slice(1),before);
assert.deepEqual(w.armor,c.remainingArmor(s.player[2]));
c.serviceArms();
assert.equal(w.armor.la,0);
assert(!new Sim(t.map(),account.roster).player.some(u=>u.name==='Warden'));
assert.equal(JSON.parse(memory.get('mech-proto-campaign-v1')).roster[0].rescued,true);
const total=c.repairCost(w);
const due=Math.floor(total/4);
assert.deepEqual(quote,{covered:total-due,due});
assert.equal(c.repairCharge(w),due);
assert.equal(account.salvage,100);
assert.equal(JSON.parse(memory.get('mech-proto-campaign-v1')).roster[0].rescueDue,due);
assert(c.repair(w));
assert.equal(account.salvage,100-due);
assert.equal(c.damage(w),0);
assert(!w.rescued);
assert(new Sim(t.map(),account.roster).player.some(u=>u.name==='Warden'));
const repaired=structuredClone(account);
assert(!c.finishCrossing(s));
assert.deepEqual(account,repaired);
assert.equal(w.rescueDue,undefined);
w.armor.la-=10;
assert.equal(c.repairCharge(w),2,'later damage has normal prices');
for(const funds of [0, 3, 33, 100]){
  c.resetCampaign();
  const state=c.campaign();
  state.salvage=funds;
  const aid=c.finishCrossing(s);
  assert.equal(aid.due,Math.min(due,funds));
  const rescued=state.roster.find(m=>m.chassis==='Warden');
  state.salvage+=100;
  for(const part of ['ra','t','rl','la','ll']){
    const price=c.repairCharge(rescued,part),balance=state.salvage;
    assert(c.repair(rescued,part));
    assert.equal(balance-state.salvage,price);
  }
  assert.equal(state.salvage,funds+100-aid.due,'total matches the original quote');
  assert(!rescued.rescued && !c.damage(rescued));
}
c.resetCampaign();c.campaign().salvage=0;
assert(c.finishCrossing(s));
assert(c.repair(c.campaign().roster[0]));
assert.equal(c.campaign().salvage,0);
assert.equal(c.damage(c.campaign().roster[0]),0);
c.resetCampaign();c.unlockMechs('Warden');
const current=structuredClone(c.campaign().roster);
c.finishCrossing(s);
assert.deepEqual(c.campaign().roster,current);
console.log('Checkpoint, rescue, damage, repair allowance, replay and existing owners passed.');
