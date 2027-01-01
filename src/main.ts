import { setupPlaytest } from './playtest';
import { drillFromQuery } from './awareness';
import { frames } from './performance';
import { prioritizeBay } from './launch';
import { updates } from './updates';
import { sfx } from './sound';
import Phaser from 'phaser';
import { preloadHunter } from './hunterRenderer';
import { rescueArmor } from './crossing';
import { campaign, saveCampaign, previewRecovery } from './campaign';
import { World, saveStore, RES, UIS, updateScale, uiSizePref, missionStore } from './world';
import { UI, SAFE } from './ui';
import { Hangar } from './hangar';
import { makeDrill, makeMap, makeSandbox } from './map';
import * as tut from './tutorials';
import { Sim } from './sim';

function readSafe() {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;padding:var(--safe-top) env(safe-area-inset-right) var(--safe-bottom) env(safe-area-inset-left);visibility:hidden';
  document.body.appendChild(d);
  const cs = getComputedStyle(d);
  // insets in layout px (the UI is drawn at UIS CSS px per layout px)
  SAFE.t = (parseFloat(cs.paddingTop) || 0) / UIS; SAFE.r = (parseFloat(cs.paddingRight) || 0) / UIS;
  SAFE.b = (parseFloat(cs.paddingBottom) || 0) / UIS; SAFE.l = (parseFloat(cs.paddingLeft) || 0) / UIS;
  d.remove();
}

async function start() {
  setupPlaytest(()=>game);
  const query = new URLSearchParams(location.search);
  const demolition = import.meta.env.MODE==='review' && query.get('sim') === 'demolition';
  let density = RES, lowerDetail = false;
  const smokeLab = import.meta.env.MODE === 'smoke';
  const deadAir = query.get('training')==='dead-air' && (import.meta.env.MODE==='review' || !!tut.loadStars().tut1);
  const terminal = query.get('training')==='terminal';
  const repair = query.get('training') === 'repair';
  const garage = query.get('training') === 'garage';
  const checkpoint = query.get('training') === 'checkpoint';
  const fortress = query.get('training') === 'fortress';
  const gate = query.get('training')==='gate' && (import.meta.env.MODE==='review' || !!tut.loadStars().tut0);
  const crossing = query.get('training')==='crossing' && (import.meta.env.MODE==='review' || !!tut.loadStars().tut0);
  const recovery=import.meta.env.MODE==='review' && crossing && ['47','48'].includes(query.get('beat')??'');
  if(recovery)previewRecovery(rescueArmor,query.get('beat')==='48');
  const direct = !recovery && (repair || garage || checkpoint || fortress || terminal || gate || deadAir || crossing || query.get('training') === 'first-contact') && query.get('vfx') !== 'bastion';
  const resuming=!direct && import.meta.env.MODE!=='ambush' && !!saveStore.get();
  const drill=!resuming && drillFromQuery(query,import.meta.env.MODE==='ambush');
  const bay = !demolition && !drill && !direct && !smokeLab && query.get('vfx') !== 'bastion' && !resuming;
  if (bay) prioritizeBay();
  const first = demolition || direct || drill ? 'Kestrel' : campaign().roster[0]?.chassis;
  preloadHunter(first==='Kestrel' ? 'kestrel/k02' : first==='Bastion' ? 'bastion/h1-07a' : 'hunter/d1');
  // Garage layout already realigns when fonts finish loading.
  if (bay) void document.fonts?.load('600 16px "Chakra Petch"').catch(() => {});
  readSafe();
  const host = document.getElementById('game')!;
  const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)');
  const size = () => {
    const root = document.documentElement;
    const home = installed.matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    const top = SAFE.t * UIS;
    // Only a full-width installed window with an inset at both the top of
    // the display and inside the app draws underneath the status bar.
    const overlay = home && top > 0 && innerHeight > innerWidth &&
      Math.abs(screen.width - innerWidth) < 2 && screen.height > screen.width;
    const visual = window.visualViewport?.height ?? 0;
    // WebKit can leave clientHeight at its launch value after both live
    // viewport readings have grown. Never enlarge the game from screen alone.
    const heights = [visual, innerHeight];
    if (!overlay || !visual || Math.abs(visual - innerHeight) > 1) heights.push(root.clientHeight);
    const visible = Math.floor(Math.min(...heights.filter(h => Number.isFinite(h) && h > 0)));
    root.style.setProperty('--visible-height', Number.isFinite(visible) ? visible + 'px' : '100%');
    // If the overlay viewport ends short, that strip already separates the
    // controls from the home indicator. Keep the ordinary button margin.
    const gap = screen.height - visible;
    const credit = overlay && gap > 0 && gap <= top + 1 ? gap : 0;
    root.style.setProperty('--bottom-gap', credit + 'px');
    const r = host.getBoundingClientRect();
    const w = r.width || window.innerWidth, h = r.height || window.innerHeight;
    // Only the moving field is resolution-limited. The composited city and
    // all text stay sharp. Limit both phone density and total tablet pixels.
    if (demolition) density = Math.min(RES, lowerDetail ? 1.2 : 1.75,
      Math.sqrt((lowerDetail ? 740000 : 1400000) / (w * h)));
    return { w: Math.round(w * density), h: Math.round(h * density) };
  };
  const applySize = () => document.documentElement.style.setProperty('--hud-size', String(uiSizePref()));
  applySize();
  const s = size();
  // Resolve the link once per page load, before the hangar checks for a save.
  if (direct) {
    missionStore.linkedTraining = repair ? 'repair' : garage ? 'garage' : checkpoint ? 'checkpoint' : fortress ? 'fortress' : terminal ? 'terminal' : gate ? 'gateDrill' : deadAir ? 'tutAir' : crossing ? 'tut1' : 'tut0';
  }
  if (!demolition && !drill && !smokeLab && query.get('vfx') !== 'bastion') updates.start();
  const scenes = demolition ? [await (await import('./demolition/scene')).prepareRange()] :
    smokeLab ? [(await import('./smokeLab')).SmokeLab] : query.get('vfx') !== 'bastion' ? [Hangar, World, UI]
    : query.get('v') === '7' ? [(await import('./bastionField')).BastionField]
    : query.get('v') === '6' ? [(await import('./bastionV6')).BastionV6]
    : [(await import('./destructionLab')).DestructionLab];
  const game = new Phaser.Game({
    type: query.get('launchCanvas') === '1' ? Phaser.CANVAS : Phaser.AUTO, parent: 'game', width: s.w, height: s.h, zoom: 1 / density,
    // Leave room for 60 Hz timestamps rounded slightly below 16.67 ms.
    ...(demolition ? { transparent:true, fps: { target:60, limit:64, smoothStep:false } } : {}),
    // The game uses its own outlines. No object uses Phaser's pre-FX target pool.
    disablePreFX: true,
    pixelArt: true, backgroundColor: '#1a1d1a',
    scale: { mode: Phaser.Scale.NONE },
    input: { activePointers: 3 },
    scene: scenes,
    callbacks: { postBoot: game => sfx.init(game) },
  });
  game.events.on(Phaser.Core.Events.PRE_STEP, frames.frame);
  const ready = () => {
    if (!game.scene.getScenes(true).length) return;
    game.events.off(Phaser.Core.Events.POST_RENDER, ready);
    window.dispatchEvent(new Event('game-ready'));
  };
  game.events.on(Phaser.Core.Events.POST_RENDER, ready);
  (window as unknown as { game: Phaser.Game }).game = game;
  (window as unknown as { __mk: typeof makeMap }).__mk = makeMap;
  (window as unknown as { __mkSandbox: typeof makeSandbox }).__mkSandbox = makeSandbox;
  (window as unknown as { __mkDrill: typeof makeDrill }).__mkDrill = makeDrill;
  (window as unknown as { __tut: typeof tut; __Sim: typeof Sim }).__tut = tut;
  (window as unknown as { __Sim: typeof Sim }).__Sim = Sim;
  (window as unknown as { __camp: typeof campaign; __saveCamp: typeof saveCampaign }).__camp = campaign;
  (window as unknown as { __saveCamp: typeof saveCampaign }).__saveCamp = saveCampaign;
  let last = '';
  const fit = () => {
    updateScale(); applySize(); readSafe();
    const n = size(); const key = n.w + 'x' + n.h;
    if (key === last) return;
    last = key;
    game.scale.resize(n.w, n.h); game.scale.setZoom(1 / density);
  };
  last = s.w + 'x' + s.h;
  if (demolition) game.events.once('demolition-budget', () => {
    lowerDetail = true;
    game.events.once(Phaser.Core.Events.POST_RENDER, fit);
  });
  // iOS fires resize/orientationchange before the new size settles, so re-check a few times after.
  const refit = () => { fit(); for (const t of [60, 250, 600, 1200]) setTimeout(fit, t); };
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', refit);
  window.visualViewport?.addEventListener('resize', refit);
  window.addEventListener('pageshow', refit);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refit(); });
  const observer = new ResizeObserver(fit);
  observer.observe(document.documentElement);
  observer.observe(host);
  refit();
}
start();
