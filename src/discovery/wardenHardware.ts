import type { Recovery } from './wardenRecovery';

type V=[number,number,number];
const add=([x,y,z]:V,[a,b,c]:V):V=>[x+a,y+b,z+c];
const sub=([x,y,z]:V,[a,b,c]:V):V=>[x-a,y-b,z-c];
const mul=([x,y,z]:V,s:number):V=>[x*s,y*s,z*s];
const cross=([x,y,z]:V,[a,b,c]:V):V=>[y*c-z*b,z*a-x*c,x*b-y*a];
const unit=(v:V)=>mul(v,1/Math.hypot(...v));
const black=0x100f16, graphite=0x292731, iron=0x51474a, steel=0x988b80, edge=0xe1cdb3,
  brass=0xc37332, copper=0xff9e42, cable=0x85291e, enamel=0xbfb298;

// Coordinates are the same 108 design units per metre as tools/warden/build.py.
// These subassemblies attach to the surviving bones, never to the hidden arms.
export function recoveryHardware(id:Record<string,number>) {
  const data:number[]=[];
  const parts:{when:'leftSocket'|'rightSocket'|'leftFrame'|'rightFrame'; first:number; count:number}[]=[];
  let joint=0;
  const face=(a:V,b:V,c:V,color:number,d?:V)=>{
    const normal=unit(cross(sub(b,a),sub(c,a)));
    for (const p of d ? [a,b,c,a,c,d] : [a,b,c]) {
      data.push(...p,...normal,joint,color);
    }
  };
  // Open tubes share their end points at hose bends. The phase of the bevel
  // stays fixed around a shaft so the specular edge doesn't twist.
  function tube(a:V,b:V,r:number,color:number,n=8,end=r,cap=false) {
    const axis=unit(sub(b,a)), u=unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])), v=cross(axis,u);
    const radial=(i:number)=>add(mul(u,Math.cos(i*2*Math.PI/n)),mul(v,Math.sin(i*2*Math.PI/n)));
    for (let i=0;i<n;i++) {
      const p=radial(i), q=radial(i+1), c=add(b,mul(q,end)), d=add(b,mul(p,end));
      face(add(a,mul(p,r)),add(a,mul(q,r)),c,color,d);
      if(cap)face(b,d,c,color);
    }
  }
  const hose=(points:V[],r:number,color:number)=>{
    for(let i=1;i<points.length;i++) tube(points[i-1],points[i],r,color,7,r,true);
  };
  const count=()=>data.length/8;
  for(const s of [-1,1]) {
    const start=count();
    joint=id.Torso_Yaw;
    const socket=(x:number,y=0,z=0):V=>[x*s,103+y,-23+z];
    function pin(x:number,end:number,r:number,color:number,y=0,z=0,n=16) {
      tube(socket(x,y,z),socket(end,y,z),r,color,n,r,true);
    }
    // Scorched gland, raised bearing race and torn lock ring. Profile runs
    // back into the black cavity. A handful of teeth are sheared flush.
    pin(99,123,70,black,0,0,20);
    const wheel=(x:number,r:number,i:number):V=>{
      const t=i*Math.PI/12;
      return socket(x,r*Math.cos(t),s*r*Math.sin(t));
    };
    const profile=[
      [115,69],[128,66],[134,61],[134,54],[140,50],[140,44],[125,40],[124,26]
    ];
    for(let i=0;i<24;i++) {
      const broken=(i===4||i===5||i===14||i===21);
      const row=(j:number,k:number)=>{
        const [x,r]=profile[j];
        return wheel(x-(broken && j>=3 && j<=5?8:0),r,k);
      };
      for(let j=0;j<profile.length-1;j++) {
        face(row(j,i+1),row(j+1,i+1),row(j+1,i),
          [iron,steel,i%3===1?graphite:iron,black,broken?iron:steel,graphite,black][j],row(j,i));
      }
      const a=(i+.5)*Math.PI/12;
      if(i%3===0) {
        const y=58*Math.cos(a),z=58*Math.sin(a);
        pin(133,137,5,black,y,z,6); pin(137,139,3,edge,y,z,6);
      }
      if(!broken && i%2===0){
        const y=35*Math.cos(a),z=35*Math.sin(a);
        pin(123,130,4.7,brass,y,z,6); pin(130,132,3.8,copper,y,z,6);
      }
    }
    pin(123,131,26,graphite); pin(131,135,21,iron,0,0,10);
    pin(135,136,15,black,0,0,10); pin(136,142,9,brass,0,0,8);
    pin(142,143,6,black,0,0,6);
    // The severed loom is asymmetric. Thick coolant lines loop back into the
    // gland, with narrower, cut copper feeds hanging free in front.
    const lead=(rows:V[],r:number,color:number)=>hose(rows.map(([x,y,z])=>socket(x,y,z)),r,color);
    lead([[130,-14,23],[152,-20,28],[165,-40,24],[171,-77,13],[176,-95,-5],
      [174,-97,-21],[162,-83,-36],[147,-45,-36],[130,-35,-26]],5,black);
    lead([[134,-5,32],[153,-14,39],[161,-26,41],[161,-46,40],[154,-69,49],
      [157,-94,56],[165,-105,53]],3.6,cable);
    lead([[165,-105,53],[168,-111,52]],3,steel);
    lead([[168,-111,52],[169,-119,52]],1.7,copper);
    lead([[136,-19,6],[161,-31,9],[184,-54,15],[188,-73,18],[185,-83,19]],3.3,graphite);
    lead([[185,-83,19],[181,-91,18]],2.5,copper);
    lead([[135,26,-10],[145,17,-24],[150,-1,-35],[146,-29,-40],[132,-49,-36]],3,brass);
    parts.push({when:s>0?'leftSocket':'rightSocket',first:start,count:count()-start});
    const leg=count(), side=s>0?'L_':'R_';
    joint=id[side+'Hip'];
    for (const x of [-1,1]) {
      tube([x*23,-5,20],[x*23,-42,60],8,iron);
      tube([x*23,-42,60],[x*23,-73,92],5,steel);
    }
    hose([[32*s,-7,9],[39*s,-25,23],[39*s,-52,41],[24*s,-84,71]],4,cable);
    joint=id[side+'Knee'];
    // A broken shell exposes the inner rail, high-pressure lines and a
    // sleeved drive rod, leaving irregular returns on either end.
    for(const x of [-1,1]) {
      tube([x*20,-36,-142],[x*20,-85,-114],9,iron);
      tube([x*20,-85,-114],[x*20,-169,-102],7,steel);
      tube([x*20,-136,-107],[x*20,-183,-102],9,graphite);
      tube([x*20,-135,-107],[x*20,-140,-106],10,brass);
    }
    hose([[s*22,-21,-58],[s*34,-42,-84],[s*39,-93,-116],[s*35,-118,-120],
      [s*24,-140,-103],[s*13,-176,-100]],5,black);
    hose([[s*21,-23,-95],[s*28,-57,-119],[s*29,-89,-129],[s*24,-132,-111]],3.5,cable);
    tube([s*28,0,0],[s*41,0,0],18,black,12,18,true);
    tube([s*41,0,0],[s*44,0,0],10,brass,8,10,true);
    tube([s*44,0,0],[s*45,0,0],6,iron,6,6,true);
    // Overlapping broken ceramic teeth at the cuff, below the exposed hoses.
    const rim:V[]=[[-29,-146,-98],[-21,-133,-87],[-12,-153,-79],[2,-142,-76],
      [10,-148,-78],[22,-130,-87],[28,-138,-97],[24,-151,-115],[15,-139,-131],[-20,-144,-131],[-29,-146,-98]];
    const foot=(v:V):V=>[v[0]*.83,-187,-106+(v[2]+106)*.74];
    for(let i=1;i<rim.length;i++) {
      const a=rim[i-1], b=rim[i], dark=(v:V):V=>[v[0]*.77,v[1]-2,-105+(v[2]+105)*.77];
      face(a,foot(a),foot(b),i%3===0?steel:enamel,b);
      face(a,b,dark(b),iron,dark(a));
    }
    parts.push({when:s>0?'leftFrame':'rightFrame',first:leg,count:count()-leg});
  }
  const bytes=new ArrayBuffer(count()*14), v=new DataView(bytes);
  for(let i=0;i<count();i++) {
    const b=i*14, a=i*8;
    for(let j=0;j<3;j++) {
      v.setInt16(b+j*2,Math.round(data[a+j]*4096/108),true);
      v.setInt8(b+6+j,Math.round(data[a+j+3]*127));
      v.setUint8(b+10+j,data[a+7]>>(16-j*8));
    }
    v.setUint8(b+9,data[a+6]);
  }
  return {bytes,parts};
}
export function uploadHardware(gl:WebGL2RenderingContext,id:Record<string,number>) {
  const {bytes,parts}=recoveryHardware(id);
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);
  for(const [i,n,type,offset] of [[0,3,gl.SHORT,0],[1,3,gl.BYTE,6],[2,1,gl.UNSIGNED_BYTE,9],[5,3,gl.UNSIGNED_BYTE,10]]) {
    gl.vertexAttribPointer(i,n,type,i===1||i===5,14,offset); gl.enableVertexAttribArray(i);
  }
  return (state:Recovery)=>{
    gl.bindVertexArray(vao);
    for(const p of parts) if(state[p.when]) gl.drawArrays(gl.TRIANGLES,p.first,p.count);
  };
}
