// First Contact is the first consumer of the desert diorama kit.
// Island cells are distinct from walkability: cover may occupy an island cell,
// but void is never traversable or a source of cover.
import type { GameMap } from './map';

// Projected vertical rise in world pixels at zoom=1 (not sprite-box height).
// Measured from the approved mesh/rigs at the battle renderer's scale:
// Kestrel pelvis 36, gun sockets 44, canopy 64; Bastion pelvis 55,
// gun sockets 69, roof 96. Cover rules stay in Sim.COVER_PARTS/los.
// Warden's current arm sockets are lower than the Kestrel's; art for that
// chassis must be reconciled separately, not by shrinking these obstacles.
export const DESERT_COVER_PX = { 1: 36, 2: 54, 3: 106 } as const;

export function desertIsland(m: GameMap, ox: number, oy: number) {
  const mask = new Uint8Array(m.w * m.h);
  const at = (x: number, y: number) => (y + oy) * m.w + x + ox;
  const fill = (x0: number, y0: number, x1: number, y1: number, v = 1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask[at(x,y)] = v;
  };
  fill(0,0,21,27); fill(-8,8,-1,10);
  // A tile-aligned but deliberately irregular outline; the training anchors
  // and the original approach corridor stay on the island.
  for (const r of [[0,0,0,1], [21,0,21,0], [21,3,21,4], [0,14,0,15], [0,21,0,22], [0,27,0,27], [11,27,12,27], [21,27,21,27]]) fill(r[0],r[1],r[2],r[3],0);
  for (const r of [[-1,3,-1,5], [-1,17,-1,19], [22,5,22,7], [22,15,22,17], [6,-1,9,-1], [3,28,5,28], [16,28,17,28], [-7,7,-5,7], [-4,11,-2,11]]) fill(r[0],r[1],r[2],r[3]);
  // Erase the old enclosing ring; terrain ends at the new visible edge.
  for (const r of m.rocks) {
    const i = r.y * m.w + r.x;
    m.blocked[i] = 0; m.height[i] = 0;
  }
  m.rocks.length = 0;
  for (let i = 0; i < mask.length; i++) if (!mask[i]) { m.blocked[i] = 1; m.height[i] = 0; }
  // A handful of real rock obstacles, clustered at the periphery rather than
  // an invisible collision rim. Don't place cosmetic colliders inside lanes.
  // Leave the first sentry's southeast foreground open: tall scrap here
  // hides its one-tile silhouette at the fixed isometric camera angle.
  for (const [x,y] of [[0,3],[-1,4],[7,-1],[8,-1],[22,6],[21,6],[-1,18],[0,18],[3,28],[4,28],[17,28],[-6,7],[-4,11]]) {
    const i = at(x,y);
    if (!mask[i] || m.blocked[i]) continue;
    m.blocked[i] = 1; m.height[i] = 2; m.rocks.push({x:x+ox,y:y+oy});
  }
  m.island = mask;
  m.theme = 'desert';
  m.desert = {key:'first-contact-v2', lanes: ([[-8,9.5,4,10],[4,10,15,15],[15,15,8,25],[9,5,19,5],[15,15,20,16]] as [number,number,number,number][]).map(([a,b,c,d])=>[a+ox,b+oy,c+ox,d+oy]), aprons:[{x:ox+13,y:oy+15,radius:2}]};
  // Curated clusters tell the yard's story: receiving tracks and flattened
  // scrap by the gate, pressure vessels at the east service edge, mixed
  // reclaimable drive parts around the southern apron.
  m.desert.scrap = [[0,3,0],[-1,4,5],[7,-1,4],[8,-1,1],[22,6,3],[21,6,2],
    [22,16,4],[21,16,1],[-1,18,0],[0,18,4],[3,28,5],[4,28,3],[17,28,0],[-6,7,3],[-4,11,5]]
    .map(([x,y,style])=>({x:ox+x,y:oy+y,style})).filter(d=>m.rocks.some(r=>r.x===d.x&&r.y===d.y));
  m.desert.dressing = [[-5.5,8.5,1],[-3.5,10.5,0],[.5,4.5,2],[.5,17.5,0],
    [6.5,.5,2],[9.5,.5,0],[3.5,2.5,0],[3.5,3.5,2],[20.5,6.5,1],[21.5,7.5,0],
    [20.5,16.5,2],[21.5,17.5,0],[3.5,27.5,1],[5.5,27.5,0],[16.5,27.5,2],[17.5,27.5,0],
    [7.5,21.5,0],[14.5,16.5,1],[11.5,15.5,2]]
    .map(([x,y,style])=>({x:ox+x,y:oy+y,style})).filter(d=>{
      const i=Math.floor(d.y)*m.w+Math.floor(d.x);return mask[i]&&!m.blocked[i];
    });
  return m;
}
