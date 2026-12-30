import { inspect, preloadDrums, renderDesign, renderSource } from './index';
import { dots, garageLabels, glyph, mountsFor, progressHeading, typeName, weaponGlyph, type LabAction } from './details';
import { campaign, unlocked, wrecked } from '../campaign';
import { firstProject, FIRST_PROJECTS, ITEMS } from '../items';
import { activeIds, pendingIds, designName, duration, missionCount, projectStage, twinDrumCannons } from './project';

const key = 's3-blueprint-seen';
const seen = () => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
export const labCompletionPending = () => pendingIds().length > 0;
export type GarageTab = keyof typeof garageLabels;

export function garageResources() {
  const c = campaign(), n = c.roster.filter(m=>!wrecked(m) && !m.rescued).length;
  return `<div><small>Squad ready</small><b class="cr">${n} / ${c.roster.length}</b></div>
    <div><small>Salvage</small><b class="sv">${glyph('salvage')}${c.salvage}</b></div>
    <button aria-label="Settings" data-a="settings">${glyph('settings')}</button>`;
}

export function garageTabs(tab:GarageTab) {
  const active = activeIds(), fresh = labCompletionPending() || (projectStage() === 'ready' && !seen());
  const status = fresh ? '<i class="s3-pip" aria-hidden="true"></i>' : active.length ? dots : '';
  const tabs = (['bay','research','missions'] as const).map(t => `
    <button data-a="${t}" ${t===tab ? 'aria-current="page"' : ''}>
      ${glyph(t)}<span>${garageLabels[t]}${t === 'research' ? status : ''}</span>
    </button>`).join('');
  return `<nav class="garage-tabs" aria-label="Garage">${tabs}</nav>`;
}

function record(id:string) {
  const item=ITEMS[id], stage=projectStage(id), ready=stage==='ready';
  const fresh=pendingIds().includes(id), active=stage==='active', twin = id==='drum';
  const title=designName(id);
  const category = typeName[item.type];
  const badge = `<span class="s3-category s3-${item.type}" title="${category}" aria-hidden="true">${glyph(weaponGlyph[item.type])}</span>`;
  // Only an ongoing project or a new unlock needs the larger action card.
  if (active || fresh) {
    const caption = twin ? 'Bastion' : id==='focus' ? 'Kestrel' : typeName[item.type];
    const state = active ? caption+' · '+missionCount(campaign().projects![id])+' left' : 'Research complete';
    return `<button class="s3-project" data-design="${id}" data-stage="${stage}">
      <span class="s3-plan">
        <span class="s3-description">
          <b>${badge}${title}</b>
          <span class="s3-destination">${state}</span>
          <strong>${active ? 'View progress' : 'Reveal weapon'}</strong>
        </span>
        <canvas class="s3-twins" width="420" height="285" aria-hidden="true"></canvas>
      </span>
      ${twin && active ? `<span class="s3-cause"><canvas width="180" height="114" aria-hidden="true"></canvas>
        <span>Unlocked by <b>S3 sentry cannon</b></span></span>` : ''}
    </button>`;
  }
  const short = ready && item.research > campaign().salvage;
  const value = ready ? item.research+' salvage' : mountsFor(id).length+' equipped';
  const timing = ready ? missionCount(duration(id)) : '';
  return `<button class="s3-record" data-design="${id}" data-stage="${stage}" data-short="${short}"
    aria-label="${title}, ${category}, ${value}${ready ? ', '+timing : ''}">
    <canvas width="152" height="100" aria-hidden="true"></canvas>
    ${badge}
    <b class="s3-item">${title}${ready ? `<small>${twin ? 'Bastion · ' : id==='focus' ? 'Kestrel · ' : ''}${timing}</small>` : ''}</b>
    ${ready ? `<span class="s3-price">${glyph('salvage')}${item.research}</span>` :
      `<span class="s3-mounted">${value}</span>`}
  </button>`;
}

function experimentalCard() {
  const enabled=unlocked('pc14'), fitted=mountsFor('pc14').length>0;
  return `<button type="button" class="pc-program" data-design="pc14">
    <span class="pc-tag">${glyph('bolt')}Experimental weapons</span>
    <b>${ITEMS.pc14.name}</b>
    <span class="pc-install">Bastion · Torso · 14 t</span>
    <strong>${enabled ? (fitted?'Equipped':'Unlocked') : 'Inspect prototype'} ${glyph('next')}</strong>
    <canvas width="360" height="280" aria-hidden="true"></canvas>
  </button>`;
}

export function labSheet() {
  const c = campaign();
  const demo = c.experimentalWeapons || c.crossingBanked || c.missions || new URLSearchParams(location.search).get('lab')==='pc14';
  const ids = [...FIRST_PROJECTS, ...Object.keys(ITEMS).filter(id=>!firstProject(id) && !ITEMS[id].experimental)];
  const active = activeIds(), ready=ids.filter(id=>projectStage(id)==='ready');
  const fresh=pendingIds(), owned=ids.filter(id=>unlocked(id) && !fresh.includes(id));
  const {prerequisite} = twinDrumCannons;
  const prompt = projectStage()==='hidden' ? `<div class="s3-locked"><div><small>First discovery</small>
    <b>Complete ${prerequisite.title}</b></div><a href="${prerequisite.link}">Play mission</a></div>` : '';
  const ongoing = active.map(id=>`<section class="s3-feature" data-stage="active"><h3>${glyph('research')}${progressHeading(id)}</h3>${record(id)}</section>`).join('');
  const readyTitle = ready.some(id => ITEMS[id].research <= campaign().salvage) ? 'Ready to research' : 'Research blueprints';
  const projects = ready.length ? `<section class="s3-feature"><h3>${glyph('research')}${readyTitle}</h3>${ready.map(record).join('')}</section>` : '';
  const unlockedSection = `<section class="s3-owned"><h3>${glyph('check')}Unlocked technology <span>${fresh.length+owned.length}</span></h3>
    ${fresh.map(record).join('')}
    <p>Unlock once. Fit unlimited copies for free in the Bay.</p>
    ${owned.map(record).join('')}</section>`;
  return `<div class="sheet garage-page s3-lab">
    <div class="hd"><h2>${garageLabels.research}</h2></div>${demo ? experimentalCard() : ''}${prompt}${ongoing}
    ${fresh.length ? unlockedSection+projects : projects+unlockedSection}
  </div>`;
}

export const renderLab = (hud:HTMLElement, onAction:(a:LabAction,design:string)=>void) => {
  if (campaign().roster.some(m=>m.loadout.includes('drum'))) preloadDrums().catch(()=>{});
  for (const card of hud.querySelectorAll<HTMLButtonElement>('[data-design]')) {
    const id = card.dataset.design!;
    const show = () => {
      card.disabled=true;
      try {
        if (!card.isConnected) return;
        // Anchor the selected record at its current screen position even if
        // the refreshed list changes order after a start, reveal or refit.
        const top = card.getBoundingClientRect().top;
        inspect('lab', card, action => {
          onAction(action,id);
          if (action !== 'refresh') return;
          const page = hud.querySelector<HTMLElement>('.s3-lab');
          const anchor = page?.querySelector<HTMLButtonElement>(`[data-design="${id}"]`);
          if (!page || !anchor) return;
          page.scrollTop += anchor.getBoundingClientRect().top - top;
          anchor.focus({ preventScroll:true });
        }, id);
        if (id === 'drum') try { localStorage.setItem(key,'1'); } catch { /* storage blocked */ }
      } catch {
        card.disabled=false;
        card.insertAdjacentText('beforeend',' Retry');
      } finally { card.disabled=false; }
    };
    card.onclick=show;
    const source=card.querySelector<HTMLCanvasElement>('.s3-cause canvas');
    if(source) renderSource(source).catch(()=>{source.hidden=true;});
    const thumb=card.querySelector('canvas')!;
    renderDesign(thumb,id,!ITEMS[id].experimental && (!unlocked(id)||pendingIds().includes(id))).catch(()=>{thumb.hidden=true;});
  }
};
