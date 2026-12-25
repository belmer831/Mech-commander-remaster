# Per-bone uniform palette, quantised runtime geometry.
vtx=[];idx=[];lookup={}
for ob,b,paint in pieces:
 me=ob.data;uv=me.uv_layers.active.data
 for f in me.polygons:
  N=C.to_3x3()@f.normal
  for t in f.loop_indices:
   v=C.to_3x3()@me.vertices[me.loops[t].vertex_index].co
   uv0=uv[t].uv
   key=struct.pack('<3h3bB2HBB',*[round(i*4096) for i in v],*[round(i*127) for i in N],names.index(b),round(uv0.x*65535),round((1-uv0.y)*65535),255 if paint in (hot,amber) else 0,0)
   if key not in lookup:lookup[key]=len(vtx);vtx.append(key)
   idx.append(lookup[key])
# Tiny bevels may collapse after fixed-point quantization.
xyz=np.frombuffer(b''.join(vtx),dtype='<i2').reshape(-1,8)[:,:3].astype(np.int64)
faces=np.asarray(idx).reshape(-1,3)
v0,v1,v2=xyz[faces].transpose(1,0,2)
idx=faces[np.any(np.cross(v1-v0,v2-v0),axis=1)].reshape(-1)
def compact(m):
 return np.array((C@m@C.inverted()).transposed())[:,:3].flatten()
keys=[compact(M.Translation(base[n])) for n in names]
layout=dict(cycleTiles=cycle_tiles,names=names,parents=pars,vertices=len(vtx),indices=len(idx),clips={})
print('RUNTIME',len(vtx),len(idx),flush=True)
start=1
for name,nf in clips.items():
 frames=[pose(name,i/nf) for i in range(nf+1)]
 joints=[i for i,n in enumerate(names) if any(max(abs(compact(f[n])-keys[i]))>.00015 for f in frames)]
 layout['clips'][name]=[len(keys)*12,nf+1,joints]
 for f in frames:keys.extend(compact(f[names[i]]) for i in joints)
 S.timeline_markers.new(name,frame=start)
 # In Blender an inactive NLA track can reset keyed translations to zero.
 # Supply a constant local pose for every stationary joint, including during
 # the ready clip. The game and GLB retain sparse per-clip channels.
 for i,n in enumerate(names):
  o=objs[n];o.rotation_mode='QUATERNION'
  act=bpy.data.actions.new(name+' | '+n)
  data=o.animation_data_create();data.action=act
  last=None
  for t,fr in enumerate(frames):
   if i not in joints and t not in (0,nf):continue
   p,r,_=fr[n].decompose()
   if last and last.dot(r)<0:r.negate()
   last=r;o.location=p;o.rotation_quaternion=r
   o.keyframe_insert('rotation_quaternion',frame=t);o.keyframe_insert('location',frame=t)
  data.action=None;o.location=base[n];o.rotation_quaternion=(1,0,0,0)
  tr=data.nla_tracks[0] if data.nla_tracks else data.nla_tracks.new();tr.name=title
  strip=tr.strips.new(name,start,act);strip.extrapolation='HOLD_FORWARD'
 start+=nf+4
S.frame_end=start-4;S.frame_start=1;S.frame_set(1)
meta=json.dumps(layout,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
a=np.rint(np.array(keys)*4096)
assert abs(a).max()<32767 and len(vtx)<65536
with open(out+'/'+asset+'.bin','wb') as f:f.write(gzip.compress(struct.pack('<I',len(meta))+meta+b''.join(vtx)+np.array(idx,dtype='<u2').tobytes()+a.astype('<i2').tobytes(),compresslevel=9,mtime=0))
shoot(None,(-8,9,6.94))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=assets+filename+'.blend',compress=True)
