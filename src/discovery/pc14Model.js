// A4.2 inverted cradle, authored in Bastion model units. +X is the bore.
// Sweep the muzzle back inside itself to give the glass a real recessed lip.
// The field rig, garage and free-orbit viewer all consume this same mesh.
export function particleCannon({points,tri,box}) {
  const gun=0x423f3d, shadow=0x1d1d21, edge=0x756e62, plate=0x544f49, steel=0x928979;
  const ivory=0xffe6bc, trim=0xcbb798, amber=0xff991b, copper=0xd86c28, bronze=0x995324;
  const dark=0x0d1117, bore=0x353738;
  const ring=(count,r)=>Array.from({length:count},(_,i)=>[r*Math.cos(i*2*Math.PI/count),r*Math.sin(i*2*Math.PI/count)]);
  // A station is a loop of positions and the coating that joins it to its predecessor.
  function loft(stations,cap) {
    const n=stations[0][0].length;
    for(let i=0;i<stations.length;i++){
      const [loop,paint]=stations[i], start=points.length/3;
      for(const p of loop)points.push(...p);
      if(i)for(let j=0;j<n;j++){
        const a=start+j,b=start+(j+1)%n;
        tri(a-n,b-n,b,paint);tri(b,a,a-n,paint);
      }
      if(cap && (!i || i===stations.length-1))for(let j=1;j<n-1;j++)
        tri(start,start+j+(i?0:1),start+j+(i?1:0),paint);
    }
  }
  const oct=(a,b,r)=>[[a-r,b],[-a+r,b],[-a,b-r],[-a,-b+r],[-a+r,-b],[a-r,-b],[a,-b+r],[a,b-r]];
  const panel=(rows,y=0,z=0)=>loft(rows.map(([x,a,b,r,c])=>[oct(a,b,r).map(([u,v])=>[x,y+u,z+v]),c]),true);
  const disk=(x,y,z,r,l,c,axis=1)=>loft([-1,1].map(s=>[ring(10,r).map(([a,b])=>axis===1 ?
    [x+b,y+s*l/2,z+a] : [x+a,y+b,z+s*l/2]),c]),true);
  // Four-bolt plate under the breech, with daylight ahead of the hinge.
  box(-.32,0,-.81,1.32,1.02,.14,plate,.035);
  box(-.31,0,-.744,1.19,.92,.023,edge,.01);
  for(const side of [-1,1]) {
    for(const x of [-.81,.18]){
      disk(x,.378*side,-.712,.064,.055,shadow,2);
      disk(x,.378*side,-.683,.045,.011,steel,2);
    }
    box(-.61,side*.265,-.51,.46,.17,.49,gun,.05);
    disk(-.61,side*.36,-.566,.103,.073,shadow);
    disk(-.61,side*.401,-.566,.074,.027,bronze);
  }
  // Short armor shell, sloped shoulder breaks and a raised dorsal spine.
  panel([[-1.09,.43,.37,.12,plate],[-1.015,.52,.46,.18,edge],[-.92,.55,.47,.17,gun],
    [-.14,.55,.47,.17,gun],[-.065,.52,.43,.14,plate],[.43,.49,.42,.14,shadow]],0,.015);
  box(-.55,0,.477,.96,.76,.106,shadow,.044);
  panel([[-1.06,.33,.04,.025,gun],[-.96,.42,.09,.064,edge],[-.135,.42,.09,.064,plate],[-.039,.36,.04,.024,edge]],0,.533);
  for(let i=0;i<5;i++)box(-1.096,0,-.26+i*.13,.022,.625,.065,dark,.02);
  // Blackened concentric rings, stepped inner bevels and a cyan convex optic.
  const sections=[
    [.04,.43,bore],[.34,.471,gun],[.448,.471,edge],[.467,.457,shadow],[.5,.464,dark],
    [.535,.485,edge],[.926,.485,plate],[.94,.471,gun],[.962,.471,shadow],
    [.981,.485,steel],[1.067,.485,gun],[1.115,.433,edge],[1.115,.337,bore],
    [1.099,.321,steel],[.987,.321,dark],[.965,.294,gun],[.914,.294,shadow],
    [.916,.254,0x18b5c4],[.921,.238,0x8effff],[.872,.228,0x18485a],
    [.91,.202,0x093040],[.93,.143,0x085068],[.944,.089,0x13a4ba],[.949,.038,0x54faff],
    [.95,.017,0xdfffff]
  ];
  loft(sections.map(([x,r,c])=>[ring(24,r).map(([y,z])=>[x,y,z]),c]),true);
  for(const side of [-1,1]){
    // Full-depth faceted ceramic cheeks, nearly flush with the ring.
    const y=.53*side;
    panel([[-.025,.114,.398,.07,trim],[.077,.192,.484,.124,trim],
      [.84,.192,.484,.124,ivory],[1.032,.155,.383,.092,ivory],[1.046,.143,.37,.088,trim]],y);
    box(.808,y,.486,.105,.118,.012,amber,.004);
    box(.915,y,.445,.076,.115,.013,amber,.003);
    box(.709,side*.724,-.11,.162,.018,.078,amber,.007);
    box(.175,side*.72,-.215,.095,.026,.192,trim,.009);
    box(.02,side*.589,-.17,.33,.141,.399,gun,.054);
    box(-.404,side*.55,-.102,.395,.04,.379,shadow,.02);
    box(-.409,side*.576,-.099,.347,.034,.334,plate,.015);
    box(-.86,side*.527,-.032,.329,.203,.52,gun,.04);
    disk(-.87,side*.63,-.023,.076,.02,shadow);
    disk(-.87,side*.644,-.023,.053,.021,bronze);
    disk(-.87,side*.663,-.023,.038,.02,steel);
    // Swept copper coolant return and compression fittings.
    const pipe=[];
    const section=(x,z,a,r,col)=>pipe.push([ring(12,r).map(([u,v])=>[x-v*Math.sin(a),side*.55+u,z+v*Math.cos(a)]),col]);
    section(-.86,.18,Math.PI/2,.094,shadow);
    section(-.86,.268,Math.PI/2,.094,bronze);
    section(-.86,.27,Math.PI/2,.077,copper);
    for(let i=0;i<=6;i++){
      const a=Math.PI/2*(1-i/6);
      section(-.68-.18*Math.sin(a),.31+.18*Math.cos(a),a,.077,copper);
    }
    for(const x of [-.607,-.265]){
      section(x,.49,0,.077,copper);
      section(x+.012,.49,0,.089,0xffae56);
      section(x+.051,.49,0,.089,bronze);
      section(x+.064,.49,0,.077,0xf09039);
    }
    section(-.12,.49,0,.077,copper);
    section(-.09,.49,0,.056,0xffa84b);
    section(-.088,.49,0,.036,bronze);
    loft(pipe,true);
    box(-.178,.461*side,.413,.15,.182,.161,plate,.038);
  }
}
