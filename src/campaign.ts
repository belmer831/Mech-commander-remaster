// Campaign state between missions: money, salvage, the squad's loadouts and damage, research. Saved on the device.
import { CHASSIS, LOCS, type Loc, type Unit } from './sim';
import { BASTION_START, ITEMS, HARDPOINTS } from './items';
import type { Behavior } from './behavior';

export interface RosterMech { rescued?:boolean; rescueDue?:number; chassis: 'Warden' | 'Kestrel' | 'Bastion'; loadout: (string | null)[]; armor: Record<Loc, number>; beh?: Behavior }
export interface Campaign {
  v: 1; credits: number; salvage: number; missions: number; wins: number;
  roster: RosterMech[]; researched: string[];
  s3Banked?: boolean;
  crossingBanked?:boolean;
  projects?: Record<string, number>;
  reveals?: string[];
  last: null | { result: 'win' | 'lose' | 'retreat'; credits: number; salvage: number };
}
const KEY = 'mech-proto-campaign-v1';
export const PATCH_FRACTION = 0.3;
export const REPAIR_PER_POINT = 1.5; // credits per armor point
export const WIN_PAY = 900, LOSS_PAY = 250;

export function maxArmor(m: RosterMech) { return CHASSIS[m.chassis].parts; }
// The campaign roster contains owned mechs only. Training supplies its own squad.
export const BAY_ORDER = ['Warden', 'Kestrel', 'Bastion'] as const;
function stockMech(chassis: RosterMech['chassis']): RosterMech {
  const loadout = chassis === 'Bastion' ? [...BASTION_START] : HARDPOINTS[chassis].stock.slice();
  return { chassis, loadout, armor: { ...CHASSIS[chassis].parts } };
}
export function fresh(): Campaign {
  return { v: 1, credits: 600, salvage: 0, missions: 0, wins: 0, roster: [stockMech('Kestrel')], researched: [], last: null };
}
export function unlockMechs(...names: RosterMech['chassis'][]) {
  if (addMechs(campaign(), names)) saveCampaign();
}
function addMechs({ roster }: Campaign, names: RosterMech['chassis'][]) {
  const additions = BAY_ORDER.filter(name => names.includes(name) && !roster.some(m => m.chassis === name));
  if (!additions.length) return false;
  roster.push(...additions.map(stockMech));
  roster.sort((a,b) => BAY_ORDER.indexOf(a.chassis) - BAY_ORDER.indexOf(b.chassis));
  return true;
}
let cur: Campaign | null = null;
let reviewingRepairs=false;
// A direct review of the two garage prompts never overwrites a saved roster.
export function previewRecovery(armor:RosterMech['armor'],ready:boolean){
  if(import.meta.env.MODE!=='review')return;
  reviewingRepairs=true;
  cur=fresh();
  addMechs(cur,['Warden','Bastion']);
  cur.crossingBanked=true;
  const w=cur.roster[0];
  w.armor={...armor};w.rescued=true;
  if(ready)repair(w);
}
export function campaign(): Campaign {
  if (cur) return cur;
  try { const s = localStorage.getItem(KEY); if (s) { const c = JSON.parse(s); if (c.v === 1) cur = c; } } catch { /* storage blocked */ }
  return cur ??= fresh();
}
export function saveCampaign() { if(reviewingRepairs)return; try { localStorage.setItem(KEY, JSON.stringify(campaign())); } catch { /* storage blocked */ } }
// Remove only this game's records. Other games can share the same storage origin.
export function resetCampaign() {
  for (const key of [KEY, 'mech-proto-mission-v1', 'mech-proto-mission-id', 'mech-drill-target',
    's3-blueprint-seen', 'mech-pause-on-discovery', 'mech-ui-size', 'mech-sound-effects', 'mech-music']) {
    localStorage.removeItem(key);
  }
  cur = fresh();
}

export const unlocked = (id: string) => ITEMS[id].research === 0 || campaign().researched.includes(id)
  || (id === 'lrm' && campaign().roster.some(m => m.chassis === 'Bastion'));
export function damage(m: RosterMech) { const mx = maxArmor(m); return LOCS.reduce((a, l) => a + (mx[l] - m.armor[l]), 0); }
// Keep credits whole. Round once per purchase, including Repair all.
export function repairCost(m: RosterMech, loc?: Loc) {
  const points = loc ? maxArmor(m)[loc] - m.armor[loc] : damage(m);
  return Math.round(points * REPAIR_PER_POINT);
}
export const wrecked = (m: RosterMech) => m.armor.t <= 0;
// Reattach arms in the bay, including for older rosters. Use the emergency
// patch floor so losing an arm never beats bringing it home at low health.
// Live combat and suspended battles keep their own per-part damage.
export function serviceArms() {
  let changed = false;
  for (const m of campaign().roster) {
    if (wrecked(m) || m.rescued) continue;
    for (const loc of ['la', 'ra'] as const) {
      const floor = Math.round(maxArmor(m)[loc] * PATCH_FRACTION);
      if (m.armor[loc] < floor) {
        m.armor[loc] = floor;
        changed = true;
      }
    }
  }
  if (changed) saveCampaign();
  return changed;
}

// Depot stock pays at least three quarters of Warden's first rebuild. Lock
// the quote at extraction so earning more credits can't raise the bill.
export function repairCharge(m: RosterMech, loc?: Loc) {
  if (!m.rescued) return repairCost(m, loc);
  const due = Math.min(campaign().credits, m.rescueDue ?? Math.floor(repairCost(m) / 4));
  if (!loc || !damage(m)) return due;
  // Allocate the remaining share across damaged parts. Rounding carries to
  // the last part, so repairing individually costs the same as Repair all.
  return Math.floor(due * (maxArmor(m)[loc] - m.armor[loc]) / damage(m));
}

export function repair(m: RosterMech, loc?: Loc) {
  const c = campaign(), cost = repairCharge(m, loc);
  if (repairCost(m, loc) <= 0 || cost > c.credits) return false;
  if (m.rescued) m.rescueDue = repairCharge(m) - cost;
  c.credits -= cost;
  for (const l of loc ? [loc] : LOCS) m.armor[l] = maxArmor(m)[l];
  if (m.rescued && !damage(m)) {
    delete m.rescued;
    delete m.rescueDue;
  }
  saveCampaign(); return true;
}
export function loadoutTons(m: RosterMech) { return m.loadout.reduce((a, id) => a + (id ? ITEMS[id].tons : 0), 0); }
export function remainingArmor(u: Unit): RosterMech['armor'] {
  return Object.fromEntries(LOCS.map(l => [l, u.alive ? u.parts![l].hp : 0])) as RosterMech['armor'];
}

// This training win transfers the squad and the haul once, without campaign
// pay or mission credit. The S3 wreck is already included in the haul.
export function finishFirstContact(run: { salvage: number; player: Unit[] }) {
  const c = campaign();
  if (c.s3Banked) return null; // A replay must not undo repairs or pay twice.
  addMechs(c, ['Bastion']);
  for (const u of run.player) {
    // The reinforcement comes from a hatch and has no campaign roster index.
    const mech = c.roster.find(m => m.chassis === u.name);
    if (mech && u.parts) mech.armor = remainingArmor(u);
  }
  c.s3Banked = true;
  c.salvage += run.salvage;
  saveCampaign();
  return run.salvage;
}

// Older saves have a completion star but no record of the squad's final
// armor or total haul. Keep their balance and any player refits intact.
export function restoreFirstContact() {
  const c = campaign();
  let changed = addMechs(c, ['Bastion']);
  if (c.s3Banked === undefined) {
    // Preserve the original one-time grant for pre-Lab saves.
    if (!c.researched.includes('drum') && !c.projects?.drum) c.salvage += 10;
    c.s3Banked = true;
    changed = true;
  }
  const b = c.roster.find(m => m.chassis === 'Bastion')!;
  if (!c.missions && !c.researched.length && b.loadout.join(',') === 'ac,ac,srm6') {
    b.loadout = [...BASTION_START];
    changed = true;
  }
  if (changed) saveCampaign();
}

// mission over: pay out, bank salvage, and carry the squad's damage home
export function finishMission(result: 'win' | 'lose' | 'retreat', salvage: number, armor: Record<Loc, number>[]) {
  // a retreat keeps the salvage already picked up but earns no pay
  const c = campaign(), pay = result === 'win' ? WIN_PAY : result === 'lose' ? LOSS_PAY : 0;
  c.credits += pay; c.salvage += salvage; c.missions++; if (result === 'win') c.wins++;
  c.roster.forEach((m, i) => { if (armor[i]) m.armor = { ...armor[i] }; });
  c.last = { result, credits: pay, salvage };
  saveCampaign();
}

// Roster ownership and field readiness are separate. A rescued Warden
// retains the exact surviving armor until the player authorizes repairs.
export function finishCrossing(run:{result:string|null;player:Unit[];salvage:number}){
  const c=campaign(), w=run.player.find(u=>u.name==='Warden');
  if(c.crossingBanked || run.result!=='win' || !w?.alive || !w.parts)return false;
  c.crossingBanked=true;
  c.salvage+=run.salvage;
  // Existing owners (including debug unlocks) keep their loadout and armor.
  if(c.roster.some(m=>m.chassis==='Warden')){saveCampaign();return false;}
  addMechs(c,['Warden']);
  const mech=c.roster.find(m=>m.chassis==='Warden')!;
  mech.armor=remainingArmor(w);
  if (!damage(mech)) { saveCampaign(); return false; }
  mech.rescued = true;
  const due = mech.rescueDue = repairCharge(mech);
  saveCampaign();
  return { covered: repairCost(mech) - due, due };
}
