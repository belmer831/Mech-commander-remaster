import bpy,bmesh,math,numpy as np,os,sys,struct,gzip,json
from math import pi,sin,cos,sqrt,atan2,acos
from mathutils import Matrix as M,Vector as V,Euler
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.render.fps=24
from pathlib import Path
folder=Path(__file__).resolve().parent
out=str(folder.parents[1]/'public'/'kestrel')
Path(out).mkdir(parents=True,exist_ok=True)
assets=str(Path.cwd())+os.sep
# Native axes: Y forward, X starboard, Z up. Game axes: X left, Y up, Z forward.
C=M(((-1,0,0,0),(0,0,1,0),(0,1,0,0),(0,0,0,1)))
objs={};names=[];pars=[];rest={};pieces=[]
def bone(n,parent=None,at=(0,0,0)):
 o=bpy.data.objects.new(n,None);S.collection.objects.link(o);o.empty_display_type='PLAIN_AXES';o.empty_display_size=.11
 if parent:o.parent=objs[parent]
 o.location=V(at)-(rest[parent] if parent else V((0,0,0)));rest[n]=V(at)
 objs[n]=o;pars.append(names.index(parent) if parent else -1);names.append(n);return n
root=bone('Kestrel_Root');pel=bone('Pelvis',root,(0,-.2,3.69));body=bone('Torso_Yaw',pel,(0,-.2,4.25))
# Paint swatches with directional grain, chipped coating, and a subtle rolled finish.
colors=['d9cbae','aea187','555946','37383c','25252b','706964','918982','e2a12d','a86725','19232c','ff930f','fff6b4','a64922','e9dfc9','141519','858470']
labels=['Chalk','Sand','Olive','Gunmetal','Carbon','Titanium','Piston','Saffron','Ochre','Glazing','Amber','White hot','Vermilion','Stencil','Cavity','Sage']
iv,sand,ol,gun,blk,steel,rod,gold,och,glass,amber,hot,red,white,dark,sage=range(16)
texsz=1024
im=bpy.data.images.new('K02 | field enamel',texsz,texsz,alpha=False)
np.random.seed(186)
atlas=np.ones((texsz,texsz,4),np.float32)
for i,h in enumerate(colors):
 c=np.array(list(bytes.fromhex(h)),float);x=i%4*256;y=i//4*256
 patch=atlas[y:y+256,x:x+256,:3]
 fil=np.random.normal(0,2.6,(256,256,1))+np.random.normal(0,1.45,(256,1,1))
 for a in range(150):
  u,v=np.random.randint(0,254,2);fil[u:u+np.random.randint(1,3),v:v+np.random.randint(2,9),:]+=np.random.uniform(-45,22)
 if i in (amber,hot,glass,dark):fil*=.09
 patch[:]=np.clip((c+fil)/255,0,1)
im.pixels.foreach_set(atlas.ravel());im.filepath_raw=os.path.abspath('atlas.png');im.file_format='PNG';im.save();im.pack()
mats=[]
for i,n in enumerate(labels):
 mat=bpy.data.materials.new('K02 | '+n);mat.use_nodes=True
 t=mat.node_tree.nodes.new('ShaderNodeTexImage');t.image=im;t.location=(-490,320);b=mat.node_tree.nodes.get('Principled BSDF');mat.node_tree.links.new(t.outputs[0],b.inputs['Base Color'])
 b.inputs['Roughness'].default_value=.22 if i==glass else .46;b.inputs['Metallic'].default_value=.48 if i in (steel,rod,gun) else .09
 if i in (hot,amber):mat.node_tree.links.new(t.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=.58 if i==amber else 1.25
 mat.diffuse_color=tuple((np.array(list(bytes.fromhex(colors[i])))/255)**2.2)+(1,);mats.append(mat)
def geo(b,n,points,faces,paint,bev=0):
 bm=bmesh.new();vs=[bm.verts.new(V(p)-rest[b]) for p in points]
 for f in faces:bm.faces.new([vs[j] for j in f])
 bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
 if bev:bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=1,affect='EDGES',clamp_overlap=True)
 bmesh.ops.triangulate(bm,faces=bm.faces[:]);me=bpy.data.meshes.new(n);bm.to_mesh(me);bm.free()
 ob=bpy.data.objects.new(n,me);S.collection.objects.link(ob);ob.parent=objs[b];me.materials.append(mats[paint]);uv=me.uv_layers.new();me.update()
 for f in me.polygons:
  a=max(range(3),key=lambda j:abs(f.normal[j]));i=(a+1)%3;j=(a+2)%3
  for t in f.loop_indices:
   v=me.vertices[me.loops[t].vertex_index].co
   uv.data[t].uv=((paint%4+.5+v[i]*.136)/4,(paint//4+.5+v[j]*.136)/4)
 pieces.append((ob,b,paint));return ob
def loft(b,n,rings,m,bev=0):
 l=len(rings[0]);F=[list(range(l)),list(range((len(rings)-1)*l,len(rings)*l))]
 for r in range(len(rings)-1):
  for i in range(l):
   a=r*l+i;j=r*l+(i+1)%l;F.append([a,j,j+l,a+l])
 return geo(b,n,sum(rings,[]),F,m,bev)
def box(b,n,p,d,m,be=.025,rot=(0,0,0)):
 R=Euler(rot).to_matrix()
 return loft(b,n,[[V(p)+R@V((i*d[0]/2,j*d[1]/2,k*d[2]/2)) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for k in [-1,1]],m,min(be,min(d)*.26))
def shell(b,n,x,sections,m,be=.02):
 # fore/aft station, center height, width, depth, corner
 return loft(b,n,[[(x+a,y,z+d) for a,d in [(-w/2+c,h/2),(w/2-c,h/2),(w/2,h/2-c),(w/2,-h/2+c),(w/2-c,-h/2),(-w/2+c,-h/2),(-w/2,-h/2+c),(-w/2,h/2-c)]] for y,z,w,h,c in sections],m,be)
def tube(b,n,a,e,r,m,s=10,be=.012,r2=None):
 axis=V(e)-V(a);R=axis.to_track_quat('Z','Y').to_matrix()
 return loft(b,n,[[V(o)+R@V((rad*cos(i*2*pi/s),rad*sin(i*2*pi/s),0)) for i in range(s)] for o,rad in [(a,r),(e,r2 or r)]],m,min(be,axis.length*.2,r*.2))
def pin(b,n,p,r,l,m,axis=0,s=12):
 d=V((0,0,0));d[axis]=l*.5;tube(b,n,V(p)-d,V(p)+d,r,m,s)
def bar(b,n,a,e,w,h,m,be=.026):
 v=V(e)-V(a);box(b,n,(V(a)+V(e))*.5,(w,v.length,h),m,be,v.to_track_quat('Y','X').to_euler() if abs(v.x)>.001 else (atan2(v.z,v.y),0,0))
def label(b,x,y,z,side,scale=1):
 # stencil 02
 for j,seg in enumerate(['abcdef','abdeg']):
  for k,(u,v,w,h) in zip('abcdefg',[(0,1,1.1,.24),(.5,.5,.24,.95),(.5,-.5,.24,.95),(0,-1,1.1,.24),(-.5,-.5,.24,.95),(-.5,.5,.24,.95),(0,0,1.1,.24)]):
   if k in seg:
    f=.13*scale;box(b,'Stencil 02',(x,y+side*(u+(j-.5)*1.68)*f,z+v*f),(.012,w*f,h*f),gun,.001)
# Cockpit and spine
box(pel,'Crosshead',(0,-.2,3.69),(1.55,.67,.58),gun,.10)
pin(pel,'Swing bearing',(0,-.20,3.99),.46,.26,steel,2)
pin(pel,'Yaw coupling',(0,-.20,4.23),.377,.375,blk,2)
pin(pel,'Collar',(0,-.20,4.386),.43,.118,steel,2)
pin(pel,'Turntable',(0,-.2,4.532),.426,.23,gun,2)
box(pel,'Hip guard',(0,.128,3.7),(.83,.22,.49),ol,.06)
box(pel,'Tow eye',(0,.25,3.73),(.34,.045,.11),gold,.012)
shell(body,'Keel',0,[(-1.52,4.88,1.12,.87,.16),(.53,4.72,1.16,.9,.13),(1.87,4.7,.65,.43,.08)],gun,.04)
shell(body,'Dorsal carapace',0,[(-1.57,5.36,1.23,1.32,.15),(-.69,5.42,1.32,1.42,.14),(.08,5.41,1.32,1.39,.14)],iv,.037)
shell(body,'Avionics',0,[(.07,5.31,1.26,1.31,.13),(.77,5.21,1.15,1.1,.115),(1.68,4.99,.86,.85,.09),(2.09,4.86,.72,.62,.075)],iv,.023)
shell(body,'Smoked optic slit',0,[(-.15,5.79,1.304,.37,.084),(.68,5.80,1.17,.31,.075),(.94,5.726,1.025,.185,.055)],glass,.02)
shell(body,'Brow',0,[(-.16,6.005,1.338,.236,.055),(.58,5.996,1.224,.20,.055),(.972,5.863,1.057,.119,.037)],iv,.018)
shell(body,'Brow edge',0,[(.93,5.795,1.02,.041,.01),(.966,5.79,.97,.035,.01)],sand,.004)
box(body,'Ranging port',(0,2.093,4.868),(.513,.12,.46),gun,.046)
box(body,'Lens seal',(0,2.162,4.868),(.373,.038,.33),dark,.012)
box(body,'Amber eye',(0,2.189,4.868),(.283,.038,.253),amber,.009)
box(body,'Collimator',(0,2.215,4.868),(.148,.021,.148),hot,.005)
box(body,'Top hatch',(0,-.8,6.117),(.89,.96,.108),sand,.042)
box(body,'Access panel',(0,-.80,6.18),(.78,.85,.043),iv,.012)
box(body,'Grip',(0,-1.06,6.219),(.32,.06,.055),gun,.012)
box(body,'Radiator frame',(0,-1.605,5.352),(.96,.16,.86),ol,.045)
box(body,'Radiator well',(0,-1.697,5.352),(.78,.04,.70),dark,.01)
for j in range(5):box(body,'Heat exchanger',(0,-1.734,5.1+j*.127),(.727,.12,.056),steel,.012,(-.32,0,0))
pin(body,'Whip base',(.46,-1.26,6.16),.105,.25,gun,2)
tube(body,'Flexible aerial',(.46,-1.26,6.24),(.46,-1.44,7.13),.037,gun,8,.004,.022)
pin(body,'Aerial tip',(.46,-1.44,7.115),.036,.10,steel,2)
for s,side in [(1,'R'),(-1,'L')]:
 # nose gold lightning chevron flush with tapered cheeks
 for a,c in [(.122,.77),(.77,1.68),(1.68,1.96)]:
  def widths(y):
   w=np.interp(y,[.07,.77,1.68,2.09],[.63,.575,.43,.36])
   lo=np.interp(y,[.122,.77,1.68,1.96],[5.22,4.86,4.686,4.67])
   hi=np.interp(y,[.122,.77,1.68,1.96],[5.58,5.604,5.313,4.95])
   return w,lo,hi
  def ring(y):
   w,l,h=widths(y);return [(s*(w+d),y,z) for d,z in [(0,l),(.016,l),(.016,h),(0,h)]]
  loft(body,'Flash', [ring(a),ring(c)],gold)
 # High-mounted intakes. The front face leans forward at its lower lip.
 # The engine and exhaust stay on the torso when a laser is removed.
 x=s*1.627
 pin(body,'Yoke',(s*.91,-.32,5.63),.266,.77,gun)
 pin(body,'Gimbal',(s*.922,-.32,5.63),.305,.144,steel)
 pin(body,'Isolation ring',(s*1.047,-.32,5.63),.29,.109,blk)
 shell(body,'Jump engine',x,[(-1.766,5.727,.696,.677,.11),(-1.45,5.845,.825,.96,.132),(-.63,5.864,.876,1,.115)],ol,.022)
 # Sweep an octagonal cross section, narrowing the chin and sloping the roof.
 def scoop(y,z,w,h,b,rake):
  return [(x+a,y-d*rake,z+d) for a,d in [
   (-w/2+b,h/2),(w/2-b,h/2),(w/2,h/2-b),(w/2,-h/2+b),
   (w/2-b,-h/2),(-w/2+b,-h/2),(-w/2,-h/2+b),(-w/2,h/2-b)]]
 loft(body,'Intake cowling',[scoop(*station) for station in [
  (-1.069,5.918,.806,.884,.14,0),(-.838,5.901,.924,1.104,.115,0),
  (.52,5.888,.924,1.13,.115,.22),(.886,5.811,.924,.968,.099,.368),
  (1.025,5.777,.852,.834,.073,.368)]],iv,.017)
 # Recess the dark throat between the long side cheeks.
 loft(body,'Intake gasket',[scoop(1.013,5.777,.765,.742,.056,.368),scoop(1.074,5.777,.778,.748,.056,.368)],ol,.013)
 loft(body,'Intake cavity',[scoop(1.07,5.777,.652,.563,.041,.368),scoop(1.092,5.777,.652,.563,.041,.368)],dark,.006)
 for j in [-1,0,1]:
  box(body,'Inlet vane',(x,1.125-j*.061,5.774+j*.166),(.607,.094,.056),steel,.009,(.46,0,0))
 # Service stripe follows the bevel on the tail, leaving a clean ivory crown.
 for dx in [-1,1]:
  xx=x+dx*.463
  loft(body,'Swept panel',[[(xx+d*dx,y,z) for d,y in [(0,-.835),(.01,-.835),(.01,l),(0,l)]] for l,z in [(-.25,5.469),(-.695,6.323)]],gold)
 box(body,'Pack spine',(x,-.20,6.456),(.545,1.213,.026),sand,.006)
 box(body,'Access lid',(x,-.20,6.472),(.485,1.145,.021),iv,.005)
 label(body,x+s*.468,.155,5.896,s,1.155)
 # A framed access panel follows the angle of the intake.
 loft(body,'Cheek reveal',[[(x+dx*s,y,z) for dx,y in [(.46,.438),(.476,.438),(.476,.855),(.46,.855)]] if z<6 else
    [(x+dx*s,y,z) for dx,y in [(.46,.438),(.476,.438),(.476,.717),(.46,.717)]] for z in (5.702,6.129)],steel,.005)
 loft(body,'Cheek panel',[[(x+dx*s,y,z) for dx,y in [(.473,.478),(.48,.478),(.48,y1),(.473,y1)]] for z,y1 in [(5.721,.817),(6.082,.699)]],iv,.002)
 box(body,'Tail grille',(x,-1.779,5.758),(.531,.095,.441),blk,.024)
 for i in range(3):box(body,'Exhaust guide',(x,-1.834,5.637+i*.118),(.485,.072,.059),steel,.01)
 box(body,'ID lamp',(x,-1.808,5.464),(.307,.064,.064),red,.01)
 for j in range(3):box(body,'Pack sink',(x+s*.425,-1.407+j*.117,5.823),(.045,.064,.468),blk,.01,(-.27,0,0))
 tube(body,'Jet bell',(x,-1.225,5.45),(x,-1.225,4.997),.271,gun,12,.019,.325)
 pin(body,'Nozzle lip',(x,-1.225,5.003),.334,.113,steel,2)
 pin(body,'Nozzle bore',(x,-1.225,4.938),.275,.04,dark,2)
 pin(body,'Turbine',(x,-1.225,4.918),.161,.036,och,2)
 bone(side+'_Jet',body,(x,-1.225,4.899))
 x=s*1.495
 bar(body,'Suspension lug',(s*1.6,.055,5.542),(x,.18,4.853),.295,.333,ol,.039)
 # Independent energy hardpoint
 sh=bone(side+'_Shoulder',body,(x,.18,4.98));hp=bone(side+'_Weapon_Hardpoint',sh,(x,.18,4.455))
 pin(sh,'Traverse pin',(x,.18,4.82),.237,.551,gun)
 pin(sh,'Pin cover',(x+s*.284,.18,4.82),.16,.053,rod)
 bar(sh,'Swing fork',(x,.18,4.89),(x,.809,4.312),.346,.332,gun,.045)
 pin(hp,'Trunnion',(x,.34,4.54),.207,.61,steel)
 mod=bone(side+'_Laser',hp,(x,.2,4.36))
 shell(mod,'Emitter sleeve',x,[(-.76,4.344,.5,.492,.072),(-.58,4.355,.631,.611,.08),(.832,4.35,.62,.556,.078)],ol,.024)
 shell(mod,'Laser barrel',x,[(.71,4.35,.54,.512,.056),(1.996,4.355,.486,.456,.061)],sand,.014)
 box(mod,'Side rail',(x+s*.274,1.36,4.334),(.061,.932,.138),gun,.016)
 box(mod,'Calibration tick',(x+s*.311,1.75,4.334),(.015,.16,.081),gold,.003)
 for j in range(3):box(mod,'Cooling flute',(x+s*.319,.136+j*.153,4.35),(.024,.075,.286),dark,.004,(-.21,0,0))
 box(mod,'Muzzle guard',(x,2,4.356),(.57,.327,.538),gun,.054)
 box(mod,'Ferrule',(x,2.174,4.356),(.411,.051,.381),rod,.013)
 box(mod,'Aperture',(x,2.21,4.356),(.344,.046,.32),dark,.009)
 box(mod,'Lens',(x,2.243,4.356),(.26,.029,.232),amber,.007)
 box(mod,'Laser core',(x,2.265,4.356),(.13,.018,.126),hot,.004)
 bone(side+'_Muzzle',mod,(x,2.28,4.356))
 # Broad thigh armor over a narrow knee link; twin rails on the long shank.
 x=s*.964
 A=V((x,-.20,3.95));B=V((x,.674,2.913));H=V((x,-.495,2.205));D=V((x,.604,.225))
 hip=bone(side+'_Hip',pel,A);kn=bone(side+'_Knee',hip,B);hk=bone(side+'_Hock',kn,H);ft=bone(side+'_Ankle',hk,D)
 def joint(b,c,r,width):
  pin(b,'Journal',c,r,width,blk)
  for d in [1,-1]:
   pin(b,'Machined rim',c+V((d*(width/2+.014),0,0)),r*.844,.065,steel)
   pin(b,'Hub',c+V((d*(width/2+.05),0,0)),r*.64,.042,ol)
   pin(b,'Bolt',c+V((d*(width/2+.075),0,0)),r*.34,.038,rod,0,6)
 joint(hip,A,.34,.647)
 bar(hip,'Femur',A,B,.483,.473,gun,.065)
 def fair(b,n,a,e,profile,paint,be=.02,offset=0):
  dv=(e-a).normalized();nv=V((0,-dv.z,dv.y))
  rings=[]
  for t,w,h in profile:
   c=a.lerp(e,t)+nv*offset;k=min(w,h)*.182
   rings.append([c+nv*v+V((u,0,0)) for u,v in [(-w/2+k,h/2),(w/2-k,h/2),(w/2,h/2-k),(w/2,-h/2+k),(w/2-k,-h/2),(-w/2+k,-h/2),(-w/2,-h/2+k),(-w/2,h/2-k)]])
  loft(b,n,rings,paint,be)
 fair(hip,'Cuisse',A,B,[(-.06,.71,.46),(.15,.747,.725),(.65,.671,.614),(.842,.638,.53)],iv,.027,.117)
 fair(hip,'Kneecap',A,B,[(.85,.659,.57),(1.01,.65,.527),(1.117,.579,.343)],ol,.025,.111)
 fair(hip,'Amber tab',A,B,[(.706,.686,.612),(.777,.68,.593)],gold,.004,.118)
 joint(kn,B,.25,.508)
 bar(kn,'Return arm',B,H,.382,.349,steel,.049)
 fair(kn,'Shock guard',B,H,[(.119,.423,.385),(.39,.476,.418),(.808,.39,.346)],ol,.023)
 P=B+V((s*.167,0,.218));Q=H+V((s*.167,0,.223))
 tube(kn,'Actuator',P,P.lerp(Q,.59),.101,gun)
 tube(kn,'Ram',P.lerp(Q,.56),Q,.064,rod)
 tube(kn,'Seal',P.lerp(Q,.54),P.lerp(Q,.61),.12,sand)
 joint(hk,H,.297,.531)
 bar(hk,'Landing strut',H,D,.352,.31,gun,.038)
 fair(hk,'Greave',H,D,[(.103,.514,.461),(.28,.526,.477),(.80,.323,.32),(.91,.303,.298)],iv,.02,.06)
 fair(hk,'Shin collar',H,D,[(.117,.529,.498),(.254,.55,.513)],ol,.016,.063)
 fair(hk,'Boot guard',H,D,[(.845,.391,.381),(.992,.383,.328)],ol,.016,.033)
 P=H+V((0,-.197,-.076));Q=D+V((0,-.196,0))
 tube(hk,'Damper',P,P.lerp(Q,.54),.12,gun);tube(hk,'Plunger',P.lerp(Q,.53),Q,.077,rod)
 tube(hk,'Dust shield',P.lerp(Q,.501),P.lerp(Q,.55),.138,steel)
 # Paired, splayed foretalons with a short opposing spur. Construct
 # everything from the ankle so subsequent leg edits cannot shorten a toe.
 joint(ft,D,.234,.64)
 pin(ft,'Ankle caps',D,.083,.841,steel,0,8)
 def talon(name,stations,finish):
  rings=[]
  for y,offset,z,w,h in stations:
   c=min(w,h)*.198
   rings.append([(x+offset+u,D.y+y,z+v) for u,v in [
    (-w/2+c,h/2),(w/2-c,h/2),(w/2,h/2-c),(w/2,-h/2+c),
    (w/2-c,-h/2),(-w/2+c,-h/2),(-w/2,-h/2+c),(-w/2,h/2-c)]])
  loft(ft,name,rings,finish,.006)
 talon('Rear talon',[(-.914,0,.039,.104,.073),(-.623,0,.103,.212,.185),
  (-.365,0,.171,.294,.296),(-.061,0,.218,.323,.322)],ol)
 talon('Heel tread',[(-.895,0,.024,.086,.039),(-.47,0,.041,.209,.081),(-.185,0,.066,.231,.092)],gun)
 pin(ft,'Toe hinge',(x,D.y+.235,.219),.135,.63,steel)
 for j in [-1,1]:
  def blade(name,profile,paint):
   talon(name,[(y,j*dx,z,w,h) for y,dx,z,w,h in profile],paint)
  blade('Proximal talon',[(.056,.188,.251,.198,.175),(.276,.207,.251,.298,.323),
    (.665,.249,.212,.266,.303),(1.035,.287,.128,.218,.186)],iv)
  blade('Claw seam',[(1.018,.286,.129,.219,.181),(1.066,.291,.124,.211,.174)],gun)
  blade('Point',[(1.053,.289,.126,.217,.18),(1.202,.305,.098,.185,.147),
    (1.51,.329,.039,.094,.068)],sand)
  blade('Wear edge',[(.272,.206,.071,.224,.089),(.748,.255,.037,.224,.074),
    (1.221,.308,.023,.177,.046),(1.504,.329,.014,.061,.026)],gun)
 box(pel,'Carrier',(s*.556,-.549,3.69),(.396,.151,.421),ol,.033)
 box(pel,'Service stripe',(s*.556,-.631,3.69),(.242,.025,.076),gold,.006)
 for t in [.68,.722]:
  fair(hk,'Field tally',H,D,[(t,.464,.447),(t+.021,.46,.446)],ol,.003,.06)
 for d in [-1,1]:pin(hk,'Shin fastener',H.lerp(D,.364)+V((d*.259,.062,0)),.051,.034,steel,0,6)
box(pel,'Lumbar armor',(0,-.55,3.71),(.701,.204,.504),sand,.036)
for i in range(3):box(pel,'Servo vents',(0,-.66,3.62+i*.092),(.46,.04,.049),gun,.008)
# Work from the same neutral dimensions for both linked sides.
# Build the leg in its sagittal plane, then cant the entire linkage outward.
# The ankle counter-rotates so the sole is flat. Apply the design ratios to
# the rigid meshes and joint origins together, never to animated node scales.
span = .806
depth = .793
height = .779
cuff = .833
tarsus = .679
cant = .136
hip_x = .94
splay = {}
for tag,sign in [('R',1),('L',-1)]:
 for end in ['Hip','Knee','Hock','Ankle']:
  splay[tag+'_'+end] = M.Rotation(-sign*cant,3,'Y')
top = M.Diagonal((span,depth,height))
waist = M.Diagonal((hip_x/.964,.91,.98))
# Preserve the shoulder clearances and tuck in the fore/aft sections of the
# engine packs. Cockpit beak and barrels project past the intakes.
def upper(n):
 return n==body or n.endswith(('_Shoulder','_Weapon_Hardpoint','_Laser','_Muzzle','_Jet'))
def newJoint(n,p):
 if n==root:return p
 if n==pel:return V((0,-.2,A.z))
 if upper(n):
  v=V((0,-.2,A.z+.849))+top@(p-rest[body])
  if n.endswith(('_Weapon_Hardpoint','_Laser','_Muzzle')):
   v.y+=.304
   v.z-=.072
  return v
 s=1 if n.startswith('R_') else -1
 return V((s*hip_x,A.y,A.z))+splay[n]@V((s*.195 if n.endswith('_Knee') else 0,p.y-A.y,p.z-A.z))
positions={n:newJoint(n,v) for n,v in rest.items()}
# The talons have a thin sole below the ankle center. Set the pelvis
# height from the finished sole, accounting for cant and toe thickness.
foot_scale = V((.919,.945,.861))
sole_height = positions['R_Ankle'].z + foot_scale.z * min(
 v.co.z for ob,b,_ in pieces if b=='R_Ankle' for v in ob.data.vertices)
for n,p in positions.items():
 if n!=root:p.z-=sole_height
for ob,b,material in pieces:
 if b==pel: transform=waist
 elif b.endswith('_Laser'):transform=top@M.Diagonal((.885,1,.853))
 elif upper(b):transform=top
 elif b.endswith('_Ankle'):
  transform=M.Rotation((-.044 if b.startswith('R') else .044),3,'Z')@M.Diagonal(foot_scale)
 else:
  v=B-A if b.endswith('_Hip') else H-B if b.endswith('_Knee') else D-H
  t=tarsus if b.endswith('_Hock') else cuff
  # Slim the cross section without changing the distance between bearings.
  basis=V((0,v.y,v.z)).normalized().to_track_quat('Z','X').to_matrix()
  # Offset the knee laterally between parallel bearings. Rotation about
  # the pivot axis preserves this offset for every phase of the stride.
  flare=M.Identity(3)
  dx=(.195 if b.endswith('_Hip') else -.195 if b.endswith('_Knee') else 0)
  for j in (1,2):flare[0][j]=dx*(1 if b.startswith('R') else -1)*v[j]/v.length_squared
  transform=splay[b]@flare@basis@M.Diagonal((t,t,1.0))@basis.transposed()
 ob.data.transform(transform.to_4x4());ob.data.update()
for i,n in enumerate(names):
 objs[n].location=positions[n]-(positions[names[pars[i]]] if pars[i]>=0 else V())
bpy.context.view_layer.update()
print('PARTS',len(pieces),len(names),flush=True)
def camlight():
 S.world=bpy.data.worlds.new('Studio');S.world.use_nodes=True;S.world.node_tree.nodes['Background'].inputs[0].default_value=(.48,.55,.69,1)
 S.world.node_tree.nodes['Background'].inputs[1].default_value=.68
 S.render.engine='CYCLES';S.cycles.samples=int(os.getenv('SAMPLES','26'));S.cycles.use_denoising=False;S.render.film_transparent=True
 S.render.resolution_x=850;S.render.resolution_y=850;S.render.resolution_percentage=100
 S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast'
 for p,power,c in [((-4,4,10),1050,(1,.9,.76)),((5,-5,8),1150,(.74,.84,1)),((6,6,5),375,(1,.94,.88))]:
  bpy.ops.object.light_add(type='AREA',location=p);l=bpy.context.object;l.data.energy=power;l.data.size=5;l.data.color=c;l.rotation_euler=(V((0,0,3))-V(p)).to_track_quat('-Z','Y').to_euler()
 bpy.ops.object.camera_add();cam=bpy.context.object;S.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=8.86
 return cam
cam=camlight()
def shoot(name,loc):
 center=V((0,.12,3.26));cam.location=center+V(loc);cam.rotation_euler=(-V(loc)).to_track_quat('-Z','Y').to_euler()
 if name:
  S.render.filepath=os.path.abspath(name+'.png');bpy.ops.render.render(write_still=True)
shoot(None,(-8,9,6.94))
if os.getenv('VIEWS'):
 for n,loc in [('study',(-7,11,4.1)),('iso',(-8,9,6.94)),('front',(0,10,0)),('side',(-10,0,0)),('rear',(0,-10,0)),('aft',(9,-8,6.94))]:
  if os.getenv('VIEWS')=='1' or n in os.getenv('VIEWS').split(','):shoot(n,loc)
exec(compile((folder/'animate.py').read_text(),'animate.py','exec'))
