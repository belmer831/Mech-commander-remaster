"""Build the Raider R16C mesh and rigid animation clips (Python 3, numpy, scipy, Pillow).
Run from the repository root. Pass --glb PATH for a portable copy.
Y up, +Z forward, +X mech left. Uses the Jackal atlas and rigid mesh format.
"""
import argparse, gzip, io, json, struct
from pathlib import Path
from math import *
import numpy as np

A=np.array
def unit(v):return v/np.linalg.norm(v)
def rx(q):return A([[1,0,0],[0,cos(q),-sin(q)],[0,sin(q),cos(q)]])
def ry(q):return A([[cos(q),0,sin(q)],[0,1,0],[-sin(q),0,cos(q)]])
def rz(q):return A([[cos(q),-sin(q),0],[sin(q),cos(q),0],[0,0,1]])
# Warm ceramic, signal oxide, cast metals, heat fins, amber optics.
sand,lt,shade,red,oxide,gun,black,steel,bronze,rim,amber,gold,core,white,grip,tan=range(16)

# Same primitive and UV conventions as tools/jackal/build.py.
J=[];parent=[];O=[];mesh=[];tris=[]
def joint(name,p,x):
 global b
 b=len(J);J.append(name);parent.append(J.index(p) if p else -1);O.append(A(x,float))
def bind(name):
 global b
 b=J.index(name)
def face(points,c,ref):
 p=A(points,float);normal=np.cross(p[1]-p[0],p[2]-p[0])
 if np.linalg.norm(normal)<1e-8:return
 if normal@ref<0:p=p[::-1];normal=-normal
 normal=unit(normal);uv=np.delete(p,np.argmax(abs(normal)),axis=1)
 uv=(uv-uv.mean(0))*.35/max(1,np.ptp(uv,axis=0).max()*.45)+.5
 uv=np.clip(uv,.04,.96);uv=(uv+A([c%4,c//4]))*.25
 off=len(mesh)
 for v,t in zip(p,uv):mesh.append((v-O[b],normal,b,t,c))
 for j in range(1,len(p)-1):tris.append((off,off+j,off+j+1))
def loft(rings,c,ends=True):
 rings=A(rings);centers=rings.mean(1)
 for i,(a,d) in enumerate(zip(rings,rings[1:])):
  for j in range(len(a)):
   k=(j+1)%len(a);p=A([a[j],a[k],d[k],d[j]])
   face(p,c(i,j) if callable(c) else c,p.mean(0)-(centers[i]+centers[i+1])*.5)
 if ends:
  for i,n in [(0,-1),(-1,1)]:face(rings[i],c(i,-1) if callable(c) else c,centers[i]-centers[i-n])
def ring(w,h,r):
 x=w/2;y=h/2;r=min(r,x*.9,y*.9)
 return [(-x+r,-y),(x-r,-y),(x,-y+r),(x,y-r),(x-r,y),(-x+r,y),(-x,y-r),(-x,-y+r)]
def box(pos,d,c,r=.035,rot=np.eye(3)):
 w,h,l=d;r=min(w/3,h/3,l/3,r)
 loft([[rot@A([x,y,z])+pos for x,y in ring(w-f,h-f,r)] for z,f in [(-l/2,r),(-l/2+r,0),(l/2-r,0),(l/2,r)]],c)
def tube(pos,r,l,c,axis=0,n=16,bevel=.02):
 p=A(pos);u=np.eye(3)[axis];v=np.eye(3)[(axis+1)%3];w=np.eye(3)[(axis+2)%3];s=min(bevel,l*.25,r*.33)
 loft([[p+u*h+t*(v*cos(a)+w*sin(a)) for a in np.arange(n)*(2*pi/n)] for h,t in [(-l/2,r-s),(-l/2+s,r),(l/2-s,r),(l/2,r-s)]],c)
def link(x,y,w,h,c,r=.035):
 v=A(y)-A(x);box((A(y)+x)/2,[w,h,np.linalg.norm(v)],c,r,rx(-atan2(v[1],v[2])))
# Sculpted panels. Each station defines the width, depth and centreline of
# a horizontal section. Side profiles may turn back underneath a fender.
def shell(x, stations,c,cut=.14):
 loft([[[x+u,y,z+v] for u,v in ring(w,d,cut)] for y,z,w,d in stations],c)

def panel(x,w,profile,c,bevel=.045):
 p=A(profile)
 mid=p.mean(axis=0)
 def layer(i,s):
  return [[x+i,y,z] for y,z in mid+(p-mid)*s]
 loft([layer(-w/2,.9),layer(-w/2+bevel,1),layer(w/2-bevel,1),layer(w/2,.9)],c)

# Rim with a recessed face. The bore is actually hollow down to the back plate.
def bore(x,y,z,outer,inner,depth,c):
 def loop(r,d):
  return [[x+r*cos(a),y+r*sin(a),z+d] for a in np.arange(16)*pi/8]
 outer_edges=[loop(outer,-depth),loop(outer,-.022),loop(outer-.016,0),loop(inner,0),loop(inner,-depth)]
 for i,(a,d) in enumerate(zip(outer_edges,outer_edges[1:])):
  for j in range(16):
   k=(j+1)%16
   radial=A(a[j])-[x,y,a[j][2]]
   face([a[j],a[k],d[k],d[j]],black if i==3 else c,radial if i<2 else [0,0,1] if i==2 else -radial)
 face(outer_edges[-1],black,[0,0,1])

def pivot(x,y,z,r,w,side):
 tube([x,y,z],r,w,grip)
 for add,rad,c in [(.018,.85,bronze),(.055,.72,rim),(.084,.56,bronze)]:
  tube([x+side*(w/2+add),y,z],r*rad,.047,c,0,12)

hip=3.11
ay=.4
joint('Raider_Root',None,[0,0,0])
joint('Pelvis',J[0],[0,hip,0])
tube([0,hip,-.10],.24,2.1,gun)
shell(0,[(2.72,-.02,.99,.76),(2.81,0,1.23,.99),(3.26,0,1.63,1.28),(3.38,0,1.49,1.16)],gun,.18)
for y,r,h,c in [(3.41,.654,.14,black),(3.51,.623,.135,bronze),(3.57,.622,.068,rim),(3.66,.668,.15,grip)]:
 tube([0,y,0],r,h,c,1,24)
joint('Torso_Yaw','Pelvis',[0,3.69,0])
tube([0,3.765,0],.76,.18,gun,1,24)
shell(0,[(3.8,0,1.45,1.46),(4.04,-.04,2.06,2.32),(4.42,-.152,2.46,2.55),(5.42,-.184,2.265,2.514),(5.87,-.32,2.13,2.12)],grip,.28)
# Rear heat exchanger pocket, with a sloping service ramp over the neck.
shell(0,[(3.991,-1.049,1.313,.619),(4.114,-1.147,1.762,.769),
 (4.433,-1.28,1.934,.702),(5.238,-1.292,1.976,.684),
 (5.46,-1.251,1.714,.522)],gun,.129)
box([0,4.95,-1.63],[1.37,.736,.09],black)
for i in range(5):
 box([0,4.66+i*.14,-1.68],[1.305,.061,.135],steel,.023,rx(.18))
for s in [-1,1]:
 shell(s*.919,[(4.242,-1.291,.326,.368),(4.309,-1.323,.417,.471),
  (4.557,-1.431,.472,.584),(4.973,-1.475,.514,.577),(5.334,-1.412,.491,.53),
  (5.442,-1.337,.457,.485),(5.531,-1.271,.373,.35)],sand,.072)
 box([s*.916,4.809,-1.756],[.228,.098,.042],red,.013,rx(-.093))
 # Double-walled flared exhaust lip. Reverse the bore to point aft.
 def exhaust(outer,inner):
  ring0=[]
  for z,r in [(-1.479,outer-.016),(-1.698,outer),(-1.811,outer-.019),
              (-1.826,outer-.039),(-1.826,inner),(-1.656,inner-.029)]:
   ring0.append(A([[s*.467+r*cos(a),4.344+r*sin(a),z] for a in np.arange(12)*pi/6]))
  for i,(a,b) in enumerate(zip(ring0,ring0[1:])):
   for j in range(len(a)):
    k=(j+1)%len(a)
    radial=a[j]+a[k]-a.mean(0)*2
    face([a[j],a[k],b[k],b[j]],grip if i==4 else steel if i>=2 else gun,
         radial if i<2 else [0,0,-1] if i<4 else -radial)
  face(ring0[-1],black,[0,0,-1])
 exhaust(.225,.146)
 tube([s*1.251,4.849,-.057],.446,.559,gun)
 box([s*.82,4.21,-.7],[.57,.45,.8],oxide,.071)

# Raised roof. Each rail is sampled along the sweep of the brow. Keep a
# broad vertical face on the nose, and let the sides turn up over the cheeks.
joint('Brow','Torso_Yaw',[0,5.28,0])
def brow(z,w,b,t,k):
 d=t-b
 side=[(.311,t),(.541*w,t-.009),(.672*w,t-.028),(.783*w,t-.062),
  (.847*w,t-.093),(.916*w,t-.157),(.978*w,t-.235),
  (w,t-.28),(w,b+.068),(.956*w,b+.013),(.872*w,b),(.312,b)]
 return A([[a*s,y,z-k*abs(a/w)**3] for s,path in [(-1,side[11::-1]),(1,side)] for a,y in path])
roof=[(-1.588,1.014,5.466,5.91,-.125),(-1.484,1.154,5.341,6.067,-.163),
 (-1.261,1.251,5.259,6.209,-.138),(-.831,1.309,5.192,6.285,-.089),
 (-.414,1.325,5.131,6.284,-.04),(-.028,1.316,5.136,6.243,.013),
 (.294,1.308,5.103,6.186,.056),(.674,1.281,5.028,6.099,.104),
 (1.109,1.209,5.074,5.948,.179),(1.456,1.123,5.084,5.775,.23),
 (1.701,1.001,5.094,5.594,.246),(1.763,.954,5.109,5.523,.236)]
brows=[brow(*s) for s in roof]
# Close the face with a row of mitered facets instead of a single flat cap.
loft(brows,lambda i,j:red if j==11 else shade if j in (0,1,21,22,23) else sand,False)
for r,n in [(brows[0],-1),(brows[-1],1)]:
 face(r[[0,11,12,23]],red,[0,0,n])
 for s in [-1,1]:
  p=r[:12] if s<0 else r[23:11:-1]
  # Partition the front cut between stripe, broad flat and corner.
  face(p[[0,1,8,9,10,11]],sand,[0,0,n])
  face(p[1:9],sand,[.48*s,0,n])
# Panel lines follow the bend of the skin, including the downturn at its sides.
def seam(path,up,half,c):
 for a,b in zip(path,path[1:]):
  v=unit(np.cross(b-a,up)) * half
  face([a+v,a-v,b-v,b+v],c,up)
for s in [-1,1]:
 for k in [3,9]:
  p=brows[k]
  z,y=p[13,2],p[13,1]
  tilt=.022 if k==3 else .515
  box([s*.548,y+.003,z],[.096,.016,.133],tan,.005,rx(tilt))
  box([s*.548,y+.014,z],[.066,.013,.081],gun,.004,rx(tilt))
 rail=brows[6][12:24] if s>0 else brows[6][11::-1]
 trail=rail[1:10].copy()
 trail[:,0]+=s*.006;trail[:,1]+=.005
 seam(trail,[s*.66,.68,.202],.009,tan)
 # Long service notches on the crown's return.
 for z in [-.89,-.648]:
  box([s*1.31,5.74,z],[.036,.241,.082],gun,.007,rx(-.355))
# Roll the cooling scoop into the roof. A dark reveal runs beneath it.
panel(0,1.126,[(6.043,-1.483),(6.201,-1.488),(6.361,-1.292),
 (6.429,-1.039),(6.384,-.842),(6.271,-.599),(6.171,-.695)],sand,.083)
box([0,6.178,-1.486],[.82,.125,.053],grip,.023)
# An inset visor surrounded by a continuously swept cheek and chin casting.
joint('Chin','Torso_Yaw',[0,4.45,1])
def jaw(x,front,lo,hi,back):
 return [[x,y,z] for y,z in [(lo+.214,back),(lo+.069,back+.116),(lo,front-.381),
  (lo+.025,front-.151),(lo+.079,front-.034),(lo+.156,front),(hi-.101,front+.032),
  (hi-.042,front+.022),(hi,front-.036),(hi+.009,front-.153),
  (hi+.018,back+.089),(hi-.064,back)]]
js=[(0,1.643,3.923,4.607,.625),(.405,1.627,3.932,4.602,.609),
 (.55,1.593,3.951,4.621,.535),(.651,1.572,3.987,4.675,.471),
 (.745,1.544,4.028,4.783,.421),(.812,1.503,4.071,4.986,.359),
 (.86,1.462,4.116,5.17,.288),(.919,1.439,4.146,5.241,.219),
 (1.089,1.344,4.221,5.292,.167),(1.201,1.171,4.304,5.331,.123),
 (1.267,.898,4.368,5.301,.094),(1.284,.753,4.434,5.278,.131)]
loft([jaw(-x,*p) for x,*p in js[:0:-1]]+[jaw(*p) for p in js],
 lambda i,j:oxide if j in (0,1,2,10,11) else red)
for s in [-1,1]:
 for x,y,z in [(.315,4.419,1.669),(.599,4.45,1.618)]:
  tube([s*x,y,z],.034,.027,oxide,2,8)
 seam(A([[s*.406,y,z] for y,z in [(4.02,1.601),(4.088,1.637),(4.51,1.667),(4.566,1.657),
    (4.61,1.594),(4.614,1.521)]]),[0,.4,1],.012,oxide)
joint('Optics','Torso_Yaw',[0,4.85,1.47])
def lens(w,z,y,h,c):
 sec=[]
 for t in np.linspace(-1,1,15):
  cy=y+.048*t*t; cz=z-.205*t*t
  sec.append([[w*t,cy+a*h*(1-.114*t*t),cz+v] for a,v in [(-.5,-.28),(-.5,-.034),(-.372,0),(.36,0),(.5,-.025),(.5,-.28)]])
 loft(sec,c)
lens(.846,1.572,4.864,.624,black)
lens(.721,1.604,4.891,.245,gold)
lens(.691,1.62,4.876,.172,amber)
lens(.461,1.628,4.83,.029,core)

def slit(center,w,h,rot):
 # A narrow chamfered rim with the floor recessed below its lip.
 rings=[A([A(center)+rot@A([u,v,z]) for u,v in ring(a,b,.022)])
        for a,b,z in [(w+.04,h+.034,-.012),(w+.014,h+.014,.017),(w,h,.021),(w-.023,h-.022,.008)]]
 for i,(p,q) in enumerate(zip(rings,rings[1:])):
  for j in range(8):
   k=(j+1)%8
   radial=p[j]+p[k]-2*p.mean(0)
   face([p[j],p[k],q[k],q[j]],[tan,shade,gun][i],radial if i==0 else rot[:,2] if i==1 else -radial)
 face(rings[-1],black,rot[:,2])


# An open shell folded over the breech. Trace both surfaces around the
# barrel at each station. Join only the perimeter, leaving the interior free.
gunx=-1.86
gy=4.755
joint('R_Shoulder','Torso_Yaw',[gunx,4.89,0])
tube([-1.621,4.892,-.118],.464,.804,steel)
def shroud(stations,c,underside=False):
 sections=[]
 for z,w,h,skirt,lead,gauge in stations:
  section=[]
  for outside,inside in [
   ((-.876,skirt),(-.702,skirt+.012)),((-.91,skirt+.072),(-.711,skirt+.056)),
   ((-.916,.313),(-.713,.249)),((-.867,.389),(-.657,.287)),
   ((-.689,.431),(-.521,.335)),((-.442,.794),(-.332,.568)),
   ((-.368,.819),(-.286,.58)),((.197,.819),(.129,.58)),
   ((.306,.798),(.208,.563)),((.495,.647),(.365,.428)),
   ((.578,.523),(.423,.328)),((.589,.263),(.426,.22))]:
   o=A(outside,float);a=A(inside,float)
   # The leading flange drops and projects on the outside corner.
   taper=lead*max(0,-o[0]-.35)*2
   section.append([[gunx+w*u,gy+(-1 if underside else 1)*h*v,z+taper]
            for u,v in [o+(a-o)*gauge,a+(o-a)*gauge]])
  sections.append(A(section))
 for j in range(len(section)-1):
  a=[r[j:j+2].reshape(4,3)[[0,2,3,1]] for r in sections]
  loft(a,lambda i,k:oxide if k==2 and c==red else shade if k==2 else c,ends=False)
  for v,d in [(a[0],-1),(a[-1],1)]:face(v,c,[0,0,d])
# The red saddle is a separate casting. The forward shroud leaves a deep
# opening on the outside of the gun and rolls down at the very front.
shroud([(-1.312,.815,.815,.035,0,.18),(-1.236,.913,.976,-.017,0,0),
 (-.98,.956,1.064,-.031,0,0),(-.708,.979,1.075,-.059,0,.015),
 (-.652,.958,1.036,-.062,0,.116)],red)
shroud([(-.644,.933,.977,.105,0,.17),(-.588,.995,1.008,.079,0,.018),
 (-.32,1.014,1.018,.098,.014,0),(.146,1.02,1.012,.199,.035,0),
 (.55,1.018,.986,.214,.078,0),(.747,1.011,.954,.146,.122,0),
 (.967,.985,.911,-.033,.201,0),(1.032,.965,.897,-.047,.215,.13)],sand)
shroud([(-1.115,.791,.731,.084,0,.153),(-1.012,.932,.912,.05,0,.018),
 (-.537,1.011,.938,.074,0,0),(.205,1.012,.926,.235,.007,0),
 (.702,.978,.908,.403,.114,0),(.889,.931,.864,.359,.131,.026),
 (.956,.911,.833,.354,.13,.142)],red,True)
def receiver(stations,c):
 loft([[[gunx+u,gy+v,z] for u,v in ring(w,h,r)] for z,w,h,r in stations],c)
receiver([(-1.323,.894,.967,.158),(-1.219,1.139,1.118,.132),(-.591,1.269,1.194,.139),
 (-.311,1.225,1.113,.161),(.391,1.208,1.029,.18),(.522,1.146,.952,.188)],gun)
box([gunx,gy+.011,-1.32],[.791,.623,.065],black,.026)
for i in range(3):box([gunx,gy-.149+i*.163,-1.363],[.683,.066,.073],steel,.015)
# The closed back half overlaps the feed slot.
panel(gunx-.607,.173,[(4.215,-1.043),(4.187,-.532),(4.389,-.331),
 (4.936,-.386),(5.075,-.983),(4.926,-1.182),(4.412,-1.167)],oxide,.029)
joint('R_Weapon_Hardpoint','R_Shoulder',[gunx,gy,.12])
receiver([(-.128,1.073,.979,.117),(.035,1.165,1.014,.133),(.718,1.232,1.007,.153),
 (.903,1.081,.996,.178),(.984,1.027,.944,.183)],steel)
receiver([(.958,1.013,.964,.184),(1.001,1.043,.98,.192),(1.074,1.037,.96,.181)],grip)
receiver([(1.078,.928,.838,.162),(1.349,.873,.784,.174),(1.44,.762,.688,.163)],steel)
tube([gunx,gy,1.457],.337,.105,gun,2,12)
tube([gunx,gy,1.513],.264,.055,grip,2,16)
joint('R_Cannon','R_Weapon_Hardpoint',[gunx,gy,1.35])
tube([gunx,gy,2.046],.178,1.723,steel,2,16)
tube([gunx,gy,1.526],.209,.297,gun,2)
tube([gunx,gy,2.912],.191,.068,gun,2,16,.008)
bore(gunx,gy,3.278,.211,.146,.307,steel)
joint('R_Muzzle','R_Cannon',[gunx,gy,3.278])
# The other arm folds in at the bottom. A cast bevel continues around
# the inset square on the sloping front, even with the cassette removed.
joint('L_Shoulder','Torso_Yaw',[1.756,4.871,0])
tube([1.687,4.783,-.16],.527,.766,gun)
def pauldron(stations,c):
 loft([[[x+u,y,z+v] for u,v in ring(w,l,r)] for x,y,z,w,l,r in stations],c)
pauldron([(1.773,4.032,-.17,.792,1.262,.128),(1.801,4.203,-.194,.983,1.432,.163),
 (1.814,5.139,-.124,1.117,1.733,.175),(1.774,5.417,-.242,.798,1.279,.099)],grip)
pauldron([(1.737,3.985,-.161,.693,1.315,.083),(1.749,4.017,-.137,.781,1.4,.107),
 (1.942,4.531,.021,.973,1.923,.131),(1.974,4.681,.045,1.007,2.013,.122),
 (1.944,4.784,.021,1.051,2.012,.115),(1.834,5.232,-.074,1.116,1.963,.167),
 (1.767,5.364,-.106,1.068,1.871,.192),(1.733,5.412,-.119,.961,1.743,.176)],sand)
slit([1.86,4.328,.826],.386,.288,rx(.689)@rz(-.303))
# Articulated chevron on the compound side taper.
hatch=[(4.323,2.281,-.526,.261),(4.4,2.333,-.48,.433),
 (4.543,2.46,-.411,.618),(4.681,2.504,-.401,.679),
 (4.784,2.498,-.399,.694),(5.038,2.453,-.437,.569),
 (5.183,2.422,-.512,.348)]
loft([[[x+u,y,z+v] for u,v in ring(.129,d,.046)] for y,x,z,d in hatch],red)
for i in range(3):
 box([2.565,4.73,-.559+i*.149],[.031,.154,.057],grip,.008,rx(-.199))
# Torso-mounted cassette with a curved stepped spine and a deep, rounded
# rectangular collar around four independent ports.
joint('Raider_Rack','Torso_Yaw',[1.759,5.422,-.323])
box([1.575,5.436,-.225],[1.279,.274,1.241],gun,.071)
cx,cy=1.794,5.907
def pod(z,x,y,w,h,r):
 # Rounded transitions between the wide faces and corner planes.
 p=ring(w,h,r)
 q=[]
 for i,t in enumerate(p):
  a=A(t);p0=A(p[i-1]);p1=A(p[(i+1)%len(p)])
  for u,v in [a+.041*unit(p0-a),a+.041*unit(p1-a)]:q.append([x+u,y+v,z])
 return q
podrings=[(-1.286,1.735,5.924,.933,.789,.145),(-1.239,1.748,5.954,1.08,.949,.169),
 (-1.062,1.773,6.017,1.174,1.111,.19),(-.819,1.78,6.03,1.241,1.148,.196),
 (-.454,1.799,6.033,1.274,1.161,.195),(.239,1.814,5.972,1.291,1.148,.175),
 (.758,1.807,5.918,1.277,1.116,.164),(.995,cx,cy,1.238,1.075,.155),
 (1.058,cx,cy,1.159,1.016,.145)]
loft([pod(*s) for s in podrings],sand)
# Service release following the taper of the side wall.
for z0,z1,x0,x1 in [(-.85,-.476,2.403,2.443),(-.476,.23,2.443,2.465),(.23,.777,2.465,2.452)]:
 base=5.77
 path=A([[x0,base-z0*.077,z0],[x1,base-z1*.077,z1]])
 seam(path,[1,0,0],.013,tan)
for j in range(2):
 box([2.443+.012*j,6.13-j*.024,-.478+.174*j],[.027,.228,.062],gun,.006,rx(-.387))
# Cocked top cover with a return lip on the back.
panel(1.805,.571,[(6.496,-1.087),(6.634,-.95),(6.682,-.676),(6.674,-.306),
 (6.582,.262),(6.527,.384),(6.443,.391),(6.485,-.654)],sand,.048)
box([1.741,5.918,-1.293],[.847,.711,.123],gun,.089)
for i in range(4):box([1.741,5.715+i*.132,-1.367],[.702,.053,.059],steel,.015)
loft([pod(z,cx,cy,w,h,.126) for z,w,h in [(1.031,1.082,.944),(1.07,1.034,.907),(1.084,1.003,.875)]],grip)
def port(i):return cx+(.239 if i%2 else -.239),cy+(.211 if i<2 else -.211)
for i in range(4):bore(*port(i),1.166,.186,.141,.109,steel)
for i in range(4):
 x,y=port(i)
 joint('Cell'+str(i),'Raider_Rack',[x,y,1.166])
 tube([x,y,1.093],.123,.036,bronze,2,12)
 tube([x,y,1.107],.103,.032,gun,2,12)

# Stand the hull .36 higher on the same ankle datum. The local vertices
# of the upper assembly are already relative to their sockets.
rise=.36
hip+=rise
for socket in O[1:]:socket[1]+=rise
# Symmetrical pairs of continuously lofted armor. A cross-section can shift
# across the leg and roll away from the center as the plate wraps the joint.
def wrap(x,sign,stations,c,cut=.086):
 rings=[]
 for y,z,u,width,depth in stations:
  rings.append([[x+sign*(u+a),y,z+d] for a,d in ring(width,depth,cut)])
 loft(rings,c)

for prefix,side in [('R_',-1),('L_',1)]:
 x=side*1.04
 H=[x,hip,-.10]; K=[x,2.11,.575]; F=[x,ay,-.16]
 joint(prefix+'Hip','Pelvis',H)
 tube(H,.316,.817,grip)
 link(H,K,.677,.676,grip,.099)
 # Recessed inner drive and the exposed red clevis. Its front edge climbs
 # with the pale thigh fairing, with the dark axle visible underneath.
 tube([x,3.112,.17],.522,1.017,gun)
 wrap(x,side,[
  (2.599,.311,-.207,.465,.485),(2.665,.34,-.224,.51,.562),
  (2.911,.382,-.265,.593,.793),(3.065,.368,-.267,.606,.926),(3.227,.341,-.261,.616,.954),
  (3.398,.212,-.245,.545,.871),(3.565,.093,-.225,.503,.642),
  (3.591,.072,-.21,.437,.568)],red,.088)
 tube([x-side*.54,3.014,.208],.352,.094,grip,0,14)
 tube([x-side*.593,3.014,.208],.25,.046,gun,0,14)
 # Tapered fender, broader at the crown than at the actuator. Its curled
 # return follows the front of the axle cutout instead of capping the hip.
 def thigh(z,top,inner,outer,bottom,lip):
  return [[x+side*a,y,z] for a,y in (
   (inner+.036,top-.13),(inner,top-.064),(inner+.052,top-.009),
   (inner+.165,top+.006),(outer-.245,top-.012),(outer-.116,top-.068),
   (outer-.038,top-.148),(outer,top-.238),(outer+.006,bottom+.071),
   (outer-.03,bottom),(outer-.16,bottom-.003),(outer-.197,bottom+.052),
   (outer-.21,lip-.06),(outer-.337,lip),(inner+.088,lip),(inner+.021,lip+.032))]
 fender=[(-.69,3.494,-.098,.52,2.902,3.274),(-.62,3.614,-.149,.586,2.841,3.347),
  (-.441,3.746,-.159,.632,2.751,3.439),(-.194,3.817,-.168,.651,2.699,3.536),
  (.06,3.804,-.159,.659,2.695,3.519),(.291,3.739,-.143,.673,2.77,3.46),
  (.48,3.618,-.126,.671,2.945,3.317),(.627,3.471,-.096,.66,2.833,3.042),
  (.761,3.296,-.071,.635,2.764,2.913),(.799,3.204,-.054,.612,2.779,2.879)]
 loft([thigh(*row) for row in fender],lambda i,j:shade if j in (10,11,12,13,14) else sand)
 for z,y in [(-.318,3.324),(-.09,3.397)]:
  box([x+side*.661,y,z],[.026,.208,.077],gun,.012,rx(.46))
 box([x+side*.173,3.818,-.126],[.135,.018,.184],tan,.006)
 # A dark articulated frame is visible above and behind the knee shield.
 joint(prefix+'Knee',prefix+'Hip',K)
 pivot(*K,.352,.905,side)
 link(K,F,.566,.554,grip,.072)
 wrap(x,side,[(.698,-.157,0,.507,.392),(.777,-.146,0,.583,.516),
  (1.402,.104,0,.601,.546),(1.721,.252,0,.666,.603),(1.846,.287,0,.641,.522)],oxide)
 # Lower shank has its own hooked profile, dipping over the boot cuff.
 wrap(x,side,[
  (.793,.084,0,.6,.549),(.839,.073,0,.657,.618),(.928,.052,0,.768,.726),
  (1.222,.073,0,.821,.868),(1.44,.214,0,.856,.78),
  (1.54,.249,0,.818,.714),(1.572,.255,0,.742,.637)],sand,.12)
 tube([x,.748,-.06],.206,.732,gun,0,12)
 tube([x+side*.377,.748,-.06],.121,.045,steel,0,12)
 joint(prefix+'Greave',prefix+'Knee',K)
 # Crown stands clear of the bronze pivot. Along the outside the skirt
 # sweeps back under the hinge, leaving the entire circular boss exposed.
 def knee(y,front,back,w,edge):
  return [[x+side*u,y,z] for u,z in (
   (-w*.64,back),(-w,back+.106),(-w,front-.136),(-w+.095,front-.042),
   (-.246,front-.009),(0,front),(.246,front-.009),(w-.083,front-.037),
   (w,front-.148),(w,edge+.077),(w-.081,edge),(w*.57,back))]
 stations=[(1.496,.717,.477,.305,.506),(1.531,.81,.417,.358,.42),
  (1.612,.869,.356,.393,.352),(1.77,.949,.40,.415,.448),
  (1.903,1.013,.513,.423,.619),(2.024,1.07,.652,.428,.79),
  (2.202,1.154,.773,.421,.856),(2.348,1.213,.762,.398,.839),
  (2.414,1.211,.709,.377,.813),(2.535,1.075,.663,.349,.729),
  (2.58,.957,.655,.302,.722)]
 loft([knee(*row) for row in stations],lambda i,j:shade if j in (0,10,11) else sand)
 for y in [1.716,1.863]:
  z=.949+(y-1.77)*.498
  # Dark channel and inset floor, with a chamfer catching the top light.
  slit([x,y,z],.494,.076,rx(.46))
 box([x+side*.427,1.939,.831],[.031,.157,.052],gun,.008,rx(.58))
 joint(prefix+'Ankle',prefix+'Knee',F)
 tube(F,.284,.837,gun)
 box([x,.49,.063],[.702,.373,.78],grip,.073,rx(-.18))
 # Heel armor flares into the heel pad. A recessed cuff keeps the boot
 # visually separate from the greave through the whole stride.
 shell(x,[(0,-.533,1.021,.739),(.065,-.532,1.089,.787),
  (.224,-.529,1.082,.768),(.258,-.542,1.043,.716)],black,.094)
 shell(x,[(.209,-.544,1.078,.726),(.295,-.541,1.117,.744),
  (.579,-.502,1.054,.722),(.739,-.45,.968,.629),(.792,-.42,.859,.511)],red,.091)
 box([x,.378,-.893],[.548,.076,.049],oxide,.018,rx(.128))
 for sign in [-1,1]:
  xx=x+sign*.275
  shell(xx,[(0,.528,.494,1.118),(.046,.528,.524,1.165),(.172,.53,.524,1.17),
   (.216,.53,.51,1.131)],grip,.061)
  # Rounded knuckle and raked toe cap, broader and lower towards the nose.
  def toe(z,w,top,bottom):
   return [[xx+sign*u,v,z] for u,v in [
    (-w+.017,bottom),(-w,bottom+.039),(-w,top-.089),(-w+.052,top-.02),
    (-w+.123,top),(.081,top),(.17,top-.017),(w-.021,top-.078),
    (w,top-.141),(w,bottom+.042),(w-.033,bottom)]]
  loft([toe(*s) for s in [(-.077,.207,.444,.198),(.016,.233,.603,.191),
   (.191,.251,.697,.182),(.437,.253,.709,.182),(.657,.253,.66,.184),
   (.851,.25,.576,.186),(1.036,.245,.437,.194),(1.087,.22,.366,.201)]],sand)

# Animated hierarchy. Solve both knees against alternating planted foot targets.
origin=np.array(O); offset=origin.copy()
for i,p in enumerate(parent):
 if p>=0:offset[i]-=origin[p]

# Two footfalls per cycle. Match the medium chassis scale and the isometric
# tile projection so that the planted sole travels exactly with the floor.
cycle_tiles=1.22
travel=cycle_tiles*32*sqrt(2)/(12.5)
support=26/48  # two keys of double support after each touchdown
def ease(t):
 t=max(0,min(1,t))
 return t*t*(3-2*t)

def pose(name,t):
 r=np.tile(np.eye(3),(len(J),1,1));o=offset.copy();u=2*pi*t
 walk=name in ('Patrol','Reverse') or 'Limp_' in name
 pivot=name.startswith('Pivot_')
 p=J.index('Pelvis');a=J.index('Torso_Yaw')
 if walk:
  direction=-1 if name.startswith('Reverse') else 1
  # Load the supporting knee before pushing off. Keep the sight line level.
  shift=-sin(u-.19)
  load=cos(2*u-.72)
  o[p]+=A([.149*shift,-.227-.137*load,direction*(.065-.058*sin(2*u))])
  o[a,1]+=.026*load
  pitch=(.074+.032*cos(2*u-1.11))*direction
  r[a]=rz(-.034*shift)@rx(pitch)
  for bone in ['R_Shoulder','Raider_Rack']:
   r[J.index(bone)]=rx(-pitch)
 elif pivot:
  o[p,1]-=.049+.075*cos(2*u)
  r[a]=rx(.019)
 elif name=='Cannon_Right':
  kick=ease(t/.132)*(1-ease((t-.17)/.83))
  o[J.index('R_Cannon'),2]-=.39*kick
  o[J.index('R_Weapon_Hardpoint'),2]-=.096*kick
  r[J.index('R_Weapon_Hardpoint')]=rx(-.074*kick)
 elif name=='SRM4':
  r[J.index('Raider_Rack')]=rx(-.13*ease(t/.15)*ease((1-t)/.28))
 elif name.startswith('Loss_'):
  slot='L_' if name.endswith('Left') else 'R_'
  sign=1 if slot=='L_' else -1
  j=J.index(slot+'Shoulder')
  flight=min(1,t/.81);bounce=max(0,(t-.81)/.19)
  o[j]+=A([sign*1.97*(2*t-t*t),1.41*flight-5.65*flight**2+.97*bounce*(1-bounce),-.63*flight])
  r[j]=ry(sign*.85*flight)@rz(sign*1.62*flight)
 elif name in ('Shutdown','Collapse','Power_Up','Restart'):
  k=ease(1-t if name in ('Restart','Power_Up') else t)
  o[p,1]-=(1.79 if name=='Collapse' else .44)*k
  r[a]=rx((.65 if name=='Collapse' else .26)*k)
 elif name.startswith('Hit_'):
  k=.16*sin(u)*exp(-t*3)
  r[a]={'Left':rz(-k),'Right':rz(k),'Front':rx(-k),'Rear':rx(k)}[name[4:]]
 else:
  o[p,1]+=.026*sin(u)
  r[a]=rx(.011*sin(u-.51))
 for prefix,sg in [('R_',-1),('L_',1)]:
  h,k,f=[J.index(prefix+x) for x in ('Hip','Knee','Ankle')]
  v,w=offset[k],offset[f];l1,l2=np.linalg.norm(v),np.linalg.norm(w)
  target=origin[f]-origin[h]-(o[p]-offset[p])
  ph=(t+(.5 if sg>0 else 0))%1
  toe=0
  if walk:
   injured=name.endswith('Limp_Left' if sg>0 else 'Limp_Right')
   # Quintic foot recovery matches stance velocity at both seams.
   s=max(0,(ph-support)/(1-support))
   reach=s**3*(10+s*(-15+6*s))
   lift=(.29 if injured else .686)*ease(s/.44)*ease((1-s)/.56)
   target+=A([0,lift,direction*travel*(support/2-ph+reach)])
   toe=direction*lift*(.50-.94*ease((s-.32)/.349))
  elif pivot:
   span=.429*sg*(1 if name.endswith('Right') else -1)
   if ph<.5:target[2]+=span*(1-4*ph)
   else:
    s=2*ph-1
    target[2]+=span*(-1-2*s+12*s*s-8*s**3)
    target[1]+=.341*sin(pi*s)**2
  # Solve forward knees from world-space feet. Cancel pelvis shift and
  # both rotations at the boot so contact lasts the entire support phase.
  plane=rz(atan2(target[0],-target[1]))
  local=plane.T@target
  d=np.linalg.norm(local);angle=lambda v:atan2(-v[2],-v[1])
  q=angle(local)-acos(np.clip((d*d+l1*l1-l2*l2)/(2*d*l1),-1,1))-angle(v)
  b=angle(local-rx(q)@v)-angle(w)
  r[h]=plane@rx(q);r[k]=rx(b-q);r[f]=rx(-b)@plane.T@rx(toe)
  assert np.linalg.norm(r[h]@v+r[h]@r[k]@w-target)<.0001, (name,t)
 return o,r

def mat(o,r):return np.concatenate([r.transpose(0,2,1).reshape(-1,9),o],axis=1)
clips={};samples=[mat(offset,np.tile(np.eye(3),(len(J),1,1))).ravel()]
moves={}
for name,count,dur in [('Ready',49,2),('Patrol',49,cycle_tiles/1.8),('Cannon_Right',21,.39),('SRM4',28,.93),('Reverse',49,1),('Pivot_Left',37,.88),('Pivot_Right',37,.88),('Limp_Left',49,1),('Limp_Right',49,1),
                       ('Reverse_Limp_Left',49,1),('Reverse_Limp_Right',49,1),('Shutdown',25,.7),('Restart',28,.85),('Power_Up',35,.7),('Collapse',61,1.35),('Loss_Left',41,.555),('Loss_Right',41,.555)]+[('Hit_'+d,20,.52) for d in ['Left','Right','Rear','Front']]:
 frames=[pose(name,t) for t in np.linspace(0,1,count)]
 ids=[j for j in range(len(J)) if any(np.linalg.norm(o[j]-offset[j])+np.linalg.norm(r[j]-np.eye(3))>.00001 for o,r in frames)]
 moves[name]=frames,ids,dur
 clips[name]=[sum(len(q) for q in samples),count,ids]
 samples.append(A([mat(o,r)[ids] for o,r in frames]).ravel())
vtx=bytearray()
for coord,n,b,uv,c in mesh:
 vtx.extend(struct.pack('<3h3bB2HBB',*np.rint(coord*4096).astype(int),*np.rint(n*127).astype(int),b,*np.rint(uv*65535).astype(int),255 if c in [white,core] else 120 if c==amber else 0,0))
print('Fracture ranges [first, count] for src/reactorProfiles.ts')

for j,name in enumerate(J):
 ids=[k for k,q in enumerate(tris) if mesh[q[0]][2]==j]
 if ids:
  assert ids[-1]-ids[0]+1==len(ids)
  print(name,ids[0],len(ids))
print('vertices',len(mesh),'triangles',len(tris));assert len(mesh)<65536
header=json.dumps(dict(cycleTiles=cycle_tiles,names=J,parents=parent,vertices=len(mesh),indices=3*len(tris),clips=clips),separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
Path('public/raider').mkdir(exist_ok=True)
with gzip.GzipFile('public/raider/r16c.bin','wb',mtime=0) as out:out.write(struct.pack('<I',len(header))+header+vtx+A(tris,dtype='<u2').tobytes()+np.rint(np.concatenate(samples)*4096).astype('<i2').tobytes())
# Exchange GLB. Rigid parts use the same parent transformations as the game.
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--glb',type=Path)
args=parser.parse_args()
if not args.glb:raise SystemExit
from scipy.spatial.transform import Rotation
from PIL import Image
doc={'asset':{'version':'2.0','generator':'First Contact / Raider R16C'},'nodes':[],'scenes':[{'nodes':[0]}],'scene':0,'meshes':[],'accessors':[],'bufferViews':[],'animations':[]}
buf=bytearray()
def view(data):
 idx=len(doc['bufferViews'])
 doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(data)))
 buf.extend(data);buf.extend(b'\0'*(-len(buf)%4));return idx
def accessor(a,typ,idx=False):
 a=np.asarray(a,dtype='<u2' if idx else '<f4')
 acc=dict(bufferView=view(a.tobytes()),componentType=5123 if idx else 5126,count=len(a),type=typ)
 if typ in ('VEC3','SCALAR'):
  acc.update(min=a.reshape(len(a),-1).min(0).tolist(),max=a.reshape(len(a),-1).max(0).tolist())
 doc['accessors'].append(acc);return len(doc['accessors'])-1
png=io.BytesIO();Image.open('public/jackal/g2.webp').save(png,format='PNG')
doc.update(images=[dict(bufferView=view(png.getvalue()),mimeType='image/png')],textures=[dict(source=0)],materials=[])
for i,name in enumerate(['Field paint','Optics','Glass']):
 mat=dict(name=name,pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),roughnessFactor=.78,metallicFactor=.13))
 if i:mat.update(emissiveTexture=dict(index=0),emissiveFactor=[1,1,1] if i==1 else [.65,.65,.6])
 doc['materials'].append(mat)
groups={}
for tri in tris:
 _,_,j,_,c=mesh[tri[0]]
 groups.setdefault((j,1 if c in (core,white) else 2 if c==amber else 0),[]).extend(tri)
for j,name in enumerate(J):
 node=dict(name=name,translation=offset[j].tolist());ch=[k for k,p in enumerate(parent) if p==j]
 if ch:node['children']=ch
 prim=[]
 for (i,m),indices in groups.items():
  if i!=j:continue
  ids,order=np.unique(indices,return_inverse=True)
  p,n,_,tex,_=zip(*(mesh[k] for k in ids))
  att=dict(POSITION=accessor(p,'VEC3'),NORMAL=accessor(n,'VEC3'),TEXCOORD_0=accessor(tex,'VEC2'))
  prim.append(dict(attributes=att,indices=accessor(order,'SCALAR',True),material=m))
 if prim:
  node['mesh']=len(doc['meshes']);doc['meshes'].append(dict(name=name,primitives=prim))
 doc['nodes'].append(node)
for name,(frames,js,dur) in moves.items():
 anim=dict(name=name,channels=[],samplers=[]);times=accessor(np.linspace(0,dur,len(frames)),'SCALAR')
 for j in js:
  points=A([o[j] for o,r in frames]);quat=Rotation.from_matrix(A([r[j] for o,r in frames])).as_quat()
  for key,val,typ in [('translation',points,'VEC3'),('rotation',quat,'VEC4')]:
   if np.abs(val-val[0]).max()<1e-7:continue
   anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=int(j),path=key)))
   anim['samplers'].append(dict(input=times,output=accessor(val,typ),interpolation='LINEAR'))
 doc['animations'].append(anim)
doc['buffers']=[dict(byteLength=len(buf))]
text=json.dumps(doc,separators=(',',':')).encode();text+=b' '*(-len(text)%4)
args.glb.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(text)+len(buf),len(text),b'JSON')+text+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
print(len(moves),'motions /',len(J),'nodes')
