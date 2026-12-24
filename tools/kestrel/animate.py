from math import exp
# Solve the two upper links from planted feet and a driven hock angle.
base={n:objs[n].location.copy() for n in names}
vec=[B-A,H-B,D-H]
l1,l2,l3=[v.length for v in vec]
a0,b0,c0=[atan2(v.y,-v.z) for v in vec]
def cl(x):return max(0,min(x,1))
def ease(x):x=cl(x);return x*x*(3-2*x)
# One tile projects to 32 screen units on x, one forward mesh unit
# to 12.5 / sqrt(2) before the light chassis scale. Match the game.
cycle_tiles=1.31
travel_per_cycle=cycle_tiles*32*sqrt(2)/(12.5*.85)
support=9/16  # brief two-foot support at each load transfer
def smooth5(t):
 t=cl(t)
 return t*t*t*(10+t*(-15+6*t))

def foot_path(phase,direction,injured,stride):
 # Track the moving ground throughout stance. During swing, add one full
 # stride in world space, reaching zero ground velocity at both endpoints.
 t=cl((phase-support)/(1-support))
 along=travel_per_cycle*(support/2-phase+smooth5(t))
 # A little more travel behind the hip keeps the forward knee clear.
 y=(direction*along-.245)*stride
 # Lift first, fold under the hips, then reach with a small toe-up angle.
 # Both foot pitch and height settle before the foot takes the load.
 loft=ease(t/.41)*ease((1-t)/.59)
 lift=(.225 if injured else .53)*loft*stride
 pitch=direction*loft*stride*(-.23+.395*ease((t-.27)/.54))
 return y,lift,pitch*(.47 if injured else 1)

# Support points in shoulder space let the tumbling laser land on its
# casing, regardless of which end strikes first.
arm_points={}
for side in ('L','R'):
 shoulder=side+'_Shoulder'
 arm_points[shoulder]=np.array([tuple(v.co+positions[b]-positions[shoulder])
  for ob,b,_ in pieces if b in (shoulder,side+'_Weapon_Hardpoint',side+'_Laser')
  for v in ob.data.vertices])
def debris(sh,s,t,wreck):
 # First free flight, then a shorter rebound and a sliding stop.
 hit=.62
 u=cl(t/hit);v=cl((t-hit)/.27);w=cl((t-.89)/.11)
 distance=.78*u+.17*(2*v-v*v)+.05*(2*w-w*w)
 spin=.79*u+.18*v+.03*w
 yaw=-s*((2.44 if s>0 else 1.88) if wreck else (1.06 if s>0 else 1.27))*distance
 roll=-s*1.5*pi*spin
 pitch=-.69*sin(u*pi)+.18*sin(v*pi)
 r=M.Rotation(yaw,3,'Z')@M.Rotation(pitch,3,'X')@M.Rotation(roll,3,'Y')
 center=V((0,.54,-.53))
 origin=positions[sh]+center
 # In a wreck, cast the guns back clear of the sliding feet.
 lateral=(1.33 if s>0 else 1.84) if wreck else 2.35
 along=(-1.92 if s>0 else -1.71) if wreck else (-.48 if s>0 else .24)
 p=origin+V((s*lateral*distance,along*distance,0))-r@center
 floor=.012-float((arm_points[sh]@np.array(r[2])).min())
 impact=M.Rotation(-s*1.5*pi*.79,3,'Y')
 contact=.012-float((arm_points[sh]@np.array(impact[2])).min())
 p.z+=((contact+(impact@center).z-origin.z)*u*u
        +(1.42 if wreck else 2.05)*u*(1-u))
 p.z=max(floor,p.z) if t<hit else floor+1.14*v*(1-v)+.17*w*(1-w)
 return p,r

def pose(clip,q):
 a=q*2*pi;loc={n:v.copy() for n,v in base.items()};ang={n:[0.,0.,0.] for n in names}
 shift=bob=trav=tilt=turn=roll=kick=air=0; stride=1; pivot=0
 walk=clip in ('Patrol','Reverse','Limp_Left','Limp_Right','Start','Stop')
 if walk:
  stride=ease(q*2.5) if clip=='Start' else ease((1-q)*2.5) if clip=='Stop' else 1.
  # Transfer weight onto the leading foot, rise through mid-stance.
  cycle=a-pi*(support-.5)
  shift=.148*sin(cycle)*stride
  compression=cos(2*cycle-.32)*stride
  bob=-.095*stride-.064*compression
  trav=(.038+.022*sin(2*cycle))*stride
 elif clip.startswith('Pivot'):
  pivot=1 if clip.endswith('Right') else -1
  turn=-pivot*.15*sin(a);shift=.108*sin(a);bob=-.11*sin(a)**2
 elif clip in ('Ready','Hangar'):
  bob=.056*sin(a);tilt=.018*sin(a);turn=.168*sin(a) if clip=='Hangar' else .038*sin(a)
 elif clip in ('Shutdown','Restart','Power_Up'):
  k=ease(q) if clip=='Shutdown' else 1-ease(q*1.46)
  tilt=-.26*k;bob=-.57*k;trav=-.18*k
 elif clip=='Collapse':
  # The first knee gives way. The pelvis drops, rebounds once and settles.
  buckle=ease(q/.29)
  fall=cl((q-.24)/.39)
  crush=.55*buckle+2.65*fall**1.72
  bounce=sin(pi*cl((q-.63)/.23))*.18
  bob=-crush+bounce;trav=-.36*fall;shift=.24*buckle-.12*fall
  roll=.24*buckle+.53*ease((q-.29)/.39)-.07*ease((q-.68)/.26)
  tilt=-.26*buckle-.62*ease((q-.38)/.32)+.055*ease((q-.7)/.24)
  turn=-.40*ease((q-.24)/.55)
 elif clip.startswith('Hit_'):
  k=sin(q*pi*2.8)*exp(-q*4)*.267
  if clip.endswith('Rear'):tilt=-k
  elif clip.endswith('Front'):tilt=k
  else:roll=k if clip.endswith('Left') else -k
  bob=-abs(k)*.66
 elif clip=='Jump':
  air=ease((q-.07)/.23)*ease((1-q)/.29)
  # Fast extension at ignition, then a tucked coast and a two-foot reach.
  bob=-.26*air-.31*sin(pi*cl(q/.11))**2
  tilt=-.20*sin(a)*ease(q/.08);roll=.07*sin(a)
 elif clip=='Land':
  # Arrest the downward velocity quickly. Hold the load, then unload.
  k=sin(.5*pi*cl(q/.21))*ease((.86-q)/.55)
  rebound=sin(pi*cl((q-.64)/.36))**2
  bob=-1.01*k+.073*rebound;trav=.24*k
  tilt=-.225*ease(q/.29)*ease((.83-q)/.49)+.046*rebound
 if clip=='Collapse':loc[body].z-=.275*ease((q-.43)/.23)
 loc[pel]+=V((shift,trav,bob))
 ang[body]=[tilt,roll,turn]
 if walk:
  # The collar follows the pelvis and adds a small vertical stroke.
  # Both lasers ride with the cockpit without any gait-driven pitch.
  loc[body]+=V((-.735*shift,-trav,-.038*compression))
 rotations={}
 for s,side in [(1,'R'),(-1,'L')]:
  hip=side+'_Hip';kn=side+'_Knee';hk=side+'_Hock';ft=side+'_Ankle';sh=side+'_Shoulder';hp=side+'_Weapon_Hardpoint';mod=side+'_Laser'
  y=height=toe=0;phase=(q+(.5 if s==-1 else 0))%1
  if walk:
   direction=-1 if clip=='Reverse' else 1
   injured=clip==('Limp_Left' if s<0 else 'Limp_Right')
   y,height,toe=foot_path(phase,direction,injured,stride)
  if pivot:
   height=.236*max(0,-sin(phase*2*pi))**2;y=-s*pivot*.36*(cos(a)-1)
  if clip=='Jump':
   y=air*(s*.71-.32);height=air*(.74-.18*s);toe=-air*(.44-.15*s)
   ang[sh][0]=air*.19
  if clip=='Land':ang[sh][0]=-.096*ease(q/.32)*ease((.84-q)/.45)
  if clip=='Collapse':
   # Rotate each leg plane out from its own hip. Keep the soles on the
   # floor and retain the actual thigh, return link and shin lengths.
   slide=ease((q-(.115 if s>0 else .235))/(.59 if s>0 else .55))
   sweep=-s*(1.25 if s>0 else .55)*slide
   y=(2.27 if s>0 else 1.64)*slide
  if walk or clip in ('Land','Jump','Collapse'):
   # Aim the leg plane from the socket to the planted ankle. This keeps
   # the hip pin in its socket while the chassis crosses the support foot.
   drop=A.z-D.z
   wreck=clip=='Collapse'
   lateral=s*drop*sin(cant)+(s*.18*slide if wreck else -shift)
   if wreck:height=.008*sin(pi*slide)**2
   vertical=drop*cos(cant)+bob-height
   plane=M.Rotation(-atan2(lateral,vertical),3,'Y')
   if wreck:plane=M.Rotation(sweep,3,'Z')@plane
   foot=D+V((0,y,0));hipPos=V((A.x,A.y+trav,D.z+math.hypot(vertical,lateral)))
   shin=c0+.318*(y-trav)+.072*height
   if wreck:shin=c0+(1.39-c0)*slide
   if clip=='Land':shin=c0+.20*k
  else:
   foot=D+V((0,y,height/cos(cant)));hipPos=A+V((0,trav,bob/cos(cant)))
   shin=c0+.37*(y-trav)-.31*height
  hock=foot-V((0,l3*sin(shin),-l3*cos(shin)))
  z=hock-hipPos;d=max(abs(l1-l2)+.002,min(l1+l2-.002,z.length));axis=atan2(z.y,-z.z)
  first=axis+acos((d*d+l1*l1-l2*l2)/(2*d*l1));second=axis-acos((d*d+l2*l2-l1*l1)/(2*d*l2))
  ang[hip][0]=first-a0;ang[kn][0]=second-b0-ang[hip][0]
  ang[hk][0]=shin-c0-(second-b0);ang[ft][0]=toe-(shin-c0)
  if walk or clip in ('Land','Jump','Collapse'):
   rotations[hip]=plane@M.Rotation(first-a0,3,'X')@splay[hip].transposed()
   rotations[ft]=splay[hip]@M.Rotation(c0-shin,3,'X')@plane.transposed()@M.Rotation(toe,3,'X')
   if clip=='Collapse':rotations[ft]=rotations[ft]@M.Rotation(sweep,3,'Z')
  else:
   loc[hip].x-=s*bob*math.tan(cant)+shift
  if clip==('Laser_Right' if s==1 else 'Laser_Left'):
   k=sin(pi*cl(q*2.2))**2;loc[mod].y-=.15*k;ang[mod][0]=.059*k
  if clip==('Loss_Right' if s==1 else 'Loss_Left') or clip=='Collapse':
   wreck=clip=='Collapse'
   release=(.16 if s==1 else .255) if wreck else 0
   if q>release:
    t=cl((q-release)/.72) if wreck else q
    p,r=debris(sh,s,t,wreck)
    inv=Euler(ang[body]).to_matrix().transposed()
    detach=ease(t/.135) if wreck else 1.
    loc[sh]=loc[sh].lerp(inv@(p-loc[pel]-loc[body]),detach)
    rotations[sh]=M.Identity(3).lerp(inv@r,detach)
 def local(n):
  r=Euler(ang[n]).to_matrix()
  if n in rotations:r=rotations[n]
  elif n in splay:r=splay[n]@r@splay[n].transposed()
  return M.Translation(loc[n])@r.to_4x4()
 return {n:local(n) for n in names}
clips={'Ready':48,'Start':48,'Patrol':48,'Stop':48,'Pivot_Right':36,'Pivot_Left':36,'Reverse':48,'Laser_Left':12,'Laser_Right':12,'Jump':40,'Land':24,'Limp_Left':48,'Limp_Right':48,'Loss_Left':40,'Loss_Right':40,'Collapse':60,'Hangar':120,'Shutdown':24,'Restart':27,'Power_Up':34,'Hit_Left':19,'Hit_Right':19,'Hit_Rear':19,'Hit_Front':19}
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
  tr=data.nla_tracks[0] if data.nla_tracks else data.nla_tracks.new();tr.name='Kestrel 02'
  strip=tr.strips.new(name,start,act);strip.extrapolation='HOLD_FORWARD'
 start+=nf+4
S.frame_end=start-4;S.frame_start=1;S.frame_set(1)
meta=json.dumps(layout,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
a=np.rint(np.array(keys)*4096)
assert abs(a).max()<32767 and len(vtx)<65536
with open(out+'/k02.bin','wb') as f:f.write(gzip.compress(struct.pack('<I',len(meta))+meta+b''.join(vtx)+np.array(idx,dtype='<u2').tobytes()+a.astype('<i2').tobytes(),compresslevel=9,mtime=0))
shoot(None,(-8,9,6.94))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=assets+'Kestrel-02.blend',compress=True)
