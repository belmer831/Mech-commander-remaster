import { inspect, renderDesign, designThumbnail } from './index';
import { campaign, loadoutTons, saveCampaign, type RosterMech } from '../campaign';
import { fits, HARDPOINTS, ITEMS, LOC_NAME, PC14 } from '../items';
import { glyph, sizeName, typeName } from './details';
import { availableFor, equip, fitOptions } from './project';

// A preview is local to this bay visit. Neither the campaign nor a mission
// ever sees the candidate loadout before the player confirms it here.
export type Refit = { i:number; slot:number; choice:string|null; scroll?:number };
// A mech faces the player. Its right arm is on the left of the screen.
// Preserve stored slot numbers, including Kestrel's left-first loadout.
function displaySlots(m:RosterMech) {
  const order=['ra','la','t'];
  return HARDPOINTS[m.chassis].slots.map((slot,index)=>({slot,index}))
    .sort((a,b)=>order.indexOf(a.slot.loc)-order.indexOf(b.slot.loc));
}
export function selectSlot(i:number, slot?:number):Refit {
  const mech=campaign().roster[i];
  const k=slot??displaySlots(mech)[0].index;
  return { i, slot:k, choice:mech.loadout[k] };
}
export function visitDesign(id:string, current:number):Refit|undefined {
  const options = fitOptions(id);
  const usable = options.filter(o => !o.blocked || o.old === id);
  const targets = usable.length ? usable : options;
  const target = targets.find(o => id==='drum' ? o.mech.chassis==='Bastion' : o.i===current) ?? targets[0];
  if (target) return { i:target.i, slot:target.k, choice:id };
}
export function previewSlots(mech:RosterMech, edit?:Refit) {
  if (!edit || campaign().roster[edit.i]!==mech || edit.choice===mech.loadout[edit.slot]) return mech.loadout;
  const slots=mech.loadout.slice();
  slots[edit.slot]=edit.choice;
  return slots;
}
export function chooseWeapon(edit:Refit, id:string) {
  const mech=campaign().roster[edit.i], slot=HARDPOINTS[mech.chassis].slots[edit.slot];
  if (ITEMS[id] && availableFor(mech,id) && fits(slot,ITEMS[id])) edit.choice=id;
}
export function applyRefit(edit:Refit, action:'equip'|'remove') {
  const mech=campaign().roster[edit.i];
  if (!edit.choice) return false;
  if (action==='equip') return equip(edit.choice, edit.i, edit.slot);
  if (mech.loadout[edit.slot]!==edit.choice) return false;
  mech.loadout[edit.slot]=null;
  edit.choice=null;
  saveCampaign();
  return true;
}

const iconWidth=180, iconHeight=66;
export function warmLoadout(mech:RosterMech) {
  for (const id of new Set(mech.loadout)) {
    if (id) void designThumbnail(id,false,true,iconWidth,iconHeight).catch(()=>{ /* retry on display */ });
  }
}

export function loadoutStrip(mech:RosterMech) {
  const cards=displaySlots(mech).map(({slot,index:i})=>{
    const id=mech.loadout[i], w=id ? ITEMS[id] : undefined;
    const loc=LOC_NAME[slot.loc], offline=mech.armor[slot.loc]<=0;
    return `<button data-a="${w?'inspect-slot':'empty-slot'}" data-v="${i}" ${w?'data-weapon="'+w.id+'"':''}
      aria-label="${w?'Inspect '+w.name:'Refit empty mount'} on ${loc.toLowerCase()}${offline?', offline':''}">
      <small class="${offline?'bad':'s3-'+(w?.type??slot.type)}">${loc}${glyph(w?'info':'plus')}</small>
      ${w?`<canvas width="${iconWidth}" height="${iconHeight}" aria-hidden="true"></canvas>`:'<span class="vacant"></span>'}
      <b data-short="${offline?'Offline':w?.short??'Empty'}">${w?w.name:'Empty'}${offline?' · Offline':''}</b>
    </button>`;
  });
  return `<div class="bay-loadout" role="group" aria-label="Equipped weapons">${cards.join('')}</div>`;
}

export function refitDock(edit:Refit) {
  const {i,slot,choice}=edit, mech=campaign().roster[i], hp=HARDPOINTS[mech.chassis];
  const item=choice ? ITEMS[choice] : undefined, installed=mech.loadout[slot]===choice;
  const option=choice && fitOptions(choice).find(o=>o.i===i && o.k===slot);
  const tons=option ? option.tons : loadoutTons(mech);
  const reason=option && !installed ? option.blocked : '';
  const slots=displaySlots(mech).map(({slot:s,index:k})=>`
    <button data-a="hardpoint" data-v="${k}" aria-pressed="${slot===k}">
      <b>${LOC_NAME[s.loc]}</b><small class="s3-${s.type}">${s.superheavy && availableFor(mech,'pc14') ? 'Missile / PC-14' : typeName[s.type]+' · '+sizeName[s.size]}</small>
    </button>`).join('');
  const weapons=Object.values(ITEMS).filter(w=>fits(hp.slots[slot],w) && availableFor(mech,w.id));
  const options=weapons.map(w=>{
    const mounted=mech.loadout[slot]===w.id;
    const stats=w.experimental ? `${w.dmg} dmg · ${w.range} tiles · ${PC14.overload} s overload` : `${w.shots>1?w.shots+' × ':''}${w.dmg} dmg · ${w.min}–${w.range} tiles · ${w.cd} s`;
    return `<button data-a="try-on" data-v="${w.id}" data-weapon="${w.id}" aria-pressed="${choice===w.id}">
      <canvas width="240" height="100" aria-hidden="true"></canvas>
      <span><b>${w.name}</b><small>${stats}</small></span>
      <span class="mass">${w.tons} t${mounted ? `<small>${glyph('check')}Equipped</small>` : ''}</span>
    </button>`;
  }).join('');
  return `<section class="dock s3-refit" aria-label="Refit ${mech.chassis}">
    <header><h2>${glyph('refit')}Refit ${mech.chassis}</h2>
      <span aria-live="polite" class="${tons>hp.tons?'bad':''}">${glyph('weight')}${tons} / ${hp.tons} tons</span>
    </header>
    <div class="mounts" role="group" aria-label="Hardpoints">${slots}</div>
    <div class="arsenal">
      <div class="arsenal-title" aria-live="polite">${item && !installed ? 'Preview · '+item.name : 'Compatible weapons · '+weapons.length}
        <span class="scroll-cue" aria-hidden="true">Scroll ${glyph('down')}</span>
      </div>
      <div class="weapons" role="region" aria-label="Compatible weapons">${options || '<p class="empty-mount">Research Twin Drum Cannons in the Lab to equip this arm.</p>'}</div>
    </div>
    <footer>
      <button class="weapon-details" data-a="inspect-slot" data-v="${slot}"
        aria-label="${item?'Inspect '+item.name:'Empty hardpoint'}" ${item?'':'disabled'}>
        ${glyph('info')}Details
      </button>
      <button class="fit-action" data-a="${installed?'remove':'equip'}" ${reason||!item?'disabled':''}>
        ${reason || (!item?'Equip':installed?'Unequip':'Equip')}
      </button>
      <button class="garage-back" data-a="back-bay">${glyph('down')}Back to Bay</button>
    </footer>
  </section>`;
}

// Keep the list position through a preview or an equip. A new mount starts
// with its installed weapon in view, including designs opened from the Lab.
export function bindArsenal(hud:HTMLElement,edit:Refit) {
  const list=hud.querySelector<HTMLElement>('.weapons')!;
  const active=list.querySelector<HTMLElement>('[aria-pressed=true]');
  const cue=hud.querySelector<HTMLElement>('.scroll-cue')!;
  const sync=()=>{
    if (!list.isConnected) return;
    edit.scroll=list.scrollTop;
    const bottom=list.scrollHeight-list.clientHeight-list.scrollTop;
    cue.hidden=bottom<=1 && list.scrollTop<=1;
    cue.classList.toggle('up',bottom<=1);
    list.classList.toggle('above',list.scrollTop>1);
    list.classList.toggle('below',bottom>1);
  };
  list.scrollTop=edit.scroll??0;
  if(active && (active.offsetTop<list.scrollTop || active.offsetTop+active.offsetHeight>list.scrollTop+list.clientHeight)) {
    list.scrollTop=active.offsetTop-(list.clientHeight-active.offsetHeight)/2;
  }
  sync();
  list.addEventListener('scroll',sync,{passive:true});
}

export const inspectSlot = async (hud:HTMLElement,i:number,slot:number,edit?:Refit,trigger?:HTMLButtonElement)=>{
  const m=campaign().roster[i], id=previewSlots(m,edit)[slot];
  if (!id || !ITEMS[id]) return;
  const from=edit?'refit':'bay', parent=hud.querySelector('.dock');
  const location=m.chassis+' · '+LOC_NAME[HARDPOINTS[m.chassis].slots[slot].loc];
  if(!parent?.isConnected) return;
  inspect(from,trigger,undefined,id,{location,installed:m.loadout[slot]===id});
};

export const drawChoices = (hud:HTMLElement) => {
  const nodes=hud.querySelectorAll<HTMLButtonElement>('[data-weapon]');
  for (const button of nodes) {
    const canvas=button.querySelector('canvas')!;
    renderDesign(canvas, button.dataset.weapon!, false, true).catch(()=>{canvas.hidden=true;});
  }
};
