// The report inspects recovered hardware. Only the garage can review a proposed conversion.
import { ITEMS } from '../items';
import { campaign, unlocked } from '../campaign';
import { designName, duration, fitOptions, markRevealed, missionCount, pendingIds, projectLabels, projectStage, startResearch } from './project';
import { copies, garageLabels, glyph, progressHeading, typeName, weaponSpecs, type LabAction } from './details';
import { buildWeapon } from './weapons.js';
import { decode, draw, orbitBounds } from './forge.js';
import sentry from './sentry.mesh?url';
import twin from './twin.mesh?url';
import bastion from './bastion.mesh?url';
import './workshop.css';

const sources = { sentry, twin, bastion };
type Mesh = keyof typeof sources;
const loaded = new Map<Mesh, Promise<unknown>>();
function load(id: Mesh) {
  let job = loaded.get(id);
  if (!job) {
    job = fetch(sources[id]).then(async response => {
      if (!response.ok) throw new Error('Unable to load ' + id);
      return decode(id, await response.arrayBuffer());
    }).catch(err => { loaded.delete(id); throw err; });
    loaded.set(id, job);
  }
  return job;
}

export const preloadDrums = () => load('twin');

const glyphs = {
  next: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  turn: '<path d="M16 16c4-1 6-2 6-5S17 6 12 6 2 8 2 11s4 5 10 5m-3-3 3 3-3 3"/>',
  eye: '<path d="M2 12Q12-4 22 12 12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>',
};
const icon = (id: keyof typeof glyphs) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none">${glyphs[id]}</svg>`;
const home = { item:[.98,.32], solo: [.59, .36], pair: [.77, .47], mech: [.59, 0] };

// The same recovered gun follows the player from results to the project.
export async function renderSource(canvas: HTMLCanvasElement) {
  await load('sentry');
  if (canvas.isConnected) {
    draw(canvas, { id: 'sentry', mode: 'solo', yaw: 1.078, pitch: .383 },
      { px: .03, py: .04, wire: false });
  }
}

// Keep only small, reusable raster thumbnails. Never retain detached DOM trees.
const thumbs = new Map<string,HTMLCanvasElement>();
export async function designThumbnail(id:string, wire:boolean, single:boolean, width:number, height:number) {
  const key=[id,wire,single,width,height].join(':');
  const cached=thumbs.get(key);
  if (cached) return cached;
  const twin=id==='drum';
  if (twin) await load('twin'); else buildWeapon(id);
  const canvas=document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  draw(canvas,{id:twin?'twin':id,mode:twin && !single?'pair':'solo',yaw:id==='pc14'?.79:single?1.22:twin ? .77 : 1.05,pitch:single?.27:twin ? .47 : .38},
    {px:.035,py:.065,wire});
  if (thumbs.size >= 40) thumbs.delete(thumbs.keys().next().value!);
  thumbs.set(key,canvas);
  return canvas;
}
export async function renderDesign(canvas:HTMLCanvasElement, id:string, wire:boolean, single=false) {
  const image=await designThumbnail(id,wire,single,canvas.width,canvas.height);
  if(canvas.isConnected) canvas.getContext('2d')!.drawImage(image,0,0);
}

type InspectFrom = 'debrief' | 'lab' | 'bay' | 'refit';
export function inspect(origin:InspectFrom, trigger?:HTMLButtonElement, onAction?: (action: LabAction) => void, id='drum',
  mount?:{ location:string; installed:boolean }) {
  const bay = origin==='bay' || origin==='refit', lab=origin==='lab', catalog=bay||lab;
  const parentView=origin==='refit'?'Refit':'Bay';
  const singleId=id==='drum'?'twin':id;
  const item = ITEMS[id], twin = id==='drum';
  const isNew = lab && pendingIds().includes(id);
  let reveal = isNew;
  const back = 'Back to results';
  if (document.querySelector('dialog.s3')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 's3';
  dialog.dataset.origin=origin;
  dialog.setAttribute('aria-labelledby', 's3-title');
  dialog.innerHTML = `
    <header>
      <b>${mount?.location ?? (lab?garageLabels.research:'Mission report')}</b>
      <span class="context"></span>
    </header>
    <div class="work-area">
      <div class="scene">
        <div class="env"></div><div class="grid"></div><div class="shadow"></div>
        <canvas tabindex="0" role="img" aria-describedby="s3-guide"></canvas>
        <div class="scene-head"><span></span>${lab ? '<button class="switch-view" hidden></button>' : ''}</div>
        <div class="tools"><span id="s3-guide">${icon('turn')} Drag to rotate</span></div>
        <div class="loading" role="status"></div>
      </div>
      <section>
        <div class="details" aria-live="polite"></div>
        <div class="controls">
          <button class="primary"></button>
          ${lab ? `<button type="button" class="inspect-back" aria-label="Back to ${garageLabels.research}">${glyph('down')}${garageLabels.research}</button>` : ''}
        </div>
      </section>
    </div>`;
  document.body.append(dialog);
  const get = <T extends HTMLElement = HTMLElement>(q: string) => dialog.querySelector<T>(q)!;
  const canvas = get<HTMLCanvasElement>('canvas');
  const scene = get('.scene'), shade = get('.shadow'), loader = get('.loading');
  const primary = get<HTMLButtonElement>('.primary');
  let mode: keyof typeof home = 'solo';
  let lastPlan: 'pair' | 'mech' | 'item' = twin && !bay ? 'pair' : 'item';
  let afterClose: LabAction = 'refresh';
  const previous = dialog.querySelector<HTMLButtonElement>('.inspect-back');
  function updateBack() {
    // The source has one return action of its own, to the exact parent view.
    if (previous) previous.hidden=mode==='solo';
    primary.classList.toggle('return-only',bay || mode==='solo');
    get('.context').textContent = mode === 'solo' ? 'First Contact' : twin && lab ? 'Bastion' : typeName[item.type];
  }
  let [yaw, pitch] = home[mode];
  let bounds: ReturnType<typeof orbitBounds> | undefined;
  let drag: { id: number; x: number; y: number } | undefined;
  let frame = 0, revision = 0, ready = false;

  function paint() {
    frame = 0;
    const { width: cw, height: ch } = canvas.getBoundingClientRect();
    if (!ready || !bounds || !cw || !ch || !dialog.open) return;
    const scale = drag ? Math.min(1.05, 540 / cw) : Math.min(2.25, Math.max(devicePixelRatio, 1.6), 1180 / cw, 1160 / ch);
    const w = Math.round(cw * scale), h = Math.round(ch * scale);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const original=mode==='solo', single=mode==='item';
    const view = { id: original ? 'sentry' : single ? singleId : 'twin', mode: mode === 'item' ? 'solo' as const : mode, yaw, pitch };
    const settings = { px:.025,py:.03,wire:dialog.dataset.wire==='true',orbit:{bounds,width:cw,height:ch} };
    const { project, units } = draw(canvas, view, settings);
    if (!settings.wire) {
      const [x,y] = project(original ? -.33 : bounds.x, 0, 0);
      if (mode==='mech') {
        // Both the floor and its contact shadow are pinned to the painted
        // lane even when a short display changes the canvas aspect ratio.
        canvas.style.top = (scene.clientHeight * .85 - y*ch/h)+'px';
      }
      shade.style.left = (canvas.offsetLeft + x*cw/w)+'px';
      shade.style.top = (canvas.offsetTop + y*ch/h)+'px';
      shade.style.width = units * (original || single ? 3.15 : 5.4)+'px';
      shade.style.height = units * 1.05+'px';
    }
    if (reveal && !original && mode!=='mech') {
      reveal=false;
      markRevealed(id);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // Both layers share the exact pose and fixed camera. Sweep the blueprint
        // off the painted mesh once, then discard the extra pixels.
        const tracing = document.createElement('canvas');
        tracing.width=w; tracing.height=h;
        tracing.className='s3-tracing';
        tracing.setAttribute('aria-hidden','true');
        draw(tracing,view,{...settings,wire:true});
        canvas.after(tracing);
        scene.classList.add('revealing');
        tracing.onanimationend=clearTracing;
      }
    }
    canvas.style.visibility = ''; shade.hidden = false;
  }
  function clearTracing() {
    scene.classList.remove('revealing');
    scene.querySelector('.s3-tracing')?.remove();
  }
  const redraw = () => { if (!frame) frame = requestAnimationFrame(paint); };
  const turn = (x: number, y: number) => {
    clearTracing();
    yaw += x;
    if (mode!=='mech') pitch = Math.max(-.24, Math.min(1.15, pitch + y));
    redraw();
  };
  scene.onpointerdown = e => {
    if (!ready || drag || e.button !== 0 || (e.target as Element).closest('button')) return;
    scene.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  scene.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    turn((e.clientX - drag.x) * 5.5 / scene.clientWidth, (drag.y - e.clientY) * 2 / scene.clientHeight);
    drag.x = e.clientX; drag.y = e.clientY;
  };
  scene.onlostpointercapture = e => { if (drag?.id === e.pointerId) { drag = undefined; redraw(); } };
  canvas.onkeydown = e => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    turn(e.key === 'ArrowRight' ? .17 : e.key === 'ArrowLeft' ? -.17 : 0,
      e.key === 'ArrowUp' ? .12 : e.key === 'ArrowDown' ? -.12 : 0);
  };

  function renderProject() {
    const stage = projectStage(id);
    if (item.experimental) {
      const enabled=unlocked(id);
      const hasBastion=campaign().roster.some(m=>m.chassis==='Bastion');
      const state=bay ? (mount?.installed?'Equipped':'Weapon details') : enabled ? 'Experimental · Unlocked' : 'Experimental weapons';
      primary.disabled=false;
      primary.innerHTML=bay ? glyph('down')+'Back to '+parentView : enabled ? glyph('bay')+'Refit Bastion'
        : glyph('bolt')+(hasBastion?'Unlock PC-14':'Unlock PC-14 + Bastion');
      get('.details').innerHTML=`
        <div class="eyebrow project-state pc-state">${state}</div>
        <h1 id="s3-title">${item.name}</h1>
        <p>${item.blurb}</p>
        ${weaponSpecs(item)}
        <div class="s3-figures">${item.heat} heat · ${item.arc*2}° firing arc</div>
        <p class="pc-note">${enabled ? 'Bastion only · Torso mount' :
          'Free test unlock. '+(hasBastion?'':'Adds Bastion to your garage. ')+'Equip in the Bay.'}</p>`;
      return;
    }
    if (stage === 'hidden') { dialog.close(); return; }
    const available = campaign().salvage, cost = item.research;
    const complete = stage === 'complete', active = stage === 'active';
    const remaining = campaign().projects?.[id] ?? duration(id);
    const canAfford = available >= cost;
    const need = cost - available;
    const short = stage === 'ready' && !canAfford;
    const header = bay ? (mount?.installed?'Equipped':'Weapon details') : active ? progressHeading(id) :
      `${complete ? (isNew ? 'Research complete' : 'Unlocked technology') : short ? 'Needs salvage' : projectLabels.ready}
       <span class="s3-hint">${complete ? '' : available+' available'}</span>`;
    const unsupported = lab && complete && !fitOptions(id).length;
    const action = complete ? (unsupported ? 'No compatible hardpoint' : 'View in Bay') : short
      ? 'Insufficient salvage' : 'Start research · '+cost+' salvage';
    const description = twin ? (complete ? 'Fit one drum cannon on each arm to cover Bastion’s missile blind spot.'
      : 'Adapt the S3’s drum feed so Bastion can hit enemies too close for its missiles.') : item.blurb;
    primary.disabled = !bay && (short || unsupported);
    if (previous) previous.hidden = active;
    primary.classList.toggle('return-only', bay || active);
    primary.innerHTML = bay || active ? glyph('down') + 'Back to ' + (bay ? parentView : garageLabels.research)
      : complete && !unsupported ? glyph('bay') + action : action + (primary.disabled ? '' : icon('next'));
    get('.details').innerHTML = `
      <div class="eyebrow project-state" data-stage="${short ? 'short' : stage}">${header}</div>
      <h1 id="s3-title">${bay?item.name:designName(id)}</h1>
      ${twin ? `<button class="s3-origin">
        <canvas width="200" height="126" aria-hidden="true"></canvas>
        <span><small>${complete ? 'Developed from' : 'Research unlocked by'}</small><b>S3 sentry cannon</b></span>
        ${icon('eye')}
      </button>` : ''}
      ${active ? '' : `<p>${bay && twin?'A compact drum feed for close targets inside missile range.':description}</p>`}
      ${weaponSpecs(item)}
      ${complete || id==='focus' ? `<div class="s3-figures">${item.heat} heat · ${item.arc*2}° firing arc</div>` : ''}
      ${complete ? copies(id) : `
       <dl class="s3-requirements">
         <div><dt>${active ? 'Salvage spent' : 'Salvage cost'}</dt>
           <dd>${glyph('salvage')}${cost}${short ? `<small>${need} short</small>` : ''}</dd></div>
         <div><dt>${active ? 'Time remaining' : 'Research time'}</dt>
           <dd>${icon('time')}${missionCount(remaining)}</dd></div>
       </dl>`}`;
    if (twin) {
      const source = get('.s3-origin');
      const thumbnail = source.querySelector('canvas')!;
      renderSource(thumbnail).catch(() => { thumbnail.hidden = true; });
      source.onclick = () => show('solo');
    }
  }

  async function show(next: keyof typeof home) {
    if (!catalog && next !== 'solo') return;
    const ticket = ++revision;
    clearTracing();
    drag = undefined;
    mode = next;
    const original = mode === 'solo', fitted = mode === 'mech';
    ready = false;
    dialog.dataset.view = mode;
    canvas.style.removeProperty('top');
    const blueprint = !original && !fitted && !unlocked(id) && !item.experimental;
    dialog.dataset.wire=String(blueprint);
    canvas.style.visibility = 'hidden'; shade.hidden = true;
    canvas.setAttribute('aria-label', (original ? 'S3 sentry cannon' : fitted ? 'Bastion with twin cannons' : (bay?item.name:designName(id))+(blueprint?' blueprint':'')) + (fitted ? '. Use left and right arrows to rotate.' : '. Use arrow keys to rotate.'));
    loader.textContent = 'Loading model…';
    get('.scene-head span').textContent = original ? 'Recovered' : fitted ? 'Fit preview' : blueprint ? 'Blueprint' : 'Weapon';
    if (lab) {
      const toggle = get('.switch-view');
      toggle.hidden = original || !twin;
      toggle.innerHTML = icon('eye') + (fitted ? (unlocked(id) ? 'View weapon' : 'View blueprint') : 'View on Bastion');
      if (next !== 'solo') lastPlan = next;
    }
    updateBack();
    dialog.scrollTop=0;
    if (original) {
      primary.disabled = false;
      const backLabel = catalog ? (lastPlan !== 'mech' ? (unlocked(id) ? 'Back to weapon' : 'Back to blueprint') : 'Back to Bastion') : back;
      primary.innerHTML = glyph('back') + backLabel;
      get('.details').innerHTML = `
        <div class="eyebrow">${catalog || trigger?.querySelector('small')?.textContent === 'Recovered' ? 'Recovered in First Contact' : 'New discovery'}</div>
        <h1 id="s3-title">S3 sentry cannon</h1>
        <p>This is the gun that hit Kestrel. We pulled its drum feed out of the wreck in one piece.</p>
        <div class="chief"><div class="portrait" role="img" aria-label="Chief mechanic"></div>
          <div><b>Chief mechanic</b>“Bastion’s missiles can’t hit anything inside ${ITEMS.lrm.min} tiles. Give me one mission and I’ll put a gun on each arm.”</div>
        </div>`;
    } else {
      renderProject();
    }
    try {
      if (original) await load('sentry');
      else if (fitted) await Promise.all([load('bastion'), load('twin')]);
      else if(next==='item' && !twin) buildWeapon(id);
      else await load('twin');
      if (ticket !== revision || !dialog.open) return;
      bounds = next==='item' ? orbitBounds(singleId,'solo') : orbitBounds(original ? 'sentry' : 'twin', next);
      ready = true;
      loader.textContent = '';
      [yaw, pitch] = item.experimental && next==='item' ? [.62,.33] : home[next];
      redraw();
    } catch {
      if (ticket !== revision || !dialog.open) return;
      loader.innerHTML = '<button>Reload 3D model</button>';
      get('.loading button').onclick = () => show(next);
    }
  }
  function goBack() {
    if (catalog && mode === 'solo') {
      void show(lastPlan);
      get('.s3-origin').focus({preventScroll:true});
    } else dialog.close();
  }
  if (previous) previous.onclick = goBack;
  dialog.oncancel = e => { e.preventDefault(); goBack(); };
  if (lab) {
    get('.switch-view').onclick = () => show(mode === 'pair' ? 'mech' : 'pair');
    primary.onclick = () => {
      if (mode === 'solo') { goBack(); return; }
      if (item.experimental && !unlocked(id)) {
        afterClose='unlock';
        dialog.close();
        return;
      }
      const stage = projectStage(id);
      if (stage === 'ready') {
        startResearch(id);
        renderProject();
        return;
      }
      if (stage === 'active') return goBack();
      if (stage !== 'complete') return;
      afterClose = 'bay';
      dialog.close();
    };
  } else {
    primary.onclick = goBack;
  }
  const observer = new ResizeObserver(redraw);
  observer.observe(scene);
  dialog.onclose = () => {
    revision++;
    observer.disconnect();
    cancelAnimationFrame(frame);
    dialog.remove();
    if (bay) window.dispatchEvent(new Event('bay-inspector'));
    if (lab) onAction?.(afterClose);
    else if (bay) { if (trigger?.isConnected) trigger.focus({preventScroll:true}); }
    else if (trigger?.isConnected) {
      trigger.querySelector('small')!.textContent = 'Recovered';
      trigger.focus({ preventScroll: true });
    }
  };
  updateBack();
  dialog.showModal();
  if (bay) window.dispatchEvent(new Event('bay-inspector'));
  void show(catalog ? lastPlan : 'solo');
}
