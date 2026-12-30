export function renderReport(root,d,portraits){
const $=s=>root.querySelector(s);
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const add=hs=>hs.reduce((s,h)=>s+h[5],0);
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const icon=(body,c='')=>'<svg class="ico '+c+'" aria-hidden="true" viewBox="0 0 24 24">'+body+'</svg>';
const closeIcon=icon('<path d="M5 5l14 14M19 5 5 19"/>');
const strikeIcon=icon('<path d="M3 12h17m-7-6 7 6-7 6"/>');
const crossing=d.grade.id==='tut1';
const weaponStyles = {
 energy:{color:'#8de3ff',art:'<path d="M3 14 14 3l4 4L7 18ZM5 12l4 4M12 20l9-9M17 20l4-4M3 5l3 3M7 2v2M2 9h2"/>'},
 missile:{color:'#ff9cc1',art:'<path d="m5 13 7-7q3-3 9-3 0 6-3 9l-7 7-6-6ZM12 6l6 6M6 12H2l5-5h4M12 18v4l5-5v-4M3 21l4-4M2 17l2-2m3 7 2-2"/>'},
 ballistic:{color:'#b3e298',art:'<path d="m3 15 5 5L21 7l-5-5ZM6 12l5 5M14 4l5 5M2 18l4 4"/>'}
};
const jump={id:'jump',name:'Jump impact',owner:'Kestrel',color:'#ffc260',art:'<path d="M6 3h12v7l-6 4-6-4zM3 8l-1 4 5 5m14-9 1 4-5 5M3 21l9-3 9 3M9 7h6"/>'};
// Group matching arms together, but keep different refits on the same mech distinct.
const key=(owner,id)=>owner+'-'+id;
const weaponOf=h=>h[7]?null:h[6]==='jump'?'jump':h[9]?key(h[3],h[9]):'other';
const buckets=[];
for(const w of d.weapons){
 const id=key(w.owner,w.id);
 if(!w.id||buckets.some(b=>b.id===id))continue;
 const style=weaponStyles[w.kind];
 const color=buckets.some(b=>b.color===style.color)?['#c5afff','#ffd5a9','#8fe4af'][buckets.length%3]:style.color;
 const twin=d.weapons.filter(o=>o.id===w.id&&o.owner===w.owner).length===2;
 const name=twin&&w.id==='las'?'Twin lasers':twin&&w.id==='drum'?'Twin drum cannons':w.name;
 buckets.push({art:style.art,color,id,name,owner:w.owner});
}
buckets.push(jump);
if(d.hits.some(h=>weaponOf(h)==='other'))buckets.push({...weaponStyles.ballistic,id:'other',owner:'Squad',name:'Other damage'});
const mechs=Object.keys(d.paths);
const out=d.hits.filter(h=>!h[7]),inc=d.hits.filter(h=>h[7]),given=add(out),received=add(inc);
const rear=add(out.filter(h=>h[6]==='behind')),pct=n=>Math.round(n*100/(given||1))+'%';
const ratio=d.grade.perfect?'∞×':d.grade.ratio.toFixed(1)+'×';
const summary=()=>{
 $('#ratio').textContent=ratio;
 $('#goal').innerHTML=(d.grade.ratio>=d.target?icon('<path d="m4 12 5 5L20 6"/>'):'')+'Target '+d.target.toFixed(1)+'×';
 $('#dealt').textContent=fmt(given);$('#taken').textContent=fmt(received);
 $('#clock').textContent=clock(d.duration);
 $('#rear').textContent=fmt(rear);
 $('#rear-share').textContent=pct(rear);
 $('#other').textContent=fmt(given-rear);
 $('#other-share').textContent=' · '+pct(given-rear);
 $('#rear-fill').style.width=rear/(given||1)*100+'%';
 $('#duration').innerHTML=icon('<circle cx="12" cy="13" r="8"/><path d="M12 8v5l3 2M10 2h4"/>')+clock(d.duration);
 const grade=d.grade;
 $('#target').textContent=d.target.toFixed(1)+'×';
 $('#loss').textContent=grade.lesson.v;
 $('#found').innerHTML=grade.salvage+' <span>/ '+grade.salvageMax+'</span>';
 $('.loot-bar i').style.width=100*grade.salvage/(grade.salvageMax||1)+'%';
 $('#grade-ratio').textContent=ratio;
 root.querySelectorAll('.criterion').forEach((el,i)=>{el.classList.toggle('missed',!grade.stars[i]);el.insertAdjacentHTML('afterbegin',grade.stars[i]?icon('<path d="m4 12 5 5L20 6"/>'):closeIcon)});
 $('#select-enemy').innerHTML='<option value="all">All enemies</option>'+d.foes.map(e=>'<option value="'+e.id+'">'+enemyLabel(e)+'</option>').join('');
 $('#select-enemy').onchange=ev=>{hostile=ev.target.value;render()};

 $('.recap').innerHTML='<p>Damage ratio<b>'+ratio+'</b></p><p class="dealt">Dealt<b>'+fmt(given)+'</b></p><p class="taken">Taken<b>'+fmt(received)+'</b></p>';
};
let unit='Squad',weapon='',taken=received>0,by='mech',clusters=[],selected=0;
const xy=crossing?(x,y,z=0)=>[245+(x-y)*6.45,33+(x+y)*4-z]
                 :(x,y,z=0)=>[217+(x-y)*6.9,29+(x+y)*4-z];
const rnd=p=>p.map(a=>+a.toFixed(2)),pt=(...x)=>rnd(xy(...x)).join(',');
function shape(x,y,w=1,h=1,z=0){return [pt(x,y,z),pt(x+w,y,z),pt(x+w,y+h,z),pt(x,y+h,z)].join(' ')}
function slab(x,y,w,h,z,top,edge){
return '<polygon points="'+shape(x,y,w,h)+'" fill="#0b151b"/><polygon points="'+[pt(x,y+h),pt(x+w,y+h),pt(x+w,y),pt(x+w,y,z),pt(x+w,y+h,z),pt(x,y+h,z)].join(' ')+'" fill="#243942" stroke="'+edge+'" stroke-width=".65"/><polygon points="'+shape(x,y,w,h,z)+'" fill="'+top+'" stroke="'+edge+'" stroke-width=".8"/>'}
const area=new Set(d.cells.map(c=>c.join(',')));
let map='<g fill="#1e3945" stroke="#436370" stroke-width=".54">'+d.cells.map(c=>'<polygon points="'+shape(...c)+'"/>').join('')+'</g>';
let edges='';
for(const [x,y] of d.cells){for(const [a,b,i,j,m,n] of [[0,-1,0,0,1,0],[-1,0,0,0,0,1],[0,1,0,1,1,1],[1,0,1,0,1,1]])if(!area.has((x+a)+','+(y+b)))edges+='M'+pt(x+i,y+j)+'L'+pt(x+m,y+n)}
map+='<path d="'+edges+'" stroke="#799eab" stroke-width="1.35" fill="none"/>';
for(const q of d.zones)map+='<polygon points="'+shape(q.x,q.y,2,2)+'" fill="#293f49" stroke="#77959d" stroke-width="1"/>';
for(const r of d.rocks)map+=slab(r.x,r.y,.95,.95,3,'#304650','#54717a');
for(const q of d.walls)map+=slab(q.x,q.y,1,1,q.h===2?5:2,q.h===2?'#75919a':'#44616a',q.h===2?'#acc4c5':'#90aab2');
for(const q of d.bld)map+=slab(q.x,q.y,q.w,q.d,9,'#4a6470','#8ca5a9');
function label(text,x,y,ax,ay,align='start'){const [a,b]=xy(ax,ay);return '<path d="M'+a+' '+b+' L'+(align==='start'?x-5:x+5)+' '+(y-3)+'" stroke="#819ba5" stroke-width=".7" fill="none"/><text x="'+x+'" y="'+y+'" font-size="13" text-anchor="'+align+'" font-family="S3Label,monospace" fill="#c0d4db">'+text+'</text>'}
if(crossing){
 map+='<polygon points="'+shape(3,8,4,3)+'" fill="#6b9ba5" fill-opacity=".28" stroke="#99bdc9"/>';
 const [cx,cy]=xy(6.5,28.4);
 map+='<ellipse cx="'+cx+'" cy="'+cy+'" rx="16" ry="10" fill="#14252e" stroke="#a8cccb" stroke-dasharray="3 2"/>';
 map+=label('RUINS',314,25,6.15,3.5)+label('BRIDGE',137,53,5,9.5,'end');
 map+=label('DEPOT',82,96,4.55,19.8,'end')+label('PAD',45,201,6.5,28.4,'end');
}else{
 map+='<polygon points="'+shape(11.8,13.8,2.4,2.4)+'" fill="#14252e" stroke="#96afb2" stroke-width="1" stroke-dasharray="2 1"/>';
 map+=label('GATE A',98,49,-1,10,'end')+label('LIFT',284,222,13,15)+label('WALL',148,28,4,9.5,'end');
 map+=slab(19.28,14.78,1.44,1.44,3,'#476574','#b0c5ca')+label('TURRET',313,194,20,15.5);
}
const allyColors={Kestrel:'#69f3c7',Bastion:'#ffcc61',Warden:'#9ccaff'};
const enemyColor='#e6a6ff';
const moved=d.foes.filter(f=>f.path.length>1).length;
const routes={...Object.fromEntries(mechs.map(m=>[m,true])),enemies:false};
let hostile='all';
const enemyLabel=f=>{
 const others=d.foes.filter(m=>m.name===f.name);
 return f.name+(others.length>1?' '+(others.indexOf(f)+1):'')+(f.path.length===1?' · stationary':'');
};
function routeLine(samples,color,enemy=false,emphasis=true){
 const opacity=emphasis?1:.56;
 // Use a fine, constant screen-space stroke, even on short portrait displays.
 const width=enemy?(emphasis?1.15:1):1.25;
 const points=samples.map(p=>xy(p[1],p[2]));
 const [x,y]=points[0], [tx,ty]=points.at(-1);
 let s='<g opacity="'+opacity+'" stroke-linecap="round" stroke-linejoin="round">';
 if(points.length===1){
  return s+'<path transform="translate('+x+' '+y+')" d="M0-4.25 4.25 0 0 4.25 -4.25 0Z" fill="#17222e" stroke="'+color+'" stroke-width="1.35"/><circle cx="'+x+'" cy="'+y+'" r="1.35" fill="'+color+'"/></g>';
 }
 const strokes=['',''];
 let prev=-1;
 const cumulative=[0];
 for(let i=1;i<samples.length;i++){
  const kind=Number(!!(samples[i][3]||samples[i-1][3]));
  if(kind!==prev)strokes[kind]+='M'+rnd(points[i-1]);
  strokes[kind]+='L'+rnd(points[i]);
  prev=kind;
  cumulative.push(cumulative[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
 }
 for(const [k,path] of strokes.entries()){
  if(!path)continue;
  const dash=enemy?'stroke-dasharray="5 3"':k?'stroke-dasharray=".6 4"':'';
  s+='<path d="'+path+'" stroke="#081519" vector-effect="non-scaling-stroke" stroke-width="'+(width+1.15)+'" fill="none" opacity=".8"/><path vector-effect="non-scaling-stroke" d="'+path+'" stroke="'+color+'" stroke-width="'+width+'" fill="none" '+dash+'/>';
 }
 const len=cumulative.at(-1),arrows=len>18?Math.max(1,Math.round(len/94)):0;
 for(let i=0;i<arrows;i++){
  const u=cumulative.findIndex(v=>v>=len*(i+.47)/arrows);
  const [cx,cy]=points[u],[a,b]=points[Math.max(0,u-3)];
  const rotate=Math.atan2(cy-b,cx-a)*180/Math.PI;
  const arrow='<path vector-effect="non-scaling-stroke" transform="translate('+cx+' '+cy+') rotate('+rotate+')" d="M-2.8-3.1 1.6 0-2.8 3.1" fill="none"';
  s+=arrow+' stroke="#091820" stroke-width="2.6"/>'+arrow+' stroke="'+color+'" stroke-width="1.35"/>';
 }
 s+='<circle cx="'+x+'" cy="'+y+'" r="'+(enemy?2.3:3.1)+'" fill="#101e24" stroke="'+color+'" stroke-width="1.5"/>';
 s+=enemy?'<path transform="translate('+tx+' '+ty+')" d="m-2.6-2.6 5.2 5.2m-5.2 0 5.2-5.2" stroke="'+color+'" stroke-width="1.5"/>':'<rect x="'+(tx-2.9)+'" y="'+(ty-2.9)+'" width="5.8" height="5.8" fill="'+color+'" stroke="#102029" stroke-width=".9"/>';
 return s+'</g>';
}
function trail(focus=clusters[selected]){
 let paths='';
 const all=hostile==='all';
 const active=new Set(focus.hits.map(h=>h[8]));
 if(routes.enemies){
  for(const e of d.foes.filter(o=>all||String(o.id)===hostile).sort((a,b)=>Number(active.has(a.id))-Number(active.has(b.id)))){
   paths+=routeLine(e.path,enemyColor,true,!all||active.has(e.id));
  }
 }
 for(const m of mechs)if(routes[m])paths+=routeLine(d.paths[m],allyColors[m],false,!routes.enemies||all);
 return paths;
}
function matchRoute(){
 for(const m of mechs)routes[m]=unit==='Squad'||unit===m;
}
function routeKey(name){
 for(const btn of root.querySelectorAll('[data-route]'))btn.setAttribute('aria-pressed',routes[btn.dataset.route]);
 const chip=$('#clear');
 chip.hidden=unit==='Squad';
 $('#battle-title').hidden=!chip.hidden;
 chip.innerHTML=name+closeIcon;
 chip.setAttribute('aria-label','Clear '+name+' filter');
 $('#opponent').hidden=!routes.enemies;
 $('#select-enemy').value=hostile;
 const enemy=d.foes.find(e=>String(e.id)===hostile);
 $('#path-hint').textContent=!enemy?moved+' moved · '+(d.foes.length-moved)+' stationary':enemy.path.length===1?'Held position':clock(enemy.path[0][0])+'–'+clock(enemy.path.at(-1)[0]);
}
function groups(hits){
 const gr=[];
 for(const h of hits){const a=gr.find(g=>Math.hypot(g.x-h[1],g.y-h[2])<2.7);
 if(!a)gr.push({x:h[1],y:h[2],v:h[5],hits:[h]});else{a.x=(a.x*a.v+h[1]*h[5])/(a.v+h[5]);a.y=(a.y*a.v+h[2]*h[5])/(a.v+h[5]);a.v+=h[5];a.hits.push(h)}}
 return gr.sort((a,b)=>b.v-a.v)
}
const sides=[true,false].map(t=>groups(d.hits.filter(h=>h[7]===t))[0]?.v||1);
// Separate overlapping projected disks by the minimum equal offset.
// Never move the recorded impact coordinates or change the damage scale.
function layoutSpots(locations,incoming){
 const points=locations.map(c=>{
  const [x,y]=xy(c.x,c.y),r=16.5*Math.sqrt(c.v/sides[incoming?0:1]);
  return {...c,cx:x,cy:y,r};
 });
 for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
  const a=points[i],b=points[j],dx=b.cx-a.cx,dy=b.cy-a.cy,dist=Math.hypot(dx,dy);
  const overlap=a.r+b.r+4-dist;
  if(overlap<=0||dist===0)continue;
  const shift=Math.min(overlap/2,a.r*.6,b.r*.6);
  a.cx-=dx*shift/dist;a.cy-=dy*shift/dist;
  b.cx+=dx*shift/dist;b.cy+=dy*shift/dist;
 }
 return points;
}
// Restrict each touch area to the portion closest to this marker.
function touchZone(u,w){
 let poly=Array.from({length:24},(_,i)=>[u+23*Math.cos(i*Math.PI/12),w+23*Math.sin(i*Math.PI/12)]);
 for(const c of clusters){
  const {cx:x,cy:y}=c,dx=x-u,dy=y-w;
  if(dx*dx+dy*dy>47*47||(!dx&&!dy))continue;
  const side=([a,b])=>(a-(u+x)/2)*dx+(b-(w+y)/2)*dy;
  const out=[];
  poly.forEach((a,i)=>{
   const b=poly[(i+1)%poly.length],sa=side(a),sb=side(b);
   if(sa<=0)out.push(a);
   if((sa<=0)!==(sb<=0))out.push(a.map((v,j)=>v+(b[j]-v)*sa/(sa-sb)));
  });
  poly=out;
 }
 return 'polygon('+poly.map(([a,b])=>(a/4).toFixed(3)+'% '+(b/2.46).toFixed(3)+'%').join(',')+')';
}
const stat=(value,total,cls)=>'<span class="stat '+cls+'"><b>'+fmt(value)+'</b><span class="rail"><i style="width:'+100*value/(total||1)+'%"></i></span></span>';
const mechSources=mechs.map(name=>({name,id:name,color:allyColors[name]}));
const sourceOf=(hit,mode=by,incoming=taken)=>mode==='weapon'?weaponOf(hit):hit[incoming?4:3];
const sources=(mode=by)=>mode==='weapon'?buckets:mechSources;
// Keep a single map target at the actual location. Area encodes damage,
// and each sector is proportional to the damage from that source.
function contributions(hits,mode=by,incoming=taken){
 const totals=new Map();
 for(const hit of hits){
  const id=sourceOf(hit,mode,incoming);
  totals.set(id,(totals.get(id)||0)+hit[5]);
 }
 return sources(mode).filter(s=>totals.has(s.id)).map(s=>({...s,amount:totals.get(s.id)}));
}
function damageCircle(x,y,r,parts,total,on,incoming){
 const disk='<circle cx="0" cy="0" r="'+r+'"';
 let body=disk+' fill="#182f39"/>';
 const alpha=on?1:.78;
 if(parts.length===1){
  const {id,color}=parts[0];
  body+=disk+' data-source="'+id+'" fill="'+(incoming?'#ff916d':color)+'" fill-opacity="'+(incoming?(on?.97:.73):alpha)+'" stroke="'+color+'" stroke-width="'+(incoming?1.9:1.05)+'"/>';
 }else{
  let amount=0;
  const point=a=>rnd([r*Math.sin(a*2*Math.PI),-r*Math.cos(a*2*Math.PI)]);
  for(const {id,color,amount:value} of parts){
   const start=point(amount/total);
   amount+=value;
   const end=point(amount/total);
   const sector='M0 0L'+start+' A'+r+' '+r+' 0 '+(value>total/2?1:0)+' 1 '+end+' Z';
   body+='<path data-source="'+id+'" d="'+sector+'" fill="'+color+'" fill-opacity="'+alpha+'" stroke="#14262d" stroke-width=".65" stroke-linejoin="round"/>';
  }
 }
 // A shared incoming hit keeps a red center and a segmented mech rim.
 if(incoming&&parts.length>1)body+='<circle r="'+Math.max(1,r-2)+'" fill="#ff916d"/>';
 return '<g transform="translate('+x+' '+y+')">'+body+'</g>';
}
function allLabel(){return by==='mech'?'All mechs':'All weapons'}
function list(){
 const key=sources().map(s=>'<i style="--source:'+s.color+'"></i>').join('');
 const number=(v,type)=>'<span class="stat '+type+'"><b>'+fmt(v)+'</b></span>';
 $('#show-all').innerHTML='<span class="mechanism"><span class="source-key" aria-hidden="true">'+key+'</span><span class="name">'+allLabel()+'</span></span>'+number(given,'dealt')+(by==='mech'?number(received,'taken'):'');
 $('#stats').dataset.by=by;
 for(const b of root.querySelectorAll('[data-by]'))b.setAttribute('aria-pressed',b.dataset.by===by);
 if(by==='mech'){
  $('#list').innerHTML=mechs.map(name=>{
   const dealt=add(out.filter(h=>h[3]===name)),got=add(inc.filter(h=>h[4]===name));
   const id=name.toLowerCase();
   return '<button class="member" data-pick="'+name+'" aria-label="'+name+', '+fmt(dealt)+' dealt, '+fmt(got)+' taken. Isolate damage and route"><span class="mechanism"><span class="mech-portrait '+id+'"><img src="'+portraits[id]+'" alt=""></span><span class="name">'+name+'</span><i class="source-dot" aria-hidden="true"></i></span>'+stat(dealt,given,'dealt')+stat(got,received,'taken')+'</button>';
  }).join('');
 }else{
  $('#list').innerHTML=buckets.map(w=>{
   const val=add(out.filter(h=>weaponOf(h)===w.id));
   return '<button class="member weapon" style="--track:'+w.color+'" data-pick="'+w.id+'" aria-label="'+w.name+' on '+w.owner+', '+fmt(val)+' damage. Toggle hits on map"><span class="mechanism" style="color:'+w.color+'">'+icon(w.art)+'<span class="name">'+w.name+'</span></span>'+stat(val,given,'dealt')+'</button>';
  }).join('');
 }
}
function render(){
 for(const b of root.querySelectorAll('[data-pick]'))b.setAttribute('aria-pressed',b.dataset.pick===(by==='mech'?unit:weapon));
 for(const b of root.querySelectorAll('[data-side]'))b.setAttribute('aria-pressed',(b.dataset.side==='taken')===taken);
 const showAll=$('#show-all');
 showAll.setAttribute('aria-label',allLabel()+' on the map');
 showAll.setAttribute('aria-pressed',unit==='Squad' && !weapon);
 $('#report').dataset.direction=taken?'taken':'dealt';
 const all=(taken?inc:out).filter(h=>unit==='Squad'||h[taken?4:3]===unit).filter(h=>!weapon||weaponOf(h)===weapon);
 clusters=layoutSpots(groups(all),taken);selected=Math.max(0,Math.min(selected,clusters.length-1));
 const focus=clusters[selected],total=add(all);
 const name=weapon?buckets.find(w=>w.id===weapon).name:unit;
 const side=taken?'taken':'dealt';
 let spots='',selectedSpot='',controls='',ring='';
 for(let i=0;i<clusters.length;i++){
  const {cx,cy,r,hits,v}=clusters[i],on=i===selected;
  const cc='<circle cx="'+cx+'" cy="'+cy+'" r="';
  const parts=contributions(hits);
  const marker=damageCircle(cx,cy,r,parts,v,on,taken);
  const breakdown=parts.map(s=>s.name+' '+fmt(s.amount)).join(', ');
  if(!on)spots+=marker;
  else{
   selectedSpot=marker;
   ring='<g class="selection">'+cc+(r+4)+'" fill="none" stroke="#0c202a" stroke-width="3.6"/>'+cc+(r+4)+'" fill="none" stroke="#fff7df" stroke-width="1.7"/></g>';
  }
  controls+='<button data-spot="'+i+'" style="clip-path:'+touchZone(cx,cy)+'" aria-pressed="'+on+'" aria-label="Location '+(i+1)+', '+fmt(v)+' damage '+side+' from '+clock(hits[0][0])+'. '+breakdown+'"></button>';
 }
 $('#grid').innerHTML=map+'<g class="routes">'+trail(focus||{hits:[]})+'</g><g class="impacts">'+spots+selectedSpot+'</g>'+ring;
 $('#spots').innerHTML=controls;
 routeKey(name);
 if(!focus){
  $('nav').hidden=true;
  $('#detail').innerHTML='<p class="empty">No damage '+side+' for this selection.</p>';
  return;
 }
 const rows=new Map();
 for(const h of focus.hits){
  const id=sourceOf(h),source=sources().find(s=>s.id===id);
  const a=by==='weapon'?(h[9]==='lrm'?'Missiles':source.name):h[3],b=h[4],key=id+'|'+a+'|'+b;
  if(!rows.has(key))rows.set(key,{a,b,color:source.color,num:0});
  rows.get(key).num+=h[5];
 }
 const start=clock(focus.hits[0][0]),end=clock(focus.hits.at(-1)[0]),n=focus.hits.length;
 const detail=[...rows.values()].sort((a,b)=>b.num-a.num).map(({a,b,color,num})=>{
  const dot='<i class="source-dot" aria-hidden="true"></i>';
  return '<div class="enemy" style="--source:'+color+'"><span class="pair">'+(taken?'':dot)+a+strikeIcon+(taken?dot:'')+b+'</span><span class="rail"><i style="width:'+num*100/focus.v+'%"></i></span><b>'+fmt(num)+'</b></div>';
 }).join('');
 $('#detail').innerHTML='<div class="hit-summary"><div class="volume"><b>'+fmt(focus.v)+' '+side+'</b><span>'+Math.round(focus.v*100/total)+'%<small> of '+fmt(total)+'</small></span></div><p class="timing">'+start+(start!==end?'–'+end:'')+' · '+n+(n===1?' hit':' hits')+'</p></div><div class="contributors">'+detail+'</div>';
 $('#rank').innerHTML='<b>'+(selected+1)+'</b><i>/</i>'+clusters.length;
 $('nav').hidden=clusters.length===1;
 $('nav').setAttribute('aria-label','Location '+(selected+1)+' of '+clusters.length+' by damage');
}
function update(reset=true,focus=''){
 if(reset)selected=0;
 render();
 if(focus)$(focus)?.focus({preventScroll:true});
}
function changePage(results){
 $('#report').hidden=results;
 $('#results').hidden=!results;
 if(!results)render();
 $('.screen').scrollTop=0;
}
function jumpToMap(){
 const card=$('#battle'),box=card.getBoundingClientRect();
 if(box.bottom>innerHeight+2 && box.height+12<innerHeight)card.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function showCombined(group=by,focus=''){
 // Follow the selected hit across the two breakdowns, including when a
 // single weapon is the only thing currently visible. Enemy paths persist.
 const hit=clusters[selected]?.hits[0],regroup=group!==by;
 by=group;unit='Squad';weapon='';
 if(group==='weapon')taken=false;
 matchRoute();
 if(regroup)list();
 selected=Math.max(0,groups(taken?inc:out).findIndex(c=>c.hits.includes(hit)));
 update(false,focus);
 if(!regroup)jumpToMap();
}
root.addEventListener('click',event=>{
 const b=event.target.closest('button');if(!b)return;
 const {pick,side,spot}=b.dataset;
 if(b.id==='exit'){changePage(true);$('#enter').focus({preventScroll:true});return}
 if(b.id==='enter'){list();changePage(false);$('#exit').focus({preventScroll:true});return}
 if(b.dataset.route){
  const id=b.dataset.route;
  routes[id]=!routes[id];if(id==='enemies')hostile='all';
  update(false);jumpToMap();return;
 }
 if(b.dataset.by){
  if(by!==b.dataset.by)showCombined(b.dataset.by);
  return;
 }
 if(pick){
  if(pick===(by==='mech'?unit:weapon)){showCombined();return}
  if(by==='mech')unit=pick;
  else{weapon=pick;unit=buckets.find(w=>w.id===weapon).owner;taken=false}
  matchRoute();update();jumpToMap();return;
 }
 if(b.id==='show-all'||b.id==='clear'){
  showCombined(by,b.id==='clear'?'#show-all':'');return;
 }
 if(side){
  const next=side==='taken';if(next===taken)return;
  taken=next;
  if(taken&&by==='weapon'){by='mech';weapon='';list()}
  update();jumpToMap();return;
 }
 if(spot!==undefined){selected=Number(spot);update(false,'[data-spot="'+spot+'"]');jumpToMap();return}
 if(clusters.length && (b.id==='next'||b.id==='prev')){
  selected=(selected+clusters.length+(b.id==='next'?1:-1))%clusters.length;update(false);jumpToMap();return
 }
});
root.addEventListener('keydown',event=>{
 if($('#report').hidden||event.target.closest('select')||clusters.length<2)return;
 if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
  event.preventDefault();$(event.key==='ArrowRight'?'#next':'#prev').click()
 }
});
summary();
return () => {
 if(!$('#report').hidden) ($('#clear').hidden?$('#exit'):$('#clear')).click();
};
}
