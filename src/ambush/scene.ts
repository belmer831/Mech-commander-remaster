import {type Sim,type Unit,chargeFraction,PING} from '../sim';
import {tile as U,W,H,mint,sky,red,cream,gold,ink,line,circle,box,label,mech,terrain,trans,patrol} from './art';
import {cols,rows} from './field';
import type {Mark} from './guide';
import type {ContactReport} from './rehearsal';

const pane=(id:string)=>document.getElementById(id)!;
const map=pane('map');
pane('base').innerHTML=terrain();
const stamp=(x:number,y:number,name:string,c:string)=>{
  const w=name.length*15.8+26;
  return trans(Math.max(w/2+3,Math.min(W-w/2-3,x)),Math.max(22,y),
    box(-w/2,-20,w,40,ink,5,c)+label(0,9,name,c,25));
};
// Keep combat labels small and offset them away from the unit under lock.
const badge=(x:number,y:number,t:string,c:string,scale=.75)=>
  trans(x,y,'<g transform="scale('+scale+')">'+trans(-180,-60,stamp(180,60,t,c))+'</g>');
const point=(u:{x:number;y:number})=>U*u.x+' '+U*u.y;
const path=(u:Unit)=>'M'+point(u)+u.path.map(p=>'L'+point(p)).join(' ');
const reveal=()=>[0,1,2].map(patrol).join('');
const markers=reveal();
const view=(x:number,y:number,z:number)=>{
  const w=W/z,h=H/z;
  map.setAttribute('viewBox',[Math.max(0,Math.min(W-w,x-w/2)),Math.max(0,Math.min(H-h,y-h/2)),w,h].join(' '));
};
function tiles(s:Sim,test:(i:number,x:number,y:number)=>boolean){
  let d='';
  for(let y=0;y<rows;y++){
    let from=-1;
    for(let x=0;x<=cols;x++){
      const on=x<cols&&test(y*cols+x,x,y);
      if(on&&from<0)from=x;
      if(!on&&from>=0){
        const a=(x-from)*U;
        d+='M'+(from*U)+' '+(y*U)+'h'+a+'v24h-'+a+'Z';from=-1;
      }
    }
  }
  return d;
}
let flashes:{until:number;svg:string;rear?:boolean}[]=[];
export function resetScene(){flashes=[];view(W/2,H/2,1)}
export function record(s:Sim){
  for(const e of s.events){
    if(e.e==='beam' && (e.team==='player'||s.vis[Math.floor(e.y1)*cols+Math.floor(e.x1)]||s.vis[Math.floor(e.y2)*cols+Math.floor(e.x2)])){
      const d='M'+e.x1*U+' '+e.y1*U+'L'+e.x2*U+' '+e.y2*U;
      flashes.push({until:s.time+(e.particle?.42:.27),svg:line(d,e.team==='player'?mint:red,e.particle?18:8,'',.58)+line(d,'#fff6be',e.particle?6:2.6)});
    }
    if(e.e==='impact'&&s.vis[Math.floor(e.y)*cols+Math.floor(e.x)])
      flashes.push({until:s.time+.18,svg:circle(e.x*U,e.y*U,9,cream,'#f6ae60')});
    if(e.e==='rear'&&e.ambush&&e.u.team==='enemy'){
      flashes=flashes.filter(f=>!f.rear);
      flashes.push({until:s.time+1.25,rear:true,svg:badge(e.u.x*U,e.u.y*U+61,'REAR ×2.5',gold)});
    }
    if(e.e==='death'&&(e.u.gone||e.u.team==='player'))
      flashes.push({until:s.time+.56,svg:circle(e.u.x*U,e.u.y*U,35,gold,'#f59f5a77',4)});
  }
  flashes=flashes.filter(f=>f.until>s.time);
}
// The flyover draws a separate survey layer. It cannot set contact history,
// spend a ping or allow players to fire at reports from the briefing.
export function paint(s:Sim,fly:number,selected:Unit|undefined,aim:string,paused:boolean,mark:Mark|undefined,zoom:number,report:ContactReport){
  const overview=fly<0,playing=fly>=1,sweep=Math.max(0,Math.min(1,(fly-.82)/.18));
  const visible=(u:Unit)=>u.team==='player'||s.playerSees.has(u)||(!playing&&u.y/rows>=sweep);
  if(!overview&&!playing){
    const stops=[[0,432,468,1],[.10,150,437,2.25],[.22,150,453,2.25],[.37,710,435,2.25],
      [.48,710,449,2.25],[.63,400,190,2.4],[.76,410,244,2.2],[.84,432,468,1],[1,432,468,1]];
    const i=stops.findIndex(t=>t[0]>fly),a=stops[i-1],b=stops[i],f=.5-.5*Math.cos(Math.PI*(fly-a[0])/(b[0]-a[0]));
    const mix=(n:number)=>a[n]+(b[n]-a[n])*f;
    view(mix(1),mix(2),mix(3));
  }else view(19.5*U,21*U,zoom);
  // Give the target enough touch area even when viewing the complete yard.
  const ring=mark?.radius??0;
  const radius=25/Math.sqrt(zoom),accent='#ffd25d';
  const isSelf=mark&&selected&&Math.hypot(selected.x-mark.at[0],selected.y-mark.at[1])<1.9;
  if(mark){
    const off=isSelf?radius*2.45:0;
    pane('marker').innerHTML=trans(mark.at[0]*U,mark.at[1]*U,
      (ring?circle(0,0,ring*U,sky,'#75c8ed2a',2.4):'')+
      '<g class="beacon">'+circle(off,0,radius+9,accent,'none',2.5)+'</g>'+
      (isSelf?line('M0 0h'+off,accent,3):'')+
      circle(off,0,radius,ink,accent,3)+label(off,radius*.38,mark.id,ink,radius*1.1));
  }else pane('marker').innerHTML='';
  let g='',units='',fx='';
  if(!playing)g+='<g opacity="'+(1-sweep)+'">'+markers+'</g>';
  if(sweep>0){
    g+='<path d="'+tiles(s,(i,_x,y)=>!s.vis[i]&&y<rows*sweep)+'" fill="#030c14" opacity=".65"/>';
    if(!playing)g+=line('M0 '+H*sweep+'H864',sky,3,'',.75);
  }
  if(playing){
    for(const [id,p] of s.lastSeen)if(p.lostAt!==undefined&&!s.pips.has(id)){
      g+=trans(p.x*U,p.y*U,circle(0,0,14,'#ad9182')+label(0,7,'?','#d5ab94',20));
    }
    for(const p of s.pings)g+=circle(p.x*U,p.y*U,PING.r*U,mint,'#60eac319',2);
    for(const [id,p] of s.pips)if(!s.enemies.some(e=>e.id===id&&s.playerSees.has(e))){
      g+=trans(p.x*U,p.y*U,'<path d="M0 -11L11 0L0 11L-11 0Z" stroke="'+red+'" stroke-width="3" fill="'+(s.time-p.t<.21?red:ink)+'"/>');
    }
    if(paused)for(const e of s.playerSees)if(e.alive){
      const d=tiles(s,(i,x,y)=>!s.map.blocked[i]&&!!s.vis[i]&&s.observes(e,{x:x+.5,y:y+.5}));
      g+='<path d="'+d+'" fill="#ff6047" opacity=".21"/>';
    }
    for(const sm of s.smokes){
      const x=sm.x*U,y=sm.y*U;
      g+='<g opacity="'+Math.min(1,sm.t*2)+'">';
      g+=circle(x,y,sm.r*U,'#bbdcea','#b3d3df60',2.5);
      g+='<circle cx="'+x+'" cy="'+y+'" r="'+(sm.r*U+4)+'" stroke="'+sky+'" fill="none" stroke-width="4" pathLength="12" stroke-dasharray="'+sm.t+' 12" transform="rotate(-90 '+x+' '+y+')"/>';
      for(let i=0;i<10;i++)g+=circle((sm.x+Math.sin(i*2.38)*1.2)*U,(sm.y+Math.cos(i*2.38)*1.2)*U,22,'none','#c4d5d83a');
      g+='</g>';
      if(report.first>=0)fx+=badge(Math.max(74,x-131),y+18,'SMOKE '+Math.ceil(sm.t)+'s',sky,.7);
    }
    for(const u of s.player)if(u.alive&&u.path.length){
      const end=u.path[u.path.length-1];
      g+=line(path(u),mint,3,'7 5')+circle(end.x*U,end.y*U,8,mint,ink,3);
    }
    if(selected&&!isSelf){
      g+=circle(selected.x*U,selected.y*U,31,mint,'#69f0bd1f',3);
      if(aim==='ability')g+=circle(selected.x*U,selected.y*U,8*U,sky,'#74d8ff17');
    }
    for(const enemy of s.playerSees)if(enemy.alive){
      const weapon=enemy.weapons.find(w=>w.charge);
      const t=s.player.find(u=>u.id===weapon?.charge?.target)??enemy.aim??enemy.target;
      if(t?.alive&&(weapon||enemy.spotted?.includes(t.id))){
        const d='M'+point(enemy)+'L'+point(t);
        g+=line(d,red,weapon?6:2,weapon?'':'5 5');
        if(weapon)g+=line(d,'#fff1cc',1.7);
        if(weapon){
          const f=chargeFraction(weapon,s.tick);
          const side=enemy.x>6?-1:1;
          fx+=circle(t.x*U,t.y*U,23+(1-f)*25,red,'none',4)+
            badge(enemy.x*U+side*121,enemy.y*U-9,'PC-14 '+((1-f)*1.5).toFixed(1)+'s',red);
        }
      }
    }
  }
  for(const u of s.units){
    if(!u.alive){if(u.gone||u.team==='player')g+=trans(u.x*U,u.y*U,line('M-10 -10L10 10M10 -10L-10 10','#899093',5));continue}
    if(!visible(u))continue;
    const x=u.x*U,y=u.y*U,c=u.team==='player'?mint:red;
    const height=u.jump?Math.sin(Math.PI*u.jump.t/u.jump.dur):0;
    if(u.jump)g+=circle(x,y,22,sky,ink,2);
    let body=mech(u.name,u.torso,1.21+height*.5);
    if(playing){
      if(zoom>1.4&&u.team==='player'&&u.name[0]!==mark?.id){
        const shift=u.name==='Kestrel'?47:u.name==='Bastion'?43:-43;
        if(u.y<24 || u.name!=='Kestrel')body+=trans(shift,0,circle(0,0,13,mint,ink,1.8)+label(0,7,u.name[0],mint,19));
      }
      body+=box(-22,-38,44,6,ink,1)+box(-22,-38,44*u.hp/u.maxHp,6,c,1);
      if(u.overloadUntil||u.shutdown)body+=circle(0,0,25,gold,'#ffcc7730',3);
    }
    units+=trans(x,y,body);
    if(!playing&&u.team==='enemy')units+=stamp(x,y-(u.name==='Warlord'?62:55),u.name,red);
  }
  if(!playing){
    if(overview||fly>.79)units+=stamp(444,766,'DROP ZONE',mint);
  }else{
    for(const p of s.projs)if(p.delay<=0&&(p.team==='player'||s.vis[Math.floor(p.y)*cols+Math.floor(p.x)])){
      const rocket=p.kind==='missile',x=p.x*U,y=p.y*U;
      const a=Math.atan2(p.y-p.py,p.x-p.px);
      fx+=line('M'+x+' '+y+'l'+(-Math.cos(a)*(rocket?24:14))+' '+(-Math.sin(a)*(rocket?24:14)),p.team==='player'?cream:red,3,'',.7)+circle(x,y,rocket?4:3,'none',cream);
    }
    fx+=flashes.map(f=>f.svg).join('');
  }
  pane('intel').innerHTML=g;pane('actors').innerHTML=units;pane('effects').innerHTML=fx;
}
