import { canFieldSquad, missionExercise, roostBuilds, roostIds, selectExercise, type RoostBuild } from './range';
import { lastFlight } from './sandboxReport';
import { hummingbird } from './roostArt';
import { glyph } from './discovery/details';
import './roostPicker.css';

type ReturnToTest={cancel:()=>void; setup?:()=>void; active?:RoostBuild; inProgress:boolean};

// Compact front elevations distinguish the light, medium and heavy chassis.
function silhouette(id:RoostBuild){
  const light=id==='kestrel',heavy=id==='bastion'||id==='missiles';
  const half=light?
    'M0 8H5L9 14V22L4 27H0 M10 8H16L18 17L16 21H11Z M12 22H16V32H13Z M2 28H8L12 34L9 37L12 44H6L4 37L6 34L2 32Z':
    heavy?
    'M0 4H10L14 9V25L9 29H0 M15 10H22L24 14V24H15Z M3 30H13L16 36L14 40L18 45H6V39L8 35H3Z'+(id==='bastion'?' M17 25H23V31H21V38H18Z':''):
    'M0 6H6L11 12V23L6 28H0 M12 9H19L22 16L19 21H12Z M14 22H20V29H17V35H14Z M2 29H10L13 34L10 39L14 45H5L4 38L7 34L2 33Z';
  return `<svg aria-hidden="true" viewBox="-26 0 52 50" fill="currentColor"><path d="${half}"/><path transform="scale(-1 1)" d="${half}"/><path fill="#133442" d="M-6 14H6L4 18H-4Z"/></svg>`;
}
function row(id:RoostBuild,active:boolean){
  const build=roostBuilds[id], run=lastFlight(id);
  const stat=run?.flight && [run.time,run.flight.armor,run.flight.down,run.flight.launched].every(Number.isFinite)
    ? `<small class="flight-last">${run.win?'Clear':'Lost'} · ${run.time.toFixed(1)}s · ${run.flight.armor}% armor · ${run.flight.launched?run.flight.down+'/'+run.flight.launched+' H3s down':'No launches'}</small>`:'';
  return `<button type="button" data-build="${id}" ${active?'aria-current="true"':''}>
    <i>${silhouette(id)}</i><span><strong>${build.chassis}</strong>${active?'<em>Current</em>':''}
    <small>${build.weapons}</small></span><b aria-hidden="true">›</b>${stat}</button>`;
}
export function openRoostPicker(start:()=>void,back?:ReturnToTest){
  if(document.querySelector('dialog.roost-picker'))return;
  const dialog=document.createElement('dialog');
  dialog.className='roost-picker';
  dialog.setAttribute('aria-labelledby','roost-title');
  const hasResults=roostIds.some(id=>lastFlight(id)?.flight);
  dialog.innerHTML=`<header><canvas width="260" height="180" aria-hidden="true"></canvas>
    <div>The Roost &nbsp; / &nbsp; H3</div><h2 id="roost-title">Choose a mech</h2></header>
    <section><p>${back?.inProgress?'Choosing a mech restarts this fight.':'Each mech starts at full armor on the same pad.'}</p>
    <div class="flight-list">${roostIds.map(id=>row(id,!!back && back.active===id)).join('')}</div>
    <button type="button" data-squad>${glyph('sandbox')}${canFieldSquad()?'Use my garage squad':'Use the training squad'}</button>
    <p class="flight-note">${hasResults?'Results show the last completed run for each loadout.':'Test loadouts leave your garage unchanged.'}</p></section>
    ${back?`<footer>${back.setup?'<button data-more>Simulator setup</button>':''}<button data-cancel>Back</button></footer>`:''}`;
  const ctx=dialog.querySelector('canvas')!.getContext('2d');
  if(ctx){
    ctx.translate(130,85);ctx.scale(3.2,4.2);
    hummingbird(ctx,0,1.24,-.16);
  }
  const close=()=>{dialog.close();dialog.remove();};
  dialog.addEventListener('cancel',e=>{
    e.preventDefault();
    if(back){close();back.cancel();}
  });
  dialog.addEventListener('click',e=>{
    const b=(e.target as Element).closest('button');
    if(!b)return;
    if(back && b.hasAttribute('data-cancel')){close();back.cancel();return;}
    if(back?.setup && b.hasAttribute('data-more')){close();back.setup();return;}
    const solo=roostIds.find(id=>id===b.dataset.build);
    if(!solo&&!b.hasAttribute('data-squad'))return;
    const next=missionExercise('roost');
    if(solo){next.solo=solo;next.trial=true;}
    selectExercise(next);
    close();start();
  });
  document.body.appendChild(dialog);
  dialog.showModal();
}
