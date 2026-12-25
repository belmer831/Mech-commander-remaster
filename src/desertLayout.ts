// First Contact is the first consumer of the desert diorama kit.
// Island cells are distinct from walkability: cover may occupy an island cell,
// but void is never traversable or a source of cover.
import type { ApproachInlet, GameMap } from './map';

// Projected vertical rise in world pixels at zoom=1 (not sprite-box height).
// Measured from the approved mesh/rigs at the battle renderer's scale:
// Kestrel pelvis 36, gun sockets 44, canopy 64; Bastion pelvis 55,
// gun sockets 69, roof 96. Cover rules stay in Sim.COVER_PARTS/los.
// Warden's current arm sockets are lower than the Kestrel's; art for that
// chassis must be reconciled separately, not by shrinking these obstacles.
export const DESERT_COVER_PX = { 1: 36, 2: 54, 3: 106 } as const;

// The edge language is functional: a straight perimeter interrupted only
// by these six identical arrival modules. Entries are in arena coordinates.
export const FIRST_CONTACT_INLETS: ApproachInlet[] = [
  {id:'east-light',x:22,y:1,inward:[-1,0]},
  {id:'west-light',x:-2,y:5,inward:[1,0]},
  {id:'east-raid',x:22,y:23,inward:[-1,0]},
  {id:'south-raider',x:1,y:28,inward:[0,-1]},
  {id:'south-boss',x:12,y:28,inward:[0,-1]},
  {id:'west-wave',x:-2,y:9,inward:[1,0]},
];
// Two diagonally spaced start cells, so simultaneous arrivals have room
// to turn. 'lane' defaults to the outermost cell bordering the centerline.
export function approachSpawn(a: ApproachInlet, lane=0): [number,number] {
  const [dx,dy]=a.inward, cx=a.x+1,cy=a.y+1;
  const depth=lane ? .5 : -.5, side=lane ? -.5 : .5;
  return [cx+dx*depth-dy*side,cy+dy*depth+dx*side];
}
export function desertIsland(m: GameMap, ox: number, oy: number) {
  const mask = new Uint8Array(m.w * m.h);
  const at = (x: number, y: number) => (y + oy) * m.w + x + ox;
  const fill = (x0: number, y0: number, x1: number, y1: number, v = 1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask[at(x,y)] = v;
  };
  fill(0,0,21,27);
  for(const a of FIRST_CONTACT_INLETS) fill(a.x,a.y,a.x+1,a.y+1);
  m.approaches=FIRST_CONTACT_INLETS.map(a=>({...a,x:a.x+ox,y:a.y+oy}));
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
  for (const [x,y] of [[0,3],[0,4],[7,0],[8,0],[21,6],[21,7],[0,18],[0,19],[3,27],[4,27],[17,27]]) {
    const i = at(x,y);
    if (!mask[i] || m.blocked[i]) continue;
    m.blocked[i] = 1; m.height[i] = 2; m.rocks.push({x:x+ox,y:y+oy});
  }
  m.island = mask;
  m.theme = 'desert';
  // Ground stamps use world coordinates. The receiving apron, the ribbed
  // vehicle tracks and the sand pockets are independent of pathfinding.
  const stamps = (pts:number[][]) => pts.map(([x,y])=>({x:x+ox,y:y+oy}));
  const lanes:[number,number,number,number][]=[
    [-2,10,4,10],[4,10,15,15],[15,15,8,25],[9,5,19,5],[15,15,20,16],
    [0,6,11,6],[11,5,11,13],[4,8,16,8],[6,10,16,10],[9,12,13,12],
  ];
  m.desert = {
    key:'first-contact-v4',lanes:lanes.map(([a,b,c,d])=>[a+ox,b+oy,c+ox,d+oy]),
    aprons:[{x:ox+13,y:oy+15,radius:2}],
    tracks:[
      stamps([[0,6],[2.4,6],[4.3,6.1],[6.3,7.9]]),
      stamps([[0,10],[3.1,10],[2.1,13.2],[5.4,16.6]]),
      stamps([[21.9,2],[18.1,2],[17.8,6.4],[16.2,7.9]]),
    ],
    scrub:stamps([[.83,4.84],[3.36,1.45],[4.74,1.2],[5.39,.48],[7.14,.93],
      [9.77,.64],[13.1,.47],[16.82,.48],[20.78,6.37],[21.48,8.72],[.45,12.38],
      [1.09,13.38],[.48,18],[4.22,26.74],[18.31,27.52],[21.5,18.42]]),
  };
  // Curated clusters tell the yard's story: receiving tracks and flattened
  // scrap by the gate, pressure vessels at the east service edge, mixed
  // reclaimable drive parts around the southern apron.
  m.desert.scrap = [[0,3,5],[0,4,6],[7,0,4],[8,0,1],[21,6,2],[21,7,3],[0,18,0],[0,19,4],[3,27,5],[4,27,3],[17,27,0]]
    .map(([x,y,style])=>({x:ox+x,y:oy+y,style})).filter(d=>m.rocks.some(r=>r.x===d.x&&r.y===d.y));
  m.desert.dressing = [[.5,8.5,1],[.5,11.5,0],[1.67,3.32,0],[.5,17.5,0],
    [6.5,.5,2],[9.5,.5,0],[3.5,2.5,0],[3.5,3.5,2],[20.5,6.5,1],[21.5,7.5,0],
    [20.5,16.5,2],[21.5,17.5,0],[3.5,27.5,1],[5.5,27.5,0],[16.5,27.5,2],[17.5,27.5,0],
    [7.5,21.5,0],[.99,3.42,2],[3.4,2.02,1]]
    .map(([x,y,style])=>({x:ox+x,y:oy+y,style})).filter(d=>{
      const i=Math.floor(d.y)*m.w+Math.floor(d.x);return mask[i]&&!m.blocked[i];
    });
  return m;
}

