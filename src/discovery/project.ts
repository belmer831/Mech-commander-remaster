import { campaign, saveCampaign, type RosterMech, unlocked, loadoutTons } from '../campaign';
import { firstProject, HARDPOINTS, ITEMS, fits } from '../items';
export const twinDrumCannons = {
  prerequisite: { id: 'tut0', title: 'First Contact', link: './?training=first-contact' },
} as const;
export const designName = (id:string) => id === 'drum' ? 'Twin drum cannons' : ITEMS[id].name;
export const duration = (id:string) => ITEMS[id].missions ?? 1;
export const missionCount = (n:number) => n + (n === 1 ? ' mission' : ' missions');
export type ProjectStage = 'hidden' | 'ready' | 'active' | 'complete';
export const projectLabels = {
  ready: 'Ready to research', active: 'Research in progress', complete: 'Research complete'
};
export function projectStage(id = 'drum'): ProjectStage {
  if (!ITEMS[id]) return 'hidden';
  if (unlocked(id)) return 'complete';
  if (ITEMS[id].experimental) return 'hidden';
  const c = campaign();
  if (c.projects?.[id]) return 'active';
  // Preserve active projects and unlocks from earlier saves. Only expose
  // later designs once the rescue is complete or the campaign is under way.
  if (firstProject(id)) return c.s3Banked ? 'ready' : 'hidden';
  return c.crossingBanked || c.missions ? 'ready' : 'hidden';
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
// Warden's free ballistic weapons must not bypass Bastion's cannon research.
// A separately researched design (e.g. the heavy autocannon) unlocks itself.
export function availableFor(mech: RosterMech, id: string) {
  if (mech.chassis === 'Bastion' && (id === 'ac' || id === 'lac')) return unlocked('drum');
  return unlocked(id);
}

// Equip one copy at a time. Recheck both slot and weight at confirmation.
export function fitOptions(id:string) {
  const gun = ITEMS[id];
  if (!gun || !unlocked(id)) return [];
  return campaign().roster.flatMap((mech, i) => {
    if (!availableFor(mech, id)) return [];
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
