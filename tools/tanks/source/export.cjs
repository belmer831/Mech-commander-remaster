const fs=require('node:fs'),{join}=require('node:path'),{execFileSync}=require('node:child_process'),zlib=require('node:zlib');
const {palette}=require('./mesh.cjs');
const root=join(__dirname,'../assets');fs.mkdirSync(root,{recursive:true});
const keys=Object.keys(palette);
function rgbaUV(c){
 const i=keys.indexOf(c);return [((i%8)+.5)/8,(Math.floor(i/8)+.5)/8]
}
// One palette page shared by the two vehicles. The embedded GLBs remain self-contained.
const pixels=Buffer.concat([Buffer.from('P6\n8 8\n255\n'),Buffer.from(Object.values(palette).join('').padEnd(8*8*6,'0'),'hex')]);
const mk=end=>execFileSync('magick',['ppm:-','-sample','256x256!','-strip','-define','webp:lossless=true',end+':-'],{input:pixels});
const atlas=mk('png24'),webp=mk('webp');
const I=[1,0,0,0,1,0,0,0,1];
function curves(M){
 let groups=[];
 const create=(name,node,dist,pts)=>{
  const joint=M.nodes.findIndex(n=>n.name===node);if(joint<0)return;
  groups.push({name,joint,pts:pts.map(([t,amount])=>[t,[...I,...M.nodes[joint].pos.map((x,i)=>i===2?x-amount*dist:x)]])})
 };
 create('MainFire','Main_Recoil',M.code.startsWith('L1A')?.198:.301,[[0,0],[.042,1],[.088,.82],[.155,.34],[.236,.079],[.32,0]]);
 create('AutoFire','Auto_Recoil',.125,[[0,0],[.027,1],[.059,.56],[.104,.13],[.143,0]]);
 return groups
}
function native(M){
 const V=[],idx=[],clips={},N=M.nodes,S=N.flatMap(n=>[...I,...n.pos]);
 N.forEach((n,i)=>{
  let first=V.length/16;
  for(const {v,p, n:normal,color} of n.vertices){
    const b=Buffer.alloc(16);
    v.forEach((q,k)=>b.writeInt16LE(Math.round(q*4096),k*2));
    normal.forEach((q,k)=>b.writeInt8(Math.round(q*127),6+k));
    b[9]=i;rgbaUV(color).forEach((q,k)=>b.writeUInt16LE(Math.round(q*65535),10+k*2));
    b[14]=color==='fire'?225:color==='amber'?95:0;
    V.push(...b)
  }
  for(const id of n.indices)idx.push(id+first)
 });
 if(V.length/16>65535||N.length>64)throw Error('rig budget');
 const fps=60;
 for(const {name,joint,pts} of curves(M)){
    const count=Math.ceil(pts.at(-1)[0]*fps)+1;
    clips[name]=[S.length,count,[joint]];
    for(let i=0;i<count;i++){
      const t=Math.min(i/fps,pts.at(-1)[0]);
      const k=Math.max(1,pts.findIndex(p=>p[0]>=t)),a=pts[k-1],b=pts[k],f=(t-a[0])/(b[0]-a[0]);
      S.push(...a[1].map((x,j)=>x+f*(b[1][j]-x)))
    }
 }
 let layout={vertices:V.length/16,indices:idx.length,names:N.map(n=>n.name),parents:N.map(n=>n.parent),clips,fps,...M.info};
 let header=Buffer.from(JSON.stringify(layout)),h=Buffer.alloc(4);
 header=Buffer.concat([header,Buffer.alloc((-header.length)&3,32)]);h.writeUInt32LE(header.length);
 let raw=Buffer.concat([h,header,Buffer.from(V),Buffer.from(Uint16Array.from(idx).buffer),Buffer.from(Int16Array.from(S.map(q=>Math.round(q*4096))).buffer)]);
 fs.writeFileSync(join(root,M.code+'.bin'),zlib.gzipSync(raw,{level:9}));
 fs.writeFileSync(join(root,M.code+'.webp'),webp);
 fs.writeFileSync(join(root,M.code+'.json'),JSON.stringify({...layout,sockets:N.map(n=>[n.name,n.pos]),triangles:idx.length/3},null,2));
 console.log(M.code,layout.vertices,'vertices',layout.indices/3,'triangles',N.length,'nodes')
}
const f32=arr=>Buffer.from(Float32Array.from(arr).buffer);
function glb(M){
 let data=[],offset=0;
 let g={asset:{version:'2.0',generator:'First Contact / armor studies 07'},scene:0,scenes:[{name:M.info.label,nodes:[0]}],nodes:[],meshes:[],materials:[{name:'Scrapyard enamel',pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:.04,roughnessFactor:.67}}],textures:[{source:0,sampler:0}],samplers:[{magFilter:9728,minFilter:9728,wrapS:33071,wrapT:33071}],images:[],buffers:[],bufferViews:[],accessors:[],animations:[]};
 function view(buf,target){let id=g.bufferViews.length;g.bufferViews.push({buffer:0,byteOffset:offset,byteLength:buf.length,target});const p=Buffer.alloc((-buf.length)&3);data.push(buf,p);offset+=buf.length+p.length;return id}
 function acc(values,dim,idx=false,geometry=true,limits=false){
   const a={bufferView:view(idx?Buffer.from(Uint16Array.from(values).buffer):f32(values),geometry?(idx?34963:34962):undefined),componentType:idx?5123:5126,count:values.length/dim,type:['','SCALAR','VEC2','VEC3','VEC4'][dim]};
   if(limits){a.min=Array.from({length:dim},(_,i)=>Math.min(...values.filter((_,k)=>k%dim===i)));a.max=Array.from({length:dim},(_,i)=>Math.max(...values.filter((_,k)=>k%dim===i)))}
   return g.accessors.push(a)-1
 }
 g.images.push({mimeType:'image/png',bufferView:view(atlas)});
 for(const [i,n] of M.nodes.entries()){
   const node={name:n.name,translation:n.pos};
   let children=M.nodes.map((y,k)=>y.parent===i?k:-1).filter(k=>k>=0);
   if(children.length)node.children=children;
   if(n.vertices.length){
     const v=n.vertices,attrs={POSITION:acc(v.flatMap(x=>x.v),3,false,true,true),NORMAL:acc(v.flatMap(x=>x.n),3),TEXCOORD_0:acc(v.flatMap(x=>rgbaUV(x.color)),2)};
     node.mesh=g.meshes.push({name:n.name,primitives:[{material:0,attributes:attrs,indices:acc(n.indices,1,true)}]})-1
   }
   g.nodes.push(node)
 }
 function anim(name,node,path,keys,values){
   g.animations.push({name,samplers:[{input:acc(keys,1,false,false,true),output:acc(values,path==='rotation'?4:3,false,false),interpolation:'LINEAR'}],channels:[{sampler:0,target:{node,path}}]})
 }
 for(const {name,joint,pts} of curves(M))anim(name,joint,'translation',pts.map(p=>p[0]),pts.flatMap(p=>p[1].slice(-3)));
 const turns=[0,-.52,-1.05,-.52,0,.52,1.05,.52,0];
 anim('Traverse',M.nodes.findIndex(n=>n.name==='Turret'),'rotation',turns.map((_,i)=>i*.5),turns.flatMap(a=>[0,Math.sin(a/2),0,Math.cos(a/2)]));
 g.buffers.push({byteLength:offset});
 const json=Buffer.from(JSON.stringify(g)),pad=Buffer.alloc((-json.length)&3,32);
 const u=n=>Buffer.from(Uint32Array.from(n).buffer);
 fs.writeFileSync(join(root,M.code+'.glb'),Buffer.concat([u([0x46546c67,2,28+json.length+pad.length+offset,json.length+pad.length,0x4e4f534a]),json,pad,u([offset,0x004e4942]),...data]));
}
exports.write=m=>{native(m);glb(m)}
