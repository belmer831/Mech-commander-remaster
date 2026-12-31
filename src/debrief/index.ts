import { firstLine as fc } from '../firstContactText';
import type { Sim } from '../sim';
import { line } from '../crossingCopy';
import type { TutDef, TutResult } from '../tutorials';
import { inspect, renderSource } from '../discovery';
import { projectStage, projectLabels } from '../discovery/project';
import { battleReport } from './record';
import { renderReport } from './view.js';
import report from './report.css?inline';
import results from './results.css?inline';
import layout from './layout.html?raw';
import kestrel from './kestrel.png';
import bastion from './bastion.png';
import warden from './warden.png';
import mark from './icon.svg';
import recovered from './recovered.svg';
import landing from '../assets/desert/deployment.webp';

export function showDebrief(sim: Sim, grade: TutResult, tut: TutDef, leave: () => void) {
  const dialog = document.createElement('dialog');
  dialog.id = 'mission-debrief';
  dialog.setAttribute('aria-label', tut.title + ' mission results');
  dialog.style.cssText = 'position:fixed;inset:0;margin:0;padding:0;border:0;width:100%;max-width:100%;height:100%;max-height:var(--visible-height,100%);background:#101c21;overflow:hidden';
  // Keep the report's touch targets, scroll position and styles local to this scene.
  const container = document.createElement('div');
  dialog.append(container);
  const root = container.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${report}\n${results}</style><div class="screen">${layout}</div>`;
  const crossing = tut.id === 'tut1';
  root.querySelector('.screen')!.classList.toggle('crossing', crossing);
  root.querySelector('#training')!.textContent = 'Training ' + String(tut.n).padStart(2, '0');
  root.querySelector('#results-title')!.textContent = root.querySelector('#mission-name')!.textContent = tut.title;
  root.querySelector('#objective')!.textContent = crossing ? 'Extract Warden' : fc('resultsObjective');
  root.querySelector('#lesson')!.textContent = tut.lesson.target;
  if (tut.id === 'tut0' && grade.crew !== undefined) {
    root.querySelector('.loot-title span')!.textContent = fc('resultsSalvage', { squad: grade.salvage - grade.crew, crew: grade.crew });
  }
  if (crossing) {
    root.querySelector('.diorama')!.setAttribute('aria-label', 'Kestrel, Warden and Bastion on the deployment pad');
    root.querySelector<HTMLElement>('.hero-unit.warden')!.hidden = false;
    root.querySelector<HTMLElement>('[data-route=Warden]')!.hidden = !sim.battle?.paths.Warden;
    root.querySelector<HTMLElement>('.rescue')!.hidden = false;
    const { title, body } = line(46);
    root.querySelector('#rescue-title')!.textContent = title;
    root.querySelector('#rescue-message')!.textContent = grade.review ? body + ' (Review only)'
      : grade.replay ? 'Warden made it home. Your hangar has kept its existing loadout and repairs.' : body;
    if (grade.recovery) {
      const { due } = grade.recovery;
      root.querySelector<HTMLElement>('.recovery-bill')!.hidden = false;
      root.querySelector('#haul')!.textContent = '+' + grade.salvage;
      root.querySelector('#due')!.textContent = due + ' salvage';
    }
  }
  const assets = { kestrel, bastion, warden, mark, recovered, landing };
  root.querySelectorAll<HTMLImageElement>('img[data-img]').forEach(img => {
    if (!crossing && img.dataset.img === 'warden') return;
    img.src = assets[img.dataset.img as keyof typeof assets];
  });
  const recoveredSentry = !crossing && grade.banked !== undefined;
  root.querySelector<HTMLElement>('.finds')!.hidden = !recoveredSentry;
  const find = root.querySelector<HTMLButtonElement>('#inspect-s3')!;
  if (recoveredSentry) {
    if (grade.banked != null) root.querySelector('#banked')!.textContent = '+' + grade.banked;
    else {
      find.querySelector('small')!.textContent = 'Recovered';
      const stage = projectStage();
      if (stage !== 'hidden') root.querySelector('#project-status')!.textContent = projectLabels[stage];
      root.querySelector('#banked')!.textContent = 'Previously';
    }
    find.onclick = () => inspect('debrief', find);
  }
  const back = renderReport(root, battleReport(sim, grade, tut.ratio), { kestrel, bastion, warden });
  dialog.oncancel = e => { e.preventDefault(); back(); };
  function close() {
    if (!dialog.isConnected) return;
    document.querySelector<HTMLDialogElement>('dialog.s3[data-origin="debrief"]')?.close();
    dialog.close();
    dialog.remove();
  }
  root.querySelector<HTMLButtonElement>('#hangar')!.onclick = () => { close(); leave(); };
  document.body.appendChild(dialog);
  container.tabIndex = -1;
  container.autofocus = true;
  dialog.showModal();
  if (recoveredSentry) {
    const canvas = find.querySelector('canvas')!;
    renderSource(canvas).catch(() => { canvas.hidden = true; });
  }
  return close;
}
