// Campaign state between missions: salvage, the squad's loadouts and damage, research. Saved on the device.
import { CHASSIS, LOCS, type Loc, type Unit } from './sim';
import { BASTION_START, FIRST_PROJECTS, FIRST_PROJECT_TARGET, ITEMS, HARDPOINTS } from './items';
import type { Behavior } from './behavior';

export interface RosterMech { rescued?:boolean; rescueDue?:number; chassis: 'Warden' | 'Kestrel' | 'Bastion'; loadout: (string | null)[]; armor: Record<Loc, number>; beh?: Behavior }
export interface Campaign {
  v: 1; salvage: number; missions: number; wins: number;
  roster: RosterMech[]; researched: string[];
  experimentalWeapons?: boolean;
  s3Banked?: boolean;
  crossingBanked?:boolean;
  yardBanked?:boolean;
  projects?: Record<string, number>;
  reveals?: string[];
  last: null | { result: 'win' | 'lose' | 'retreat'; salvage: number };
}
const KEY = 'mech-proto-campaign-v1';
export const PATCH_FRACTION = 0.3;
export const ARMOR_PER_SALVAGE = 5;

export function maxArmor(m: RosterMech) { return CHASSIS[m.chassis].parts; }
// Training controls squad composition. Owned mechs bring their fitted weapons.
export const BAY_ORDER = ['Warden', 'Kestrel', 'Bastion'] as const;
function stockMech(chassis: RosterMech['chassis']): RosterMech {
  const loadout = chassis === 'Bastion' ? [...BASTION_START] : HARDPOINTS[chassis].stock.slice();
  return { chassis, loadout, armor: { ...CHASSIS[chassis].parts } };
}
export function fresh(): Campaign {
  return { v: 1, salvage: 0, missions: 0, wins: 0, roster: [stockMech('Kestrel')], researched: [], last: null };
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
  try {
    const s = localStorage.getItem(KEY);
    const saved = s && JSON.parse(s);
    if (saved?.v === 1) {
      cur = saved;
      if ('credits' in saved || saved.last?.credits !== undefined) {
        // Retire the old wallet without turning starter funds into research.
        delete saved.credits;
        if (saved.last) delete saved.last.credits;
        for (const m of saved.roster as RosterMech[]) {
          if (!m.rescued) continue;
          // A pending depot quote was also denominated in the old currency.
          if (m.rescueDue !== 0) delete m.rescueDue;
          m.rescueDue = repairCharge(m);
        }
        saveCampaign();
      }
    }
  } catch { /* storage blocked */ }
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

// Explicit debug opt-in. No research slots, mission flags or currency are consumed.
export function enableExperimentals() {
  const c=campaign();
  c.experimentalWeapons=true;
  addMechs(c, ['Bastion']);
  saveCampaign();
}
export const unlocked = (id: string) => ITEMS[id].experimental ? !!campaign().experimentalWeapons : ITEMS[id].research === 0 || campaign().researched.includes(id)
  || (id === 'lrm' && campaign().roster.some(m => m.chassis === 'Bastion'));
export function damage(m: RosterMech) { const mx = maxArmor(m); return LOCS.reduce((a, l) => a + (mx[l] - m.armor[l]), 0); }
// Bill each part separately so repairing them one by one has the same total.
export function repairCost(m: RosterMech, loc?: Loc): number {
  if (!loc) return LOCS.reduce((sum, l) => sum + repairCost(m, l), 0);
  const missing = Math.max(0, maxArmor(m)[loc] - m.armor[loc]);
  return Math.ceil(missing / ARMOR_PER_SALVAGE);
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

// The training crew covers any shortfall on damage brought home from training.
// Protect the choice even when the player repairs before visiting the Lab.
function repairBudget(c: Campaign) {
  const funded = FIRST_PROJECTS.some(id => c.projects?.[id] || c.researched.includes(id));
  const reserve = c.s3Banked && !c.missions && !funded ? FIRST_PROJECT_TARGET : 0;
  return Math.max(0, c.salvage - reserve);
}

export function repairCharge(m: RosterMech, loc?: Loc) {
  const c = campaign(), total = repairCost(m);
  if (!total) return 0;
  // Lock the depot discount at extraction. Earning more can't raise the quote.
  const due = m.rescued ? Math.min(repairBudget(c), m.rescueDue ?? Math.floor(total / 4))
    : c.s3Banked && !c.missions ? Math.min(repairBudget(c), total) : total;
  if (!loc) return due;
  // Allocate whole salvage cumulatively so all visible prices add up to the bill.
  let before = 0;
  for (const l of LOCS) {
    const after = before + repairCost(m, l);
    if (l === loc) return Math.floor(due * after / total) - Math.floor(due * before / total);
    before = after;
  }
  return 0;
}

export function needsPatch() {
  const { roster, salvage } = campaign();
  return roster.some(m => !m.rescued) && roster.every(m =>
    m.rescued ? repairCharge(m) > salvage : wrecked(m) && repairCharge(m, 't') > salvage);
}

export function patchUp() {
  if (!needsPatch()) return false;
  for (const m of campaign().roster) {
    if (m.rescued) continue;
    for (const l of LOCS) m.armor[l] = Math.max(m.armor[l], Math.round(maxArmor(m)[l] * PATCH_FRACTION));
  }
  saveCampaign();
  return true;
}

export function repair(m: RosterMech, loc?: Loc) {
  const c = campaign(), cost = repairCharge(m, loc);
  if (repairCost(m, loc) <= 0 || cost > c.salvage) return false;
  if (m.rescued) m.rescueDue = repairCharge(m) - cost;
  c.salvage -= cost;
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

// Transfer the squad and haul once. The S3 wreck is already included.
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
    if (!FIRST_PROJECTS.some(id => c.researched.includes(id) || c.projects?.[id])) c.salvage += 10;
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

// Keep only the salvage actually recovered, including on retreat.
export function finishMission(result: 'win' | 'lose' | 'retreat', salvage: number, armor: Record<Loc, number>[]) {
  const c = campaign();
  c.salvage += salvage; c.missions++; if (result === 'win') c.wins++;
  c.roster.forEach((m, i) => { if (armor[i]) m.armor = { ...armor[i] }; });
  c.last = { result, salvage };
  saveCampaign();
}

// Only collected salvage leaves the yard, once on the first clear.
export function finishYard(salvage:number){
  const c=campaign();
  if(c.yardBanked)return null;
  c.yardBanked=true;
  c.salvage+=salvage;
  saveCampaign();
  return salvage;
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
