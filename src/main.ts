import Phaser from 'phaser';
import { campaign, saveCampaign } from './campaign';
import { World, RES, UIS, updateScale, uiSizePref } from './world';
import { UI, SAFE } from './ui';
import { Hangar } from './hangar';
import { makeMap, makeSandbox } from './map';
import * as tut from './tutorials';
import { Sim } from './sim';

function readSafe() {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);visibility:hidden';
  document.body.appendChild(d);
  const cs = getComputedStyle(d);
  // insets in layout px (the UI is drawn at UIS CSS px per layout px)
  SAFE.t = (parseFloat(cs.paddingTop) || 0) / UIS; SAFE.r = (parseFloat(cs.paddingRight) || 0) / UIS;
  SAFE.b = (parseFloat(cs.paddingBottom) || 0) / UIS; SAFE.l = (parseFloat(cs.paddingLeft) || 0) / UIS;
  d.remove();
}

async function start() {
  try { await Promise.race([document.fonts.load('600 16px "Chakra Petch"'), new Promise(r => setTimeout(r, 1500))]); } catch { /* fonts optional */ }
  readSafe();
  // Measure the full-screen #game box rather than window.innerWidth/innerHeight: iOS (especially a
  // home-screen web app) reports stale inner sizes at launch and right after rotation.
  const host = document.getElementById('game')!;
  const size = () => {
    const r = host.getBoundingClientRect();
    const w = r.width || window.innerWidth, h = r.height || window.innerHeight;
    return { w: Math.round(w * RES), h: Math.round(h * RES) };
  };
  const applySize = () => document.documentElement.style.setProperty('--hud-size', String(uiSizePref()));
  applySize();
  const s = size();
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', width: s.w, height: s.h, zoom: 1 / RES,
    pixelArt: true, backgroundColor: '#1a1d1a',
    scale: { mode: Phaser.Scale.NONE },
    input: { activePointers: 3 },
    scene: [Hangar, World, UI],
  });
  (window as unknown as { game: Phaser.Game }).game = game;
  (window as unknown as { __mk: typeof makeMap }).__mk = makeMap;
  (window as unknown as { __mkSandbox: typeof makeSandbox }).__mkSandbox = makeSandbox;
  (window as unknown as { __tut: typeof tut; __Sim: typeof Sim }).__tut = tut;
  (window as unknown as { __Sim: typeof Sim }).__Sim = Sim;
  (window as unknown as { __camp: typeof campaign; __saveCamp: typeof saveCampaign }).__camp = campaign;
  (window as unknown as { __saveCamp: typeof saveCampaign }).__saveCamp = saveCampaign;
  let last = '';
  const fit = () => {
    const n = size(); const key = n.w + 'x' + n.h;
    if (key === last) {
      // Interface settings can change while the viewport stays the same size.
      updateScale(); applySize(); readSafe(); return;
    }
    last = key;
    updateScale(); readSafe();
    game.scale.resize(n.w, n.h); game.scale.setZoom(1 / RES);
  };
  last = s.w + 'x' + s.h;
  // iOS fires resize/orientationchange before the new size settles, so re-check a few times after.
  const refit = () => { fit(); for (const t of [60, 250, 600, 1200]) setTimeout(fit, t); };
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', refit);
  window.visualViewport?.addEventListener('resize', refit);
  window.addEventListener('pageshow', refit);
  new ResizeObserver(refit).observe(host);
  refit();
}
start();
