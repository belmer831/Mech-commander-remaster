import gzip,struct,json,numpy as np
from scipy.spatial.transform import Rotation
from pathlib import Path
src=gzip.open(Path(__file__).resolve().parents[2]/'public/kestrel/k02.bin','rb').read()
un=lambda n:struct.pack('<I',n)
n=struct.unpack('<I',src[:4])[0]
l=json.loads(src[4:n+4]);ns=l['names'];nv=l['vertices'];ni=l['indices']
v=np.frombuffer(src,dtype=np.dtype([('p','<3i2'),('n','3i1'),('bone','u1'),('uv','<2u2'),('glow','u1'),('pad','u1')]),offset=4+n,count=nv)
ix=np.frombuffer(src,'<u2',count=ni,offset=4+n+nv*16).reshape(-1,3)
key=np.frombuffer(src,'<i2',offset=4+n+nv*16+ni*2).astype(float)/4096
views=[];acc=[];blob=bytearray();nodes=[];meshes=[];anims=[]
def view(b):
 blob.extend(bytes(-len(blob)%4));views.append(dict(buffer=0,byteOffset=len(blob),byteLength=len(b)));blob.extend(b);return len(views)-1
def attr(a,dt='<f4'):
 a=np.array(a,dtype=dt);a=a.reshape((len(a),-1))
 acc.append(dict(bufferView=view(a.tobytes()),componentType=5126 if dt=='<f4' else 5123,count=len(a),type=['','SCALAR','VEC2','VEC3','VEC4'][a.shape[1]],min=a.min(0).tolist(),max=a.max(0).tolist()))
 return len(acc)-1
for i,name in enumerate(ns):
 node=dict(name=name,translation=key[12*i+9:12*i+12].tolist())
 kids=[k for k,j in enumerate(l['parents']) if j==i]
 if kids:node['children']=kids
 prim=[]
 for glow in [0,255]:
  tri=ix[(v['bone'][ix[:,0]]==i)&(v['glow'][ix[:,0]]==glow)]
  if not len(tri):continue
  ids,idx=np.unique(tri.flatten(),return_inverse=True)
  pts=v[ids];norm=pts['n'].astype(float);norm/=np.linalg.norm(norm,axis=1,keepdims=True)
  prim.append(dict(attributes=dict(POSITION=attr(pts['p']/4096),NORMAL=attr(norm),TEXCOORD_0=attr(pts['uv']/65535)),indices=attr(idx,'<u2'),material=int(bool(glow))))
  for index in prim[-1]['attributes'].values():views[acc[index]['bufferView']]['target']=34962
  views[acc[prim[-1]['indices']]['bufferView']]['target']=34963
 if prim:node['mesh']=len(meshes);meshes.append(dict(name=name,primitives=prim))
 nodes.append(node)
for name,(off,count,joints) in l['clips'].items():
 # At normal speed the simulation advances at 0.75x wall time.
 # Give the review GLB the same cadence as an unobstructed straight walk.
 speed={'Patrol':1, 'Reverse':.8, 'Limp_Left':.675, 'Limp_Right':.675}.get(name)
 duration=l['cycleTiles']/(2.7*.75*speed) if speed else (count-1)/24
 duration={'Jump':1.06,'Land':.56,'Loss_Left':.74,'Loss_Right':.74,'Collapse':1.35}.get(name,duration)
 samplers=[];channels=[];times=attr(np.linspace(0,duration,count))
 frames=key[off:off+count*len(joints)*12].reshape(count,len(joints),4,3)
 for j,bone in enumerate(joints):
  r=Rotation.from_matrix(frames[:,j,:3,:].transpose(0,2,1)).as_quat()
  for i in range(1,len(r)):
   if np.dot(r[i-1],r[i])<0:r[i]*=-1
  for target,arr in [('translation',frames[:,j,3,:]),('rotation',r)]:
   channels.append(dict(sampler=len(samplers),target=dict(node=bone,path=target)))
   samplers.append(dict(input=times,output=attr(arr),interpolation='LINEAR'))
 anims.append(dict(name=name,channels=channels,samplers=samplers))
paint=dict(baseColorTexture=dict(index=0),metallicFactor=.11,roughnessFactor=.51)
mats=[dict(name='Field enamel',pbrMetallicRoughness=paint),dict(name='Amber optics',pbrMetallicRoughness=paint,emissiveTexture=dict(index=0),emissiveFactor=[1,.83,.45])]
im=view(Path('atlas.png').read_bytes());blob.extend(bytes(-len(blob)%4))
meta=dict(asset=dict(version='2.0',generator='Kestrel 02 | rigid joint export'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,materials=mats,images=[dict(bufferView=im,mimeType='image/png')],textures=[dict(source=0)],meshes=meshes,animations=anims,bufferViews=views,accessors=acc,buffers=[dict(byteLength=len(blob))])
s=json.dumps(meta,separators=(',',':')).encode();s+=b' '*(-len(s)%4)
Path('Kestrel-02.glb').write_bytes(b'glTF'+un(2)+un(28+len(s)+len(blob))+un(len(s))+b'JSON'+s+un(len(blob))+b'BIN\0'+blob)
print(len(meshes),len(anims))
