import { inspect, renderDesign, designThumbnail } from './index';
import { campaign, loadoutTons, saveCampaign, type RosterMech } from '../campaign';
import { fits, HARDPOINTS, ITEMS, LOC_NAME, PC14 } from '../items';
import { glyph, sizeName, typeName } from './details';
import { availableFor, equip, fitOptions } from './project';

export type Refit = { i:number; slot:number; suggested?:string; scroll?:number };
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
  return { i, slot:k };
}
export function visitDesign(id:string, current:number):Refit|undefined {
  const options = fitOptions(id);
  const usable = options.filter(o => !o.blocked || o.old === id);
  const targets = usable.length ? usable : options;
  const preferred = id==='drum' ? 'Bastion' : id==='focus' ? 'Kestrel' : undefined;
  const target = targets.find(o => preferred ? o.mech.chassis===preferred : o.i===current) ?? targets[0];
  if (target) return { ...selectSlot(target.i,target.k), suggested:id };
}
export function switchSlot(edit:Refit, slot:number) {
  edit.slot=slot;
  edit.suggested=undefined;
  edit.scroll=undefined;
}

export function changeWeapon(edit:Refit, id:string|null) {
  const {i,slot}=edit, mech=campaign().roster[i], before=mech.loadout[slot];
  if (before===id) return false;
  if (id===null) {
    mech.loadout[slot]=null;
    saveCampaign();
  } else if (!equip(id,i,slot)) return false;
  edit.suggested=undefined;
  return true;
}

// The notice belongs to this render. A new tap or mount replaces it immediately.
export function confirmRefit(hud:HTMLElement, edit:Refit, installed:boolean) {
  const dock=hud.querySelector<HTMLElement>('.s3-refit')!;
  const mech=campaign().roster[edit.i], id=mech.loadout[edit.slot];
  const loc=LOC_NAME[HARDPOINTS[mech.chassis].slots[edit.slot].loc];
  const notice=document.createElement('div');
  notice.className='fit-confirmation';
  notice.setAttribute('role','status');
  notice.innerHTML=`${glyph('check')}${id ? ITEMS[id].name+' equipped' : 'Weapon removed'} <small>${loc}</small>`;
  dock.querySelector('.fit-confirmation')?.remove();
  dock.querySelector('.arsenal')!.append(notice);
  if (installed) {
    const stamp=document.createElement('span');
    stamp.className='fit-stamp';
    stamp.setAttribute('aria-hidden','true');
    stamp.innerHTML=glyph('check');
    dock.querySelector('.mounts [aria-pressed=true]')!.append(stamp);
    window.setTimeout(()=>stamp.remove(),1350);
  }
  window.setTimeout(()=>notice.remove(),2100);
}

const iconWidth=180, iconHeight=66;
export function warmLoadout(mech:RosterMech) {
  for (const id of new Set(mech.loadout)) {
    if (id) void designThumbnail(id,false,true,iconWidth,iconHeight).catch(()=>{ /* retry on display */ });
  }
}

export function loadoutStrip(mech:RosterMech, selected?:number) {
  const editing=selected!==undefined;
  const cards=displaySlots(mech).map(({slot,index:i})=>{
    const id=mech.loadout[i], w=id ? ITEMS[id] : undefined;
    const loc=LOC_NAME[slot.loc], offline=mech.armor[slot.loc]<=0;
    const icon=w?`<canvas width="${iconWidth}" height="${iconHeight}" aria-hidden="true"></canvas>`:'<span class="vacant"></span>';
    return `<button data-a="${w||editing?'hardpoint':'empty-slot'}" data-v="${i}" ${w?'data-weapon="'+w.id+'"':''}
      ${editing?'aria-pressed="'+(i===selected)+'"':''}
      aria-label="Refit ${loc.toLowerCase()}, ${w?w.name:'empty'}${offline?', destroyed':''}">
      <small class="${offline?'bad':'s3-'+(w?.type??slot.type)}">${loc}${glyph(!w?'plus':editing && selected===i?'check':'refit')}</small>
      ${offline?`<span class="offline-mount" aria-hidden="true">${icon}<span>Destroyed</span></span>`:icon}
      <b data-short="${w?.short??'Empty'}">${w?w.name:'Empty'}</b>
    </button>`;
  });
  return `<div class="bay-loadout${editing?' mounts':''}" role="group" aria-label="Hardpoints">${cards.join('')}</div>`;
}

export function refitDock(edit:Refit) {
  const {i,slot}=edit, mech=campaign().roster[i], hp=HARDPOINTS[mech.chassis];
  const mount=hp.slots[slot], installed=mech.loadout[slot], tons=loadoutTons(mech);
  const category=mount.superheavy && availableFor(mech,'pc14') ? 'Missile / PC-14' : sizeName[mount.size]+' '+typeName[mount.type];
  const weapons=Object.values(ITEMS).filter(w=>fits(mount,w) && availableFor(mech,w.id));
  const options=weapons.map(w=>{
    const mounted=installed===w.id;
    const fit=fitOptions(w.id).find(o=>o.i===i && o.k===slot);
    const reason=mounted?'':fit?.blocked==='Too heavy'?`${fit.tons-hp.tons} t over`:fit?.blocked;
    const stats=w.experimental ? `${w.dmg} dmg · ${w.range} tiles · ${PC14.overload} s overload` : `${w.shots>1?w.shots+' × ':''}${w.dmg} dmg · ${w.min}–${w.range} tiles · ${w.cd} s`;
    return `<div class="weapon-row" data-suggested="${edit.suggested===w.id && !mounted}">
      <button data-a="fit" data-v="${w.id}" data-weapon="${w.id}" aria-pressed="${mounted}" ${reason?'disabled':''}>
        <canvas width="240" height="100" aria-hidden="true"></canvas>
        <span><b>${w.name}</b><small>${stats}</small></span>
        <span class="mass">${w.tons} t${mounted ? `<small>${glyph('check')}Equipped</small>` : reason ? `<small class="bad">${reason}</small>` : ''}</span>
      </button>
      <button data-a="inspect-weapon" data-v="${w.id}" aria-label="Inspect ${w.name}">${glyph('info')}</button>
    </div>`;
  }).join('');
  return `<section class="dock s3-refit" aria-label="Refit ${mech.chassis}">
    <header><h2>${glyph('refit')}Refit ${mech.chassis}</h2>
      <span aria-live="polite" class="${tons>hp.tons?'bad':''}">${glyph('weight')}${tons} / ${hp.tons} tons</span>
    </header>
    ${loadoutStrip(mech,slot)}
    <div class="arsenal">
      <div class="arsenal-title">${category}
        <span class="fit-hint">${mech.armor[mount.loc]<=0?'Destroyed':weapons.some(w=>w.id!==installed)?'Tap to equip':''}</span>
        <span class="scroll-cue" aria-hidden="true">Scroll ${glyph('down')}</span>
      </div>
      <div class="weapons" role="region" aria-label="Compatible weapons">${options || '<p class="empty-mount">Research Twin Drum Cannons in the Lab to equip this arm.</p>'}</div>
    </div>
    <footer>
      <button data-a="remove" ${installed?'':'disabled'}>Unequip</button>
      <button class="garage-back" data-a="back-bay">${glyph('down')}Back to Bay</button>
    </footer>
  </section>`;
}

// Preserve the scroll position on swaps. Opening from the Lab points to
// the requested design without changing the player's existing loadout.
export function bindArsenal(hud:HTMLElement,edit:Refit) {
  const list=hud.querySelector<HTMLElement>('.weapons')!;
  const active=list.querySelector<HTMLElement>('[data-suggested=true]') ?? list.querySelector<HTMLElement>('.weapon-row:has([aria-pressed=true])');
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
  if(edit.scroll===undefined && active && (active.offsetTop<list.scrollTop || active.offsetTop+active.offsetHeight>list.scrollTop+list.clientHeight)) {
    list.scrollTop=active.offsetTop-(list.clientHeight-active.offsetHeight)/2;
  }
  sync();
  list.addEventListener('scroll',sync,{passive:true});
}

export function inspectWeapon(edit:Refit,id:string,trigger:HTMLButtonElement) {
  const m=campaign().roster[edit.i];
  const location=m.chassis+' · '+LOC_NAME[HARDPOINTS[m.chassis].slots[edit.slot].loc];
  inspect('refit',trigger,undefined,id,{location,installed:m.loadout[edit.slot]===id});
}

export const drawChoices = (hud:HTMLElement) => {
  const nodes=hud.querySelectorAll<HTMLButtonElement>('[data-weapon]');
  for (const button of nodes) {
    if(button.closest('.arrival-slot')) continue;
    const canvas=button.querySelector('canvas')!;
    renderDesign(canvas, button.dataset.weapon!, false, true).catch(()=>{canvas.hidden=true;});
  }
};
