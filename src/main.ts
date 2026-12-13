import Phaser from 'phaser';
import { campaign, saveCampaign } from './campaign';
import { World, RES, UIS, updateScale } from './world';
import { UI, SAFE } from './ui';
import { Hangar } from './hangar';
import { makeMap } from './map';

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
  document.getElementById('anyway')?.addEventListener('click', () => document.body.classList.add('anyway'));
  try { await Promise.race([document.fonts.load('600 16px "Chakra Petch"'), new Promise(r => setTimeout(r, 1500))]); } catch { /* fonts optional */ }
  readSafe();
  const size = () => ({ w: Math.round(window.innerWidth * RES), h: Math.round(window.innerHeight * RES) });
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
  (window as unknown as { __camp: typeof campaign; __saveCamp: typeof saveCampaign }).__camp = campaign;
  (window as unknown as { __saveCamp: typeof saveCampaign }).__saveCamp = saveCampaign;
  window.addEventListener('resize', () => {
    updateScale(); readSafe();
    const n = size(); game.scale.resize(n.w, n.h); game.scale.setZoom(1 / RES);
  });
}
start();
