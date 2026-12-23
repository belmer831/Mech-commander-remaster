"""Bake the approved Hunter D1 animation GLB for the Phaser renderer.
Run python tools/bake_hunter.py Hunter-D1-Animation-Set.glb from the repo root.
Requires numpy, Pillow and scipy. Coordinates are glTF Y up, +Z forward.
"""
import gzip, io, json, struct, sys, pathlib
import numpy as np
from PIL import Image
from scipy.spatial.transform import Rotation
b = pathlib.Path(sys.argv[1]).read_bytes()
out = pathlib.Path('public/hunter')
out.mkdir(exist_ok=True, parents=True)
assert len(b)==struct.unpack_from('<I',b,8)[0]
end=20+struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:end]);buf=memoryview(b)[end+8:]
def view(k):
 v=j['bufferViews'][k];i=v.get('byteOffset',0);return buf[i:i+v['byteLength']]
def acc(k):
 a=j['accessors'][k];return np.frombuffer(view(a['bufferView']),dtype={5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],offset=a.get('byteOffset',0)).reshape(a['count'],-1)
nodes=j['nodes'];idx={x['name']:i for i,x in enumerate(nodes)}
desc=[]
def branch(i,parent):
 desc.append((i,parent))
 for k in nodes[i].get('children',[]):branch(k,i)
branch(j['scenes'][0]['nodes'][0],-1)
assert len(nodes)==len(desc)
paths=[('translation',[0,0,0]),('rotation',[0,0,0,1]),('scale',[1,1,1])]
base=np.array([sum([node.get(k,default) for k,default in paths],[]) for node in nodes],dtype='f')
def mats(v):
 mm=np.zeros((*v.shape[:-1],4,4),dtype='f')
 mm[...,3,3]=1
 mm[...,:3,3]=v[...,:3]
 mm[...,:3,:3]=Rotation.from_quat(v[...,3:7].reshape(-1,4)).as_matrix().reshape((*v.shape[:-1],3,3))*v[...,None,7:10]
 for a,p in desc:
  if p!=-1:mm[:,a]=mm[:,p]@mm[:,a]
 return mm
W={};D={}
for an in j['animations']:
 name=an['name'];N=len(acc(an['samplers'][0]['input']))
 v=np.tile(base,(N,1,1));D[name]=N-1
 for channel in an['channels']:
  target=channel['target'];node=target['node'];kind=target['path'];sp=an['samplers'][channel['sampler']]
  assert np.max(abs(acc(sp['input']).flatten()-np.arange(N)/24))<.00001
  q=acc(sp['output']);assert np.isfinite(q).all()
  if an['extras']['loop']:assert min(np.linalg.norm(q[0]-q[-1]),np.linalg.norm(q[0]+q[-1]) if kind=='rotation' else 99)<1e-4
  start={'translation':0,'rotation':3,'scale':7}[kind]
  v[:,node,start:start+q.shape[1]]=q
 W[name]=mats(v)
def geo():
 for i,node in enumerate(nodes):
  if 'mesh' not in node:continue
  for p in j['meshes'][node['mesh']]['primitives']:
   a=p['attributes'];mat=j['materials'][p['material']]
   yield i,node['name'],a,mat,acc(p['indices']).reshape(-1)

# Omit the standalone review props. Emit a single indexed mesh, weighted
# rigidly to animated hardpoints. The game supplies projectiles, smoke and lift.
used=['Ready','Start','Patrol','Stop','Pivot_Right','Pivot_Left','Reverse','Autocannon','Laser','SRM4','Limp_Left','Limp_Right','Loss_Left','Loss_Right','Collapse','Hangar','Shutdown','Restart','Power_Up','Hit_Left','Hit_Right','Hit_Rear','Hit_Front']
animated={v['target']['node'] for anim in j['animations'] if anim['name'] in used for v in anim['channels']}
parent=dict(desc)
def group(i):
 name=nodes[i]['name']
 if name.startswith('Autocannon |') and i in animated:return 'Barrel'
 if name.startswith('Launcher | stylized'):return 'Cell'+str(i-idx['Launcher | stylized rocket tip'])
 if name in ['Cockpit | amber optic','Cockpit | optical center','Sensor | amber rectangular insert']:return 'Optics'
 if name in ['A2 | faceted optical emitter','A2 | crowned optical core']:return 'Emitter'
 return name
# Barrel components share a translation. Powered optics share one on/off state.
names=[]; parents=[]; source=[]; binding={}
for i,par in desc:
 name=nodes[i]['name']
 if name.startswith('FX_'):continue
 if i in animated or par<0 or 'Module' in name:
  k=group(i)
  if k not in names:
   names.append(k);parents.append(-1 if par<0 else binding[par]);source.append(i)
  binding[i]=names.index(k)
 else:binding[i]=binding[par]
assert len(names)<=64
rest=mats(base[None])[0]
positions=[];indices=[];count=0
for i,name,a,mat,ids in geo():
 if name.startswith('FX_'):continue
 bone=binding[i];rel=np.linalg.inv(rest[source[bone]])@rest[i]
 pos=acc(a['POSITION'])@rel[:3,:3].T+rel[:3,3]
 normal=acc(a['NORMAL'])@rel[:3,:3].T
 uv=acc(a['TEXCOORD_%s'%mat['pbrMetallicRoughness']['baseColorTexture'].get('texCoord',0)])
 assert np.max(abs(pos))<8 and uv.min()>=0 and uv.max()<=1
 verts=np.empty((len(pos),16),dtype='u1')
 verts[:,:6]=np.round(pos*4096).astype('<i2').view('u1')
 verts[:,6:9]=np.round(normal*127).astype('i1').view('u1')
 verts[:,9]=bone
 verts[:,10:14]=np.round(uv*65535).astype('<u2').view('u1')
 verts[:,14]=255 if mat.get('emissiveFactor') else 0
 verts[:,15]=0
 positions.append(verts);indices.append(ids.astype('i4')+count);count+=len(pos)
assert count<65536
mesh=np.vstack(positions).tobytes()+np.concatenate(indices).astype('<u2').tobytes()
# Column-major 3x4 local transforms, 24 fps. Elide constant channels.
def packed(m):
 v=np.swapaxes(m[...,:3,:],-1,-2)
 assert np.max(abs(v))<8
 return np.rint(v*4096).astype('<i2')
def local(m):
 x=m[:,source].copy()
 x[:,1:]=np.linalg.inv(x[:,parents[1:]])@x[:,1:]
 return x
bind=packed(local(rest[None]))[0]
raw=bytearray(bind.tobytes());clips={}
for label in used:
 frames=W[label];n=len(frames)
 x=local(frames)
 for k,bone in enumerate(names):
  if bone.startswith("Cell"):x[:,k]=local(rest[None])[0,k]
 v=packed(x)
 for k,bone in enumerate(names):
  if bone.startswith('Cell') or bone in ('Optics','Emitter'):
   # Stow dummy tips on ejection. The simulator emits the actual rockets.
   v[:,k]=bind[k]
   if bone.startswith('Cell') and label=='SRM4':
    v[[41,33,45,37][int(bone[-1])]:60,k,:3,:]=0
   elif bone in ('Optics','Emitter') and label in ('Shutdown','Restart','Power_Up','Collapse'):
    visible=np.abs(np.linalg.det(frames[:,source[k],:3,:3]))>.1
    v[~visible,k,:3,:]=0
 changed=np.where(np.any(v!=bind,axis=(0,2,3)))[0]
 clips[label]=[len(raw)//2,n,changed.tolist()]
 raw.extend(v[:,changed].tobytes())
header=dict(names=names,parents=parents,vertices=count,indices=sum(map(len,indices)),clips=clips)
js=json.dumps(header,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
payload=struct.pack('<I',len(js))+js+mesh+raw
(out/'d1.bin').write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
tex=Image.open(io.BytesIO(view(j['images'][0]['bufferView']))).convert('RGB')
tex.thumbnail((1536,1536),Image.Resampling.LANCZOS)
tex.save(out/'d1.webp',quality=88,method=6)
print(names,parents,clips['SRM4'],count,len(payload))
