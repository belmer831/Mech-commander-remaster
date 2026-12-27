import { inspect, preloadDrums, renderDesign, renderSource } from './index';
import { dots, glyph, mountsFor, progressHeading, sizeName, typeName, type LabAction } from './details';
import { campaign, unlocked, wrecked } from '../campaign';
import { ITEMS } from '../items';
import { activeIds, pendingIds, designName, duration, missionCount, projectStage, twinDrumCannons } from './project';

const key = 's3-blueprint-seen';
const seen = () => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
export const labCompletionPending = () => pendingIds().length > 0;
export type GarageTab = 'bay' | 'research' | 'missions';

export function garageChrome(tab:GarageTab) {
  const c = campaign(), n = c.roster.filter(m=>!wrecked(m)).length;
  const active = activeIds(), fresh = labCompletionPending() || (projectStage() === 'ready' && !seen());
  const status = fresh ? '<i class="s3-pip" aria-hidden="true"></i>' : active.length ? dots : '';
  const tabs = (['bay','research','missions'] as const).map(t => `
    <button data-a="${t}" ${t===tab ? 'aria-current="page"' : ''}>
      ${glyph(t)}<span>${t[0].toUpperCase()+t.slice(1)}${t === 'research' ? status : ''}</span>
    </button>`).join('');
  return `<header class="bar garage-bar">
      <div><small>Squad ready</small><b class="cr">${n} / ${c.roster.length}</b></div>
      <div><small>Credits</small><b>${c.credits}</b></div>
      <div><small>Salvage</small><b class="sv">${glyph('salvage')}${c.salvage}</b></div>
      <button aria-label="Settings" data-a="settings">${glyph('settings')}</button>
    </header>
    <nav class="garage-tabs" aria-label="Garage">${tabs}</nav>`;
}

export function missionSheet(go:string) {
  const c = campaign(), active = activeIds();
  const project = active.length ? `<button data-a="research" class="s3-job">
      <span class="s3-line">${progressHeading(active[0])}</span>
      <b>${designName(active[0])}${active.length > 1 ? ' + ' + (active.length-1) : ''}</b>
      <span>Time remaining · ${missionCount(c.projects![active[0]])}</span></button>` : '';
  return `<div class="sheet garage-page s3-missions">
    <div class="hd"><h2>Missions</h2></div>
    ${project}
    <section class="s3-deploy">
      <h3>${glyph('campaign')}Campaign · Mission ${c.missions+1}</h3>
      <b>Dustline</b><p>Lead your squad into town. Bring home salvage and credits for the garage.</p>
      ${go}
    </section>
    <button class="s3-mode" data-a="training">${glyph('training')}<span><b>Training</b>Short missions with practice squads. Wins count toward research.</span>${glyph('next')}</button>
    <button class="s3-mode" data-a="sandbox">${glyph('sandbox')}<span><b>Sandbox</b>Try tactics without affecting research or rewards.</span>${glyph('next')}</button>
  </div>`;
}

function record(id:string) {
  const item=ITEMS[id], stage=projectStage(id), ready=stage==='ready', complete=stage==='complete';
  const fresh=pendingIds().includes(id), active=stage==='active', twin = id==='drum';
  const left=active ? campaign().projects![id] : duration(id);
  const time = missionCount(left) + (active?' left':'');
  const title=designName(id);
  const mounted = mountsFor(id).length;
  const short = ready && item.research > campaign().salvage;
  if (twin || active || fresh) {
    const caption = twin ? 'Bastion' : typeName[item.type];
    const state = mounted ? mounted+' equipped' : fresh ? 'Research complete' : caption+' · Ready to fit';
    return `<button class="s3-project" data-design="${id}" data-stage="${stage}">
      <span class="s3-plan">
        <span class="s3-description">
          <b>${title}</b>
          <span class="s3-destination">${complete ? state : ready ? item.research+' salvage · '+time : caption+' · '+time}</span>
          <strong>${ready ? 'Review project' : active ? 'View progress' : fresh ? 'Reveal weapon' : 'View weapon'}</strong>
        </span>
        <canvas class="s3-twins" width="420" height="285" aria-hidden="true"></canvas>
      </span>
      ${twin && !complete ? `<span class="s3-cause"><canvas width="180" height="114" aria-hidden="true"></canvas>
        <span>Unlocked by <b>S3 sentry cannon</b></span></span>` : ''}
    </button>`;
  }
  return `<button class="s3-record" data-design="${id}" data-short="${short}">
    <canvas width="152" height="100" aria-hidden="true"></canvas>
    <span class="s3-item"><b>${title}</b><span><i class="s3-${item.type}">${typeName[item.type]}</i> · ${sizeName[item.size]} · ${item.tons} tons</span></span>
    ${ready ? `<span class="s3-price">${item.research} salvage<small>${time}</small></span>` :
      `<span class="s3-mounted">${mounted} equipped</span>`}
    ${glyph('next')}
  </button>`;
}

export function labSheet() {
  const ids = ['drum',...Object.keys(ITEMS).filter(id=>id!=='drum')];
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
    <div class="hd"><h2>Research Lab</h2></div>${prompt}${ongoing}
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
    renderDesign(thumb,id,!unlocked(id)||pendingIds().includes(id)).catch(()=>{thumb.hidden=true;});
  }
};
