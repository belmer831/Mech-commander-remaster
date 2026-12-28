"""Jackal • G2 cabin / G1 turntable. Y up, +Z forward, +X mech left.
Run in a temporary directory with Python 3, numpy, scipy and Pillow.
Copy jackal/g2.bin and jackal/g2.webp to public/jackal/ after rebuilding."""
import numpy as np, struct,json,gzip,os,io
from math import *
from PIL import Image
from pathlib import Path
A=np.array
def unit(v):return v/np.linalg.norm(v)
def rx(q):return A([[1,0,0],[0,cos(q),-sin(q)],[0,sin(q),cos(q)]])
def ry(q):return A([[cos(q),0,sin(q)],[0,1,0],[-sin(q),0,cos(q)]])
def rz(q):return A([[cos(q),-sin(q),0],[sin(q),cos(q),0],[0,0,1]])
# Warm ceramic, signal oxide, cast metals, heat fins, amber optics.
sand,lt,shade,red,oxide,gun,black,steel,bronze,rim,amber,gold,core,white,grip,tan=range(16)
swatches='e5b98b f7d8aa bc855d b83b25 88271e 473d39 1d191d 6d6055 946038 d39c65 ffb20d e08a1c ffe922 fffdd1 302829 a8734b'.split()
# Deterministic synthetic swatches for the local UV atlas.
rng=np.random.default_rng(174)
T=256; atlas=np.zeros((T*4,T*4,3),dtype='uint8')
for i,c in enumerate(swatches):
 color=A(list(bytes.fromhex(c)))
 noise=rng.normal(0,2.9,(T,T))
 if i in (10,12,13):noise*=0
 else:
  noise+=rng.normal(0,1.6,(32,32)).repeat(8,0).repeat(8,1)
  for _ in range(260):
   u,v=rng.integers(T,size=2);n=rng.integers(1,5)
   noise[u,v:v+n]-=rng.uniform(6,36);noise[u+1:u+2,v:v+n]+=12
 atlas[(i//4)*T:(i//4+1)*T,(i%4)*T:(i%4+1)*T]=np.clip(color+noise[:,:,None],0,255)
os.makedirs('jackal',exist_ok=True)
Image.fromarray(atlas).save('jackal/g2.webp',quality=94,method=6)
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
def pin(x,y,z,r,l,side):
 tube([x,y,z],r,l,gun)
 for k,h,c in [(.87,.024,bronze),(.65,.05,grip),(.55,.068,steel),(.34,.086,rim)]:
  tube([x+side*(l/2+h),y,z],r*k,.04,c,n=12)
# A centered collar carries all the rotating mass. The hip axle has no fork.
hip=3.62;ky=2.50;ay=.49;kz=-1.29;az=.04;eye=4.58
joint('Jackal_Root',None,[0,0,0]);joint('Pelvis',J[0],[0,hip,0])
loft([[[x,y+hip,z] for z,y in ring(d,h,.044)] for x,d,h in [(-.92,.53,.4),(-.54,.36,.23),(.54,.36,.23),(.92,.53,.4)]],bronze)
box([0,hip,.18],[1.22,.105,.06],grip,.015)
for y,r,h,c in [(3.78,.58,.14,gun),(3.87,.53,.095,rim),(3.98,.445,.16,black)]:tube([0,y,0],r,h,c,1,24)
joint('Torso_Yaw','Pelvis',[0,3.99,0])
tube([0,4.055,0],.495,.14,steel,1,24)
tube([0,4.13,0],.57,.1,gun,1,24)
# Cabin and chin. Profile stations run from tail toward visor.
def shell(stations,c):
 loft([[[x,y+(t+a)*.5,z] for x,y in ring(2*w,t-a,min(w*.3,(t-a)*.19))] for z,a,t,w in stations],c)
shell([(-1.68,4.54,5.64,.62),(-1.29,4.31,5.98,.81),(-.18,4.12,5.95,.86),(.57,4.14,5.868,.79),(1.11,4.15,5.541,.75),(1.51,4.18,5.22,.66),(1.78,4.34,4.86,.46)],grip)
shell([(.50,4.19,4.55,.74),(1.25,4.04,4.48,.685),(1.68,4.062,4.45,.565),(1.872,4.32,4.47,.519)],lambda i,j:shade if j in (0,1,7) else sand)
# Wraparound amber sensor under a separate arch.
def arcBand(z,w,y,h,c):
 sections=[]
 for t in np.linspace(-1,1,13):
  d=z-.278*t*t;mid=y+.058*t*t
  sections.append([[w*t,mid+a*h,d+b] for a,b in [(-.5,-.21),(-.5,0),(.5,0),(.5,-.21)]])
 loft(sections,c)
arcBand(1.93,.74,eye,.32,black);arcBand(1.955,.681,eye,.191,amber);arcBand(1.960,.49,eye-.045,.026,core)
arcBand(1.925,.65,4.405,.06,grip)
canopy_start=len(tris)
# Continuous arch plus center stripe. Each ring has the same strip boundaries.
def arch(z,y,w,h):
 return [[w*x,y+a*h,z-.20*x*x*max(0,(z-.8))] for x,a in [(-.96,0),(-1,.27),(-.96,.66),(-.81,.91),(-.54,.99),(-.36,1),(.36,1),(.54,.99),(.81,.91),(.96,.66),(1,.27),(.96,0),(.36,-.015),(-.36,-.015)]]
# Aft fairing: a transverse seam at the break in paint. Twin troughs
# are cut into the longitudinal profiles, with a continuous central rib.
stations=[]
for t in np.linspace(0,1,15):
 z=-.62+3.42*t-.84*t*t;top=6.66-1.788*t*t;h=.678-.518*t**3
 stations.append((z,top-h,.932-.171*t*t,h))
loft([arch(*p) for p in stations],lambda i,j:red if j==5 else shade if j in (0,10,11,12,13,-1) else sand)
p=A(arch(*stations[-1]));face(p[[5,6,12,13]]+[0,0,.006],red,A([0,0,1]))
cap_start=len(tris)
# Thin dark break line where the rear nacelle meets the nose.
loft([arch(-.664,5.99,.91,.63),arch(-.61,5.99,.915,.641)],gun)
# Each section defines the half-breadth, crown height and slot depth.
cap=[(-.65,.931,6.656,0),(-.72,.942,6.664,0),(-.785,.947,6.669,.12),(-.86,.947,6.672,.14),(-1.25,.943,6.669,.14),(-1.54,.93,6.636,.14),(-1.80,.896,6.564,.14),(-2.005,.828,6.449,.13),(-2.13,.765,6.288,.09),(-2.187,.716,6.125,0),(-2.193,.678,6.001,0)]
def capSection(z,w,y,h):
 # Paired runners, inset below a sand lip with bronze bevel
 profile=[(0,0),(.111,0),(.16,-.035*(h/.14)),(.213,-h),(.55,-h-.009),(.61,-.025-.028*(h/.14)),(.676,-.037),(.843,-.092),(.961,-.186),(1,-.283)]
 half=[(w*x,y+dy) for x,dy in profile]
 floor=min(5.967,y-.34)
 return [[x,t,z] for x,t in [(-x,u) for x,u in half[1:][::-1]]+half+[(w*.935,floor),(-w*.935,floor)]]
def capColor(i,j):
 if j<0:return shade
 if j>=18:return shade
 k=min(j,17-j)
 if 1<=i<=8:
  if k==5:return black
  if k in (4,6):return gun
  if k in (3,7):return bronze
 return sand
# cap end faces are split per strip for the concave upper boundary
rr=A([capSection(*row) for row in cap])
loft(rr,capColor,False)
for ix in (0,-1):
 u=rr[ix]
 for j in range(18):
  vl,vr=u[j],u[j+1]
  q=u[-1,1]
  face([vl,vr,[vr[0]*.935,q,vr[2]],[vl[0]*.935,q,vl[2]]],shade,A([0,0,1 if ix==0 else -1]))
# Inner wincenter and curved heel. Its two lateral inset windows sit
# below the channels, with a beveled side wall turning around the tail.
shell([(-2.177,5.481,5.98,.54),(-2.127,5.326,6.056,.655),(-2.00,5.241,6.11,.712),(-1.62,5.154,6.136,.747),(-.695,5.38,6.084,.784)],grip)
def soften(outline,n=2):
 p=A(outline,float)
 for _ in range(n):
  v=np.roll(p,-1,axis=0)
  p=np.stack([.76*p+.24*v,.24*p+.76*v],axis=1).reshape(-1,2)
 return p
def recess(sign,contours,colors,center):
 # Cut a continuous closed annulus between matching profiled contours.
 # culling the inward wall against the window axis keeps the bevel readable.
 for k,(s,t) in enumerate(zip(contours,contours[1:])):
  for i in range(len(s)):
   j=(i+1)%len(s);pts=A([s[i],s[j],t[j],t[i]])
   r=pts.mean(0)-center;r[0]=0
   if k<len(contours)-2:r=-r
   r[0]=sign*.08
   # outward normal on front of annulus, inward down the throat
   rise=(t[i,0]-s[i,0])*sign
   if abs(rise)>.001:r[1:]=(pts.mean(0)-center)[1:]*np.sign(rise)
   else:r[1:]=0
   face(pts,colors[k],r)
 face(contours[-1],black,A([sign,0,0]))
def wall(sign,p,x):return A([[sign*(x(y,z) if callable(x) else x),y,z] for y,z in p])
outside=soften([(5.32,-.68),(5.975,-.635),(6.184,-.77),(6.162,-1.89),(6.045,-2.096),(5.39,-2.103),(5.22,-1.87),(5.22,-.84)])
window=soften([(5.52,-.898),(5.928,-.87),(6.00,-.971),(5.955,-1.814),(5.86,-1.959),(5.49,-1.904),(5.389,-1.75),(5.42,-1.03)])
for side in [-1,1]:
 def taper(y,z):return .958-.208*max(0,-z-1.35)**2
 def skin(p,d):return wall(side,p,lambda y,z:taper(y,z)+d)
 wincenter=A([5.69,-1.42])
 oc=outside.mean(0)
 aa=[skin(oc+1.01*(outside-oc),-.21),skin(outside,-.066),skin(oc+.91*(outside-oc),0),skin(window,0),skin(wincenter+(window-wincenter)*.895,-.045),skin(wincenter+(window-wincenter)*.847,-.115)]
 recess(side,aa,[shade,sand,sand,shade,grip],A([0,5.69,-1.42]))
 for k in range(2):
  box([side*.86,5.56+k*.168,-1.39],[.067,.072,.798],gun,.02,rx(.039))
 # inner rail seen through the negative space in the arch
 loft([[[side*x+u,y+v,z] for u,v in ring(.172,h,.026)] for x,y,z,h in [(.805,5.706,-.685,.237),(.855,5.578,-.25,.247),(.838,5.358,.57,.225),(.762,5.167,1.142,.184),(.657,4.885,1.574,.116)]],lambda i,j:steel if j==4 else gun)
 # Compact return under nose catches the transition to the front light.
 loft([[[side*x+u,y+v,z] for u,v in ring(w,h,.025)] for x,y,z,w,h in [(.632,4.692,1.24,.144,.523),(.665,4.632,1.53,.129,.418),(.661,4.631,1.714,.092,.359)]],grip)
# Twin extractor openings on the curved transom with a central spline.
for side in [-1,1]:
 box([side*.31,5.688,-2.166],[.518,.525,.112],black,.055,rx(-.115))
 for j in range(3):
  box([side*.31,5.531+j*.144,-2.226-j*.014],[.43,.063,.073],steel,.016,rx(.31))
box([0,5.736,-2.205],[.098,.559,.091],shade,.021,rx(-.1))
box([0,5.335,-2.126],[.644,.112,.079],grip,.023)
box([0,5.335,-2.172],[.481,.053,.018],red,.006)
cap_end=len(tris)
# Tail drum and equipment tray
tube([0,4.64,-1.345],.466,1.94,grip,n=24)
for x in [-.78,-.62,.62,.78]:tube([x,4.64,-1.345],.48,.063,steel,n=20)
for z in [-1.24,-1.47]:box([0,4.36,z],[1.61,.13,.11],steel,.026)
box([0,5.079,-1.748],[1.20,.376,.272],gun,.10)
for side in [-1,1]:
 tube([side*.986,4.64,-1.345],.431,.068,bronze,n=20)
 tube([side*1.027,4.64,-1.345],.35,.034,black,n=20)
 for j in range(-2,3):box([side*1.051,4.64+j*.105,-1.345],[.049,.052,.55-.049*j*j],steel,.013)
# Mirrored limbs, independent sockets and sliders
for prefix,sign in [('R_',-1),('L_',1)]:
 X=sign*1.39; tr=lambda x,y,z:[X+sign*x,y,z]
 joint(prefix+'Shoulder','Torso_Yaw',tr(0,5.25,-.29))
 tube(tr(-.51,5.26,-.37),.285,.49,steel)
 box(tr(0,4.94,-.26),[.58,.73,1.12],gun,.11)
 # Side cover with continuous rolled perimeter and inset vent. The
 # aperture is part of the shell itself instead of an applied plaque.
 outline=soften([(4.708,.182),(4.992,.216),(5.011,.609),(5.295,.585),(5.674,.292),(5.952,-.32),(6.008,-1.031),(5.886,-1.441),(5.587,-1.626),(5.088,-1.535),(4.861,-1.356),(4.685,-.495)])
 inset=soften([(4.96,-.078),(5.055,-.006),(5.353,.012),(5.55,-.081),(5.682,-.295),(5.738,-.755),(5.731,-1.085),(5.661,-1.242),(5.558,-1.307),(5.23,-1.31),(5.055,-1.189),(4.94,-.594)])
 ic=A([5.345,-.647]);oc=outline.mean(0)
 def scale(points,mid,r):return mid+(points-mid)*r
 def outer(y,z):
  return 1.865-.045*(z+.59)**2-.057*(y-5.29)**2
 def flank(points,depth):return wall(sign,points,lambda y,z:outer(y,z)+depth)
 loops=[wall(sign,scale(outline,oc,.82),.965),wall(sign,scale(outline,oc,.953),1.05),wall(sign,outline,1.205),wall(sign,outline,1.610),flank(scale(outline,oc,.956),-.076),flank(scale(outline,oc,.868),0),flank(inset,0),flank(scale(inset,ic,.919),-.033),flank(scale(inset,ic,.863),-.133)]
 recess(sign,loops,[shade,sand,sand,sand,sand,sand,tan,grip],A([0,ic[0],ic[1]]))
 face(loops[0],shade,A([-sign,0,0]))
 for i in range(-2,3):
  y=5.334+i*.115;z1=-1.205+.024*abs(i);z2=-.447
  box([sign*1.761,y,(z1+z2)/2],[.086,.055,z2-z1],steel,.013,rx(.047))
 for r,x,c,L in [(.291,1.755,black,.084),(.253,1.797,bronze,.078),(.214,1.842,rim,.047),(.156,1.859,grip,.046),(.123,1.89,bronze,.052)]:
  tube([sign*x,5.327,-.347],r,L,c,n=20)
 # Tail-facing inset lamp follows the rolled flank.
 box(tr(.008,5.36,-1.579),[.433,.155,.102],grip,.026,rx(-.034))
 box(tr(.008,5.36,-1.637),[.329,.072,.023],oxide,.008,rx(-.034))
 joint(prefix+'Weapon_Hardpoint',prefix+'Shoulder',tr(0,eye,.27))
 box(tr(0,4.793,.24),[.37,.41,.54],steel,.06)
 tube(tr(0,4.766,.285),.154,.662,gun)
 joint(prefix+'Laser',prefix+'Weapon_Hardpoint',tr(0,eye,.38))
 box(tr(0,eye,.499),[.518,.467,1.01],red,.07)
 box(tr(0,eye+.187,.486),[.476,.132,.96],sand,.042)
 for j in range(3):box(tr(.259,eye,.421+j*.161),[.021,.239,.067],black,.006,rx(.365))
 box(tr(0,eye,1.558),[.393,.364,1.19],grip,.052)
 box(tr(.199,eye-.043,1.577),[.026,.082,.852],black,.008)
 box(tr(.211,eye-.043,1.911),[.018,.047,.158],lt,.004)
 for z,d,w,c in [(2.233,.286,.485,gun),(2.388,.056,.417,steel),(2.423,.047,.344,black),(2.456,.024,.262,core),(2.474,.014,.147,white)]:
  box(tr(0,eye,z),[w,w,d],c,min(.042,d*.25))
 joint(prefix+'Muzzle',prefix+'Laser',tr(0,eye,2.486))
 x=sign*1.03;H=A([x,hip,0]);K=A([x,ky,kz]);F=A([x,ay,az])
 joint(prefix+'Hip','Pelvis',H)
 link(H,K,.47,.49,gun,.057)
 pin(x,hip,0,.367,.59,sign)
 joint(prefix+'Knee',prefix+'Hip',K)
 link(K,F,.45,.444,gun,.052)
 pin(x,ky,kz,.321,.542,sign)
 tube([x-sign*.278,ky,kz],.201,.028,steel,n=12)
 # service channels on outer spars
 for vi,vj in [(H,K),(K,F)]:
  off=A([sign*(.235 if vi is H else .225),0,0])
  link(vi+.32*(vj-vi)+off,vi+.66*(vj-vi)+off,.016,.064,grip,.004)
 v=unit(F-K);f=A([0,v[2],-v[1]])
 def shin(a,d,r,w,h,c,bev=.025):link(K+(F-K)*a+f*r,K+(F-K)*d+f*r,w,h,c,bev)
 shin(.09,.912,.215,.25,.144,black)
 shin(.42,.90,.282,.147,.119,gold)
 shin(.095,.582,.29,.477,.178,sand,.046)
 for j in [.187,.485]:shin(j,j+.061,.383,.212,.021,shade,.006)
 shin(.847,.98,.204,.445,.22,sand,.04)
 joint(prefix+'Ankle',prefix+'Knee',F)
 tube(F,.215,.49,steel)
 tube(F,.139,.523,grip)
 tube(F,.10,.546,bronze,n=12)
 box([x,.245,-.024],[.886,.482,.791],gun,.093)
 box([x,.078,-.037],[.921,.15,.856],black,.036)
 for k in [-1,1]:
  fx=x+.249*k
  box([fx,.083,.657],[.445,.152,.933],grip,.032)
  loft([[[fx+u,y+t,z] for u,y in ring(w,h,.07)] for z,w,h,t in [(.205,.414,.253,.277),(.382,.455,.441,.34),(.723,.452,.368,.306),(1.039,.426,.217,.232),(1.113,.374,.116,.195)]],sand)
# Animated hierarchy. Solve both knees against alternating planted foot targets.
origin=np.array(O); offset=origin.copy()
for i,p in enumerate(parent):
 if p>=0:offset[i]-=origin[p]

# Two footfalls per cycle. Match the light chassis scale and the isometric
# tile projection so that the planted sole travels exactly with the floor.
cycle_tiles=1.31
travel=cycle_tiles*32*sqrt(2)/(12.5*.85)
support=26/48  # two keys of double support after each touchdown
def ease(t):
 t=max(0,min(1,t))
 return t*t*(3-2*t)

def stride_path(phase,direction,injured):
 # Add one full stride in world space during recovery. Velocity and
 # acceleration vanish at both ends, including across the loop seam.
 s=max(0,(phase-support)/(1-support))
 reach=s**3*(10+s*(-15+6*s))
 along=direction*travel*(support/2-phase+reach)
 # Heel up first, tuck the split toes under the chassis, then show
 # the underside of the boot as the leg reaches for the next plant.
 arc=ease(s/.41)*ease((1-s)/.59)
 lift=arc*(.33 if injured else .88)
 pitch=direction*lift*(.56-1.04*ease((s-.30)/.405))
 return along,lift,pitch

def pose(name,t):
 r=np.tile(np.eye(3),(len(J),1,1));o=offset.copy();u=2*pi*t
 walk=name in ('Patrol','Reverse','Start','Stop') or 'Limp_' in name
 pivot=name in ('Pivot_Left','Pivot_Right')
 p=J.index('Pelvis');a=J.index('Torso_Yaw')
 if walk:
  stride=ease(t) if name=='Start' else ease(1-t) if name=='Stop' else 1
  direction=-1 if name.startswith('Reverse') else 1
  # Catch the weight just after contact, then drive out of the crouch.
  # The cabin follows the loaded hip with a slight delay.
  load=cos(2*u-.70)
  shift=-sin(u-.14)
  o[p]+=stride*A([.16*shift,-.145-.186*load,direction*(.08-.054*sin(2*u))])
  o[a,1]+=.036*load*stride
  pitch=(.095+.035*cos(2*u-1.05))*stride*direction
  r[a]=rz(-.044*shift*stride)@rx(pitch)
 elif pivot:
  o[p,1]-=.065+.104*cos(2*u)
  o[a,1]+=.029*cos(2*u)
  r[a]=ry(.042*sin(u))@rx(.028)
 elif name in ('Laser_Left','Laser_Right'):
  right=name.endswith('Right');j=J.index(('R_' if right else 'L_')+'Laser')
  o[j,2]-=.174*min(1,t*6)*(.5+.5*cos(pi*max(0,(t-.19)/.81)))
 elif name in ('Loss_Left','Loss_Right'):
  # Detached arm in the impact frame, with a short ballistic arc and one bounce.
  sign=1 if name=='Loss_Left' else -1
  shoulder=J.index(('L_' if sign>0 else 'R_')+'Shoulder')
  phase=min(1,t/.82)
  bounce=max(0,(t-.82)/.18)
  o[shoulder,0]+=sign*1.46*(1-(1-t)**2)
  o[shoulder,1]+=1.22*phase-5.99*phase**2+.44*bounce*(1-bounce)
  o[shoulder,2]-=.73*phase
  r[shoulder]=ry(sign*.71*phase)@rz(sign*1.57*phase)
 elif name=='Hangar':r[a]=ry(.64*sin(u));o[p,1]+=.034*sin(2*u)
 elif name in ['Shutdown','Collapse','Restart','Power_Up']:
  if name in ('Restart','Power_Up'):t=1-t
  k=(1-cos(t*pi))*.5;o[p,1]-=(1.68 if name=='Collapse' else .48)*k;r[a]=rx(.385*k)
 elif name.startswith('Hit_'):
  k=.132*sin(t*2*pi)*exp(-t*3);r[a]={'Left':rz(-k),'Right':rz(k),'Front':rx(-k),'Rear':rx(k)}[name[4:]]
 else:o[p,1]+=.035*sin(u)
 for prefix,sg in [('R_',-1),('L_',1)]:
  h,k,f=[J.index(prefix+x) for x in ('Hip','Knee','Ankle')]
  v,w=offset[k],offset[f];l1,l2=np.linalg.norm(v),np.linalg.norm(w);target=origin[f]-origin[h]-(o[p]-offset[p])
  ph=(t+(.5 if sg>0 else 0))%1
  toe=0
  if walk:
   injured=name.endswith('Limp_Left' if sg>0 else 'Limp_Right')
   along,lift,toe=stride_path(ph,direction,injured)
   target+=stride*A([0,lift,along])
   toe*=stride
   # Stabilize the guns as the cabin dips. Keep the laser slide free
   # for the runtime recoil layer and the turret free for live aiming.
   r[J.index(prefix+'Shoulder')]=rx(-pitch)
  elif pivot:
   span=.79*sg*(.67 if name.endswith('Right') else -.67)
   if ph<.5:target[2]+=span*(1-4*ph)
   else:
    s=2*ph-1;target[2]+=span*(-1-2*s+12*s*s-8*s**3)
    target[1]+=.43*sin(pi*s)**2
  # Tilt the leg plane from the hip pin to the ankle, solve the two
  # links in that plane, then undo the tilt before pitching the boot.
  plane=rz(atan2(target[0],-target[1]))
  local=plane.T@target
  d=np.linalg.norm(local);ang=lambda v:atan2(-v[2],-v[1])
  q=ang(local)+acos(np.clip((d*d+l1*l1-l2*l2)/(2*d*l1),-1,1))-ang(v)
  b=ang(local-rx(q)@v)-ang(w)
  r[h]=plane@rx(q);r[k]=rx(b-q);r[f]=rx(-b)@plane.T@rx(toe)
  assert np.linalg.norm(r[h]@v+r[h]@r[k]@w-target)<.0001
 return o,r
def mat(o,r):return np.concatenate([r.transpose(0,2,1).reshape(-1,9),o],axis=1)
clips={};samples=[mat(offset,np.tile(np.eye(3),(len(J),1,1))).ravel()]
moves={}
for name,count,dur in [('Ready',49,2),('Patrol',49,.79),('Hangar',121,5),('Laser_Left',13,.31),('Laser_Right',13,.31),('Reverse',49,1),('Pivot_Left',37,.88),('Pivot_Right',37,.88),('Start',49,1),('Stop',49,1),('Limp_Left',49,1),('Limp_Right',49,1),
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
print('arch',canopy_start,cap_start-canopy_start,'aft',cap_start,cap_end-cap_start)
for j,name in enumerate(J):
 ids=[k for k,q in enumerate(tris) if mesh[q[0]][2]==j]
 if ids:
  assert ids[-1]-ids[0]+1==len(ids)
  print(name,ids[0],len(ids))
print('vertices',len(mesh),'triangles',len(tris));assert len(mesh)<65536
header=json.dumps(dict(cycleTiles=cycle_tiles,names=J,parents=parent,vertices=len(mesh),indices=3*len(tris),clips=clips),separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
with gzip.GzipFile('jackal/g2.bin','wb',mtime=0) as out:out.write(struct.pack('<I',len(header))+header+vtx+A(tris,dtype='<u2').tobytes()+np.rint(np.concatenate(samples)*4096).astype('<i2').tobytes())
# Exchange GLB. Rigid parts use the same parent transformations as the game.
from scipy.spatial.transform import Rotation
doc={'asset':{'version':'2.0','generator':'First Contact / Jackal G2'},'nodes':[],'scenes':[{'nodes':[0]}],'scene':0,'meshes':[],'accessors':[],'bufferViews':[],'animations':[]}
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
   if np.abs(val-val[0]).max()<1e-7:continue
   anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=int(j),path=key)))
   anim['samplers'].append(dict(input=times,output=accessor(val,typ),interpolation='LINEAR'))
 doc['animations'].append(anim)
doc['buffers']=[dict(byteLength=len(buf))]
text=json.dumps(doc,separators=(',',':')).encode();text+=b' '*(-len(text)%4)
Path('Jackal-G2.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(text)+len(buf),len(text),b'JSON')+text+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
print(len(moves),'motions /',len(J),'nodes')
