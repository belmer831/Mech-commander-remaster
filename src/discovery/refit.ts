import { inspect, renderDesign } from './index';
import { campaign, loadoutTons, saveCampaign, unlocked, type RosterMech } from '../campaign';
import { fits, HARDPOINTS, ITEMS, LOC_NAME } from '../items';
import { glyph, sizeName, typeName } from './details';
import { equip, fitOptions } from './project';

// A preview is local to this bay visit. Neither the campaign nor a mission
// ever sees the candidate loadout before the player confirms it here.
export type Refit = { i:number; slot:number; choice:string|null; page?:number };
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
  if (ITEMS[id] && unlocked(id) && fits(slot,ITEMS[id])) edit.choice=id;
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

export function loadoutStrip(mech:RosterMech) {
  const cards=displaySlots(mech).map(({slot,index:i})=>{
    const id=mech.loadout[i], w=id ? ITEMS[id] : undefined;
    const loc=LOC_NAME[slot.loc], offline=mech.armor[slot.loc]<=0;
    return `<button data-a="${w?'inspect-slot':'empty-slot'}" data-v="${i}" ${w?'data-weapon="'+w.id+'"':''}
      aria-label="${w?'Inspect '+w.name:'Refit empty mount'} on ${loc.toLowerCase()}${offline?', offline':''}">
      <small class="${offline?'bad':'s3-'+slot.type}">${loc}${glyph(w?'info':'plus')}</small>
      ${w?'<canvas width="180" height="66" aria-hidden="true"></canvas>':'<span class="vacant"></span>'}
      <b>${w?w.name:'Empty'}${offline?' · Offline':''}</b>
    </button>`;
  });
  return `<div class="bay-loadout" role="group" aria-label="Equipped weapons">${cards.join('')}</div>`;
}

// Page the compatible designs, never the hardpoints. Browsing does not
// change the current preview. Return to the selected page on a new visit.
const pageSize=3;
export function catalogPage(edit:Refit) {
  const hp=HARDPOINTS[campaign().roster[edit.i].chassis].slots[edit.slot];
  const all=Object.values(ITEMS).filter(w=>fits(hp,w) && unlocked(w.id));
  const pages=Math.ceil(all.length/pageSize);
  const target=Math.floor(all.findIndex(w=>w.id===edit.choice)/pageSize);
  const page=Math.max(0,Math.min(edit.page??target, pages-1)), start=page*pageSize;
  return {page, pages, start, count:all.length, weapons:all.slice(start,start+pageSize)};
}
export function pageWeapons(edit:Refit,delta:number) {
  const {page,pages}=catalogPage(edit);
  edit.page=Math.max(0,Math.min(pages-1,page+delta));
}

export function refitDock(edit:Refit) {
  const {i,slot,choice}=edit, mech=campaign().roster[i], hp=HARDPOINTS[mech.chassis];
  const item=choice ? ITEMS[choice] : undefined, installed=mech.loadout[slot]===choice;
  const option=choice && fitOptions(choice).find(o=>o.i===i && o.k===slot);
  const tons=option ? option.tons : loadoutTons(mech);
  const reason=option && !installed ? option.blocked : '';
  const slots=displaySlots(mech).map(({slot:s,index:k})=>`
    <button data-a="hardpoint" data-v="${k}" aria-pressed="${slot===k}">
      <b>${LOC_NAME[s.loc]}</b><small class="s3-${s.type}">${typeName[s.type]} · ${sizeName[s.size]}</small>
    </button>`).join('');
  const {weapons,page,pages,start,count}=catalogPage(edit);
  const pager=pages>1?`<div class="arsenal-pages">
    <button data-a="turn-page" data-v="-1" aria-label="Previous weapons" ${page===0?'disabled':''}>${glyph('next')}</button>
    <span role="status">${start+1}–${start+weapons.length} of ${count} weapons</span>
    <span class="pips" aria-hidden="true">${Array.from({length:pages},(_,n)=>`<i class="${n===page?'active':''}"></i>`).join('')}</span>
    <button data-a="turn-page" data-v="1" aria-label="Next weapons" ${page+1===pages?'disabled':''}>${glyph('next')}</button>
  </div>`:'';
  const options=weapons.map(w=>{
    const mounted=mech.loadout[slot]===w.id;
    return `<button data-a="try-on" data-v="${w.id}" data-weapon="${w.id}" aria-pressed="${choice===w.id}" aria-label="${w.name}, ${w.tons} tons${mounted?', equipped':''}">
      <canvas width="192" height="80" aria-hidden="true"></canvas>
      ${mounted ? `<i>${glyph('check')}</i>` : ''}
      <span>${w.name}</span>
    </button>`;
  }).join('');
  const info = item ? `${item.shots>1?item.shots+' × ':''}${item.dmg} dmg · ${item.min}–${item.range} tiles · ${item.cd} s` : 'Select a weapon above';
  const label = !item ? 'Empty' : installed ? 'Equipped' : 'Preview';
  const hiddenChoice=item && !weapons.includes(item);
  return `<section class="dock s3-refit" aria-label="Refit ${mech.chassis}">
    <header><b>Refit ${mech.chassis}</b>
      <span class="${tons>hp.tons?'bad':''}">${tons} / ${hp.tons} tons</span>
    </header>
    <div class="mounts" role="group" aria-label="Hardpoints">${slots}</div>
    ${pager}
    <div class="weapons${pages>1?' paged':''}" role="group" aria-label="Compatible weapons">${options}</div>
    <footer>
      <button class="weapon-details" data-a="inspect-slot" data-v="${slot}" data-installed="${installed}"
        aria-label="${item?'Inspect '+item.name:'Empty hardpoint'}" ${item?'':'disabled'}>
        <b>${label}${item?' · '+item.tons+' tons':''}${item?glyph('info'):''}</b>
        <small>${hiddenChoice?item.name:info}</small>
      </button>
      <button class="fit-action" data-a="${installed?'remove':'equip'}" ${reason||!item?'disabled':''}>
        ${reason || (!item?'Equip':installed?'Unequip':'Equip')}
      </button>
      <button class="garage-back" data-a="back-bay" aria-label="Back to Bay">${glyph('down')}Bay</button>
    </footer>
  </section>`;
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
