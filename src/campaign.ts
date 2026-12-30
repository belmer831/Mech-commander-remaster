// Campaign state between missions: salvage, the squad's loadouts and damage, research. Saved on the device.
import { CHASSIS, LOCS, type Loc, type Unit } from './sim';
import { BASTION_START, FIRST_PROJECTS, FIRST_PROJECT_TARGET, ITEMS, HARDPOINTS } from './items';
import type { Behavior } from './behavior';

export interface RosterMech { rescued?:boolean; chassis: 'Warden' | 'Kestrel' | 'Bastion'; loadout: (string | null)[]; armor: Record<Loc, number>; beh?: Behavior }
export interface Campaign {
  v: 1; salvage: number; missions: number; wins: number;
  roster: RosterMech[]; researched: string[];
  experimentalWeapons?: boolean;
  s3Banked?: boolean;
  crossingBanked?:boolean;
  wardenArrival?:boolean;
  projects?: Record<string, number>;
  reveals?: string[];
  last: null | { result: 'win' | 'lose' | 'retreat'; salvage: number };
}
const KEY = 'mech-proto-campaign-v1';
export const PATCH_FRACTION = 0.3;
export const ARMOR_PER_SALVAGE = 3;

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
  cur.crossingBanked=cur.s3Banked=true;
  // Review-only balances. Production banks exactly what the squad picked up.
  const q=new URLSearchParams(location.search);
  const haul=q.has('route') ? 80 : 150;
  cur.salvage=q.has('shortfall') ? 80 : 370-ITEMS.focus.research+haul;
  cur.wardenArrival=!ready && !q.has('tray');
  const w=cur.roster[0];
  w.armor={...armor};w.rescued=true;
  if(ready){cur.salvage=repairCost(w);repair(w);repair(w);}
}
export function campaign(): Campaign {
  if (cur) return cur;
  try {
    const s = localStorage.getItem(KEY);
    const saved = s && JSON.parse(s);
    if (saved?.v === 1) {
      cur = saved;
      let migrated=false;
      if ('credits' in saved || saved.last?.credits !== undefined) {
        delete saved.credits;
        if (saved.last) delete saved.last.credits;
        migrated=true;
      }
      // Older builds saved a discounted quote. Preserve the wallet and
      // previously completed work, and price only the remaining damage.
      for(const mech of saved.roster){
        if('rescueDue' in mech){delete mech.rescueDue;migrated=true;}
        if(mech.rescued && !destroyedParts(mech).length){delete mech.rescued;migrated=true;}
      }
      if(migrated)saveCampaign();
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
export const wrecked = (m: RosterMech) => m.armor.t <= 0;
export const destroyedParts=(m:RosterMech)=>LOCS.filter(l=>m.armor[l]<=0);
const rebuiltArmor=(m:RosterMech,l:Loc)=>Math.round(maxArmor(m)[l]*PATCH_FRACTION);
// A replacement frame costs its rated capacity and includes its starter plating.
// The subsequent armor job charges only for the gap from that plating to full.
function armorCost(m:RosterMech,l:Loc) {
  const current=m.armor[l]>0 ? m.armor[l] : rebuiltArmor(m,l);
  return Math.ceil(Math.max(0,maxArmor(m)[l]-current)/ARMOR_PER_SALVAGE);
}
function frameCost(m:RosterMech,l:Loc) {
  return m.armor[l]<=0 ? maxArmor(m)[l] : 0;
}
export function repairCost(m:RosterMech,loc?:Loc):number {
  return loc ? frameCost(m,loc)+armorCost(m,loc) : LOCS.reduce((n,l)=>n+repairCost(m,l),0);
}

// Only the opening squad's plating is eligible for the First Contact
// research reserve. A frame or a Warden repair always costs full price.
export function repairCharge(m:RosterMech,loc?:Loc) {
  const c=campaign(), total=repairCost(m);
  if(m.chassis==='Warden'||!c.s3Banked||c.crossingBanked||c.missions||
      FIRST_PROJECTS.some(id=>c.projects?.[id]||c.researched.includes(id)))return loc?repairCost(m,loc):total;
  const frames=LOCS.reduce((n,l)=>n+frameCost(m,l),0), armor=total-frames;
  const due=Math.min(armor,Math.max(0,c.salvage-FIRST_PROJECT_TARGET-frames));
  if(!loc)return frames+due;
  if(!armor)return frameCost(m,loc);
  let before=0;
  for(const l of LOCS){
    const after=before+armorCost(m,l);
    if(l===loc)return frameCost(m,l)+Math.floor(due*after/armor)-Math.floor(due*before/armor);
    before=after;
  }
  return 0;
}

// A bulk operation is one stage, just like tapping an individual row.
export function repairStep(m:RosterMech,loc?:Loc){
  const broken=destroyedParts(m);
  const rebuild=loc ? broken.includes(loc) : broken.length>0;
  const parts=loc ? [loc] : rebuild ? broken : LOCS;
  const cost=rebuild ? parts.reduce((n,l)=>n+frameCost(m,l),0) : repairCharge(m,loc);
  return {rebuild,parts,cost};
}

export function needsPatch() {
  const { roster, salvage } = campaign();
  return roster.some(m => !m.rescued) && roster.every(m =>
    m.rescued ? repairCharge(m) > salvage : wrecked(m) && repairStep(m, 't').cost > salvage);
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
  const c=campaign(), {rebuild,parts,cost}=repairStep(m,loc);
  if(!repairCost(m,loc) || cost>c.salvage)return false;
  c.salvage-=cost;
  for(const l of parts)m.armor[l]=rebuild ? rebuiltArmor(m,l) : maxArmor(m)[l];
  if(m.rescued){
    delete c.wardenArrival;
    if(!destroyedParts(m).length)delete m.rescued;
  }
  saveCampaign(); return true;
}
export function loadoutTons(m: RosterMech) { return m.loadout.reduce((a, id) => a + (id ? ITEMS[id].tons : 0), 0); }
export function remainingArmor(u: Unit): RosterMech['armor'] {
  return Object.fromEntries(LOCS.map(l => [l, u.alive ? u.parts![l].hp : 0])) as RosterMech['armor'];
}

// Dead Air issues a fresh squad for each attempt. Replace the Bay snapshot
// by chassis so a cleaner replay can remove damage, even from a lost mech.
export function finishDeadAir(run: { result: string | null; player: Unit[] }) {
  if (run.result !== 'win' && run.result !== 'lose') return;
  const c = campaign();
  for (const u of run.player) {
    const mech = c.roster.find(m => m.chassis === u.name);
    if (!mech || !u.parts) continue;
    mech.armor = remainingArmor(u);
    if (mech.chassis === 'Warden') {
      delete mech.rescued;
      delete c.wardenArrival;
    }
  }
  saveCampaign();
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
  c.wardenArrival=true;
  saveCampaign();
  return { due: repairCost(mech) };
}
