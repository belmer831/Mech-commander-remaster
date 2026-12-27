// Software mesh renderer. The recovered gun and fitted chassis use perspective.
// The schematic pair and static thumbnails use orthographic projection.
// Static poses render on demand. A software depth buffer keeps rotation available on phones without WebGL.
export const pool = {};
// In the painted bay the floor lines meet just above the mechanic's head.
// Sight up slightly from crew height, keeping the turntable level.
const crewHeight=1.45, bayDistance=21;
export function decode(name,data) {
 const [n,f]=new Uint32Array(data,0,2);
 const points=Float32Array.from(new Int16Array(data,8,n*3),v=>v/2500);
 const faces=new Uint16Array(data,8+6*n,3*f);
 const attr=new Int8Array(data,8+6*n+6*f);
 return pool[name]={n,f,points,faces,attr,rgb:new Uint8Array(data,attr.byteOffset),work:new Float32Array(n*3)};
}
const {sin,cos,max,min,floor,ceil,abs}=Math;
const sat=x=>min(255,max(0,x))|0;
function fillTri(X,Y,Z,D,P,Q,R,S,U,w,h,zbuffer,color,paint) {
 let d=(X-P)*(R-S)+(Q-P)*(Y-R);
 // The image-space Y axis points down.
 if(d>-.003) return;
 const x0=max(0,ceil(min(X,P,Q))),x1=min(w-1,floor(max(X,P,Q))),y0=max(0,ceil(min(Y,R,S))),y1=min(h-1,floor(max(Y,R,S)));
 const ax=(R-S)/d,ay=(Q-P)/d,bx=(S-Y)/d,by=(X-Q)/d;
 const da=Z-U,db=D-U;
 for(let y=y0;y<=y1;y++) {
  let a=(x0-Q)*ax+(y-S)*ay,b=(x0-Q)*bx+(y-S)*by,k=y*w+x0;
  for(let x=x0;x<=x1;x++,k++,a+=ax,b+=bx){
    if(a<-.0001 || b<-.0001 || a+b>1.0001)continue;
    let dist=U+a*da+b*db;
    if(dist>zbuffer[k]){zbuffer[k]=dist;color[k]=paint}
  }
 }
}
export function pose({id='sentry',mode='solo',yaw=1.02,pitch=.29,recoil=0,unarmed=false,zoom=1,drumGap=0,hoodGap=0,kick=0,cradle=false}) {
 let models=[];
 function add(name,x,y,z,s=1,mask=15,dx=0) {models.push({name,x,y,z,s,mask,dx})}
 function weapon(x,y,z,s,fire=0,drop=0,cap=0) {
  const x0=x-fire*s*.164;
  if(cradle&&id!=='sentry'&&mode!=='mech')add('cradle',x,y,z,s);
  // All undisturbed pieces share a projection pass.
  if(!fire&&!drop&&!cap) add(id,x,y,z,s);
  else {
   add(id,x0,y,z,s,1);
   add(id,x0,y,z,s,2,-.29*fire);
   add(id,x0,y,z+drop*s,s,4);
   add(id,x0,y,z+cap*s,s,8);
  }
 }
 if(mode==='mech'){
  add('bastion',0,0,0);
  {
   weapon(2.43,-1.32,4.416,.765,recoil);
   weapon(2.43, 1.32,4.416,.765,kick);
   if(unarmed) for(let i=1;i<models.length;i++)models[i].ghost=true;
  }
 } else if(mode==='pair') {
  weapon(0,-1.18,0,.92,recoil);
  weapon(0,1.18,0,.92,kick);
 } else if(mode==='work'){
  weapon(.08,0,.12,1,0,drumGap,hoodGap);
 } else weapon(0,0,0,1,recoil);
 return {models,yaw,pitch,zoom,mode};
}
// Measure the assembled model once in its own coordinates. The horizontal radius
// covers every yaw. The full 3D radius also covers every possible tilt.
export function orbitBounds(id,mode) {
 const {models}=pose({id,mode});
 const x=mode==='mech' ? .15 : 0; // Bastion turns over the midpoint of its feet.
 let low=Infinity,high=-Infinity;
 for(const m of models){
  const {points}=pool[m.name];
  for(let i=2;i<points.length;i+=3){
   const z=m.z+points[i]*m.s;
   low=min(low,z);high=max(high,z);
  }
 }
 const z=(low+high)/2;
 if(mode==='mech'){
  const distance=bayDistance, pitch=Math.asin((crewHeight-z)/distance);
  const e=sin(pitch),c=cos(pitch);
  let halfWidth=0,halfHeight=0;
  // Each vertex traces a horizontal circle. Project the two vertical
  // extrema and the tangent of each circle, once, for all 360 degrees.
  for(const m of models){
   const {points}=pool[m.name];
   for(let i=0;i<points.length;i+=3){
    const dx=m.x+(points[i]+m.dx)*m.s-x, dy=m.y+points[i+1]*m.s, dz=m.z+points[i+2]*m.s-z;
    const r=Math.hypot(dx,dy), A=1-e*dz/distance, B=c*r/distance;
    halfWidth=max(halfWidth,r/Math.sqrt(A*A-B*B));
    halfHeight=max(halfHeight,abs((e*r-c*dz)/(A-B)),abs((-e*r-c*dz)/(A+B)));
   }
  }
  return {x,z,width:halfWidth*2,height:halfHeight*2,distance,pitch};
 }
 let horizontal=0,radius=0;
 for(const m of models){
  const {points}=pool[m.name];
  for(let i=0;i<points.length;i+=3){
   const dx=m.x+(points[i]+m.dx)*m.s-x,dy=m.y+points[i+1]*m.s,dz=m.z+points[i+2]*m.s-z;
   const xy=dx*dx+dy*dy;
   horizontal=max(horizontal,xy);
   radius=max(radius,xy+dz*dz);
  }
 }
 if(mode==='solo'){
  // A fixed camera outside the bounding sphere. Fit the tangent cone once
  // so even the muzzle at its nearest point cannot cross the screen edges.
  const distance=2.3*Math.sqrt(radius);
  const diameter=2*Math.sqrt(radius/(1-radius/(distance*distance)));
  return {x,z,width:diameter,height:diameter,distance};
 }
 return {x,z,width:2*Math.sqrt(horizontal),height:2*Math.sqrt(radius)};
}
export function render(w,h,view,padX=.065,padY=.08,wire=false,orbit) {
 const depth=new Float32Array(w*h).fill(-100000);
 const col=new Uint32Array(w*h);
 const {yaw,models,zoom}=view;
 const pitch=orbit?.bounds.pitch ?? view.pitch;
 const a=cos(yaw),b=sin(yaw),c=cos(pitch),e=sin(pitch);
 let u=Infinity,v=-Infinity,t=Infinity,j=-Infinity;
 for(const m of models){
  const data=pool[m.name];
  if(!data)continue;
  const {points,faces,n,f,rgb}=data;
  const r=m.r=(models.length>1?new Float32Array(n*3):data.work);
  for(let k=0;k<n*3;k+=3){
   const x=m.x+(points[k]+m.dx)*m.s,y=m.y+points[k+1]*m.s,z=m.z+points[k+2]*m.s;
   const p=a*x+b*y;
   r[k]=-b*x+a*y;
   r[k+1]=e*p-c*z;
   r[k+2]=c*p+e*z;
  }
  // Only static thumbnails use a tight fit to the current silhouette.
  if(orbit)continue;
  for(let k=0;k<f;k++){
   if((m.mask&(1<<rgb[k*8+6]))===0)continue;
   for(let l=k*3;l<k*3+3;l++){
    const p=faces[l]*3,X=r[p],Y=r[p+1];
    u=min(u,X);v=max(v,X);t=min(t,Y);j=max(j,Y);
   }
  }
 }
 // Work in CSS pixels first. Dragging reduces raster resolution, never zoom.
 const cw=orbit?.width??w,ch=orbit?.height??h;
 const bounds=orbit?.bounds;
 const units=min(cw*(1-2*padX)/(bounds?.width??(v-u)),ch*(1-2*padY)/(bounds?.height??(j-t)))*zoom;
 const sx=units*w/cw,sy=units*h/ch,scale=(sx+sy)/2;
 const ox=bounds ? -b*bounds.x : (u+v)*.5;
 const oy=bounds ? e*a*bounds.x-c*bounds.z : (j+t)*.5;
 const oz=bounds ? c*a*bounds.x+e*bounds.z : 0;
 const lens=bounds?.distance ? 1/bounds.distance : 0;
 const project=(x,y,z)=>{
  const p=a*x+b*y, factor=1/(1-(c*p+e*z-oz)*lens);
  return [w*.5+sx*(a*y-b*x-ox)*factor,h*.5+sy*(e*p-c*z-oy)*factor];
 };
 for(const m of models){
  const data=pool[m.name];
  if(!data)continue;
  if(m.ghost)continue;
  const {faces,n,f,rgb,attr}=data,r=m.r;
  for(let i=0;i<3*n;i+=3){
   const depth=r[i+2]-oz, factor=1/(1-depth*lens);
   r[i]=w*.5+(r[i]-ox)*sx*factor;
   r[i+1]=h*.5+(r[i+1]-oy)*sy*factor;
   // This depth is affine in reciprocal camera distance, so it interpolates
   // linearly in screen space across the triangle, including at grazing angles.
   r[i+2]=depth*factor*scale;
  }
  for(let i=0;i<f;i++){
   const k=8*i;
   if((m.mask&(1<<rgb[k+6]))===0)continue;
   const nx=attr[k]/127,ny=attr[k+1]/127,nz=attr[k+2]/127;
   const p=faces[3*i]*3,q=faces[3*i+1]*3,l=faces[3*i+2]*3;
   const side=ny*a-nx*b,up=nz*c-(a*nx+b*ny)*e;
   let eye=(a*nx+b*ny)*c+nz*e;
   if(lens){
    // Evaluate facing along the local view ray, including at the muzzle rim.
    const rx=(r[p]+r[q]+r[l]-1.5*w)*lens/(3*sx);
    const ry=(r[p+1]+r[q+1]+r[l+1]-1.5*h)*lens/(3*sy);
    eye=(eye-side*rx+up*ry)/Math.sqrt(1+rx*rx+ry*ry);
   }
   if(eye<-.01)continue;
   const sun=max(0,(-side*.56+up*.78+.29*eye));
   const back=max(0,.66*side+up*.58-.245*eye);
   const half=max(0,(-side*.35+up*.48+.81*eye));
   const spec=33*Math.pow(half,24)+61*Math.pow(half,135);
   const rng=max(0,1-eye),rim=rng*rng*rng*40*max(.22,.55-side*.3+up*.45);
   const f0=.61+.09*nz+.47*sun+(sun>.37?.088:0);
   const red=rgb[k+3],green=rgb[k+4],blue=rgb[k+5];
   const glow=red>=250&&green>193&&blue<128;
   const R=sat(red*(f0+.072*sun)+spec*1.15+rim+back*43+(glow?50:0));
   const G=sat(green*f0+spec+rim*.84+back*57+(glow?60:0));
   const B=sat(blue*(f0+.109-.2*sun)+spec*.79+rim*.61+back*77+4+(glow?32:0));
   fillTri(r[p],r[p+1],r[p+2],r[q+2],r[q],r[l],r[q+1],r[l+1],r[l+2],w,h,depth,col,R|G<<8|B<<16|255<<24);
  }
 }
 // Outline silhouettes, add local crevice shadow, directional machining grain & chipped enamel.
 const sz=max(1,Math.round(min(w,h)/315)),ww=w*sz;

 const rad=sz*4;
 const av=[-rad,rad,-w*rad,w*rad,rad+rad*w,rad-rad*w,-rad+rad*w,-rad-rad*w];
 const ink=new Uint32Array(w*h);
 const thresh=max(3.8,scale*.046);
 for(let y=0;y<h;y++){
  let seed=(y*70393)|0;
  for(let x=0;x<w;x++){
   const i=y*w+x;
   const base=col[i],z=depth[i];
   if(base===0){
    if(col[i+sz]||col[i-sz]||col[i+ww]||col[i-ww])ink[i]=wire?0xffeed791:0xff171311;
    continue;
   }
   const diff=z-min(depth[i+sz],depth[i-sz],depth[i+ww],depth[i-ww]);
   const ledge=max(depth[i+sz],depth[i-sz],depth[i+ww],depth[i-ww])-z;
   let ao=0;
   if(w>240){
    for(let k=0;k<8;k++) {
      let q=depth[i+av[k]]-z;
      if(q>rad&&q<rad*9)ao+=1-(q-rad)/(rad*8);
    }
   }
   seed=(Math.imul(1664525,seed)+1013904223)|0;
   const grain=(seed/2147483647)*4;
   let rough=grain;
   if((seed&511)===23&&diff>sz*.65)rough+=40;
   const bevel=diff>thresh*1.12&&diff<20000&&ledge<sz*1.2;
   let l=(1-.062*ao)*(ledge>thresh?.57:1);
   if(wire){
    const f=diff>thresh||ledge>thresh?1:(((base>>8)&255)/330+.26);
    ink[i]=sat(54*f+15)|sat(178*f+45)<<8|sat(199*f+55)<<16|255<<24;
   }else{
    const ed=rough+(bevel?10:0);
    ink[i]=sat((base&255)*l+ed)|sat((base>>8&255)*l+ed)<<8|sat((base>>16&255)*l+ed)<<16|0xff000000;
   }
  }
 }
 return {pixels:new Uint8ClampedArray(ink.buffer),project,units};
}
export function draw(canvas,opts,params={}) {
 const w=canvas.width,h=canvas.height;
 const res=render(w,h,pose(opts),params.px,params.py,params.wire,params.orbit);
 const ctx=canvas.getContext('2d');
 ctx.putImageData(new ImageData(res.pixels,w,h),0,0);
 if(opts.mode==='mech' && params.orbit){
  // The lowest faces of each shoe span x=-.986..1.194 and |y|=.838..1.845.
  // Project the two shadows behind the feet using the same camera as the mesh.
  ctx.save();
  ctx.globalCompositeOperation='destination-over';
  ctx.lineJoin='round';
  ctx.fillStyle='#060911db';
  for(const y of [-1.342,1.342]){
   ctx.beginPath();
   for(const [a,b] of [[-.98,-.5],[1.19,-.5],[1.19,.5],[-.98,.5]]) {
    const [x0,y0]=res.project(a,y+b,0);
    ctx.lineTo(x0,y0);
   }
   ctx.closePath();
   ctx.fill();
   for(let i=1;i<=4;i++){
    ctx.strokeStyle='rgba(8,9,15,'+(.34-.065*i)+')';
    ctx.lineWidth=i*.044*res.units*w/params.orbit.width;
    ctx.stroke();
   }
  }
  ctx.restore();
 }
 return res;
}
