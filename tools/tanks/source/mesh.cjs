// First Contact | Indexed rigid meshes, +Y up, +Z forward. All dimensions are in model units.
const PI=Math.PI, tau=PI*2, {sin,cos}=Math;
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(v,k)=>v.map(x=>x*k);
const norm=a=>mul(a,1/(Math.hypot(...a)||1)),cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const rotX=t=>([x,y,z])=>[x,y*cos(t)-z*sin(t),z*cos(t)+y*sin(t)];
const rotY=t=>([x,y,z])=>[x*cos(t)+z*sin(t),y,z*cos(t)-x*sin(t)];
const rotZ=t=>([x,y,z])=>[x*cos(t)-y*sin(t),y*cos(t)+x*sin(t),z];
const I=v=>v, o=[0,0,0];
const palette={
 sand:'d2a17c',cream:'e3b387',sun:'edc496',bone:'ffe2b3',ochre:'ba7848',tan:'bc8a60',sienna:'87563c',clay:'704436',
 red:'ce341e',scarlet:'ff5a34',wine:'a72a19',rust:'812417',edgeRed:'ff8762',brake:'e43c1c',amber:'ff930d',gold:'ef970d',
 black:'18151a',near:'222027',joint:'28252c',rubber:'302d34',track:'363239',rim:'514c52',ash:'504850',chrome:'96878a',
 charcoal:'38363e',slate:'423e47',electro:'2c2b32',trim:'5e565e',metal:'786e6d',steel:'8a7e79',bright:'afa19a',alloy:'c2aca0',
 nut:'927865',bronze:'736052',dark:'33292b',iron:'484044',brass:'be9471',fire:'ffe44f',orange:'ba5708',gap:'100f14',petrol:'155367',sea:'237c8b',deep:'143345'
};
class Model{
 constructor(code,info){this.code=code;this.info=info;this.nodes=[];this.at=I;this.bind('Hull',-1)}
 bind(name,parent=0,pos=o){
   const p=typeof parent==='string'?this.nodes.findIndex(n=>n.name===parent):parent;
   if(p===-1&&this.nodes.length)throw Error('unknown parent '+parent);
   const node={name,parent:p,pos,vertices:[],indices:[],dict:new Map};this.nodes.push(node);this.node=node;return this.nodes.length-1
 }
 local(point,rotate,run){
   const prev=this.at;this.at=v=>prev(add(point,rotate(v)));run();this.at=prev
 }
 face(pts,color){
   if(!palette[color])throw Error(color);
   const p=pts.map(this.at),normal=norm(cross(sub(p[1],p[0]),sub(p.at(-1),p[0])));
   if(Math.hypot(...normal)<.9)throw Error('bad normal '+this.node.name+' '+JSON.stringify(p));
   const {dict,vertices,indices}=this.node;
   const ids=p.map(v=>{
     const key=[...v,...normal].map(n=>Math.round(n*1e5)).join()+color;
     if(dict.has(key))return dict.get(key);
     const id=vertices.length;dict.set(key,id);
     vertices.push({v,n:normal,color});return id
   });
   for(let k=1;k<ids.length-1;k++)indices.push(ids[0],ids[k],ids[k+1])
 }
 // Concentric lofts are CCW looking down the Y axis. A final inward step forms a real bore or grille recess.
 loft(rings,colors,cap1,cap2){
   const n=rings[0].length;
   for(let j=0;j<rings.length-1;j++){
     const a=rings[j],b=rings[j+1];
     for(let i=0;i<n;i++){
       let k=(i+1)%n;let c=typeof colors==='function'?colors(j,i):colors[j];
       this.face([a[i],a[k],b[k],b[i]],c)
     }
   }
   if(cap1)this.face([...rings[0]].reverse(),cap1);
   if(cap2)this.face(rings.at(-1),cap2);
 }
 lathe(point,axis,steps,n=24,end,start,phase=0){
   const rot=axis==='x'?rotZ(-PI/2):axis==='z'?rotX(PI/2):axis==='-x'?rotZ(PI/2):axis==='-z'?rotX(-PI/2):I;
   this.local(point,rot,()=>{
     const rings=steps.map(([y,r])=>Array.from({length:n},(_,i)=>{
       const t=tau*i/n+phase;return [r*sin(t),y,r*cos(t)]}));
     this.loft(rings,steps.map(s=>s[2]),start||steps[0][2],end||steps.at(-1)[2]||steps.at(-2)[2])
   })
 }
 box(center,dim,col,b=0,lip=col,sides=col){
   const [w,h,l]=dim.map(x=>x/2);
   let ring=(y,r)=>{let [a,d]=[w-r,l-r],m=b-r*.48;
     return (b?[[a-m,d],[a,d-m],[a,-d+m],[a-m,-d],[-a+m,-d],[-a,-d+m],[-a,d-m],[-a+m,d]]:[[a,d],[a,-d],[-a,-d],[-a,d]]).map(([x,z])=>add(center,[x,y,z]))};
   let e=Math.min(h*.46,b*.70);
   if(b)this.loft([ring(-h,b*.6),ring(-h+e,0),ring(h-e,0),ring(h,b*.6)],[sides,sides,lip],sides,col);
   else this.loft([ring(-h,0),ring(h,0)],[sides],sides,col)
 }
 tube(path,r,c,n=8){
   const rings=path.map((v,i)=>{
     const t=norm(sub(path[Math.min(i+1,path.length-1)],path[Math.max(i-1,0)]));
     const a=norm(cross(t,[0,0,1])),b=cross(a,t);
     return Array.from({length:n},(_,j)=>add(v,add(mul(a,r*sin(tau*j/n)),mul(b,r*cos(tau*j/n)))))
   });
   this.loft(rings,()=>c,c,c)
 }
 // Profile starts at the lower rear corner and runs under the nose first. Each station spans the chassis in X.
 sweep(profile,stations,colors,left,right){
   const shells=stations.map(([x,shrink=0,lift=0])=>profile.map(([z,y])=>[x,y+lift,z*(1-shrink)]));
   for(let j=0;j<stations.length-1;j++){
     const a=shells[j],b=shells[j+1];
     for(let i=0;i<profile.length;i++){
       let k=(i+1)%profile.length;
       this.face([a[i],b[i],b[k],a[k]],typeof colors==='function'?colors(i,j):colors[j])
     }
   }
   if(left)this.face(shells[0],left);if(right)this.face([...shells.at(-1)].reverse(),right)
 }
}
module.exports={PI,tau,sin,cos,add,sub,mul,norm,cross,rotX,rotY,rotZ,I,o,palette,Model}
