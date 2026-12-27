import { Hangar } from '../hangar';
import { campaign } from '../campaign';
import { ITEMS, HARDPOINTS } from '../items';
import { loadStars } from '../tutorials';
import { inspect } from './index';
import { awardSentry, designName, fitOptions, pendingIds, projectLabels, projectStage } from './project';

// The current garage has a single list for instant purchases. Keep its layout
// intact. When the dedicated Research Lab lands it can replace this adapter
// and use the same project data, inspector and campaign saves directly.
export class ResearchHangar extends Hangar {
  override renderHud() {
    const c = campaign();
    if (c.s3Banked === undefined && loadStars().tut0) awardSentry();
    super.renderHud();
    if (!this.hud) return;
    const stage = projectStage();
    const tab = this.hud.querySelector('[data-a="research"]');
    if (tab && (stage === 'ready' || pendingIds().length)) tab.append(' •');
    // The stock list omits data-v for locked and already-owned rows.
    // Read the same catalog label it renders, independent of row order.
    const row = Array.from(this.hud.querySelectorAll<HTMLElement>('.rcard,.opt'))
      .find(el => el.querySelector('b')?.textContent === ITEMS.drum.name);
    if (!row) return;
    if (this.open?.kind === 'mech') {
      const { i, slot } = this.open;
      if (stage !== 'complete') row.remove();
      else if (slot >= 0 && c.roster[i].armor[HARDPOINTS[c.roster[i].chassis].slots[slot].loc] <= 0) {
        row.removeAttribute('data-a');
        row.classList.add('no');
        row.lastElementChild?.append('Repair first');
      }
      return;
    }
    if (stage === 'hidden') { row.remove(); return; }
    row.innerHTML = `<div class="grow"><b>${designName('drum')}</b>
      <div class="dim">${projectLabels[stage]}</div></div>
      <button class="sm" data-a="blueprint">${stage === 'complete' ? 'View' : 'Blueprint'}</button>`;
    row.closest('.sheet')?.querySelector('h3')?.after(row);
    const button = row.querySelector('button')!;
    button.onclick = e => {
      e.stopPropagation();
      inspect('lab', button, action => {
        if (!this.hud.isConnected) return;
        if (action === 'missions') this.open = null;
        if (action === 'bay') {
          const options = fitOptions('drum');
          const mount = options.find(o => !o.blocked) ?? options[0];
          if (mount) {
            this.open = { kind: 'mech', i: mount.i, slot: mount.k };
            this.goPage(mount.i);
          }
        }
        this.renderHud();
      });
    };
  }
}
