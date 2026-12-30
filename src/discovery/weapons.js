// Low-poly workshop props in the same axis convention and face format as the S3.
// Cross-sections run along the bore. Hard edges retain the garage lighting.
import { pool } from './forge.js';
import { particleCannon } from './pc14Model.js';

const steel=0x606f76, graphite=0x313940, dark=0x171e24, alloy=0x9ba6a3, cream=0xe2d1a9;
export function buildWeapon(id) {
  if (pool[id]) return;
  const points=[], faces=[], attributes=[];
  function tri(a,b,c,color) {
    const delta=(i,j)=>points[i*3+j]-points[a*3+j];
    const x=delta(b,1)*delta(c,2)-delta(b,2)*delta(c,1);
    const y=delta(b,2)*delta(c,0)-delta(b,0)*delta(c,2);
    const z=delta(b,0)*delta(c,1)-delta(b,1)*delta(c,0);
    const k=127/Math.hypot(x,y,z);
    faces.push(a,b,c);
    attributes.push(Math.round(x*k),Math.round(y*k),Math.round(z*k),color>>16,(color>>8)&255,color&255,0,0);
  }
  function shell(x,y,z,len,profile,col,scale=1) {
    const n=profile.length, start=points.length/3;
    for (const side of [-1,1]) for (const [u,v] of profile) {
      const s=side>0?scale:1;
      points.push(x+side*len/2,y+u*s,z+v*s);
    }
    for(let i=0;i<n;i++) {
      const a=start+i,b=start+(i+1)%n;
      tri(a,b,b+n,col); tri(b+n,a+n,a,col);
      if(i>0 && i<n-1) {tri(start,b,a,col);tri(start+n,a+n,b+n,col);}
    }
  }
  function box(x,y,z,l,w,h,col,cut=.09,s=1) {
    const a=w/2,b=h/2,r=Math.min(cut,a*.85,b*.85);
    shell(x,y,z,l,[[a-r,b],[-a+r,b],[-a,b-r],[-a,-b+r],[-a+r,-b],[a-r,-b],[a,-b+r],[a,b-r]],col,s);
  }
  function tube(x,y,z,l,r,col,s=1) {
    shell(x,y,z,l,Array.from({length:16},(_,n)=>[Math.cos(n*Math.PI/8)*r,Math.sin(n*Math.PI/8)*r]),col,s);
  }
  function finish() {
    const attr=Int8Array.from(attributes);
    pool[id]={points:Float32Array.from(points), faces:Uint16Array.from(faces), n:points.length/3, f:faces.length/3,
      attr,rgb:new Uint8Array(attr.buffer),work:new Float32Array(points.length)};
  }
  if(id==='pc14') {
    particleCannon({points,tri,box});
    return finish();
  }
  const focus=id==='focus', laser=focus || ['las','plas','llas'].includes(id), missile=['srm4','srm6','lrm'].includes(id);
  const large=['llas','hac','lrm'].includes(id), light=['plas','lac'].includes(id);
  const accent=focus ? 0x248e97 : laser ? (large?0x399eac:light?0x7bc6bb:0x4c94ae) : missile ? 0xb95233 : 0xd38235;
  const width=missile ? (id==='srm4'?1.74:2.32) : large?1.68:light?1.04:1.38;
  const height=missile?1.54:large?1.4:light ? .95:1.14;
  const back=missile?-.45:-1;
  box(back,0,0,2.5,width,height,graphite,.19);
  box(back-.46,0,.025,1.35,width+.13,height+.075,steel,.19);
  box(back-.97,0,.02,.3,width+.17,height+.12,accent,.17);
  box(back,0,-height*.52,1.33,width*.67,.27,dark);
  box(back-.2,0,-height*.65,.91,width*.51,.19,alloy);
  box(back-.18,0,height*.5,1.74,width*.69,.2,graphite,.065);
  for(let n=0;n<6;n++)box(back-.8+n*.18,0,height*.5+.12,.1,width*.52,.065,alloy);
  for (const side of [-1,1]) {
    const edge=side*(width*.5+.055);
    box(back-.4,edge,0,1.05,.15,height*.62,accent);
    box(back-.42,edge+side*.084,.02,.68,.045,height*.36,dark);
    for(let n=0;n<4;n++)box(back-.67+n*.17,edge+side*.111,.02,.065,.025,height*.27,steel);
    box(back+.52,edge,.11,.58,.11,height*.47,alloy);
    box(back+.52,edge+side*.064,.13,.32,.024,.075,0xffcf61);
  }
  if(missile) {
    const columns=id==='srm4'?2:id==='srm6'?3:4, r=columns===4 ? .216:.272;
    box(.96,0,0,.79,width+.14,height+.14,accent,.16);
    box(1.27,0,0,.23,width+.2,height+.2,cream,.2);
    box(1.39,0,0,.06,width+.06,height+.05,graphite,.18);
    for (let i=0;i<columns;i++) for(const z of [-.32,.32]) {
      const y=(i-(columns-1)/2)*(width/columns);
      tube(1.46,y,z,.16,r,steel);tube(1.55,y,z,.06,r*.82,dark);
      tube(1.645,y,z,.2,r*.65,cream,.3);tube(1.745,y,z,.045,r*.24,0xf89a42,.5);
    }
    for(const sign of [-1,1])box(.24,sign*width*.37,.79,1.95,.17,.12,cream);
  } else if(laser) {
    const r=light ? .36:large ? .61:.486;
    tube(.7,0,0,2.1,r,graphite);
    for(let n=0;n<(light?3:5);n++){
      tube(.16+n*.26,0,0,.155,r*1.15,steel);
      tube(.26+n*.26,0,0,.062,r*1.025,0x42e5eb);
    }
    for(const side of [-1,1]) {
      box(.73,r*.985*side,.05,1.46,.175,r*.81,cream,.08,.65);
      box(1.25,r*.985*side,.05,.16,.186,r*.74,accent);
    }
    if(focus) {
      // Shielded focusing collar with two bright bands and recessed optics.
      box(1.58,0,0,.72,1.47,1.46,steel,.31,.93);
      box(1.72,0,0,.42,1.51,1.5,cream,.31,.98);
      for(const side of [-1,1]) {
        box(1.7,side*.75,0,.32,.05,.47,graphite);
        box(1.7,side*.78,0,.18,.025,.28,accent);
      }
      tube(2.04,0,0,.36,.64,graphite);
      for(const x of [1.99,2.16])tube(x,0,0,.068,.655,0x52ffed);
      tube(2.27,0,0,.14,.63,steel,.92);
      tube(2.35,0,0,.05,.49,dark);
      tube(2.39,0,0,.04,.40,0x32ffef);
      tube(2.42,0,0,.04,.32,0x165969);
      tube(2.45,0,0,.04,.226,0x67fffb);
      tube(2.48,0,0,.035,.142,0xf2ffff);
      return finish();
    }
    box(1.64,0,0,.66,r*2.41,r*2.42,accent,.19,.83);
    tube(2,0,0,.18,r*.91,dark);tube(2.12,0,0,.14,r*.72,alloy,.9);
    tube(2.22,0,0,.13,r*.56,0x207396);tube(2.3,0,0,.05,r*.4,0x6cefff);tube(2.34,0,0,.048,r*.22,0xe8ffff);
  } else {
    const r=large ? .34:light ? .17:.25;
    box(.09,0,.03,.56,width+.055,height+.1,accent,.19,.85);
    tube(.4,0,.04,.53,r*1.63,steel,.85);
    tube(1.37,0,.04,1.93,r,alloy);
    for(let j=0;j<4;j++)tube(.56+j*.17,0,.04,.085,1.32*r,graphite);
    tube(1.5,0,.04,.16,r*1.13,graphite);
    if (large) {
      box(2.04,0,.04,.72,.94,.89,steel,.14);
      for(let n=0;n<3;n++)box(1.86+n*.18,0,.04,.087,.955,.46,dark);
      for(const side of [-1,1])tube(.89,.45*side,-.25,1.4,.118,graphite);
    }
    tube(2.23,0,.04,.49,1.22*r,graphite);
    tube(2.44,0,.04,.12,1.25*r,accent);
    tube(2.52,0,.04,.09,1.08*r,steel);tube(2.572,0,.04,.024,.81*r,dark);
  }
  finish();
}
