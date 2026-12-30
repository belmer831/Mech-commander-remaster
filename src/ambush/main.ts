import {DT,ABILITY,PING,type Unit} from '../sim';
import {Exercise} from './rehearsal';
import {Guide,live,type Card} from './guide';
import {tapIcon,radioWave} from './tap';
import {move} from './field';
import {mech,tile} from './art';
import {paint,resetScene,record} from './scene';

const $=(id:string)=>document.getElementById(id)!;
const text=(id:string,t:string)=>{if($(id).textContent!==t)$(id).textContent=t};
const memo=new Map<string,string>();
function fill(id:string,markup:string){
  if(memo.get(id)===markup)return;
  $(id).innerHTML=markup;memo.set(id,markup);
  $(id).hidden=!markup;
}
const map=$('map') as unknown as SVGSVGElement;
let ex=new Exercise(),s=ex.s;
type Run='watch'|'guide'|'play';
let mode:Run|'brief'|'fly'|'choose'|'end'='brief';
let run:Run='guide',lesson:Guide|undefined;
let paused=true,flight=-1,acc=0,speed=2,selected=0,aim='';
let tip='',until=0;
const contact=new Set<number>();
function notice(msg:string){tip=msg;until=performance.now()+3800}
function fresh(){
  ex=new Exercise();s=ex.s;mode='brief';paused=true;selected=0;flight=-1;
  aim='';tip='';acc=0;lesson=undefined;contact.clear();resetScene();
}
const lowMotion=matchMedia('(prefers-reduced-motion: reduce)');
function start(which:Run){
  fresh();mode='fly';run=which;flight=0;
  if(lowMotion.matches)land();
}
function land(){
  flight=1;mode=run;paused=mode!=='watch';acc=0;
  if(mode==='watch')ex.begin();
  if(mode==='guide')lesson=new Guide(ex);
}
function ambush(){
  fresh();ex.checkpoint();flight=1;mode='choose';
}
function take(){
  mode='play';lesson=undefined;paused=true;aim='';selected=s.player.findIndex(u=>u.alive);
  contact.clear();s.playerSees.forEach(e=>contact.add(e.id));
  notice('Orders stay in place. Select a mech to change them.');
}
const btn=(id:string,t:string,cls='',disabled=false)=>'<button data-action="'+id+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+t+'</button>';
const row=(...parts:string[])=>'<div class="row">'+parts.join('')+'</div>';
const radio='<div class="transmission"><small>'+radioWave()+'WARDEN &nbsp; / &nbsp; SQUAD RADIO</small><p>“All three in the open? We won’t last. I’ll draw the escorts south, one at a time. Then we ambush the Warlord.”</p></div>';
const spec='<div class="spec"><svg viewBox="-34 -36 68 72">'+mech('Warlord',-Math.PI/2)+'</svg><div>Warlord &nbsp; / &nbsp; Heavy<p>PC-14 Particle Cannon &nbsp;·&nbsp; 1.5 s lock<br>Two arm autocannons</p></div></div>';
const user=()=>s.player[selected];
function tempo(){
  if(mode==='watch'||mode==='guide'){
    const age=(s.tick-ex.report.first)*DT;
    if(ex.report.first>=0&&age<4.2)return Math.min(speed,mode==='watch'?.35:.65);
  }
  return speed;
}
const intro=()=>btn('guide','Start guided mission','primary')+row(btn('watch','Watch the plan'),btn('ambush','Jump to ambush'))+btn('play','Take command','quiet');
function report(){
  const r=ex.report;
  const line=(name:string,value:string)=>'<div><span>'+name+'</span><strong>'+value+'</strong></div>';
  const n=(v:number)=>String(Math.round(v*10)/10);
  return '<div class="results"><small>WARLORD ENGAGEMENT</small>'+
    line('Warden · Smoke',r.smoke?'Lock broken':'—')+
    line('Kestrel · Rear ambush',r.hits?n(r.rear)+' damage':'—')+
    line('Kestrel · Jump jets',r.jump?'Lock broken':'—')+
    line('Bastion · Salvos over cover',String(r.salvos))+
    line('PC-14 shots fired',String(r.fired))+
    line('Squad damage taken',n(r.damage))+'</div>';
}
function track(){
  const r=ex.report,h=s.enemies[2];
  if(r.first<0||!h.alive||!s.playerSees.has(h)||mode==='end'){fill('track','');return}
  const ch=h.weapons[2].charge,lock=s.player.find(p=>p.id===ch?.target);
  const value=lock?'Tracking '+lock.name:r.jump&&r.smoke?'Both locks broken':r.jump?'Jump broke lock':r.smoke?'Smoke broke lock':'Contact';
  const icon=(done:boolean,t:string)=>'<span class="'+(done?'done':'')+'">'+(done?'✓ ':'')+t+'</span>';
  fill('track','<div class="top"><b>WARLORD</b><span class="'+(lock?'red':'')+'">'+value+'</span></div>'+
    meter(h.hp/h.maxHp)+'<div class="checks">'+icon(r.smoke,'Smoke')+icon(r.hits>0,r.hits?'Rear '+r.rear:'Rear')+icon(r.jump,'Escape')+'</div>');
}
function hud(){
  const seconds=Math.floor((s.tick+1e-6)*DT);
  text('clock',String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'));
  text('count',s.objectives.filter(o=>o.done).length+' / 3 DOWN');
  text('speed',tempo()+'×');
  $('speed').title='Change playback speed';
  let title='',body='',buttons='',state='',story='',instruction='';
  const play=btn('toggle',paused?'▶  Execute':'Ⅱ  Plan',paused?'primary':'');
  const quick=btn('ambush','Jump to ambush'),takeover=btn('take','Take command');
  const squad='<div class="mini">'+s.player.map(u=>u.name+' '+health(u)).join(' &nbsp; · &nbsp; ')+'</div>';
  let card:Card|undefined;
  if(mode==='brief'){
    state='COMMAND  /  PRIORITY';title='Save the crossing';
    body='A Warlord’s new PC-14 cannon could bring down the bridge under the last evacuation train. Destroy the Warlord here in the yard.';
    story=radio+spec;buttons=intro();
  }else if(mode==='fly'){
    state='RECON FLIGHT';
    const i=flight<.28?0:flight<.54?1:flight<.8?2:3;
    title=['West · Jackal','East · Raider','Center · Warlord','Signal lost'][i];
    body=['The fast escort patrols the west road. Let it chase Warden south.','The Raider guards the gap Kestrel needs. Isolate it next.','The PC-14 needs an uninterrupted lock. Warden has smoke. Kestrel has jump jets.','The patrols are moving. A satellite ping can find them again.'][i];
    buttons=btn('skip','Skip flyover');
  }else if(mode==='choose'){
    state='CHECKPOINT  /  PLAN';title='The Warlord stands alone';
    body='Both escorts are down. All three mechs are holding fire. Break the cannon’s lock, hit the rear and get Kestrel out.';
    buttons=btn('coach','Guided ambush','primary')+row(btn('replay','Watch ambush'),takeover)+squad;
  }else if(mode==='watch'||mode==='guide'){
    const teaching=mode==='guide';
    state=(teaching?'GUIDED':'REHEARSAL')+'  /  '+(paused?'PLAN':tempo()<speed?'SLOW MOTION':'EXECUTE');
    card=lesson?.card();
    const cue=card??live(ex);
    title=cue.title;body=cue.body;
    if(card){
      const label=card.mark?'Confirm '+card.mark.id:'';
      const name=card.button&&!lesson?.aiming?card.button:label;
      instruction=lesson?.aiming?'Tap '+card.mark!.id+' on the map.':card.instruction!;
      const action=btn('respond',name,card.button&&!lesson?.aiming?'order':'order ghost');
      buttons=row(action,takeover)+squad;
    }else buttons=row(play,takeover)+(teaching?'':row(quick,btn('reset','Briefing')))+squad;
  }else if(mode==='play'){
    const u=user(),ab=u.ability!,name=ABILITY[ab].name;
    state=paused?'PLAN':'EXECUTE';
    title=aim==='ping'?'Sat ping':aim==='ability'?name:u.name+(u.holdFire?' · Holding fire':' · Weapons free');
    body=aim==='ping'?`Tap the ground to scan. Pips track movement for up to ${PING.live} seconds.`:aim==='ability'?'Tap a destination inside the blue circle. Tap the ability again to cancel.':tip&&performance.now()<until?tip:
      'Tap ground to move or a visible enemy to attack. Red tiles show enemy sight in Plan.';
    const cards=s.player.map((m,i)=>btn('unit'+i,m.name+'<span>'+health(m)+(m.holdFire?' · Held':'')+'</span>'+meter(m.hp/m.maxHp)+meter(m.heat/120,true),'card '+(selected===i?'active':''),!m.alive));
    buttons=row(...cards)+row(btn('ability',name+(u.abT>0?' '+Math.ceil(u.abT):''),aim==='ability'?'active':'',!s.canUse(u)),
      btn('ping','Sat ping '+(s.ping.cd>0?Math.ceil(s.ping.cd)+'s':'· '+s.ping.left),aim==='ping'?'active':'',!s.canPing()),
      btn('vent','Vent',u.heat>=70?'warn':'',!s.canVent(u)))+
      row(btn('stop','Stop'),btn('hold',u.holdFire?'Open Fire':'Hold Fire','warn'),play);
  }else{
    const win=s.result==='win',alive=s.player.filter(u=>u.alive).length;
    state='DEBRIEF  /  '+alive+' SURVIVED';title=win?'Crossing secured':'Squad lost';
    body=win?'“Last car’s across the bridge, Commander. The cannon is scrap.”':'The crossing is still under threat. Separate the escorts and keep smoke ready for the Warlord.';
    story=ex.report.first>=0?report():'';
    buttons=row(quick,btn('reset','Briefing'))+squad;
  }
  text('headline',title);text('detail',body);text('mode',state);
  fill('instruction',instruction?tapIcon+'<span>'+instruction+'</span>':'');
  fill('story',story);fill('buttons',buttons);track();
  document.body.dataset.mode=mode;
  document.body.classList.toggle('command',mode==='play');
  document.body.classList.toggle('guided',!!card);
  map.classList.toggle('live',mode==='play'||!!card?.mark);
}
function meter(n:number,heat=false){return '<div class="meter'+(heat?' heat':'')+'"><i style="width:'+Math.max(0,Math.min(100,Math.round(n*100)))+'%"></i></div>'}
function health(u:Unit){return Math.max(0,Math.ceil(u.hp/u.maxHp*100))+'%'}
function redraw(){
  hud();
  const card=mode==='guide'?lesson?.card():undefined;
  const selected=mode==='play'?user():card?.unit!=null?s.player[card.unit]:undefined;
  const focus=mode==='watch'||mode==='guide'||mode==='choose'||mode==='end'&&!!lesson;
  const t=focus?Math.min(1,Math.max(0,(s.tick*DT-65)/3)):0;
  const zoom=lowMotion.matches?1:1+.56*t*t*(3-2*t);
  paint(s,flight,selected,aim,paused,card?.button&&!lesson?.aiming?undefined:card?.mark,zoom,ex.report);
}
function respond(kind:'button'|'map'){
  if(!lesson?.prompt||mode!=='guide')return;
  if(lesson.input(kind)){paused=false;acc=0}
  redraw();
}
function command(a:string){
  const u=user();aim=a==='ability'||a==='ping'?aim===a?'':a:'';
  tip='';
  if(a==='reset')fresh();
  else if(a==='watch'||a==='play'||a==='guide')start(a);
  else if(a==='skip')land();
  else if(a==='ambush')ambush();
  else if(a==='coach'){mode='guide';lesson=new Guide(ex,true)}
  else if(a==='replay'){mode='watch';paused=false}
  else if(a==='take')take();
  else if(a==='respond'){
    const c=lesson?.card();respond(c?.mark&&(!c.button||lesson?.aiming)?'map':'button');return;
  }
  else if(a==='toggle')paused=!paused;
  else if(a.startsWith('unit'))selected=Number(a.slice(-1));
  else if(a==='hold')s.setHoldFire(u,!u.holdFire);
  else if(a==='stop')s.orderStop(u);
  else if(a==='vent')s.ventHeat(u);
  else if(a==='ability'&&u.ability==='overcharge'){s.useAbility(u);aim=''}
  redraw();
}
$('buttons').onclick=e=>{const action=(e.target as Element).closest('button')?.dataset.action;if(action)command(action)};
$('reset').onclick=()=>command('reset');
$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:speed===4?.5:1;hud()};
map.addEventListener('click',e=>{
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM()!.inverse()),x=p.x/tile,y=p.y/tile;
  if(mode==="guide"){
    const mark=lesson?.card()?.mark;
    if(mark&&Math.hypot(mark.at[0]-x,mark.at[1]-y)<(mark.id==="W"?3.4:2.35))respond("map");
    return;
  }
  if(mode!=="play"||!user()?.alive)return;
  const u=user(),d=(m:Unit)=>Math.hypot(x-m.x,y-m.y);
  const friend=s.player.filter(m=>m.alive&&d(m)<1.24).sort((a,b)=>d(a)-d(b))[0];
  const enemy=[...s.playerSees].filter(m=>m.alive&&d(m)<1.3).sort((a,b)=>d(a)-d(b))[0];
  tip='';
  if(aim==='ping'){if(s.usePing(x,y))notice('Pips track movement only. Get eyes on a target to fire.')}
  else if(aim==='ability'){
    if(!s.useAbility(u,x,y))notice('That position is unavailable.');
  }else if(enemy){s.setHoldFire(u,false);s.orderAttack(u,enemy);notice('Attacking '+enemy.name+'. Tap Stop to clear orders.')}
  else if(friend)selected=s.player.indexOf(friend);
  else{move(s,u,[x,y]);notice('Move ordered. '+(u.holdFire?'Fire held.':'Weapons free.'))}
  aim='';redraw();
});
function step(){
  ex.tick(mode!=="play");record(s);
  if(s.result){paused=true;mode='end';return}
  if(mode==="guide"&&lesson?.check())paused=true;
  if(mode==="play"){
    if(!user().alive){selected=s.player.findIndex(u=>u.alive);aim='';paused=true}
    for(const e of s.playerSees)if(e.alive&&!contact.has(e.id)){
      contact.add(e.id);paused=true;notice(e.name+' spotted. Red tiles show its current sight.');
    }
    const lock=s.enemies.find(e=>s.playerSees.has(e)&&e.weapons.some(w=>w.charge?.start===s.tick));
    if(lock){paused=true;notice('PC-14 charging. Break the red line with smoke, cover or a jump.')}
  }
}
let last=performance.now();
function frame(now:number){
  const dt=Math.max(0,Math.min(mode==='fly'?.45:.17,(now-last)/1000));last=now;
  if(mode==='fly'){
    flight+=dt/9;
    if(flight>=1)land();
    redraw();
  }else if(!paused){
    acc+=dt*tempo();
    if(acc>=DT){
      while(acc>=DT&&!paused){acc-=DT;step()}
      if(paused)acc=0;
      redraw();
    }
  }else if(tip&&now>until){tip='';hud()}
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(mode==='play'||mode==='watch'||mode==='guide')){paused=true;redraw()}});
if(new URLSearchParams(location.search).get('watch')==='1')start('watch');
redraw();requestAnimationFrame(frame);
