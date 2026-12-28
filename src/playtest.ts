import type Phaser from 'phaser';
import './playtest.css';
import { loadStars } from './tutorials';
import { campaign } from './campaign';

const endpoint='https://mech-playtest.brentelmer.chatgpt.site/api/events';
const key='mc-playtest-v1', prefix=key+'-pending-';
const labels=['Negative','Neutral','Happy','Excited'];
const prompts=['How do you rate its overall potential?','How do you rate the concept?','How did the pacing feel?','How do you rate the art?'];
type Member={device:string;invite?:string};
type Progress={steps:string[];savedWin:boolean};
type EventRow={comment?:string;progress?:Progress;id:string;device:string;session:string;time:number;build:string;step:string;answers?:number[]};
let member:Member|undefined, session='', last='', lastTime=0;
let waiting:string[]|undefined;
let queue:EventRow[]=[],sending=false,timer=0,backoff=2000;
const listeners=new EventTarget();
const validInvite=/^[a-zA-Z0-9_-]{32}$/;


// Keep recent campaign milestones on this device, without dates or identifiers.
// Normal play only shares them if the player submits the form with progress.
const progressKey='mc-campaign-steps-v1';
let steps:string[]=[];
function noteStep(step:string){
  if(step==='reset')steps=[];
  if(steps[steps.length-1]===step)return;
  steps.push(step);
  if(steps.length>64)steps.shift();
  try{localStorage.setItem(progressKey,JSON.stringify(steps))}catch{}
}
function snapshot():Progress{
  return {steps:steps.slice(),savedWin:!!(loadStars().tut0||campaign().s3Banked)};
}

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
  // Keep free text in its own request, including on offline retries.
  const nextSurvey=queue.findIndex(e=>e.step==='feedback');
  const rows=queue.slice(0,member.invite&&nextSurvey!==0?Math.min(20,nextSurvey<0?20:nextSurvey):1);
  const payload=member.invite?{invite:member.invite,events:rows}:{mode:'survey',events:rows};
  sending=true;
  const abort=new AbortController(), timeout=setTimeout(()=>abort.abort(),10000);
  try{
    const response=await fetch(endpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
      keepalive:true,signal:abort.signal,body:JSON.stringify(payload)});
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
export function milestone(step:string,answers?:number[],comment?:string,progress?:Progress) {
  if(!answers && step!=='open')noteStep(step);
  if(!member){waiting?.push(step);return}
  return sendStep(step,answers,comment,progress);
}
function sendStep(step:string,answers?:number[],comment?:string,progress?:Progress){
  if(!member)return;
  if(!member.invite && step!=='feedback')return;
  if(!answers && last===step)return;
  if(!answers)last=step;
  const id=crypto.randomUUID();
  lastTime=Math.max(Date.now(),lastTime+1);
  remember({id,device:member.device,session,time:lastTime,build:import.meta.env.VITE_GAME_BUILD||'local',step,answers,comment,progress});
  if(answers)void flush(); else schedule();
  return id;
}
function activate(m:Member) {
  member=m;session=crypto.randomUUID();
  try{
    localStorage.setItem(key,JSON.stringify(m));
    for(const k of Object.keys(localStorage))if(k.startsWith(prefix)){
      let e; try{e=JSON.parse(localStorage.getItem(k)!)}catch{continue}
      if(e?.device===m.device && k===prefix+e.id && (m.invite || e.step==='feedback'))queue.push(e);
    }
    queue.sort((a,b)=>a.time-b.time);
  }catch{}
  window.addEventListener('online',flush);
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)void flush()});
  if(m.invite)milestone('open'); else schedule();
  const startup=waiting;waiting=undefined;
  if(startup){
    // These steps are already in the local history.
    for(const step of startup)sendStep(step);
  }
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
  try{
    const saved=JSON.parse(localStorage.getItem(progressKey)??'[]');
    if(Array.isArray(saved))steps=saved.filter(s=>typeof s==='string'&&/^[a-zA-Z0-9.]{1,20}$/.test(s)).slice(-64);
  }catch{}
  let prior:Member|undefined;
  try{prior=JSON.parse(localStorage.getItem(key)??'null')}catch{}
  if(prior?.device && (prior.invite===undefined || validInvite.test(prior.invite))
    && (!invite || !validInvite.test(invite) || invite===prior.invite)){activate(prior);return}
  if(!invite||!validInvite.test(invite))return;
  waiting=[];
  window.addEventListener('game-ready',()=>{
    const d=panel(getGame(),'Join the playtest?',`
      <p>Share the steps you reach, mission results, game build and times with the developer. A random ID links your progress and optional ratings on this browser across visits.</p>
      <p>You can stop sharing in Settings. Playing privately keeps your progress on this device.</p>
      <button data-join>Join playtest</button><button data-skip>Play privately</button>`);
    d.querySelector('[data-join]')!.addEventListener('click',()=>{
      activate({device:prior?.device||crypto.randomUUID(),invite});
      d.close();
    });
    d.querySelector('[data-skip]')!.addEventListener('click',()=>d.close());
    d.addEventListener('close',()=>{
      waiting=undefined;
      if(!member && prior?.device && prior.invite===undefined)activate(prior);
    },{once:true});
  },{once:true});
}
function face(i:number) {
  const eyes=i===3?'<path d="M8 13l3-3 3 3m4 0 3-3 3 3"/>':'<circle cx="11" cy="12" r="1" /><circle cx="21" cy="12" r="1"/>';
  return '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14"/>'+eyes+
    '<path d="'+['M10 23Q16 16 22 23','M11 21H21','M10 19Q16 26 22 19','M9 18H23Q16 32 9 18Z'][i]+'"/></svg>';
}
export function feedback(game:Phaser.Game) {
  if(document.querySelector('.mc-survey'))return;
  const d=panel(game,'Playtest feedback',`<button class="mc-close" aria-label="Close">×</button>
    <form>${prompts.map((q,k)=>`<fieldset><legend>${q}</legend><div class="mc-faces">${labels.map((s,i)=>
      `<label><input type="radio" name="q${k}" value="${i}" required><span>${face(i)}${s}</span></label>`).join('')}</div></fieldset>`).join('')}
    <label class="mc-note">Comments <small>Optional</small>
      <textarea name="comment" rows="3" maxlength="1200" placeholder="What stood out? What would you change?"></textarea>
    </label>
    ${member?.invite?'':'<label class="mc-share"><input type="checkbox" name="share" checked>Include recent steps and First Contact completion</label>'}
    <button type="submit" disabled>${member?.invite?'Submit feedback':'Submit with progress'}</button></form>
    <p class="mc-status" role="status">Choose one face for each question.</p>
    ${member?.invite?`<footer>Device ${member.device.slice(0,8).toUpperCase()} <button data-stop>Stop sharing</button></footer>`
      :'<footer>Includes ratings, comment, time, build and a random browser ID. Please leave out personal details.</footer>'}`);
  const form=d.querySelector('form')!,submit=form.querySelector('button')!,status=d.querySelector('.mc-status')!;
  d.querySelector('.mc-close')!.addEventListener('click',()=>d.close());
  const stop=d.querySelector<HTMLButtonElement>('[data-stop]');
  if(stop)stop.onclick=()=>{
    if(!stop.dataset.confirm){stop.dataset.confirm='yes';stop.textContent='Confirm stop';return}
    try{localStorage.removeItem(key);for(const k of Object.keys(localStorage))if(k.startsWith(prefix))localStorage.removeItem(k)}catch{}
    member=undefined;queue=[];clearTimeout(timer);timer=0;d.close();
    const bay=game.scene.getScene('hangar') as Phaser.Scene & {renderHud():void};
    if(bay?.scene.isActive())bay.renderHud();
  };
  form.onchange=()=>{
    const count=form.querySelectorAll('input[type=radio]:checked').length;
    submit.textContent=form.querySelector('[name=share]:checked')?'Submit with progress':'Submit feedback';
    submit.disabled=count<4;
    status.textContent=count===4?'Ready to submit.':count+' of 4 answered';
  };
  form.onsubmit=e=>{
    e.preventDefault();if(submit.disabled)return;
    const data=new FormData(form),answers=prompts.map((_,i)=>Number(data.get('q'+i)));
    // Opening or dismissing the public survey creates no identifier.
    if(!member)activate({device:crypto.randomUUID()});
    const comment=String(data.get('comment')??'').trim()||undefined;
    const summary=data.has('share')?snapshot():undefined;
    const id=milestone('feedback',answers,comment,summary); if(!id)return;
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
