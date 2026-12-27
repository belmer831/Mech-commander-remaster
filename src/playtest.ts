import type Phaser from 'phaser';
import './playtest.css';

const endpoint='https://mech-playtest.brentelmer.chatgpt.site/api/events';
const key='mc-playtest-v1', prefix=key+'-pending-';
const labels=['Negative','Neutral','Happy','Excited'];
const prompts=['How do you rate its overall potential?','How do you rate the concept?','How did the pacing feel?','How do you rate the art?'];
type Member={device:string;invite:string};
type EventRow={id:string;device:string;session:string;time:number;build:string;step:string;answers?:number[]};
let member:Member|undefined, session='', last='', lastTime=0;
let waiting:string[]|undefined;
let queue:EventRow[]=[],sending=false,timer=0,backoff=2000;
const listeners=new EventTarget();
const validInvite=/^[a-zA-Z0-9_-]{32}$/;
export const inPlaytest=()=>!!member;

function remember(row:EventRow) {
  queue.push(row);
  try {localStorage.setItem(prefix+row.id,JSON.stringify(row))} catch { /* Session only. */ }
}
function pending(id:string) {
  try{return !!localStorage.getItem(prefix+id)}catch{return false}
}
function schedule(ms=350){
  if(timer||sending||!member||!queue.length)return;
  timer=window.setTimeout(()=>{timer=0; void flush()},ms);
}
async function flush(){
  if(!member||sending||!queue.length)return;
  clearTimeout(timer); timer=0;
  const rows=queue.slice(0,20);
  sending=true;
  const abort=new AbortController(), timeout=setTimeout(()=>abort.abort(),10000);
  try{
    const response=await fetch(endpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
      keepalive:true,signal:abort.signal,body:JSON.stringify({invite:member.invite,events:rows})});
    if(response.status!==204)throw Error('Not accepted');
    queue.splice(0,rows.length);
    for(const row of rows)try{localStorage.removeItem(prefix+row.id)}catch{}
    backoff=2000;
  }catch{backoff=Math.min(backoff*2,120000)}
  finally{
    clearTimeout(timeout);sending=false;listeners.dispatchEvent(new Event('sync'));
    schedule(backoff===2000?50:backoff);
  }
}
export function milestone(step:string,answers?:number[]) {
  if(!member){waiting?.push(step);return}
  if(!answers && last===step)return;
  if(!answers)last=step;
  const id=crypto.randomUUID();
  lastTime=Math.max(Date.now(),lastTime+1);
  remember({id,device:member.device,session,time:lastTime,build:import.meta.env.VITE_GAME_BUILD||'local',step,answers});
  if(answers)void flush(); else schedule();
  return id;
}
function join(m:Member) {
  member=m;session=crypto.randomUUID();
  try{
    localStorage.setItem(key,JSON.stringify(m));
    for(const k of Object.keys(localStorage))if(k.startsWith(prefix)){
      let e; try{e=JSON.parse(localStorage.getItem(k)!)}catch{continue}
      if(e?.device===m.device && k===prefix+e.id)queue.push(e);
    }
    queue.sort((a,b)=>a.time-b.time);
  }catch{}
  window.addEventListener('online',flush);
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)void flush()});
  milestone('open');
  waiting?.forEach(step=>milestone(step)); waiting=undefined;
}
function panel(game:Phaser.Game,title:string,body:string){
  const dialog=document.createElement('dialog');
  dialog.className='mc-survey';dialog.setAttribute('aria-labelledby','mc-feedback-title');
  dialog.innerHTML='<div class="mc-head"><small>MECH COMMANDER · PLAYTEST</small><h2 id="mc-feedback-title">'+title+'</h2></div>'+body;
  document.body.append(dialog);
  const running=!game.isPaused;
  if(running)game.pause();
  dialog.addEventListener('close',()=>{dialog.remove();if(running)game.resume()},{once:true});
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.showModal();
  return dialog;
}
export function setupPlaytest(getGame:()=>Phaser.Game) {
  const invite=new URLSearchParams(location.hash.slice(1)).get('playtest');
  if(invite)history.replaceState(history.state,'',location.pathname+location.search);
  if(!globalThis.crypto?.randomUUID)return;
  let prior:Member|undefined;
  try{prior=JSON.parse(localStorage.getItem(key)??'null')}catch{}
  if(prior?.device && validInvite.test(prior.invite) && (!invite || !validInvite.test(invite) || invite===prior.invite)){join(prior);return}
  if(!invite||!validInvite.test(invite))return;
  waiting=[];
  window.addEventListener('game-ready',()=>{
    const d=panel(getGame(),'Join the playtest?',`
      <p>Share the steps you reach, mission results, game build and times with the developer. A random ID links your progress and optional ratings on this browser across visits.</p>
      <p>You can stop sharing in Settings. Playing privately sends nothing.</p>
      <button data-join>Join playtest</button><button data-skip>Play privately</button>`);
    d.querySelector('[data-join]')!.addEventListener('click',()=>{
      join({device:prior?.device||crypto.randomUUID(),invite});
      d.close();
    });
    d.querySelector('[data-skip]')!.addEventListener('click',()=>d.close());
    d.addEventListener('close',()=>{waiting=undefined},{once:true});
  },{once:true});
}
function face(i:number) {
  const eyes=i===3?'<path d="M8 13l3-3 3 3m4 0 3-3 3 3"/>':'<circle cx="11" cy="12" r="1" /><circle cx="21" cy="12" r="1"/>';
  return '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14"/>'+eyes+
    '<path d="'+['M10 23Q16 16 22 23','M11 21H21','M10 19Q16 26 22 19','M9 18H23Q16 32 9 18Z'][i]+'"/></svg>';
}
export function feedback(game:Phaser.Game) {
  if(!member||document.querySelector('.mc-survey'))return;
  const d=panel(game,'Playtest feedback',`<button class="mc-close" aria-label="Close">×</button>
    <form>${prompts.map((q,k)=>`<fieldset><legend>${q}</legend><div class="mc-faces">${labels.map((s,i)=>
      `<label><input type="radio" name="q${k}" value="${i}" required><span>${face(i)}${s}</span></label>`).join('')}</div></fieldset>`).join('')}
    <button type="submit" disabled>Submit feedback</button></form>
    <p class="mc-status" role="status">Choose one face for each question.</p>
    <footer>Device ${member.device.slice(0,8).toUpperCase()} <button data-stop>Stop sharing</button></footer>`);
  const form=d.querySelector('form')!,submit=form.querySelector('button')!,status=d.querySelector('.mc-status')!;
  d.querySelector('.mc-close')!.addEventListener('click',()=>d.close());
  const stop=d.querySelector<HTMLButtonElement>('[data-stop]')!;
  stop.onclick=()=>{
    if(!stop.dataset.confirm){stop.dataset.confirm='yes';stop.textContent='Confirm stop';return}
    try{localStorage.removeItem(key);for(const k of Object.keys(localStorage))if(k.startsWith(prefix))localStorage.removeItem(k)}catch{}
    member=undefined;queue=[];clearTimeout(timer);d.close();
    const bay=game.scene.getScene('hangar') as Phaser.Scene & {renderHud():void};
    if(bay?.scene.isActive())bay.renderHud();
  };
  form.onchange=()=>{
    const count=form.querySelectorAll(':checked').length;
    submit.disabled=count<4;
    status.textContent=count===4?'Ready to submit.':count+' of 4 answered';
  };
  form.onsubmit=e=>{
    e.preventDefault();if(submit.disabled)return;
    const data=new FormData(form),answers=prompts.map((_,i)=>Number(data.get('q'+i)));
    const id=milestone('feedback',answers); if(!id)return;
    form.hidden=true; status.textContent='Sending feedback…';
    const done=document.createElement('button');done.textContent='Done';done.onclick=()=>d.close();status.after(done);
    const sync=()=>{
      if(!queue.some(row=>row.id===id)) status.textContent='Feedback received. Thank you for playing!';
      else status.textContent=pending(id)?'Saved on this device. We’ll retry when connected.':'Waiting for a connection. Keep the game open to retry.';
    };
    listeners.addEventListener('sync',sync);
    d.addEventListener('close',()=>listeners.removeEventListener('sync',sync),{once:true});
    done.focus();
  };
}
