import {Sim,CHASSIS,IW,type Unit} from '../sim';
import {G,type GameMap,type Spawn} from '../map';
import {HARDPOINTS} from '../items';

export type Pt=[number,number];
export const xy=([x,y]:Pt)=>({x,y});
export const cols=36, rows=39;
export const routes:Pt[][]=[
  [[4.5,15.5],[8.5,15.5],[8.5,23.5],[4.5,23.5]],
  [[31.5,14.5],[27.5,14.5],[27.5,23.5],[31.5,23.5]],
  [[14.5,4.5],[18.5,4.5],[18.5,18.5],[14.5,18.5]],
];
// Shared dockyard footprint. A roof blocks sight. A low breastwork protects
// only the parts covered from the incoming bearing. All rectangles are solid.
export const roofs=[
  [1,9,4,3],[8,4,3,6],[22,3,4,4],[28,8,6,3],
  [11,12,2,9],[22,8,2,6],[22,15,2,6],[12,23,3,3],[22,23,3,3],
  [2,26,4,2],[30,26,4,2],[6,18,1,3],[29,17,1,4],
  // Leave a two-tile approach for Bastion. The east flank stays one tile wide.
  [14,27,4,2],[20,27,3,2],[2,33,3,3],[31,33,3,3]
];
export const barriers=[
  [9,30,2,1],[25,30,2,1],[4,30,1,1],[31,30,1,1],
  [15,23,7,1],[7,11,2,1],[26,9,1,3],
  [16,7,1,3],[19,11,2,1],[12,6,1,1],[10,34,2,1],[24,34,2,1]
];
export const docks:Pt[]=[[16.5,35.5],[20.5,35.5],[18.5,35.5]];
export function field():GameMap{
  const n=cols*rows,blocked=new Uint8Array(n),height=new Uint8Array(n);
  const spawns=routes.map((r,i):Spawn=>({
    type:(['Jackal','Raider','Warlord'] as const)[i],...xy(r[0]),
    patrol:r.slice(1).concat([r[0]]).map(xy),group:['west','east','core'][i]
  }));
  const m:GameMap={w:cols,h:rows,blocked,height,ground:new Uint8Array(n).fill(G.Yard),
    playerStart:xy(docks[0]),walls:[],buildings:[],props:[],rocks:[],spawns,
    sites:spawns.map(({x,y,group,type},i)=>({id:String(i+1),x,y,grp:group,name:type,
      r:1,kind:'kill',blds:[],need:1,optional:false}))};
  for(const list of [roofs,barriers])for(const [x,y,w,h] of list){
    const z=list===roofs?3:2;
    if(z===3)m.buildings.push({x,y,w,d:h,kind:'block',seed:x+y,h:3,hp:2200,maxHp:2200,banner:false,alive:true});
    for(let a=x;a<x+w;a++)for(let b=y;b<y+h;b++){
      blocked[b*cols+a]=1;height[b*cols+a]=z;
      if(z===2)m.walls.push({x:a,y:b,h:2});
    }
  }
  return m;
}
export function start(){
  const s=new Sim(field(),(['Warden','Kestrel','Bastion'] as const).map(chassis=>({
    chassis,armor:{...CHASSIS[chassis].parts},
    loadout:chassis==='Bastion'?['ac','ac','lrm']:[...HARDPOINTS[chassis].stock]
  })));
  s.player.forEach((u,i)=>{
    u.px=u.x=docks[i][0];u.py=u.y=docks[i][1];
    u.torso=u.ptorso=u.face=u.pface=-Math.PI/2;s.setHoldFire(u,true);
  });
  s.enemies.forEach((u,i)=>{
    u.face=u.pface=u.torso=u.ptorso=i===1?Math.PI:0;
    // Keep the patrol on the surveyed centerline when the sim adds its
    // standard odd-ID drift to waypoints.
    const drift=(u.id%2)*.8;
    u.patrol=u.patrol.map(p=>({x:p.x-drift,y:p.y-drift}));
  });
  const boss=s.enemies[2];
  boss.weapons=[IW('ac','la'),IW('ac','ra'),IW('pc14','t')];
  boss.maxRange=Math.max(...boss.weapons.map(w=>w.range));
  boss.engage=.9*Math.min(...boss.weapons.map(w=>w.range));
  // The initial aerial survey charts the terrain. No contact, target or
  // last-known marker survives it. Live sightings still require vision.
  s.explored.fill(1);
  s.updateVision();
  return s;
}
export function move(s:Sim,u:Unit,...path:Pt[]){
  const end=path.pop()!;
  s.orderMove(u,...end,path.map(xy));
}
