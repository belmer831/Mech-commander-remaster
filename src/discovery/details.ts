import { campaign } from '../campaign';
import { HARDPOINTS, LOC_NAME, type Item } from '../items';
import { duration, projectLabels } from './project';

// Keep the existing action IDs independent of the labels shown in navigation.
export const garageLabels = { bay: 'Bay', research: 'Lab', missions: 'Missions' } as const;
export const weaponGlyph = { B: 'cannon', E: 'bolt', M: 'rocket' } as const;
export const typeName = { B: 'Ballistic', E: 'Energy', M: 'Missile' };
export const sizeName = ['', 'Small', 'Medium', 'Large', 'Superheavy'];
const paths = {
  undo: 'M9 5l-6 6 6 6M3 11h11a6 6 0 0 1 6 6v2',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5m0-9v.4',
  down: 'M5 9l7 7 7-7',
  plus: 'M5 12h14M12 5v14',
  research: 'M8 3h8M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
  cannon: 'M3 16V8h8l3 2h7v4h-7l-3 2zm4-8v8m7-6v4m4-4v4M5 16v3h5v-3',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  rocket: 'M9 14 7 9l6-6 8-1-1 8-6 6zM7 9l-5 4 5 1m7 2-3 5-1-5M6 18l-3 3m11-12 1 1',
  crosshair: 'M3 12h4m10 0h4m-9-9v4m0 10v4M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M11 12h2',
  mount: 'M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4M8 10l4-2 4 2v4l-4 2-4-2z',
  weight: 'M9 8a3 3 0 1 1 6 0M6 8h12l3 12H3z',
  reach: 'M3 6v12M21 6v12M4 12h16M8 8l-4 4 4 4m8-8 4 4-4 4',
  cycle: 'M4 11a8 8 0 1 1 1 5m-1-5V5m0 6h6m2-4v5l3 2',
  repair: 'M21 6a6 6 0 0 1-7.8 7.8l-7 7a2.2 2.2 0 0 1-3-3l7-7A6 6 0 0 1 18 3l-4 4 3 3z',
  refit: 'M3 5h10l2 2h7v4h-7l-2 2H3zM6 5v8m6-8v8m5-6v4M5 13v4h7v-4M3 20h11',
  bay: 'M2 21V8l10-5 10 5v13h-5V10H7v11H2M9 14h6M9 18h6',
  missions: 'M4 21V4l5-1 6 2 5-1v11l-5 1-6-2-5 1',
  check: 'M4 12l5 5L20 6',
  next: 'M9 5l7 7-7 7',
  back: 'M19 12H5m6-6-6 6 6 6',
  settings: 'M3 7h10m4 0h4M3 17h4m4 0h10M13 4h4v6h-4zM7 14h4v6H7z',
  salvage: 'M3 7l9-5 9 5v10l-9 5-9-5zM8 10l4-2 4 2v4l-4 2-4-2z',
  campaign: 'M3 12h6m6 0h6M12 3v6m0 6v6M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  lock: 'M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2M7 10V7a5 5 0 0 1 10 0v3m-5 5v2',
  training: 'M2 9l10-5 10 5-10 5L2 9M6 11v6l6 3 6-3v-6M22 9v7',
  sandbox: 'M3 7l9-5 9 5-9 5-9-5v10l9 5 9-5V7M12 12v10',
};
export const glyph = (name: keyof typeof paths) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
// Keep these descriptive tiles subordinate to the two research requirements.
export function weaponSpecs(item:Item) {
  const tile = (label:string, value:string, symbol:keyof typeof paths) =>
    `<div><dt>${label}</dt><dd>${glyph(symbol)}${value}</dd></div>`;
  return `<dl aria-label="Weapon specifications" class="s3-specs" data-family="${item.type}">
    ${tile('Weapon type',typeName[item.type],weaponGlyph[item.type])}
    ${tile('Min. hardpoint',sizeName[item.size],'mount')}
    ${tile(item.id==='drum' ? 'Weight / gun' : 'Weight',item.tons+' tons','weight')}
    ${tile('Damage/shot',String(item.dmg),'crosshair')}
    ${tile('Range',item.min+'–'+item.range+' tiles','reach')}
    ${tile(item.experimental ? 'Reload' : 'Fire cycle',(item.shots>1 ? item.shots+' shots/' : '')+item.cd+' s','cycle')}
  </dl>`;
}

export type LabAction = 'refresh' | 'bay' | 'unlock';
export const dots = '<i class="s3-dots" aria-hidden="true"><i></i><i></i><i></i></i>';
export function progressHeading(id: string) {
  const remaining = campaign().projects![id], total = duration(id);
  const segments = Array.from({length:total}, (_, n) =>
    `<i class="${n < total - remaining ? 'done' : n === total - remaining ? 'now' : ''}"></i>`).join('');
  return `<span class="s3-running">${projectLabels.active}${dots}</span>
    <span class="s3-track" aria-hidden="true">${segments}</span>`;
}

// Count only committed copies. A preview is never part of this summary.
export function mountsFor(id:string) {
  return campaign().roster.flatMap(m=>m.loadout.flatMap((w,k)=>w===id ?
    [{mech:m,loc:HARDPOINTS[m.chassis].slots[k].loc}] : []));
}
export function copies(id:string) {
  const mounts=mountsFor(id);
  const locations=campaign().roster.flatMap(m=>{
    const parts=mounts.filter(x=>x.mech===m).map(x=>x.loc);
    if (!parts.length) return [];
    const both=parts.includes('ra') && parts.includes('la');
    return [m.chassis+' · '+(both?'both arms':parts.map(l=>LOC_NAME[l].toLowerCase()).join(', '))];
  });
  return `<div class="s3-copies"><div><strong>Unlimited copies</strong><b>${mounts.length} equipped</b></div>
    ${mounts.length ? `<small>${locations.join(' &nbsp; / &nbsp; ')}</small>` : '<small>Free to fit on compatible hardpoints.</small>'}
  </div>`;
}
