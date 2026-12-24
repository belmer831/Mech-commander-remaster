import bpy, json, gzip, os, numpy as np
from pathlib import Path
data=gzip.open(Path(__file__).resolve().parents[2]/'public/kestrel/k02.bin','rb').read()
n=int.from_bytes(data[:4],'little')
d=json.loads(data[4:n+4])
s=np.frombuffer(data,dtype='<i2',offset=4+n+16*d['vertices']+d['indices']*2)/4096
m=s[:len(d['names'])*12].reshape(-1,4,3).transpose(0,2,1)
S=bpy.context.scene
C=np.array([[-1,0,0,0],[0,0,1,0],[0,1,0,0],[0,0,0,1]])
objs=[bpy.data.objects[name] for name in d['names']]
peak=0
for clip,(start,frames,joints) in d['clips'].items():
 for t in (0,frames//2,frames-1):
  S.frame_set(S.timeline_markers[clip].frame+t)
  idx=start+t*len(joints)*12
  M=m.copy();M[joints]=s[idx:idx+12*len(joints)].reshape(-1,4,3).transpose(0,2,1)
  actual=np.array([(C@np.array(o.matrix_local)@C)[:3] for o in objs])
  delta=np.abs(actual-M)
  if delta.max()>.0003:print('ERROR',clip,t,d['names'][delta.max(axis=(1,2)).argmax()],delta.max(),flush=True)
  peak=max(peak,delta.max())
 print('CHECKED',clip,peak,flush=True)
assert peak<.0003
print('CLIPS MATCH',len(d['clips']),flush=True)
