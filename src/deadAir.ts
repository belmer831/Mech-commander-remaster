import type {TutDef} from './tutorials';
import type {GameMap,Site} from './map';
import {MW,MH} from './iso';
import {G} from './map';
import {BASTION_START} from './items';
import {dispatch,freight,pad,panels,sentry,yard} from './switchyard';

const start=yard(...pad);
const width=38;
type Cell=[number,number];
type Strip=[number,number,number,number];
const patrol:Cell[]=[[22.5,21.5],[13.5,21.5],[13.5,12.5],[22.5,12.5]];
const world=([x,y]:Cell)=>yard(x,y);

function objective(id:string,name:string,kind:Site['kind'],x:number,y:number,need:number,r:number,grp?:string):Site {
  return {id,name,kind,...yard(x,y),r,need,grp,blds:[],optional:false};
}

function freightYard():GameMap {
  const w=MW,h=MH,n=w*h,island=new Uint8Array(n),ground=new Uint8Array(n),
    blocked=new Uint8Array(n).fill(1),height=new Uint8Array(n).fill(3);
  // The perimeter approaches stay beyond the central patrol’s sight. The
  // shorter diagonal leads straight to the open apron, within spotting range.
  const lanes:Strip[]=[
    [...pad,7.5,31.5],[7.5,31.5,...dispatch],
    [...pad,32.5,25.5],[32.5,25.5,32.5,6.5],
    [28.5,28.5,22.5,21.5],[32.5,19.5,23.5,19.5],
    [...dispatch,13.5,21.5],[32.5,10.5,25.5,10.5],
    [14.5,6.5,27.5,6.5],
    ...patrol.map(([x,y],i):Strip=>[x,y,...patrol[(i+1)%patrol.length]]),
  ];
  const tracks:Cell[][]=[
    [[28.5,31],[21,32],[15,31],[10,31.5]],[[10,31.5],[7,31.5],[7.5,28.5],[7.5,25]],
    [[31,28.5],[33,25],[32.5,17],[32.5,10]],[[25,10.5],[29,10.5],[32,10.5],[32.5,14]],
    [[22.5,22.5],[20,21.2],[16,21.5],[13.5,21.5]],
  ];
  const scrub:Cell[]=[[4,18],[8,13],[6,28],[5,25],[11,33],[14,31],[18,29],[21,34],[23,33],
    [28,35],[34,30],[32,28],[24,26],[26,24],[35,20],[34,15],[32,5],[25,5],[21,8],
    [16,9],[18,3],[10,11],[12,16],[17,19],[15,25],[9,24],[29,15],[30,25]];
  // Small machinery groups break up the low concrete on each approach.
  const scrap=[[7,19,8],[8,19,9],[4,27,5],[13,26,10],[13,27,7],
    [20,26,7],[10,10,11],[10,11,12],[23,4,3],[35,8,0]]
    .map(([x,y,style])=>({...yard(x,y),style}));
  const m:GameMap={w,h,ground,island,blocked,height,switchyard:true,noDrop:true,theme:'desert',
    buildings:[],walls:[],rocks:[],props:[],playerStart:start,
    desert:{key:'dead-air-2',scrap,laneRadius:2.05,lanes:lanes.map(([x,y,u,v])=>{
        const a=yard(x,y),b=yard(u,v);
        return [a.x,a.y,b.x,b.y];
      }),
      aprons:[{...yard(...dispatch),radius:3.3},{...yard(...freight),radius:3.1},
        {...yard(29,10.5),radius:3.4},{...yard(...sentry),radius:3.5}],
      tracks:tracks.map(t=>t.map(world)),scrub:scrub.map(world),
      dressing:scrub.filter((_,i)=>i%3===1).map(([x,y],i)=>({...yard(x+.8,y+.4),style:i%3})),
    },
    sites:[objective('A','Cut Dispatch power','hold',...dispatch,4,1.5),
      objective('B','Open Freight garage','hold',...freight,4,1.5),
      objective('C','Destroy the Raider','kill',...patrol[0],1,1,'spotter'),
      objective('D','Extract the squad','extract',...pad,3,2.6)],
    spawns:[
      {type:'Raider',...yard(22.5,18.5),group:'spotter',patrol:patrol.map(world)},
      {type:'Jackal',...yard(14.5,6.5),group:'north',patrol:[yard(27.5,6.5),yard(14.5,6.5)]},
      {type:'turret',lance:true,...yard(...sentry),group:'gate'},
    ]};
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    if(x+y<15 || x+y>66 || Math.abs(x-y)>28)continue;
    const p=yard(x,y),i=p.y*w+p.x;
    island[i]=1;ground[i]=G.Yard;blocked[i]=height[i]=0;
  }
  // Tall masses sit on the far and side edges. Keep the camera-facing
  // apron open so the player can read the loop from the fork at deployment.
  const kit:[number,number,number,number,1|2|3][]=[
    // Departure. Low shoulders frame the short, exposed way in.
    [24,29,2,1,1],[29,24,1,2,1],[22,25,1,1,1],
    [18,33,2,1,1],[34,22,1,2,1],
    // Dispatch. The transformer bank screens the switch from the west leg.
    [4,20,2,2,3],[7,19,2,1,2],[11,19,1,5,3],[5,24,1,2,1],
    [10,27,2,1,1],[4,27,1,1,2],[13,26,1,2,2],[16,28,2,1,1],
    // A service court with two firing shoulders, no front curtain wall.
    [15,17,2,2,3],[18,20,2,1,1],[19,15,1,2,2],
    [15,24,2,1,1],[20,26,1,1,2],[25,23,1,1,1],
    // The two short shutter posts shelter a waiting mech on the east road.
    [26,15,1,2,3],[26,22,1,1,3],[28,16,2,1,1],[29,22,1,1,1],
    // Freight. A blind loading recess behind the office faces the north patrol.
    [28,6,1,4,3],[29,3,2,2,3],[25,8,2,1,1],[24,9,1,1,1],
    [30,12,2,1,1],[34,12,1,2,1],[35,8,1,1,2],
    // Rear service lane and the bypass behind Dispatch.
    [10,10,1,2,2],[12,9,2,2,3],[16,10,2,1,1],
    [20,3,2,1,3],[20,9,2,1,2],[23,4,1,1,2],[6,12,1,1,1],
  ];
  for(const [x,y,a,b,z] of kit){
    if(z===3)m.buildings.push({...yard(x,y),w:a,d:b,h:3,kind:'block',hp:1000,maxHp:1000,alive:true,seed:x+y,banner:false});
    for(let dy=0;dy<b;dy++)for(let dx=0;dx<a;dx++){
      const p=yard(x+dx,y+dy),i=p.y*w+p.x;
      blocked[i]=1;height[i]=z;
      if(z===2 && scrap.some(t=>t.x===p.x&&t.y===p.y))m.rocks.push(p);
      else if(z!==3)m.walls.push({...p,h:z});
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
  hint:'Hold Fire is on. Use Sat ping above the fork to find the patrol. The outside roads give you time to split up.',
  lesson:{name:'Ambush',target:'Land an unseen rear hit on the Raider',tip:'Keep one mech on Hold Fire. Draw the Raider’s attention with another, then open fire from behind.'},
  ratio:1.5,rearArcs:true,
  squad:[{c:'Kestrel',at:[32,29],hold:true},{c:'Warden',at:[...pad],hold:true},
    {c:'Bastion',at:[29,32],load:[...BASTION_START],hold:true}],
  map:freightYard,
  setup(s){
    // The insertion flight surveyed the outer roads. Remember only the
    // approaches and landing apron. No sensors, contacts or locks are granted.
    for(let y=0;y<width;y++)for(let x=0;x<width;x++){
      const left=Math.hypot(Math.max(0,10-x),y-31)<=3.5;
      const right=Math.hypot(Math.max(0,15-y),x-32)<=3.5;
      if(!left && !right && Math.hypot(x-30,y-30)>6)continue;
      const p=yard(x,y),i=p.y*s.map.w+p.x;
      if(s.map.island![i])s.explored[i]=1;
    }
    for(const u of s.player){
      s.setHoldFire(u,true);
      u.torso=u.ptorso=u.face=u.pface=-3*Math.PI/4;
    }
    for(const e of s.enemies)e.face=e.torso=e.pface=e.ptorso=e.group==='spotter'?Math.PI/2:0;
  },
  track(s,st){
    for(const ev of s.events)if(ev.e==='rear'&&ev.ambush&&ev.src?.team==='player'&&ev.u.group==='spotter')st.ambush=true;
  },
  lessonVal(_s,st){return {ok:!!st.ambush,v:st.ambush?'Ambushed':'Missed'}},
};
