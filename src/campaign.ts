// Campaign state between missions: money, salvage, the squad's loadouts and damage, research. Saved on the device.
import { CHASSIS, LOCS, type Loc } from './sim';
import { ITEMS, HARDPOINTS } from './items';
import type { Behavior } from './behavior';

export interface RosterMech { chassis: 'Warden' | 'Kestrel' | 'Bastion'; loadout: (string | null)[]; armor: Record<Loc, number>; beh?: Behavior }
export interface Campaign {
  v: 1; credits: number; salvage: number; missions: number; wins: number;
  roster: RosterMech[]; researched: string[];
  last: null | { result: 'win' | 'lose' | 'retreat'; credits: number; salvage: number };
}
const KEY = 'mech-proto-campaign-v1';
export const REPAIR_PER_POINT = 3; // credits per armor point
export const WIN_PAY = 900, LOSS_PAY = 250;

export function maxArmor(m: RosterMech) { return CHASSIS[m.chassis].parts; }
export function fresh(): Campaign {
  const mk = (chassis: RosterMech['chassis']): RosterMech => ({ chassis, loadout: HARDPOINTS[chassis].stock.slice(), armor: { ...CHASSIS[chassis].parts } });
  return { v: 1, credits: 600, salvage: 0, missions: 0, wins: 0, roster: [mk('Warden'), mk('Kestrel'), mk('Bastion')], researched: [], last: null };
}
let cur: Campaign | null = null;
export function campaign(): Campaign {
  if (cur) return cur;
  try { const s = localStorage.getItem(KEY); if (s) { const c = JSON.parse(s); if (c.v === 1) cur = c; } } catch { /* storage blocked */ }
  return cur ??= fresh();
}
export function saveCampaign() { try { localStorage.setItem(KEY, JSON.stringify(campaign())); } catch { /* storage blocked */ } }
export function resetCampaign() { cur = fresh(); saveCampaign(); }

export const unlocked = (id: string) => ITEMS[id].research === 0 || campaign().researched.includes(id);
export function damage(m: RosterMech) { const mx = maxArmor(m); return LOCS.reduce((a, l) => a + (mx[l] - m.armor[l]), 0); }
export const repairCost = (m: RosterMech, loc?: Loc) => REPAIR_PER_POINT * (loc ? maxArmor(m)[loc] - m.armor[loc] : damage(m));
export const wrecked = (m: RosterMech) => m.armor.t <= 0;
export function repair(m: RosterMech, loc?: Loc) {
  const c = campaign(), cost = repairCost(m, loc);
  if (cost <= 0 || cost > c.credits) return false;
  c.credits -= cost;
  for (const l of loc ? [loc] : LOCS) m.armor[l] = maxArmor(m)[l];
  saveCampaign(); return true;
}
export function research(id: string) {
  const c = campaign(), i = ITEMS[id];
  if (unlocked(id) || c.salvage < i.research) return false;
  c.salvage -= i.research; c.researched.push(id); saveCampaign(); return true;
}
export function loadoutTons(m: RosterMech) { return m.loadout.reduce((a, id) => a + (id ? ITEMS[id].tons : 0), 0); }
// mission over: pay out, bank salvage, and carry the squad's damage home
export function finishMission(result: 'win' | 'lose' | 'retreat', salvage: number, armor: Record<Loc, number>[]) {
  // a retreat keeps the salvage already picked up but earns no pay
  const c = campaign(), pay = result === 'win' ? WIN_PAY : result === 'lose' ? LOSS_PAY : 0;
  c.credits += pay; c.salvage += salvage; c.missions++; if (result === 'win') c.wins++;
  c.roster.forEach((m, i) => { if (armor[i]) m.armor = { ...armor[i] }; });
  c.last = { result, credits: pay, salvage };
  saveCampaign();
}
