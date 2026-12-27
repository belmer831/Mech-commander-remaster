"""Warden 03C / P1. Run in this directory with Python 3 + numpy, scipy, Pillow.
Coordinates in design units, Y up, +Z forward. X positive is the pilot's left.
The rigid-node exporter and material atlas builder follow the Jackal G2 pipeline.
"""
import numpy as np, struct,json,gzip,os,io
from math import *
from PIL import Image
from pathlib import Path
S=108.
A=np.array
def unit(v):return v/np.linalg.norm(v)
def rx(q):return A([[1,0,0],[0,cos(q),-sin(q)],[0,sin(q),cos(q)]])
def ry(q):return A([[cos(q),0,sin(q)],[0,1,0],[-sin(q),0,cos(q)]])
def rz(q):return A([[cos(q),-sin(q),0],[sin(q),cos(q),0],[0,0,1]])
ivory,lt,shade,green,moss,gun,black,steel,orange,red,amber,gold,core,white,grip,leaf=range(16)
swatches='f0dfc5 fff1d8 c7af97 566435 454e2a 483f43 171620 837975 f07b1c d53522 ed9410 ffae06 ffc20a fff392 2d2932 829052'.split()
# Deterministic synthetic swatches for the local UV atlas.
rng=np.random.default_rng(831)
T=256; atlas=np.zeros((T*4,T*4,3),dtype='uint8')
for i,c in enumerate(swatches):
 color=A(list(bytes.fromhex(c)))
 noise=rng.normal(0,2.3,(T,T))
 if i in (10,12,13):noise*=0
 else:
  noise+=rng.normal(0,1.6,(32,32)).repeat(8,0).repeat(8,1)
  for _ in range(260):
   u,v=rng.integers(T,size=2);n=rng.integers(1,5)
   noise[u,v:v+n]-=rng.uniform(6,36);noise[u+1:u+2,v:v+n]+=12
 atlas[(i//4)*T:(i//4+1)*T,(i%4)*T:(i%4+1)*T]=np.clip(color+noise[:,:,None],0,255)
os.makedirs('warden',exist_ok=True)
Image.fromarray(atlas).save('warden/03c-p1.webp',quality=94,method=6)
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
 uv=(uv-uv.mean(0))*.35/max(20,np.ptp(uv,axis=0).max()*.45)+.5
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
def box(pos,d,c,r=2,rot=np.eye(3)):
 w,h,l=d;r=min(w/3,h/3,l/3,r)
 loft([[rot@A([x,y,z])+pos for x,y in ring(w-f,h-f,r)] for z,f in [(-l/2,r),(-l/2+r,0),(l/2-r,0),(l/2,r)]],c)
def tube(pos,r,l,c,axis=0,n=16,bevel=1.6):
 p=A(pos);u=np.eye(3)[axis];v=np.eye(3)[(axis+1)%3];w=np.eye(3)[(axis+2)%3];s=min(bevel,l*.25,r*.33)
 loft([[p+u*h+t*(v*cos(a)+w*sin(a)) for a in np.arange(n)*(2*pi/n)] for h,t in [(-l/2,r-s),(-l/2+s,r),(l/2-s,r),(l/2,r-s)]],c)
def link(x,y,w,h,c,r=2):
 v=A(y)-A(x);box((A(y)+x)/2,[w,h,np.linalg.norm(v)],c,r,rx(-atan2(v[1],v[2])))
def axisring(p,u,rows,col,n=24,closed=False):
 # Surface of revolution, with true inner walls when the profile closes.
 u=unit(A(u,float));v=unit(np.cross(u,[1,0,0] if abs(u[0])<.8 else [0,1,0]));w=np.cross(u,v)
 angles=np.arange(n)*2*pi/n
 sections=[A(p)+u*h+r*(np.outer(np.cos(angles),v)+np.outer(np.sin(angles),w)) for h,r in rows]
 for i in range(len(rows)-1+int(closed)):
  z0,r0=rows[i];z1,r1=rows[(i+1)%len(rows)];a=sections[i];d=sections[(i+1)%len(rows)]
  for j in range(n):
   k=(j+1)%n; rad=v*cos(angles[j]+pi/n)+w*sin(angles[j]+pi/n)
   face([a[j],a[k],d[k],d[j]],col[i] if isinstance(col,list) else col,rad*(z1-z0)+u*(r0-r1))
def axle(a,b,r,c,n=12):
 a,b=A(a),A(b);d=np.linalg.norm(b-a);u=(b-a)/d
 axisring(a,u,[(0,r),(d,r)],c,n)
def section(stations,c,axis=1):
 # Bevelled oblong slices. The longitudinal center is independent per slice.
 def piece(y,z,w,d,r):
  return [[x,y,z+t] if axis==1 else [x,y+t,z] for x,t in ring(w,d,r)]
 loft([piece(*st) for st in stations],c)
def segment(pos,w,h,d,c,r=2,tilt=0):
 box(pos,[w,h,d],c,r,rx(tilt))
def panel(x,profile,c):
 for i in range(len(profile)-1):
  y,z,hw=profile[i];y2,z2,hw2=profile[i+1]
  face([[x-hw,y,z],[x+hw,y,z],[x+hw2,y2,z2],[x-hw2,y2,z2]],c,A([0,z2-z,y-y2]))
def shortpin(x,y,z,r,w,s,cap=ivory):
 tube([x,y,z],r,w,grip,n=14)
 tube([x+s*(w/2+1),y,z],r*.81,5,cap,n=14,bevel=1.0)
 tube([x+s*(w/2+4),y,z],r*.54,3,gun,n=12,bevel=.65)
def eyelet(x,y,z,w,r):
 tube([x,y,z],r,w,gun,n=12)
 for s in (-1,1):tube([x+s*(w/2+1),y,z],r*.64,3,steel,n=10,bevel=.7)
def sbox(x,rows,c):
 loft([[[x+a,h,z+b] for a,b in ring(w,l,r)] for h,z,w,l,r in rows],c)
def fender(s,x,y,z,rad,lo,hi,count,w):
 # A curved armor casting with an independent short lower return.
 rings=[]
 for i,a in enumerate(np.linspace(radians(lo),radians(hi),count+1)):
  t=abs(2*i/count-1)
  width=w-8*t**4;h=21-4*t*t
  rings.append([[x+s*u,y+(rad+v)*cos(a),z+(rad+v)*sin(a)] for u,v in ring(width,h,3.5)])
 loft(rings,lambda i,j:shade if j==0 else ivory)
hip=335;hz=-13;ky=238;kz=87;ay=38;az=-18
joint('Warden_Root',None,[0,0,0])
joint('Pelvis',J[0],[0,hip,0])
tube([0,hip,hz],19,238,gun,n=12)
section([(300,-8,88,62,15),(314,-8,121,94,16),(350,-8,124,99,15),(363,-8,105,90,16)],gun)
tube([0,362,0],53,12,grip,axis=1,n=20)
tube([0,376,0],46,19,gold,axis=1,n=20)
tube([0,388,0],50,9,black,axis=1,n=20)
rams=[]
def actuator(name,base,end,a,d,barrel,rod,r=10):
 # Paired rigid nodes. Both pivots are solved in the shin's frame.
 a,d=A(a,float),A(d,float);v=unit(d-a)
 joint(name+'_Cylinder',base,a)
 axisring(a,v,[(0,r*.7),(7,r),(barrel-6,r),(barrel-5,r+1),(barrel,r+1),(barrel,r*.80),(barrel-4,r*.80)],[gun,gold,steel,grip,steel,black],n=12)
 joint(name+'_Rod',base,d)
 axisring(d,-v,[(0,r*.6),(7,r*.6),(9,r*.47),(rod,r*.47)],[grip,steel,lt],n=10)
 mid=(a+d)*.5;G=23 if "Toe" in name else 28
 joint(name+'_Slide',base,mid)
 axisring(mid,v,[(-G,r*.73),(G-4,r*.73),(G-3,r*.80),(G,r*.8),(G,r*.48)],[gold,orange,gun,steel],n=12)
 rams.append((name,J.index(base),J.index(end),a,d,barrel,rod))
for s,side in [(-1,'R_'),(1,'L_')]:
 x=s*119
 H=side+'Hip';K=side+'Knee';F=side+'Ankle'
 joint(H,'Pelvis',[x,hip,hz])
 shortpin(x,hip,hz,35,72,s)
 link([x,330,-7],[x,240,87],50,50,grip,7)
 # Upper armor sweeps forward, with the knee axle exposed below it.
 sbox(x,[(238,86,55,44,10),(254,83,68,61,12),(275,65,78,90,14),(290,46,81,108,15),(316,15,84,109,18),(341,4,80,82,17),(358,-3,72,53,16),(366,-8,56,29,8)],green)
 tube([x+s*39,hip,hz],29,8,black,n=16)
 tube([x+s*44,hip,hz],25,8,ivory,n=16)
 tube([x+s*49,hip,hz],17,5,gun,n=16)
 link([x,321,9],[x,290,6],30,31,grip,3)
 eyelet(x,290,6,35,13)
 joint(K,H,[x,ky,kz])
 tube([x,ky,kz],31,66,grip,n=16)
 tube([x,ky,kz],32,37,ivory,n=16)
 tube([x+34*s,ky,kz],22,5,gun,n=16)
 tube([x+37*s,ky,kz],15,3,grip,n=14)
 # Rear lever is part of the same curved shin casting as the forward knee.
 link([x,ky,kz],[x,202,-78],44,34,grip,5)
 shortpin(x,199,-80,23,55,s)
 link([x,199,-79],[x,146,-37],41,45,gun,4)
 link([x,149,-49],[x,ay,-24],26,22,grip,3)
 # S shaped shin. A relief on the leading edge carries the actuator trunnion.
 sbox(x,[(42,-17,43,33,7),(56,-20,56,42,8),(92,-34,60,57,10),(116,-39,65,64,10),(132,-39,67,68,11),(146,-33,69,78,11),(163,-23,72,97,12),(180,0,74,114,13),(198,26,68,120,14),(211,54,60,88,10),(219,77,45,44,7)],ivory)
 link([x,169,-12],[x,150,6],31,22,gun,3)
 # Clevis ears straddle sleeve.
 for k in [-1,1]:
  link([x+15*k,160,-4],[x+15*k,143,13],8,21,steel,1)
 eyelet(x,143,13,42,12)
 tube([x,143,13],12,21,grip,n=12)
 joint(F,K,[x,ay,az])
 shortpin(x,ay,az,22,59,s,gun)
 tube([x+s*35,ay,az],10,4,steel,n=12,bevel=.75)
 # Split ivory toe pair bolted onto a continuous toe bridge. No floating bars.
 sbox(x,[(4,-11,61,110,9),(17,-11,66,113,9),(29,-11,57,101,11),(37,-13,45,74,10)],gun)
 sbox(x,[(0,-66,77,62,8),(13,-66,79,64,7),(17,-66,79,64,8)],grip)
 sbox(x,[(16,-66,77,62,7),(32,-66,76,55,8),(49,-62,67,43,10),(55,-60,60,31,9)],moss)
 # The paired boots have a high, radiused instep and a low split rubber sole.
 for sg in (-1,1):
  q=x+sg*24.5
  sbox(q,[(0,67,41,91,5),(5,67,41,94,6),(15,67,41,94,6)],grip)
  loft([[[q+u,h+v,z] for u,v in ring(w,d,r)] for z,h,w,d,r in [(21,26,37,22,5),(29,32,42,35,6),(47,33,43,37,6),(61,32,43,35,6),(82,29,43,29,6),(104,23,42,18,5),(113,19,36,10,3)]],ivory)
 # Toe cross-pin with its own load path to both shoes.
 segment([x,34,44],60,19,25,grip)
 for k in [-1,1]:segment([x+15*k,48,44],9,21,19,gun,2)
 eyelet(x,55,44,44,10)
 tube([x,55,44],11,20,grip,n=12)
 actuator(side+'Toe',K,F,[x,143,13],[x,55,44],54,49,10)
 actuator(side+'Knee',K,H,[x,290,6],[x,199,-80],63,58,11)
joint('Torso_Yaw','Pelvis',[0,396,0])
tube([0,399,0],57,24,gun,axis=1,n=20)
tube([0,410,0],67,14,grip,axis=1,n=20)
# One loft runs from the aft radiator bulkhead into the circular viewport ring.
# z, bottom, crown, half-width, ivory half-width at the shoulder of the spine.
shell=[(-158,464,594,62,36),(-145,440,631,83,47),(-114,418,666,102,56),(-76,408,681,108,59),(-32,401,680,110,60),(7,398,667,110,61),(47,397,638,104,60),(89,401,599,94,56),(130,406,552,79,49),(157,410,525,65,37),(171,410,523,59,33)]
# 03C. Widen the pressure shell and ivory roof across the beam.
# Keep the aft bulkhead and round optic interfaces at their original widths.
widen={-158:0,-145:.55,-114:1,-76:1,-32:1,7:1,47:1,89:1,130:.74,157:.19,171:0}
def wall(st):
 z,bot,top,a,p=st;h=top-bot;cy=(top+bot)*.5
 width=1.0+.10*widen[z]
 a*=width;p*=width
 pts=[(0,top),(p,top),(p+5,top-h*.012),(p+.53*(a-p),top-h*.065),(a*.955,top-h*.19),(a,cy+.081*h),(a,cy-.08*h),(a*.91,bot+h*.236),(a*.72,bot+h*.10),(a*.41,bot+h*.025),(0,bot)]
 if z>89:
  # Complete the transition from flat roof to a rounded prow.
  m=min(1,(z-89)/75)
  pts=[((1-m)*x+m*a*sin(pi*j/10),(1-m)*y+m*(cy+.5*h*cos(pi*j/10))) for j,(x,y) in enumerate(pts)]
 return A([[x,y,z] for x,y in pts]+[[-x,y,z] for x,y in pts[-2:0:-1]])
def hullpaint(i,j):
 if j<0:return moss
 j=min(j,19-j)
 return ivory if j<=1 else green if j<7 else moss if j==7 else grip
skins=[wall(st) for st in shell]
assert abs(max(abs(q[:,0]).max() for q in skins)-121)<1e-6
loft(skins,hullpaint)
# Tapered vermilion identification flash laid along the curved roof.
for i in range(5,9):
 a1,a2=skins[i:i+2]
 def stripepoint(r,sg):
  z=r[0,2];m=(z-7)/150;w=sg*(10-9.6*m)
  return r[0]+A([w,1.05+abs(w)*(r[1,1]-r[0,1])/r[1,0],0])+(A([0,-15.8,21]) if z==7 else A([0,7,-7]) if z==157 else 0)
 face([stripepoint(a1,-1),stripepoint(a1,1),stripepoint(a2,1),stripepoint(a2,-1)],red,A([0,1,1]))
# Aft: fluted radiator, stepped frame, side smoke ports and antenna ferrules.
segment([0,530,-157],128,130,21,moss,6)
segment([0,537,-169],111,94,10,gun,4)
segment([0,537,-175],97,81,7,black,3)
for y in range(504,576,13):segment([0,y,-180],94,6,12,steel,1,.21)
segment([0,481,-171],68,8,8,orange,1)
for s in [-1,1]:
 segment([s*69,544,-140],35,117,53,green,6)
 segment([s*69,554,-166],30,78,8,grip,2)
 for y in (534,573):
  axisring([s*69,y,-170],[0,0,-1],[(0,14),(7,14),(9,11),(9,8),(0,8)],[steel,gun,steel,black],12)
 segment([s*68,487,-162],21,10,13,ivory,1)
 segment([s*68,486,-170],15,6,4,red,1)
 for j in range(3):
  # Three slightly raked side vents, matched to the bilinear cabin surface.
  # Each slat is tessellated over the hull facets, with rounded ends.
  def ventPoint(z,q):
   a=next(i for i in range(len(shell)-1) if shell[i][0]<=z<=shell[i+1][0])
   v=(z-shell[a][0])/(shell[a+1][0]-shell[a][0])
   w=skins[a]*(1-v)+skins[a+1]*v
   x,y,z=w[4]*(1-q)+w[5]*q
   return [s*(x+1.25),y,z]
  sections=[]
  for t,h in [(0,.4),(.045,.9),(.09,1),(.33,1),(.5,1),(.70,1),(.91,1),(.96,.9),(1,.4)]:
   z=-112+56*t+2*j
   sections.append([ventPoint(z,.065+.225*j+.12*t+k*h*.067) for k in (-1,1)])
  for a,b0 in zip(sections,sections[1:]):face(a+b0[::-1],black,A([s,0,0]))
 z=-116;x=s*38
 tube([x,663,z],10,40,grip,1,12)
 tube([x,684,z],7,8,steel,1,10)
 h=765 if s>0 else 744
 tube([x,(686+h)*.5,z],3,h-686,gun,1,8,.6)
 tube([x,h,z],5,10,grip,1,10,1.5)
# Recessed round optic with a dark lip, internal brass bezel and amber dome.
joint('Optics','Torso_Yaw',[0,466,165])
axisring([0,466,150],[0,0,1],[(0,54),(10,62),(24,62),(29,57),(29,46),(25,43),(12,43)],[grip,gun,gun,gun,grip,black],28)
axisring([0,466,150],[0,0,1],[(21,43),(25,42),(25,39),(20,38)],[orange,orange,black],28)
axisring([0,466,150],[0,0,1],[(18,41),(25,38),(30,33),(34,24),(36,12),(37,.01)],[orange,amber,amber,amber,amber],24)
# Lens reflection follows the top facet of the glass.
face([[-23,486,182],[-18,492,181],[-5,494,184],[0,491,185],[-4,488,186],[-15,485,185]],gold,A([0,0,1]))
# Dorsal SRM-4 has its own elevation and four independently retracting caps.
joint('Dorsal_Hardpoint_Slide','Torso_Yaw',[0,659,-56])
segment([0,662,-48],113,40,122,grip,8)
joint('Dorsal_Launcher_Tilt','Dorsal_Hardpoint_Slide',[0,664,-91])
tube([0,673,-85],28,97,grip,0,14)
rackTilt=rx(-.24)
def rack(x,y,z):return A([0,677,-42])+rackTilt@A([x,y,z])
def rb(x,y,z,w,h,d,c,r):box(rack(x,y,z),[w,h,d],c,r,rackTilt)
loft([[rack(x,y+h,z) for x,y in ring(w,d,10)] for z,w,d,h in [(-65,74,53,-6),(-55,93,68,0),(-30,101,83,2),(34,105,88,0),(47,100,83,0)]],green)
rb(0,1,49,92,76,9,moss,4)
rb(0,0,54,85,70,6,grip,3)
rb(0,0,-65,66,35,7,moss,2)
for i in range(3):rb(0,11-11*i,-69,60,5,6,grip,1)
for index,(x,y) in enumerate([(-20,-16),(-20,16),(20,-16),(20,16)]):
 p=rack(x,y,57);n=rackTilt[:,2]
 axisring(p,n,[(-3,15),(5,15),(7,13.8),(7,11),(0,11)],[gun,steel,steel,black],14)
 joint('Cell'+str(index),'Dorsal_Launcher_Tilt',p+6*n)
 axisring(p,n,[(0,10),(3,9),(4,.1)],[gun,black],14)
 bind('Dorsal_Launcher_Tilt')
for s,side in [(-1,'R_'),(1,'L_')]:
 # Match the original 48-unit shoulder offset from the outside of the shell.
 x=s*(121+48);y=499;z=-23
 joint(side+'Shoulder','Torso_Yaw',[x,y,z])
 tube([x-s*44,y,z],59,55,black,0,20)
 tube([x,y,z],77,70,grip,0,24,5)
 tube([x+s*26,y,z],72,21,gun,0,24,4)
 axisring([x+s*35,y,z],[s,0,0],[(0,55),(4,52),(4,45),(0,45)],[grip,grip,black],24)
 tube([x+s*41,y,z],43,14,orange,0,24,4)
 fender(s,x,y,z,93,-101,73,17,66)
 fender(s,x,y,z,90,145,218,8,54)
 # Fluted service doors at the rear of the gun drums.
 segment([x,y-3,z-70],51,53,21,gun,6)
 for f in [-1,0,1]:segment([x,y+f*11,z-82],39,5,6,black,1)
 joint(side+'Weapon_Hardpoint',side+'Shoulder',[x,y,z+35])
 if s<0:
  joint('R_Autocannon_Module',side+'Weapon_Hardpoint',[x,y,41])
  tube([x,y,53],25,44,gun,2,16)
  tube([x,y,70],22,21,shade,2,16,3)
  tube([x,y,81],17,8,black,2,16)
  # Preserve the stock renderer's muzzle basis, including its lateral offset.
  joint('Barrel','R_Autocannon_Module',[x-.302*S,y,184-.38*S])
  axisring([x,y,36],[0,0,1],[(0,12),(136,14),(141,16),(146,16),(148,14),(148,10),(117,10)],[gun,gun,gun,steel,steel,black],16)
  tube([x,y,153],10,4,black,2,16,.6)
  joint('Ballistic_Socket','Barrel',[x,y,184])
 else:
  # The drum carries a fixed, keyed saddle. Its two side cheeks flare onto
  # the cylinder and taper toward the bore beneath the ivory fender.
  def saddle(rows,c):
   loft([[[x+u,y+v+lift,z] for u,v in ring(w,h,chamfer)] for z,w,h,chamfer,lift in rows],c)
  saddle([(34,57,57,9,-5),(45,64,57,9,-5),(56,60,51,9,-3),(62,52,45,8,0)],grip)
  saddle([(44,65,52,9,-4),(49,69,53,10,-4),(60,64,48,9,-2),(68,56,43,8,0),(70,52,41,8,0)],lambda i,j:shade if j in [0,7,1] else ivory)
  # Inset graphite ferrule. Its mouth remains on the hardpoint during recoil.
  axisring([x,y,63],[0,0,1],[(0,20),(11,20),(13,18),(13,15),(2,15)],[gun,steel,grip,black],16)
  # Captive fastener on the outboard cheek.
  tube([x+33,y-4,53],7,4,gun,0,10,1)
  tube([x+35.5,y-4,53],3.8,1.8,steel,0,8,.45)
  joint('L_A2_Laser_Module',side+'Weapon_Hardpoint',[x,y,177.5-.68*S])
  # The laser moves in the sleeve. At maximum recoil its back flange
  # stays in front of the ferrule and its stem remains seated in the bore.
  tube([x,y,79],14,38,steel,2,16,1.8)
  axisring([x,y,91],[0,0,1],[(0,15),(3,18),(8,18),(10,16)],[gun,orange,gun],16)
  saddle([(98,37,35,7,0),(104,51,45,8,0),(116,57,48,9,0)],grip)
  saddle([(103,48,42,9,0),(117,65,54,8,0),(157,65,54,8,0),(166,57,46,6,0)],green)
  # A continuous painted band wraps both sloping shoulders of the housing.
  for sg in (-1,1):
   for a0,b0,a1,b1 in [(0,27.4,24.65,27.4),(24.65,27.4,32.9,19.15),(32.9,19.15,32.9,12)]:
    face([[x+sg*i,y+j,z] for i,j,z in [(a0,b0,119),(a0,b0,132),(a1,b1,132),(a1,b1,119)]],ivory,A([sg,1,0]))
  segment([x,y,166],55,46,10,gun,4)
  segment([x,y,171],47,36,5,black,2)
  segment([x,y,173],40,29,6,amber,2)
  segment([x,y,176],32,20,3,core,1)
  joint('Emitter','L_A2_Laser_Module',[x,y,177.5])
print('mesh',len(mesh),len(tris),'bones',len(J))
origin=np.array(O); offset=origin.copy()
for i,p in enumerate(parent):
 if p>=0:offset[i]-=origin[p]
def smooth(x):
 t=min(1,max(0,x));return t*t*(3-2*t)
def ang(v):return atan2(-v[2],-v[1])
def angle(v,w):return atan2(v[1]*w[2]-v[2]*w[1],v[1]*w[1]+v[2]*w[2])
def pinpose(o,r,k):
 name,base,end,a,d,barrel,rod=k
 # Both sleeve and rod are local to the shin, anchored to opposite ends.
 i=J.index(name+'_Cylinder');j=i+1
 if 'Toe' in name:
  v=a-origin[base];w=offset[end]+r[end]@(d-origin[end])
 else:
  v=r[base].T@(a-origin[base]);w=d-origin[base]
 o[i]=v;o[j]=w;r[i]=r[j]=rx(angle(d-a,w-v))
 o[j+1]=(w+v)/2;r[j+1]=r[i]
 length=np.linalg.norm(w-v)
 assert barrel<length-11 and rod<length-11 and length/2+(23 if "Toe" in name else 28)<length-6
 assert min(rod,barrel)+(23 if "Toe" in name else 28)-length/2>6
 return length
ranges={}
def pose(name,t):
 r=np.tile(np.eye(3),(len(J),1,1));o=offset.copy();u=2*pi*t
 step=name in ('Patrol','Reverse','Pivot_Left','Pivot_Right','Limp_Left','Limp_Right','Start','Stop')
 p=J.index('Pelvis');a=J.index('Torso_Yaw');raw=t;off=0
 if step:
  if name=='Start':t=(t*.88+.12)%1
  if name=='Stop':t=(t*.75+.20)%1
  stretch=smooth(raw/.8) if name=='Start' else 1-smooth(raw/.91) if name=='Stop' else 1
  u=2*pi*t
  o[p,1]+=(-5-8*cos(2*u+.05))*stretch
  if name.startswith('Limp'):o[p,1]-=9*(1+sin(u)*(1 if name=='Limp_Left' else -1))
  o[a,1]+=2.3*cos(2*u+.1)*stretch
  r[a]=ry(.046*sin(u)*stretch)@rx((.028+.016*sin(2*u))*stretch)@rz(.033*sin(u)*stretch)
  for pref,sg in [('L_',1),('R_',-1)]:
   j=J.index(pref+'Shoulder');o[j,2]+=sg*6*cos(u)*stretch;o[j,1]+=sg*3.2*sin(u)*stretch
 elif name in ('Shutdown','Collapse','Restart','Power_Up'):
  if name in ('Restart','Power_Up'):t=1-t
  k=smooth(t)
  if name=='Collapse':
   k=smooth(t*1.42)-.096*sin(max(0,t-.70)*pi/.3)
   o[p,1]-=79*k;r[a]=ry(.26*k)@rx(.32*k)@rz(.15*k)
   for j in ['R_Shoulder','L_Shoulder']:r[J.index(j)]=rx(.5*k)
  else:
   o[p,1]-=33*k;r[a]=rx(.128*k)
   for j in ['R_Shoulder','L_Shoulder']:r[J.index(j)]=rx(.11*k)
 elif name=='Autocannon':
  k=smooth((t-.14)/.19)*(1-smooth((t-.34)/.61))
  o[J.index('Barrel'),2]-=.28*S*k
 elif name=='Laser':
  k=smooth((t-.1)/.1)*(1-smooth((t-.2)/.5))
  o[J.index('L_A2_Laser_Module'),2]-=11*k
 elif name=='SRM4':
  k=smooth(t*2.6)*(1-smooth((t-.765)*4.26))
  o[J.index('Dorsal_Hardpoint_Slide'),1]+=16*k
  r[J.index('Dorsal_Launcher_Tilt')]=rx(-.29*k)
  for idx,cell in enumerate([1,3,0,2]):o[J.index('Cell'+str(cell)),2]-=26*smooth((t*64-33-idx*4)*1.5)*(1-smooth((t-.85)/.15))
 elif name.startswith('Hit_'):
  k=.29*sin(t*2*pi)*exp(-t*4);r[a]={'Left':rz(-k),'Right':rz(k),'Front':rx(-k),'Rear':rx(k)}[name[4:]]
 elif name.startswith('Loss_'):
  side=1 if name=='Loss_Left' else -1;j=J.index(name[5]+'_Shoulder');q=smooth(t*1.3)
  o[j]+=A([side*176*q,-391*q*q,50*q]);r[j]=rz(-side*3.14*q)@rx(.58*q)
 elif name=='Hangar':r[a]=ry(.46*sin(u));o[p,1]+=2.5*sin(2*u)
 else:
  o[p,1]+=2.6*sin(u);r[a]=ry(.021*sin(u))@rx(.01*sin(u))
 for prefix,sg in [('R_',-1),('L_',1)]:
  h,k,f=[J.index(prefix+x) for x in ('Hip','Knee','Ankle')]
  v,w=offset[k],offset[f];l1,l2=np.linalg.norm(v),np.linalg.norm(w);target=origin[f]-origin[h]-(o[p]-offset[p])
  pitch=0
  if step:
   ph=(t+(.5 if sg>0 else 0))%1;span=122*stretch
   hurt=name.startswith('Limp_'+prefix[0]);lift=55
   if 'Pivot' in name:span*=sg*(.37 if name.endswith('Right') else -.37);lift=26
   if name=='Reverse':span*=-1
   if ph<.5:target[2]+=span*(1-4*ph)
   else:
    s=2*ph-1;target[2]+=span*(-1-2*s+12*s*s-8*s**3)
    pitch=.16*sin(2*pi*s)*sin(pi*s)*(1 if span>0 else -1)*stretch
    if hurt:pitch*=.28
    target[1]+=lift*stretch*sin(pi*s)**2*(.27 if hurt else 1)
  d=np.linalg.norm(target)
  q=ang(target)-acos(np.clip((d*d+l1*l1-l2*l2)/(2*d*l1),-1,1))-ang(v)
  b2=ang(target-rx(q)@v)-ang(w)
  r[h]=rx(q);r[k]=rx(b2-q);r[f]=rx(-b2+pitch)
  assert np.linalg.norm(r[h]@v+r[h]@r[k]@w-target)<.0001,(name,t,d)
 for actuator in rams:
  distance=pinpose(o,r,actuator)
  ranges.setdefault(actuator[0],[]).append((distance,name,t))
 return o/S,r
def mat(o,r):return np.concatenate([r.transpose(0,2,1).reshape(-1,9),o],axis=1)
clips={};samples=[mat(offset/S,np.tile(np.eye(3),(len(J),1,1))).ravel()]
moves={}
timeline=[('Ready',49,2),('Patrol',49,1.05),('Hangar',121,5),('Autocannon',18,.6),('Laser',33,.82),('SRM4',65,2.2),('Reverse',61,1.35),('Pivot_Left',53,1.25),('Pivot_Right',53,1.25),('Start',73,1),('Stop',37,.85),('Limp_Left',61,1.7),('Limp_Right',61,1.7),('Shutdown',27,.88),('Restart',49,1.1),('Power_Up',61,.86),('Collapse',85,1.75),('Loss_Left',49,.86),('Loss_Right',49,.86)]+[('Hit_'+d,21,.55) for d in ['Left','Right','Rear','Front']]
for name,count,dur in timeline:
 frames=[pose(name,t) for t in np.linspace(0,1,count)]
 ids=[j for j in range(len(J)) if any(np.linalg.norm(o[j]-offset[j]/S)+np.linalg.norm(r[j]-np.eye(3))>.00001 for o,r in frames)]
 moves[name]=frames,ids,dur
 clips[name]=[sum(len(q) for q in samples),count,ids]
 samples.append(A([mat(o,r)[ids] for o,r in frames]).ravel())
print('hydraulic lengths')
for name,vs in ranges.items():print(name,min(vs),max(vs))
mesh=[(p/S,n,b,uv,c) for p,n,b,uv,c in mesh]
offset/=S
assert np.abs(np.concatenate(samples)).max()<7.999
vtx=bytearray()
for coord,n,b,uv,c in mesh:
 vtx.extend(struct.pack('<3h3bB2HBB',*np.rint(coord*4096).astype(int),*np.rint(n*127).astype(int),b,*np.rint(uv*65535).astype(int),255 if c in [white,core] else 71 if c==amber else 0,0))
print('vertices',len(mesh),'triangles',len(tris));assert len(mesh)<65536
header=json.dumps(dict(cycleTiles=round(4*122/S*12.5/(32*sqrt(2)),5),names=J,parents=parent,vertices=len(mesh),indices=3*len(tris),clips=clips,durations={n:d for n,_,d in timeline},pinned=True),separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
with gzip.GzipFile('warden/03c-p1.bin','wb',mtime=0) as out:out.write(struct.pack('<I',len(header))+header+vtx+A(tris,dtype='<u2').tobytes()+np.rint(np.concatenate(samples)*4096).astype('<i2').tobytes())
# Exchange GLB. Rigid parts use the same parent transformations as the game.
from scipy.spatial.transform import Rotation
doc={'asset':{'version':'2.0','generator':'First Contact / Warden 03C P1'},'nodes':[],'scenes':[{'nodes':[0]}],'scene':0,'meshes':[],'accessors':[],'bufferViews':[],'animations':[]}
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
png=io.BytesIO();Image.fromarray(atlas).save(png,format='PNG')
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
   if np.abs(val-(offset[j] if key=="translation" else A([0,0,0,1]))).max()<1e-7:continue
   anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=int(j),path=key)))
   anim['samplers'].append(dict(input=times,output=accessor(val,typ),interpolation='LINEAR'))
 doc['animations'].append(anim)
doc['buffers']=[dict(byteLength=len(buf))]
text=json.dumps(doc,separators=(',',':')).encode();text+=b' '*(-len(text)%4)
Path('Warden-03C-P1.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(text)+len(buf),len(text),b'JSON')+text+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
print(len(moves),'motions /',len(J),'nodes')
