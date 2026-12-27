"""Verify animation data in the packed Warden mesh, independent of the authoring rig."""
from pathlib import Path
import gzip, json, struct
import numpy as np
file=Path("warden/03c-p1.bin")
blob=gzip.decompress(file.read_bytes())
size=struct.unpack_from('<I',blob)[0]
info=json.loads(blob[4:4+size])
start=4+size+info['vertices']*16
tri=np.frombuffer(blob,dtype='<u2',offset=start,count=info['indices'])
assert tri.max()<info['vertices']
samples=np.frombuffer(blob,dtype='<i2',offset=start+len(tri)*2)/4096
labels=info['names']; idx=labels.index
assert len(labels)<=64
bind=samples[:12*len(labels)].reshape((-1,12))
motion_count=0; perr=[]; over=[];ground=[]
def global_matrices(locals):
 table=[]
 for j,p in enumerate(info['parents']):
  local=np.eye(4); local[:3,:]=locals[j].reshape((4,3)).T
  table.append(table[p]@local if p>=0 else local)
 return table
def at(m,tag,pt=(0,0,0)):return (m[idx(tag)]@np.r_[pt,1])[:3]
rest=global_matrices(bind)
for clip,(start,count,ids) in info['clips'].items():
 tracks=samples[start:start+12*count*len(ids)].reshape((count,len(ids),12))
 assert info['durations'][clip]>0
 for i,s in enumerate(tracks):
  local=bind.copy();local[ids]=s; pose=global_matrices(local)
  assert all(abs(np.linalg.det(m[:3,:3])-1)<.003 for m in pose)
  for side in ['R_','L_']:
   foot=side+'Ankle';shin=side+'Knee';hip=side+'Hip'
   for part,src,dst,l1,l2,half in [('Toe',shin,foot,54,49,23),('Knee',hip,shin,63,58,28)]:
    a=side+part+'_Cylinder';d=side+part+'_Rod';slide=side+part+'_Slide'
    pinA=at(pose,src,at(rest,a)-at(rest,src))
    pinB=at(pose,dst,at(rest,d)-at(rest,dst))
    v=pinB-pinA;length=np.linalg.norm(v)*108
    perr.extend([np.linalg.norm(pinA-at(pose,a)),np.linalg.norm(pinB-at(pose,d)),np.linalg.norm((pinA+pinB)*.5-at(pose,slide))])
    axis=at(rest,d)-at(rest,a);axis/=np.linalg.norm(axis)
    for label in [a,d,slide]:
     transformed=pose[idx(label)][:3,:3]@axis
     assert np.dot(transformed,v/np.linalg.norm(v))>.997
    over.append(min(l1,l2)+half-length/2)
   if clip=='Patrol':
    t=i/(count-1);ph=(t+(.5 if side=='L_' else 0))%1
    if ph<=.5:
     expected=at(rest,foot)+np.array([0,0,122/108*(1-4*ph)])
     ground.append(np.linalg.norm(at(pose,foot)-expected))
  motion_count+=1
print(len(info['clips']),'motions |',motion_count,'sampled frames |',len(info['names']),'rig nodes |',len(tri)//3,'triangles')
print('Max actuator pin/slide midpoint deviation (model units)',round(max(perr),6))
print('Minimum telescopic overlap (model units)',round(min(over)/108,5))
print('Max planted ankle drift (model units)',round(max(ground),6))
assert max(perr)<.002 and min(over)>6 and max(ground)<.002
length,kind=struct.unpack_from('<I4s',Path('Warden-03C-P1.glb').read_bytes(),12)
assert kind==b'JSON'
gltf=json.loads(Path('Warden-03C-P1.glb').read_bytes()[20:20+length])
assert labels==[j['name'] for j in gltf['nodes']]
assert list(info['clips'])==[a['name'] for a in gltf['animations']]
print('GLB and runtime node names and motion lists match.')
assert len(gltf['meshes'])==33 and len(tri)//3==19904
# Check the authored cockpit width, outside width and the moving laser interface.
vertex=np.frombuffer(blob,dtype='u1',count=16*info['vertices'],offset=4+size).reshape(-1,16)
bone=vertex[:,9]
positions=vertex[:,:6].copy().view('<i2')/4096.
world=positions+np.array([m[:3,3] for m in rest])[bone]
width=np.ptp(world[bone==idx('Torso_Yaw'),0])*108
beam=np.ptp(world[:,0])*108
assert abs(width-242)<.05 and abs(beam-434)<.05
print('Cockpit and overall widths (design units)',round(width,2),round(beam,2))
hp='L_Weapon_Hardpoint'
gun='L_A2_Laser_Module'
for key in ['L_','R_']:
 cx=abs(at(rest,key+'Shoulder')[0])*108
 assert abs(cx-width/2-48)<.05
 tip='Emitter' if key=='L_' else 'Ballistic_Socket'
 assert abs(abs(at(rest,tip)[0])*108-cx)<.05
 # Measure the inner drum face, excluding the narrower axle through the hull.
 vertices=world[bone==idx(key+'Shoulder')]*108
 radial=np.linalg.norm(vertices[:,1:]-[499,-23],axis=1)
 clearance=np.min(abs(vertices[radial>65,0]))-width/2
 assert abs(clearance-13)<.05
 print(key+'Shoulder clearance to drum (design units)',round(clearance,2))
 assert info['parents'][idx(key+'Weapon_Hardpoint')]==idx(key+'Shoulder')
 assert info['parents'][idx(key+'Shoulder')]==idx('Torso_Yaw')
assert info['parents'][idx(gun)]==idx(hp)
assert info['parents'][idx('Emitter')]==idx(gun)
start,count,ids=info['clips']['Laser']
travel=[]; socketerr=[]
for frame in samples[start:start+12*count*len(ids)].reshape((count,len(ids),12)):
 local=bind.copy();local[ids]=frame
 p=global_matrices(local)
 assert np.array_equal(p[idx(hp)],rest[idx(hp)])
 delta=(at(rest,gun)-at(p,gun))*108
 assert abs(delta[0])+abs(delta[1])<.01
 travel.append(delta[2])
 socketerr.append(np.linalg.norm(at(p,'Emitter')-at(p,gun,(0,0,.68))))
assert abs(min(travel))<.02 and abs(max(travel)-11)<.15 and max(socketerr)<.0002
assert 91-76-max(travel)>3.9
print('Laser travel and minimum flange clearance (design units)',round(max(travel),3),round(91-76-max(travel),3))
print('Maximum emitter offset from nominal 0.68 reach (model units)',round(max(socketerr),6))
