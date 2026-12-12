import Phaser from 'phaser';
import { World, DPR } from './world';
import { UI, SAFE } from './ui';
import { makeMap } from './map';

function readSafe() {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);visibility:hidden';
  document.body.appendChild(d);
  const cs = getComputedStyle(d);
  SAFE.t = parseFloat(cs.paddingTop) || 0; SAFE.r = parseFloat(cs.paddingRight) || 0;
  SAFE.b = parseFloat(cs.paddingBottom) || 0; SAFE.l = parseFloat(cs.paddingLeft) || 0;
  d.remove();
}

async function start() {
  document.getElementById('anyway')?.addEventListener('click', () => document.body.classList.add('anyway'));
  try { await Promise.race([document.fonts.load('600 16px "Chakra Petch"'), new Promise(r => setTimeout(r, 1500))]); } catch { /* fonts optional */ }
  readSafe();
  const size = () => ({ w: Math.round(window.innerWidth * DPR), h: Math.round(window.innerHeight * DPR) });
  const s = size();
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', width: s.w, height: s.h, zoom: 1 / DPR,
    pixelArt: true, backgroundColor: '#1a1d1a',
    scale: { mode: Phaser.Scale.NONE },
    input: { activePointers: 3 },
    scene: [World, UI],
  });
  (window as unknown as { game: Phaser.Game }).game = game;
  (window as unknown as { __mk: typeof makeMap }).__mk = makeMap;
  game.events.once('ready', () => game.scene.start('ui'));
  window.addEventListener('resize', () => {
    readSafe();
    const n = size(); game.scale.resize(n.w, n.h); game.scale.setZoom(1 / DPR);
  });
}
start();
