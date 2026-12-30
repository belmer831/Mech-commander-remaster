import './range.css';
import { openRoostPicker } from './roostPicker';
import { RELAY, SATELLITE } from './radar';
import { glyph } from './discovery/details';
import bastion from './debrief/bastion.png';
import { ITEMS } from './items';
import { bestScore, points } from './rangeScore';
import { fieldTest, roostIds, scenarioIds, scenarios, missionExercise, practiceDraft, MAX_ENEMIES, targetIds, type Target, opposition, waveNames, type ScenarioId, canFieldSquad, courses, exercise, instructions, makeRange, practiceSquad, selectExercise, targetNames, type Exercise } from './range';
import { rangePreview } from './rangeArt';

export function simulatorCard(){
  return `<section class="s3-deploy sim-card">
    <div class="sim-projection" aria-hidden="true">
      <div class="sim-emitter"></div>
      <div class="sim-holo" style="--model:url('${bastion}')"><img alt="" src="${bastion}"></div>
    </div>
    <h3>${glyph('sandbox')}Sandbox</h3>
    <div class="sim-copy"><b>Simulator</b><p>Try a custom fight or chase a high score. Damage stays here.</p></div>
    <div class="sim-actions">
      <button data-a="sim-setup" class="go">Open simulator</button>
      <button data-a="sandbox">${fieldTest()?'Test PC-14':'Quick drill'}</button>
    </div>
  </section>`;
}
const icons = {
 roost:'M4 18a20 11 0 1 0 40 0a20 11 0 1 0-40 0M11 15l13 7 13-7M24 7v22',
 radar:'M11 31h26l-3-6H14ZM21 25v-6m6 6v-6M9 6l26 13Q12 30 9 6Zm11 8 9-9m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0m11-1q5 4 4 10',
 turret:'M5 27h38l-4-5H9Zm5-5v-9l4-4h17l4 4v9m-5-8h14v4H30ZM15 14h6v4h-6zM14 27v3m20-3v3',
 tank:'M5 20h32l4 4-5 5H9l-6-5Zm5 0 3-8h15l6 8m-4-5 15-4M16 12V8h6v4M8 24h27m-22 1v2m7-2v2m7-2v2',
  heavy:'M4 20h36l5 5-5 6H7l-5-6Zm3 0 2-6h26l6 6M10 14l4-8h14l5 8M28 8h17v4H31M8 25h31m-28 0v3m7-3v3m7-3v3m7-3v3M16 9h6',
  Raider:'M12 9l7-4h12l5 5-4 10H17ZM18 11h11v3H18ZM13 10H5l-2 4v4h9m22-9h6l4 4-1 7h-7ZM5 18v7h4v-7m29 2v6h3v-6M17 20l-4 5 2 4-4 2h9l1-10m9-1 5 5-1 4 4 2h-9l-2-10',
  Jackal:'M14 10l5-4h10l5 4-3 9H17ZM19 11h10M14 12H8l-2 6h7l1-6m20 0h6l2 6h-7l-1-6M18 20l-4 3 5 6-6 2m17-11 4 3-5 6 6 2M7 18v4m34-4v4',
  Warlord:'M10 14l4-8h20l4 8-6 7H16Zm9-3h10v4H19zM12 9H6l-3 5v9h6v-9h2m25-5h6l3 5v9h-6v-9h-2M16 21l-4 9h8l3-9m9 0 4 9h-8l-3-9',
};


type Mode='missions'|'practice';
const squadManifest=(squad:ReturnType<typeof practiceSquad>)=>squad.map(m=>{
  const weapons=[...new Set(m.loadout)].flatMap(id=>{
    if(!id)return [];
    const n=m.loadout.filter(w=>w===id).length;
    return [(n>1?n+'× ':'')+ITEMS[id].name];
  });
  return `<div><b>${m.chassis}</b><span>${weapons.join(' · ')||'Unarmed'}</span></div>`;
}).join('');
function missionRow(id:ScenarioId){
  const {name,waves}=scenarios[id],best=id==='roost'
    ? Math.max(bestScore(id),...roostIds.map(build=>bestScore(id,build)))
    : bestScore(id);
  return `<button data-mission="${id}">
    <i aria-hidden="true">${'<i></i>'.repeat(waves.length)}</i>
    <span><b>${name}</b><small>${waves.length} wave${waves.length>1?'s':''} · ${id==='roost'?'1 bunker + H3s':id==='radar'?'3 targets + 2 posts':waves.flat().length+' enemies'}</small></span>
    <span class="sim-record"><small>Best</small><b>${best?points(best):'—'}</b></span>
  </button>`;
}

export function openRangePanel(start:()=>void, cancel:()=>void=()=>{}, running=false, entry:Mode|'current'|ScenarioId='missions') {
  if(document.querySelector('dialog.sim-config'))return;
  const current=exercise();
  const draft=practiceDraft(entry==='current');
  const custom={...draft,waves:draft.waves??1};
  let mission=scenarioIds.find(id=>id===entry)??current.mission??'sentry';
  let mode:Mode=entry==='practice'||(entry==='current'&&!current.mission)?'practice':'missions';
  const config=()=>mode==='practice'?custom:missionExercise(mission);
  const dialog=document.createElement('dialog');
  dialog.className='sim-config';
  dialog.setAttribute('aria-labelledby','sim-title');
  const option=(field:keyof Exercise, value:string,label:string,art='',disabled=false)=>
    `<button type="button" data-option="${field}" data-value="${value}" ${disabled?'disabled':''}>${art}${label}</button>`;
  const check=(key:'live'|'fog',label:string)=>`<button role="switch" data-toggle="${key}">${label}<i></i></button>`;
  const unitCard=(id:Target)=>`<div class="sim-unit" data-unit="${id}">
      <button type="button" data-add="${id}" aria-label="Add ${targetNames[id]}">
        <svg viewBox="0 0 48 36" aria-hidden="true"><path d="${icons[id]}"/></svg>
        <span>${targetNames[id]}</span>
        <span class="sim-step" aria-hidden="true"><b></b><i>+</i></span>
      </button>
      <button type="button" data-remove="${id}" aria-label="Remove ${targetNames[id]}" hidden>−</button>
    </div>`;
  dialog.innerHTML=`<div class="sim-wrap">
    <header>
      <div><h2 id="sim-title">Simulator</h2><span class="sim-mode"></span></div>
      <nav role="group" aria-label="Simulator mode">
        <button data-mode="missions">Missions</button>
        <button data-mode="practice">Free practice</button>
      </nav>
    </header>
    <div class="sim-scroll">
      <div class="sim-monitor">
        <canvas aria-label="Exercise layout"></canvas>
        <div class="sim-legend"><span>Squad</span><span class="sim-wave-label"></span></div>
      </div>
      <div class="sim-form">
        <div class="sim-missions">
          <div role="group" aria-label="Choose a mission" class="sim-list">${scenarioIds.map(missionRow).join('')}
            ${running?'':'<button data-demolition><i><i></i></i><span><b>Garrison Mile</b><small>Demolition range · Free play</small></span><span class="sim-record">Launch</span></button>'}
          </div>
          <div class="sim-brief" aria-live="polite"></div>
        </div>
        <div class="sim-practice">
          <div role="group" aria-label="Drill" class="sim-tabs">${Object.entries(courses).map(([id,o])=>option('course',id,o.name)).join('')}</div>
          <div class="sim-force">
            <h3>Enemies per wave <b class="sim-limit"></b></h3>
            <button data-clear>Clear</button>
          </div>
          <p class="sim-tip">Tap to add a unit. Tap again to add another.</p>
          <div role="group" aria-label="Enemy units" class="sim-enemies">${targetIds.map(unitCard).join('')}</div>
          <div class="sim-quantity">
            <h3>Waves</h3>
            <div role="group" aria-label="Waves">${['1','2','3'].map(n=>option('waves',n,n)).join('')}</div>
          </div>
          <div class="sim-checks">${check('live','Return fire')}${check('fog','Fog of war')}</div>
          <h3>Squad <small>Full armor</small></h3>
          <div role="group" aria-label="Squad">${option('trial','false','My garage','',!canFieldSquad())}${option('trial','true','Training squad')}</div>
        </div>
        <div class="sim-manifest"></div>
        <details class="sim-rules"><summary>How scoring works</summary>
          <p>Each required target is worth 1,000 points. Clear every wave for up to 1,000 more for squad armor and 1,500 for speed. Each second of combat costs 10 speed points. Planning is free.</p>
          <p>Each mission keeps its own best score on this device.</p>
        </details>
      </div>
    </div>
    <footer><p role="status"></p>
      <div><button class="sim-cta" data-watch hidden>Watch</button><button data-run></button>
      <button data-back>${glyph('down')} Back</button></div>
    </footer></div>`;
  const el=(s:string)=>dialog.querySelector<HTMLElement>(s)!;
  const update=()=>{
    const c=config(),scored=mode==='missions';
    el('.sim-missions').hidden=!scored;
    el('.sim-practice').hidden=scored;
    el('.sim-rules').hidden=!scored;
    el('.sim-mode').textContent=scored?'Personal bests':'Unscored';
    for(const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-mode]'))
      btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode));
    for(const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-mission]'))
      btn.setAttribute('aria-pressed',String(btn.dataset.mission===mission));
    for(const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-option]'))
      btn.setAttribute('aria-pressed',String(btn.dataset.value===String(c[btn.dataset.option as keyof Exercise])));
    for(const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-toggle]'))
      btn.setAttribute('aria-checked',String(c[btn.dataset.toggle as 'live'|'fog']));
    const squad=practiceSquad(c),map=makeRange(c),waves=opposition(c);
    const roost=c.mission==='roost';
    const preview=dialog.querySelector('canvas')!;
    preview.setAttribute('aria-label',roost?'H3 launch bunker and deployment pad':courses[c.course].title+' with '+(waveNames(waves[0])||'no enemies')+(c.mission==='radar'?', 2 signal posts':'')+' and '+squad.length+(squad.length===1?' friendly mech':' friendly mechs'));
    rangePreview(preview,map,c,roost?1:squad.length);
    const count=c.targets.length, full=count>=MAX_ENEMIES;
    el('.sim-wave-label').textContent=scored?(waves.length>1?'Wave 1':'Enemy'):(count?'Enemy ×'+count:'Enemy camp');
    el('.sim-limit').textContent=count+' / '+MAX_ENEMIES;
    el('.sim-limit').classList.toggle('full',full);
    el('[data-clear]').toggleAttribute('disabled',!count);
    for(const id of targetIds){
      const qty=c.targets.filter(t=>t===id).length;
      const card=el('[data-unit="'+id+'"]');
      const add=el('[data-add="'+id+'"]'),remove=el('[data-remove="'+id+'"]');
      card.classList.toggle('chosen',qty>0);
      add.toggleAttribute('disabled',full);
      add.setAttribute('aria-label','Add '+targetNames[id]+' · '+qty+' selected');
      remove.hidden=qty===0;
      remove.setAttribute('aria-label','Remove '+targetNames[id]+' · '+qty+' selected');
      card.querySelector('b')!.textContent=qty?String(qty):'';
    }
    el('.sim-brief').innerHTML=`<h3>Opposition<small>${courses[c.course].title}</small></h3>
      ${waves.map((wave,i)=>`<div><span>Wave ${i+1}</span>${roost?'Roost + H3 Hummingbirds':waveNames(wave)}</div>`).join('')}
      <p>${instructions(c)}</p>
      ${c.mission==='radar'?`<p class="relay-stats">Hub · ${RELAY.hp} HP · ${RELAY.radius}-tile radius<br>2 posts · ${SATELLITE.hp} HP each · ${SATELLITE.radius}-tile radius<br>${Math.round(RELAY.shellLead*100)}% shell lead · ${Math.round(RELAY.missileLead*100)}% missile lead<br>${Math.round(100*(1-RELAY.spread))}% less spread · ${RELAY.beamHit*100}% laser accuracy</p>`:''}`;
    el('.sim-tip').textContent=c.targets.includes('radar') ? 'R1 Relay boosts enemy aim within '+RELAY.radius+' tiles. Overlapping fields do not stack.' : full?'Wave full. Tap − to make room.':'Tap a unit to add it. Tap again for another.';
    const squadName=c.trial?'Training squad':'My garage';
    const note=!canFieldSquad()?'Equip a weapon in the Bay to use your garage.':
      c.trial?'Temporary mechs with stock weapons.':'Your mechs and equipped weapons.';
    el('.sim-manifest').innerHTML=roost?
      '<h3>Deployment <small>Full armor</small></h3><p>Choose a solo loadout or bring your squad.</p>':(scored?`<h3>${squadName} <small>Full armor</small></h3>`:'')+
      `<p>${note}${waves.length>1?' Damage carries between waves.':''}</p>${squadManifest(squad)}`;
    const n=waves.flat().length;
    const empty=!scored&&count===0;
    const description=waves.length===1?`${count} ${count===1?'enemy':'enemies'} · 1 wave`:
      `${count} × ${waves.length} waves · ${n} enemies`;
    const radar=c.mission==='radar';
    el('[data-watch]').hidden=!radar;
    el('[data-run]').classList.toggle('sim-cta',!radar);
    el('footer p').textContent=roost?'The Roost · Garage unchanged':radar?'Watch a Warden test the signals. Fight with your squad.':scored?`${squadName} · ${squad.length} ${squad.length===1?'mech':'mechs'} · Garage unchanged`:
      empty?'Choose your enemies. Your garage stays unchanged.':description+' · Garage unchanged';
    el('[data-run]').toggleAttribute('disabled',empty);
    el('[data-run]').textContent=roost?'Choose mech':radar?'Fight':empty?'Add an enemy':(running?'Restart':'Start')+(scored?' '+scenarios[mission].name:' practice');
  };
  const goBack=()=>{ dialog.close();dialog.remove();cancel(); };
  dialog.addEventListener('cancel',e=>{ e.preventDefault();goBack(); });
  dialog.addEventListener('click',e=>{
    const b=(e.target as Element).closest('button');
    if(!b||b.disabled)return;
    if(b.hasAttribute('data-demolition')){ location.assign('?sim=demolition');return; }
    if(b.hasAttribute('data-back'))return goBack();
    if(b.hasAttribute('data-run') || b.hasAttribute('data-watch')) {
      const next=config();
      if(next.mission==='roost'){
        openRoostPicker(()=>{dialog.close();dialog.remove();start();},
          {cancel:()=>el('[data-run]').focus(),inProgress:running});
        return;
      }
      if(next.mission==='radar' && b.hasAttribute('data-watch')) next.watch=true;
      selectExercise(next);dialog.close();dialog.remove();start();return;
    }
    const {option,value,toggle,add,remove}=b.dataset;
    if(b.dataset.mode){
      mode=b.dataset.mode as Mode;
      el('.sim-scroll').scrollTop=0;
    } else if(b.dataset.mission)mission=b.dataset.mission as ScenarioId;
    else if(add && custom.targets.length<MAX_ENEMIES) {
      custom.targets.push(add as Target);
      // Stable positions and history for the same mix, regardless of tap order.
      custom.targets.sort((a,b)=>targetIds.indexOf(a)-targetIds.indexOf(b));
    } else if(remove) {
      const index=custom.targets.indexOf(remove as Target);
      if(index!==-1)custom.targets.splice(index,1);
    } else if(b.hasAttribute('data-clear'))custom.targets=[];
    else if(option==='course')custom.course=value as Exercise['course'];
    else if(option==='trial')custom.trial=value==='true';
    else if(option==='waves')custom.waves=Number(value);
    else if(toggle==='live'||toggle==='fog')custom[toggle]=!custom[toggle];
    update();
  });
  document.body.appendChild(dialog);update();dialog.showModal();
  el('button[aria-pressed=true]').focus({preventScroll:true});
}
