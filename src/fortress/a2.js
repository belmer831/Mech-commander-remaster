// Cross-section in local tile coordinates, from the fascia to the rear lip.
// The final entry of a pair supplies that strip's material on the two axes.
export const crown = [
  [.970,2.780],
  [.970,2.975,'#c19991','#d1a493'],
  [.820,3.090,'#ffe0bf'],
  [.565,3.090,'#f8c8a9'],
  [.565,3.111,'#21192f'],
  // End at the visible edge. The vertical face behind this lip is
  // hidden, but projecting it on separate sprites left a dark tooth.
  [.265,3.080,'#30283e'],
  [.018,3.080,'#ffe1be']
];

// Gate 07. Draw the approved A2 model into a sprite sheet once at scene creation.
// Coordinates are in tiles, with the four-tile doorway at (3,7). Tile projection
// matches iso.ts. Keep every armoured bay the same size on both sides.
export function paintA2(c,part,span,open=false,progress=0){
const Z=32*Math.sqrt(1.5), project=(x,y,z=0)=>[(x-y)*32,(x+y)*16-Z*z];
function poly(color,...pts) {
   c.beginPath(); for(const p of pts)c.lineTo(...project(...p));c.closePath();c.fillStyle=color;c.fill();
}
function prism(x,y,z,w,d,h,t,f,s) {
   const i=x+w,j=y+d,k=z+h;
   poly(s,[i,y,z],[i,j,z],[i,j,k],[i,y,k]);
   poly(f,[x,j,z],[i,j,z],[i,j,k],[x,j,k]);
   poly(t,[x,y,k],[i,y,k],[i,j,k],[x,j,k]);
}
const front=(ink,y,...pts)=>poly(ink,...pts.map(([x,z])=>[x,y,z]));
function face(ink,x,y,z,w,h){front(ink,y,[x,z],[x+w,z],[x+w,z+h],[x,z+h])}
function shade(x,y,z,dz,...inks){
  const [u,v]=project(x,y,z),[r,t]=project(x,y,z+dz);
  let g=c.createLinearGradient(u,v,r+(v-t)*.4,t+(v-t)*.2);
  inks.forEach((f,i)=>g.addColorStop(i/(inks.length-1),f));return g;
}
function rail(x,w,list){
  for(let i=1;i<list.length;i++){
    let [y,z]=list[i-1],[Y,H,color]=list[i];
    poly(color,[x,y,z],[x+w,y,z],[x+w,Y,H],[x,Y,H]);
    c.strokeStyle=color;c.lineWidth=.19;c.stroke();
  }
}
function stroke(ink,width,...pts){
   c.beginPath(); for(const p of pts)c.lineTo(...project(...p)); c.lineWidth=width;c.strokeStyle=ink;c.stroke();
}
function cap(x,y,z,w,d,h,r,t,f,s,mid='#f0c1a6'){
  const l=x+w,b=y+d,q=z+h;
  const front=[[x,y+r],[x+r,y],[l-r,y],[l,y+r],[l,b-r],[l-r,b],[x+r,b],[x,b-r]];
  for(let n of [3,4,5,6]){
    let [a,b]=front[n],[j,k]=front[n+1];
    poly(({3:s,4:mid,5:f,6:mid})[n],[a,b,z],[j,k,z],[j,k,q],[a,b,q])
  }
  poly(t,...front.map(([u,v])=>[u,v,q]));
}
function rib(x){
  const L=x-.22,R=x+.22;
  const rim=[[8,.00],[8,.47,'#ae8583'],[7.907,.648,'#ecc2a6'],[7.907,2.705,'#bd9994'],[7.996,2.86,'#ba9391'],[7.996,3.025,'#d0a393'],[7.879,3.19,'#ffdcc1'],[7.17,3.19,'#ffdabd'],[7.04,3.1,'#f9c9a4']];
  poly('#735364',...[...rim.map(p=>[R,p[0],p[1]]),[R,7.04,3.085],[R,7.82,3.083],[R,7.97,2.97],[R,7.97,2.83],[R,7.81,2.625],[R,7.81,0]]);
  rail(L,R-L,rim);
  stroke('#ffdbab',.64,[L,8,.473],[R,8,.473]);
  stroke('#ffd2af',.7,[L,7.99,3.03],[R,7.99,3.03]);
  stroke('#ffe1bd',.57,[R,8,.07],[R,8,.47],[R,7.907,.648],[R,7.907,2.705],[R,7.996,2.86],[R,7.996,3.025],[R,7.879,3.19],[R,7.17,3.19]);
  stroke('#f8c7ab',.56,[L,7.907,2.705],[R,7.907,2.705]);
  stroke('#ffe0bd',.55,[L,7.907,.648],[L,7.907,2.70]);
  rail(x-.093,.186,[[8,2.925],[8,3.033,'#b34814'],[7.88,3.197,'#f47822'],[7.23,3.197,'#ff9d38']]);
}
function wing(x,w,left,link=false,lit=false) {
  const a=x,b=x+w;
  // 2-tile repeat, with the outside face of each pier as the zero point.
  // A post at each end replaces the final rib on a connecting run.
  const count=link?Math.max(1,Math.round(w/2)):Math.floor(w/2);
  const r=.22,pitch=link?(w+2*r)/count:2,half=pitch/2-r;
  const side=left?-1:1,origin=left?b:a,first=origin+side*half;
  const body=shade(a,7.805,.16,2.48,'#62495e','#977584','#a5838d','#806275','#45354d');
  if(link)face('#443247',a,7.802,.01,w,2.93);
  else prism(a,7,.01,w,.802,2.94,'#f6c9ac',body,'#ebb392');
  face('#442d47',a,7.805,.125,w,2.47);
  for (let j=0;j<count;j++){
    let m=first+side*pitch*j;let l=m-half,u=m+half;
    face(shade(m,7.805,.18,2.47,'#624960','#927384','#a5858f','#8c7086','#493653'),l-.029,7.805,.18,2*half+.058,2.47);
    if(lit)face('#ffb77126',l,7.805,.21,2*half,2.235);
    for(let h of [0,.046]) stroke(h?'#352842':'#c99a91',h?1.07:.53,[l-.02,7.806,1.23+h],[m+.27,7.806,1.23+h],[m+.48,7.806,1.13+h],[u+.02,7.806,1.13+h]);
    face('#57395477',l,7.806,.17,.065,2.55);
    face('#39223866',u-.07,7.806,.17,.07,2.55);
  }
  rail(a,w,[[8,-.02],[8,.19,'#221833'],[7.801,.211,'#614358']]);
  face('#241931',a,7.81,2.445,w,.31);
  face('#130e23',a,7.81,2.673,w,.084);
  for(let j=0;j<count;j++){
     let m=first+side*pitch*j;
     const [u,v]=project(m,7.811,2.44);
     const glow=c.createRadialGradient(u,v,0,u,v,21);
     glow.addColorStop(0,'#ffb54f77');glow.addColorStop(1,'#ff9d3800');
     face(glow,m-.62,7.811,1.94,1.24,.53);
     c.save();c.shadowBlur=6;c.shadowColor='#ff651a';
     face('#512036',m-.20,7.812,2.478,.4,.13);
     face('#ff7917',m-.161,7.812,2.50,.322,.081);
     face('#ffbb3a',m-.148,7.812,2.514,.296,.056);c.restore();
  }
  rail(a,w,crown.map(([d,h,ink,sun])=>[7+d,h,lit&&sun?sun:ink]));
  const [d,h]=crown[1];
  stroke('#ffe5b8',.51,[a,7+d,h],[b,7+d,h]);
  for(let j=0;j<count-(link?1:0);j++){
    const x=origin+side*(pitch-r+pitch*j);
    rib(x);
    if(lit)face('#ffdbad5c',x-r,7.907,.648,2*r,2.057);
  }
}
function pier(x,marked,ready=false) {
  cap(x,7,0,1,1,3.29,.093,'#ffddba','#b78f8a','#ebbaa3','#ddb09a');
  face('#39253a',x+.09,8,0,.82,.2);face('#815864',x+.09,8,.2,.82,.028);
  const tone=shade(x+.5,8,.4,2.66,'#913218','#ac3b1e','#932916');
  front('#4b2030',8,[x+.207,.41],[x+.612,.41],[x+.793,.622],[x+.793,3.10],[x+.207,3.10]);
  front(tone,8,[x+.23,.445],[x+.592,.445],[x+.766,.642],[x+.766,3.07],[x+.23,3.07]);
  stroke('#ffd3ac',.48,[x+.207,8,3.09],[x+.207,8,.41],[x+.612,8,.41],[x+.793,8,.622]);
  if(marked){
    let [a,b]=project(x+.492,8,2.29);c.save();c.transform(1,.50,0,1,a,b);c.fillStyle='#ffe4b6';c.font='bold 14px Arial';c.textAlign='center';c.fillText('07',0,0);c.restore();
  }
  cap(x,7,3.035,1,1,.077,.09,'#715060','#7c535d','#d58e74','#aa7672');
  cap(x-.014,7,3.105,1.028,1,.213,.101,'#ffe0bf','#d5aa96','#f3c6a3','#e8b39a');
  cap(x+.092,7.092,3.314,.816,.816,.108,.095,'#5b4257','#231b34','#513547','#423246');
  cap(x+.165,7.165,3.421,.67,.67,.155,.096,'#715669','#37273d','#553953','#4b3349');
  cap(x+.24,7.24,3.574,.52,.52,.055,.065,'#4b364e','#2b2039','#37273a','#352239');
  prism(x+.35,7.35,3.63,.3,.3,.019,ready?'#137158':'#95232c','#702535','#842335');
  prism(x+.39,7.39,3.646,.22,.22,.011,ready?'#42ffc1':'#ff5330','#ff4023','#fa372c');
  prism(x+.43,7.43,3.66,.14,.14,.006,ready?'#c7ffed':'#ffab5a','#ff7d33','#ff894b');
}
function door(){
   // Both leaves travel on the wall axis. Mask them at the two fixed jambs,
   // not at the screen bounds: 1 tile of travel projects to (32,16) pixels.
   const travel=2*progress*progress*(3-2*progress);
   c.save();
   c.beginPath();
   for (const [x,z] of [[3,0],[7,0],[7,2.72],[3,2.72]])
     c.lineTo(...project(x,7.81,z));
   c.closePath();c.clip();
   for(let side of [-1,1]){
     c.save();c.translate(32*side*travel,16*side*travel);
     const X=t=>5+t*side;
     face('#130f23',side<0?3:5,7.81,0,2,2.7);
     if(side<0 && travel>0){
       // Reveal the leading bevel only within the opening.
       const rear=7.81-Math.min(.16,2*travel,2-travel);
       poly('#79606a',[5,7.81,0],[5,rear,0],[5,rear,2.62],[5,7.81,2.62]);
       stroke('#d19c81',.55,[5,7.81,.02],[5,7.81,2.58]);
     }
     function shape(ink,pts){front(ink,7.805,...pts.map(([k,v])=>[X(k),v]));}
     let o=side<0?3:5.038;
     face(shade(o+1,7.81,0,2.7,'#241627','#332338','#3b2a41','#1d152b'),o,7.81,.05,1.96,2.55);
     face('#1c1327',o,7.81,.296,1.96,.063);
     face('#100e1e',o,7.81,2.243,1.96,.084);
     shape('#120f21',[[.158,.48],[1.8,.48],[1.8,2.18],[.58,2.18],[.158,1.76]]);
     shape('#432c40',[[.19,.537],[1.74,.537],[1.74,2.067],[.59,2.067],[.19,1.7]]);
     shape('#241a32',[[.21,.65],[1.63,.65],[1.63,1.993],[.614,1.993],[.21,1.592]]);
     shape('#36273c',[[.219,.678],[1.61,.678],[1.61,1.946],[.652,1.946],[.219,1.527]]);
     stroke('#74515f',.62,[X(.21),7.81,1.54],[X(.63),7.81,1.98],[X(1.63),7.81,1.98]);
     stroke('#835360',.7,[X(.05),7.81,.07],[X(.05),7.81,1.28],[X(.105),7.81,1.36],[X(.105),7.81,1.59],[X(.05),7.81,1.67],[X(.05),7.81,2.565]);
     for(let i=0;i<4;i++){let l=o+.27+i*.33;front('#ee731e',7.811,[l,.071],[l+.183,.071],[l+.34,.235],[l+.16,.235]);}
     c.restore();
   }
   c.restore();
   // The overhead span and lock indicator are stationary throughout.
   face('#21172b',3,7.855,2.52,4,.18);
   face('#563a49',3,7.86,2.56,4,.04);
   rail(3,4,[[7.865,2.67],[7.865,2.88,'#d3a08d'],[7.785,2.94,'#ffe2bc'],[7.14,2.94,'#fad4b2']]);
   face('#211125',4.52,7.877,2.56,.96,.18);
   c.save(); c.shadowColor=open?'#19fca6':'#ff2500';c.shadowBlur=13;face(open?'#38f4ac':'#ff3218',4.59,7.88,2.596,.82,.093);c.restore();
   face(open?'#c7ffed':'#ffbb76',4.62,7.883,2.624,.76,.036);
}


switch(part){
  case 'door':door();break;
  case 'link':wing(0,span,false,true);break;
  case 'return':wing(0,span,false,true,true);break;
  case 'left':wing(0,2,true);break;
  case 'right':wing(8,2,false);break;
  case 'leftPost':pier(2,true,open);break;
  case 'rightPost':pier(7,false,open);break;
  case 'end':{
    const end=9;
    cap(end-1,7,0,1,1,3.08,.055,'#ffdebf','#b48e89','#f0c0a1');
    face('#473349',end-.9,8,.12,.8,2.72);
    face('#957380',end-.85,8,.16,.7,2.63);
    face('#ffac48',end-.67,8,2.55,.34,.07);
    cap(end-.975,7.01,3.04,.95,.97,.11,.06,'#ffddb7','#be9a8e','#edbb9f');
  }
}
}
