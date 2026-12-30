import type {TutDef} from './tutorials';
import type {GameMap,Site} from './map';
import {MW,MH} from './iso';
import {G} from './map';
import {BASTION_START} from './items';
import {panels,yard} from './switchyard';

const pad=yard(12.5,24.5);
function objective(id:string,name:string,kind:Site['kind'],x:number,y:number,need:number,r:number,grp?:string):Site {
  return {id,name,kind,...yard(x,y),r,need,grp,blds:[],optional:false};
}

function freightYard():GameMap {
  const w=MW,h=MH,n=w*h,island=new Uint8Array(n),ground=new Uint8Array(n),
    blocked=new Uint8Array(n).fill(1),height=new Uint8Array(n).fill(3);
  const lanes:[number,number,number,number][]=[
    [3.5,12.5,3.5,22.5],[3.5,22.5,23.5,22.5],[23.5,22.5,23.5,6.5],
    [7.5,17.5,19.5,17.5],[7.5,11.5,19.5,11.5],[19.5,11.5,19.5,17.5],
    [7.5,11.5,7.5,17.5],[10.5,5.5,18.5,5.5],[19.5,15.5,23.5,15.5],
  ];
  const m:GameMap={w,h,ground,island,blocked,height,switchyard:true,noDrop:true,theme:'desert',
    buildings:[],walls:[],rocks:[],props:[],playerStart:pad,
    desert:{key:'dead-air-1',lanes:lanes.map(([x,y,u,v])=>[x+10,y+14,u+10,v+14]),
      aprons:[{...yard(3.5,12.5),radius:3},{...yard(21.5,6.5),radius:3},{...yard(21,11),radius:4}],
      scrub:[[2,6],[8,6],[4,24],[16,23],[8,21],[24,12],[12,3],[14,9],[1,14]].map(([x,y])=>yard(x,y))},
    sites:[objective('A','Cut Dispatch power','hold',3.5,12.5,4,1.5),
      objective('B','Open Freight garage','hold',21.5,6.5,4,1.5),
      objective('C','Destroy the Raider','kill',12.5,17.5,1,1,'spotter'),
      objective('D','Extract the squad','extract',12.5,24.5,3,2.6)],
    spawns:[
      {type:'Raider',...yard(19.5,14.5),group:'spotter',patrol:[yard(19.5,11.5),yard(7.5,11.5),yard(7.5,17.5),yard(19.5,17.5)]},
      {type:'Jackal',...yard(10.5,5.5),group:'north',patrol:[yard(18.5,5.5),yard(10.5,5.5)]},
      {type:'turret',lance:true,...yard(15.5,12.5),group:'gate'},
    ]};
  for(let y=0;y<28;y++)for(let x=0;x<26;x++){
    if(Math.min(x,25-x)+Math.min(y,27-y)<3)continue;
    const p=yard(x,y),i=p.y*w+p.x;
    island[i]=1;ground[i]=G.Yard;blocked[i]=height[i]=0;
  }
  // The shutter and the loading floor have their own movable collision.
  const kit:[number,number,number,number,(1|2|3)?][]=[
    [2,4,2,1],[7,3,1,2,2],[10,7,2,1],[16,2,1,1],[20,3,2,1,1],[19,5,1,3],[23,7,1,1,2],
    [4,9,2,2],[6,9,1,2],[6,11,1,4],[10,20,3,1],[16,8,2,1],[20,10,3,1],[3,15,2,1,1],[8,13,2,2],[16,13,2,1],
    [12,14,2,1,2],[1,10,1,1,2],[6,18,2,2],[8,18,1,2],[9,18,2,2],[13,20,2,2],[15,20,1,2],[19,19,2,2],[21,11,1,3],[21,18,1,2],
    [4,22,1,1],[22,23,1,1,1],[8,24,1,1,1],
  ];
  for(const [x,y,a,b,z=3] of kit){
    if(z===3)m.buildings.push({...yard(x,y),w:a,d:b,h:3,kind:'block',hp:1000,maxHp:1000,alive:true,seed:x+y,banner:false});
    for(let dy=0;dy<b;dy++)for(let dx=0;dx<a;dx++){
      const p=yard(x+dx,y+dy),i=p.y*w+p.x;
      blocked[i]=1;height[i]=z;
      if(z!==3)m.walls.push({...p,h:z});
    }
  }
  panels(m,'A',false);panels(m,'B',false);
  return m;
}

export const deadAir:TutDef={
  id:'tutAir',n:3,title:'Dead Air',teaches:'Slip past the patrols, cut the power and ambush the Raider.',
  steps:[
    'Take Dispatch and Freight in either order. Hold each control for four seconds.',
    'Dispatch shuts down the Lance and opens the security shutter. Freight unlocks two optional salvage stacks.',
    'Destroy the patrolling Raider. Bring all surviving mechs back to the south pad.',
  ],
  hint:'Hold Fire is on. Tap Sat ping, then tap the dark ground below the gap between A and B.',
  lesson:{name:'Ambush',target:'Land an unseen rear hit on the Raider',tip:'Keep one mech on Hold Fire. Draw the Raider’s attention with another, then open fire from behind.'},
  ratio:1.5,rearArcs:true,
  squad:[{c:'Kestrel',at:[14.5,24.5],hold:true},{c:'Warden',at:[12.5,24.5],hold:true},
    {c:'Bastion',at:[10.5,24.5],load:[...BASTION_START],hold:true}],
  map:freightYard,
  setup(s){
    // The squad just flew in over its own landing pad. Remember the apron
    // behind it without extending any of the three mechs’ actual vision.
    for(let y=22;y<=27;y++)for(let x=9;x<=15;x++){
      const p=yard(x,y);
      if(Math.hypot(p.x+.5-pad.x,p.y+.5-pad.y)<=3.5)s.explored[p.y*s.map.w+p.x]=1;
    }
    for(const u of s.player){
      s.setHoldFire(u,true);
      u.torso=u.ptorso=u.face=u.pface=-Math.PI/2;
    }
    for(const e of s.enemies)e.face=e.torso=e.pface=e.ptorso=e.group==='spotter'?-Math.PI/2:0;
  },
  track(s,st){
    for(const ev of s.events)if(ev.e==='rear'&&ev.ambush&&ev.src?.team==='player'&&ev.u.group==='spotter')st.ambush=true;
  },
  lessonVal(_s,st){return {ok:!!st.ambush,v:st.ambush?'Ambushed':'Missed'}},
};
