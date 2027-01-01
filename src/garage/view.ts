import { toScreen } from '../iso';
import { palletGear } from '../salvage';
import { sfx } from '../sound';
import { prop } from '../terminal/view';
import type { World } from '../world';
import type { SalvageGarage } from './drill';
import { drawSalvageGarage } from './model';

const ease = (n: number) => n * n * (3 - 2 * n);

export class GarageView {
  private sprite: ReturnType<typeof prop>;
  private lastLift = -1;
  private lastExtension = -1;
  private lastState = '';
  private art: ReturnType<typeof palletGear>;
  detail = true;

  constructor(private w: World, readonly bay: SalvageGarage) {
    const { x, y } = bay.origin;
    this.sprite = prop(w, 'gura-'+x+'-'+y, toScreen(x+1.5,y+1), 104, 128, 62, 3);
    this.art = palletGear(w);
    // Southwest shadow, clear loading lane and permanent paint on the ground.
    const ground = w.add.graphics().setDepth(-60);
    const at = (dx: number, dy: number) => toScreen(x+dx,y+dy);
    ground.fillStyle(0x332241,.25).fillPoints([
      at(0,0),at(3,0),at(3,2),at(2.2,2.8),at(-.8,2.8),at(-.8,.8)
    ], true);
    const stripe = (left: number, top: number, width: number, height: number) => {
      const right=left+width, bottom=top+height;
      ground.fillStyle(0xffc074,.88).fillPoints([
        at(left,top),at(right,top),at(right,bottom),at(left,bottom)
      ],true);
    };
    for (const sign of [-1,1]) {
      stripe(1.47+sign*.98,2.13,.064,.68);
      stripe(1.47+sign*.98,3.10,.064,.29);
      stripe(sign===1?2.26:.53,3.33,.21,.06);
    }
    for(let i=-2;i<=2;i++)stripe(1.422+i*.29,2.465,.156,.325);
  }

  draw() {
    const { bay, w } = this;
    const door = bay.lift(w.acc), extension = bay.tray(w.acc);
    const state = bay.collected ? 'empty' : bay.ready ? 'ready' : bay.open ? 'opening' : 'closed';
    if (door !== this.lastLift || extension !== this.lastExtension || state !== this.lastState) {
      if (bay.open && this.lastState === 'closed') sfx.play('refit', .62);
      // At full extension the game takes over rendering and hit testing.
      this.sprite.paint(c => drawSalvageGarage(c, ease(door), ease(extension), bay.open,
        bay.collected, bay.ready || bay.collected ? undefined : this.art));
      this.lastLift = door;
      this.lastExtension = extension;
      this.lastState = state;
    }
    this.sprite.fade();
  }
}
