import {PATCH_FRACTION} from '../../../src/campaign';
import {Rig} from '../../../src/hunter';
import {preloadHunter,renderer} from '../../../src/hunterRenderer';
import {bayAnchor,bayFrame,ground,bayPlacement,lens,rigScale} from '../../../src/discovery/bay';
import {braceWarden,recoveryState,recoveryYaw} from '../../../src/discovery/wardenRecovery';
import {rescueArmor} from '../../../src/crossing';
import {CHASSIS} from '../../../src/sim';
import {HARDPOINTS} from '../../../src/items';
import roomURL from '../../../src/assets/hangar/room.webp';
import hoistURL from '../../../src/assets/hangar/hoist.webp';
import portalURL from '../../../src/assets/hangar/portal.webp';
import pilotURL from '../../../src/assets/hangar/pilot.bin?url';

const canvas=document.querySelector('canvas')!, ctx=canvas.getContext('2d')!;
const pose=document.createElement('canvas'), surface=pose.getContext('2d')!;
const $=(s:string)=>document.querySelector<HTMLElement>(s)!;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const full=CHASSIS.Warden.parts, slots=HARDPOINTS.Warden.stock;
type Armor=typeof rescueArmor;
const parts=['ra','rl','t','ll','la'] as const;
const names=['R arm','R leg','Torso','L leg','L arm'];
const total=(a:Armor)=>parts.reduce((n,p)=>n+a[p],0);
const rebuild=(p:keyof Armor)=>Math.round(full[p]*PATCH_FRACTION);
const presets=[
  {key:'original',label:'Original pose',armor:rescueArmor},
  {key:'rescue',label:'After extraction',armor:rescueArmor},
  {key:'arm',label:'Right arm rebuilt',armor:{...rescueArmor,ra:rebuild('ra')}},
  {key:'partial',label:'Partial repairs',armor:{...rescueArmor,t:full.t,ra:rebuild('ra'),la:rebuild('la'),ll:rebuild('ll')}},
  {key:'full',label:'Fully repaired',armor:full}
];
const initial=presets.findIndex(p=>p.key===new URLSearchParams(location.search).get('stage'));
let armor:Armor={...rescueArmor};
let mode=1,view=0,yaw=0,paused=reduced,time=0,dirty=true;
const camera=[[0,259,562],[48,317,308],[18,114,290]];
let [cx,cy,span]=camera[0], turn=0, drag:number|undefined;
const views=Array.from(document.querySelectorAll('.view button:not(#motion)'));
function selectView(v:number) {
  view=v;views.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===v)));
  const base=bayPlacement('Medium').yaw;
  const state=mode===0?undefined:recoveryState(armor,full,time);
  const offset=v===1?.39:0;
  const target=v===0 ? recoveryYaw(base,state)-base :
    state?.rightSocket && !state.leftSocket ? -2*(base-Math.PI/4)-offset : offset;
  turn=yaw+Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw));
  if(!time)yaw=turn;
  dirty=true;
}
views.forEach((b,i)=>b.addEventListener('click',()=>selectView(i)));
const stats=parts.map((key,i)=>{
  const b=document.createElement('button'); b.className='stat';
  b.innerHTML=names[i]+'<b></b><i><em></em></i>';
  b.onclick=()=>{
    const hp=armor[key];
    armor[key]=hp===full[key] ? rescueArmor[key] : hp===0 ? rebuild(key) : full[key];
    mode=presets.findIndex(({armor:a},index)=>index!==0 && parts.every(p=>a[p]===armor[p]));
    update(); selectView(view);
  };
  $('.stats').append(b); return b;
});
function update() {
  document.querySelectorAll('.tabs button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)));
  $('.readout strong').textContent=presets[mode]?.label??'Custom repairs';
  $('.readout span').textContent=Math.round(total(armor)/total(full)*100)+'% armor';
  $('.readout span').style.color=mode===4?'#96dbba':'';
  stats.forEach((b,i)=>{
    const key=parts[i],hp=armor[key],max=full[key];
    b.classList.toggle('lost',!hp);
    const action=hp===max?'Reset to rescue state':hp?'Repair fully':'Rebuild to 30%';
    b.setAttribute('aria-label',names[i]+', '+hp+' of '+max+'. '+action);
    b.title=action;
    b.querySelector('b')!.textContent=hp+'/'+max;
    const bar=b.querySelector('em')!;
    bar.style.width=hp/max*100+'%';
    bar.style.backgroundColor=hp===max?'#96dbba':'';
  });
  dirty=true;
}
function setMode(index:number) {
  mode=index;
  armor={...presets[index].armor};
  update(); selectView(view);
}
document.querySelectorAll('.tabs button').forEach((b,i)=>b.addEventListener('click',()=>setMode(i)));
function play() {
  $('#motion').setAttribute('aria-label',paused?'Play animation':'Pause animation');
  $('#motion').innerHTML='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="'+(paused?'M6 4L20 12L6 20Z':'M5 4h5v16H5zM14 4h5v16h-5z')+'"/></svg>';
}
$('#motion').onclick=()=>{paused=!paused;play();};
setMode(initial===-1?1:initial);play();
canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{
  if(drag===undefined)return;
  yaw=turn=yaw-(e.clientX-drag)*.012;drag=e.clientX;dirty=true;
};
canvas.onlostpointercapture=()=>drag=undefined;
canvas.onkeydown=e=>{
  if (e.key==='ArrowRight'||e.key==='ArrowLeft'){turn+=e.key==='ArrowRight'?-.22:.22;dirty=true;e.preventDefault();}
};
const load=async(url:string)=>{const img=new Image();img.src=url;await img.decode();return img;};
async function start() {
  preloadHunter();
  const [room,portal,hoist,pilot]=await Promise.all([load(roomURL),load(portalURL),load(hoistURL),fetch(pilotURL).then(r=>r.arrayBuffer())]);
  for(let i=0;i<180 && !renderer();i++) await new Promise(r=>setTimeout(r,65));
  const model=renderer(); if(!model)throw Error('WebGL 2 is needed to display Warden.');
  const rig=new Rig(model), id=model.id, base=bayPlacement('Medium');
  $('#message').hidden=true;
  let last=0;
  function render(now:number) {
    const dt=Math.min(.12,(now-last)/1000);
    const recover=mode===0?undefined:recoveryState(armor,full,time);
    const [x,y,h]=camera[view];
    const targetY=y+(view===1?36*(1-(recover?.strain??0)):0);
    const moving=Math.abs(turn-yaw)>.002||Math.abs(cx-x)+Math.abs(cy-targetY)+Math.abs(span-h)>.4;
    if(!dirty && !moving && (paused || dt<.045)) {requestAnimationFrame(render);return;}
    if(!paused)time+=dt;
    dirty=false;last=now;
    const k=reduced?1:1-Math.exp(-dt*12);
    cx+=k*(x-cx);cy+=k*(targetY-cy);span+=k*(h-span);yaw+=k*(turn-yaw);
    const dpr=Math.min(2.5,devicePixelRatio);
    const w=Math.round(canvas.clientWidth*dpr),ch=Math.round(canvas.clientHeight*dpr);
    if(canvas.width!==w||canvas.height!==ch){canvas.width=w;canvas.height=ch;}
    const res=Math.min(1536,Math.max(1024,Math.round(w/64)*64));
    if(res!==pose.width)pose.width=pose.height=res;
    if(recover)recover.time=time;
    rig.reset();
    if(recover?.strain)braceWarden(rig,recover);else rig.clip('Hangar',(time*24)%120);
    rig.yaw(0,base.yaw+yaw);
    rig.local[9]+=base.side*Math.SQRT1_2;rig.local[11]+=base.side*Math.SQRT1_2;
    if(!armor.la)rig.hide(id.L_Shoulder);
    if(!armor.ra)rig.hide(id.R_Shoulder);
    rig.compose();
    if(!model!.draw(rig.world,surface,0,undefined,{slots,pilot,time:time+8,tint:mode===0?0xd8c8b8:0xffffff,recovery:recover})) {
      unavailable();return;
    }
    const scale=Math.max(.05,Math.min((ch-86*dpr)/span,w/(span*.87)));
    ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#0b0e10';ctx.fillRect(0,0,w,ch);
    ctx.translate(w/2-cx*scale,ch/2+cy*scale-16*dpr);ctx.scale(scale,scale);
    const top=-lens.deck-100;
    ctx.drawImage(room,-room.width/2,top);
    ctx.drawImage(hoist,-180+28*Math.cos(time*.28),212-lens.deck);
    const shadow=(x:number,y:number,w:number,h:number)=>{
      ctx.save();ctx.translate(x,y);ctx.scale(w,h);
      const grad=ctx.createRadialGradient(0,0,0,0,0,1);
      grad.addColorStop(0,'#06080bdb');grad.addColorStop(1,'#06080b00');ctx.fillStyle=grad;
      ctx.fillRect(-1,-1,2,2);ctx.restore();
    };
    shadow(18,0,191,21);shadow(-172,5,27,5);
    for(const j of [id.L_Ankle,id.R_Ankle]){
      const m=rig.world, p=j*16;
      const a=ground((m[p+12]+m[p+14])*Math.SQRT1_2,(m[p+14]-m[p+12])*Math.SQRT1_2,rigScale);
      shadow(a.x,a.y,92,11);
    }
    ctx.drawImage(pose,-bayFrame*rigScale/2,-bayAnchor*rigScale,bayFrame*rigScale,bayFrame*rigScale);
    ctx.drawImage(portal,-portal.width/2,top);
    if(w>scale*950){
      const g=ctx.createLinearGradient(-600,0,600,0);
      g.addColorStop(0,'#0b0e10');g.addColorStop(.2,'#0b0e1000');g.addColorStop(.8,'#0b0e1000');g.addColorStop(1,'#0b0e10');
      ctx.fillStyle=g;ctx.fillRect(-655,top,1310,1300);
    }
    requestAnimationFrame(render);
  }
  new ResizeObserver(()=>dirty=true).observe(canvas);
  requestAnimationFrame(render);
}
function unavailable(){
  $('#message').hidden=false;
  $('#message').textContent='The 3D viewer needs WebGL 2. Try opening this page in your browser.';
  $('.guide').hidden=true;
}
start().catch(unavailable);
