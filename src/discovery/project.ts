import { campaign, saveCampaign, unlockMechs, unlocked, loadoutTons } from '../campaign';
import { HARDPOINTS, ITEMS, fits } from '../items';
// Training salvage normally stays in the score. The first recovered gun brings
// its 10 salvage back to the garage exactly once, including on a pre-lab save.
export const twinDrumCannons = {
  prerequisite: { id: 'tut0', title: 'First Contact', link: './?training=first-contact' },
  recovery: 10,
  researchMissions: 1,
} as const;
export const designName = (id:string) => id === 'drum' ? 'Twin drum cannons' : ITEMS[id].name;
export const duration = (_id:string) => twinDrumCannons.researchMissions;
export const missionCount = (n:number) => n + (n === 1 ? ' mission' : ' missions');
export type ProjectStage = 'hidden' | 'ready' | 'active' | 'complete';
export const projectLabels = {
  ready: 'Ready to research', active: 'Research in progress', complete: 'Research complete'
};
export function awardSentry() {
  unlockMechs('Bastion');
  const c = campaign();
  if (c.s3Banked) return 0;
  c.s3Banked = true;
  const amount = c.researched.includes('drum') || c.projects?.drum ? 0 : twinDrumCannons.recovery;
  c.salvage += amount;
  saveCampaign();
  return amount;
}
export function projectStage(id = 'drum'): ProjectStage {
  if (!ITEMS[id]) return 'hidden';
  if (unlocked(id)) return 'complete';
  const c = campaign();
  if (c.projects?.[id]) return 'active';
  return id === 'drum' && !c.s3Banked ? 'hidden' : 'ready';
}
export const activeIds = () => Object.keys(campaign().projects ?? {}).filter(id => projectStage(id) === 'active');
export const pendingIds = () => (campaign().reveals ?? []).filter(id => projectStage(id) === 'complete');
export function markRevealed(id:string) {
  const c = campaign();
  if (c.reveals?.includes(id)) {
    c.reveals = c.reveals.filter(i => i !== id);
    saveCampaign();
  }
}
export function startResearch(id='drum') {
  const c = campaign();
  if (!ITEMS[id] || projectStage(id) !== 'ready' || c.salvage < ITEMS[id].research) return false;
  c.salvage -= ITEMS[id].research;
  (c.projects ??= {})[id] = duration(id);
  saveCampaign();
  return true;
}
export function advanceResearch() {
  const c = campaign(), active = activeIds();
  for (const id of active) {
    if (--c.projects![id] > 0) continue;
    delete c.projects![id];
    c.researched.push(id);
    (c.reveals ??= []).push(id);
  }
  if (active.length) saveCampaign();
}
// Equip one copy at a time. Recheck both slot and weight at confirmation.
export function fitOptions(id:string) {
  const gun = ITEMS[id];
  if (!gun || !unlocked(id)) return [];
  return campaign().roster.flatMap((mech, i) => {
    const hp = HARDPOINTS[mech.chassis];
    return hp.slots.flatMap((slot, k) => {
      if (!fits(slot,gun)) return [];
      const old = mech.loadout[k];
      const tons = loadoutTons(mech) - (old ? ITEMS[old].tons : 0) + gun.tons;
      const blocked = old === id ? 'Equipped' : tons > hp.tons ? 'Too heavy' : mech.armor[slot.loc] <= 0 ? 'Repair first' : '';
      return [{i,k,mech,loc:slot.loc,old,tons,limit:hp.tons,blocked}];
    });
  }).sort((a,b) => id === 'drum' ? Number(b.mech.chassis === 'Bastion') - Number(a.mech.chassis === 'Bastion') : 0);
}
export function equip(id:string, i:number, k:number) {
  const option = fitOptions(id).find(o => o.i === i && o.k === k);
  if (!option || option.blocked) return false;
  option.mech.loadout[k] = id;
  saveCampaign();
  return true;
}
