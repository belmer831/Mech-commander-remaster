"""Warlord W1I cockpit & chassis, W1A equipment. Run with Blender 4.3.
Blender coordinates: X starboard, Y forward, Z up. All stations use model units.
"""
from math import sin, cos, pi, sqrt
from mathutils import Matrix as M, Vector as V, Euler
from pathlib import Path
import gzip, json, os, struct
import bpy, bmesh
import numpy as np

rig = Path(__file__).resolve().parents[1] / 'rig'
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.name = title = 'Warlord • W1I / W1A'
S.render.fps = 36
paint_code = 'First Contact'
filename, asset, assets, out = 'Warlord-W1', 'w1', './', '.'
labels = ['Sand','Lip','Shadow','Oxide','Primer','Iron','Recess','Steel',
          'Bushing','Chrome','Amber','Optic','Glass','Rubber','Rivet','Ceramic']
sand,lip,shade,red,rust,gun,dark,steel,bronze,rod,amber,hot,glass,rubber,bolt,trim = range(16)
colors = 'e1b586 f3d3a5 b27a53 bf4026 822820 4c4039 18161b 7b6b5e 967353 b69876 de6c04 ffa614 723411 302828 855b3b d09b6c'.split()

def shared(file):
    path = rig/file
    exec(compile(path.read_text(),str(path),'exec'),globals())

shared('geometry.py')
# A station defines a cross section through a folded plate, front to back.
def plate(b,n,x,w,profile,m=sand,edge=.025):
    return loft(b,n,[[(x+dx,y,z) for y,z in profile] for dx in (-w/2,w/2)],m,edge)

def rivets(b,xs,y,z,r=.04):
    for x in xs:
        pin(b,'Recessed fastener',(x,y,z),r,.026,bolt,1,8)
        pin(b,'Bolt',(x,y+.012,z),r*.58,.025,steel,1,6)

def ease(t):
    t=max(0,min(1,t))
    return t*t*(3-2*t)

def roundel(b,n,x,y,z,r,d,c,s=16):
    pin(b,n,(x,y,z),r,d,c,1,s)

root=bone('Warlord_Root')
hip_z, axle, ankle_z = 3.26,1.71,.51
pelvis=bone('Pelvis',root,(0,0,hip_z))
shell(pelvis,'Transaxle',0,[(-.72,3.17,2.87,.56,.12),(-.39,3.19,3.04,.81,.13),
      (.33,3.19,3.02,.8,.14),(.69,3.17,2.36,.53,.1)],gun)
pin(pelvis,'Hip spindle',(0,0,hip_z),.36,3.18,rubber)
# Central reduction gear visible between the two upper links.
pin(pelvis,'Differential',(0,.28,3.083),.485,1.322,gun)
for x in [-.572,.572]:
    pin(pelvis,'Hub collar',(x,.28,3.083),.506,.162,rubber)
    pin(pelvis,'Seal ring',(x*1.24,.28,3.083),.444,.092,steel)
for z,r,c,h in [(3.54,.92,rubber,.22),(3.65,.86,bronze,.1),(3.72,.83,dark,.13)]:
    pin(pelvis,'Traverse race',(0,0,z),r,h,c,2,24)
body=bone('Torso_Yaw',pelvis,(0,0,3.74))
pin(body,'Ring gear',(0,0,3.81),.91,.16,gun,2,24)
shell(body,'Pressure hull',0,[(-1.63,4.53,1.78,1.35,.18),(-1.19,4.57,2.26,1.76,.18),
      (.52,4.51,2.2,1.68,.22),(1.56,4.12,1.92,1.29,.18),(1.98,4.09,1.5,.97,.14)],rubber,.03)
# Working mounts stay with the pressure hull even if the armor is stripped.
for s in (-1,1):
    pin(body,'Trunnion',(1.29*s,.25,4.43),.47,.94,steel)
    pin(body,'Seat',(1.17*s,.25,4.43),.53,.24,gun)
    box(body,'Power trunk',(1.28*s,-.92,4.2),(.62,1.28,.71),rubber,.09)
    box(body,'Rear bumper',(.86*s,-1.75,3.86),(.85,.47,.25),trim,.045)
box(body,'Pack frame',(0,-1.63,4.43),(2.7,.91,1.25),gun,.12)
box(body,'Service hatch',(0,-2.088,4.38),(1.37,.14,.91),steel,.06)
box(body,'Access recess',(0,-2.16,4.415),(1.12,.05,.64),rubber,.025)
for i in range(4):
    box(body,'Cooler vane',(0,-2.193,4.20+.14*i),(1,.092,.058),steel,.013,(.23,0,0))
for s in (-1,1):
    box(body,'Tail housing',(s*1,-2.105,4.34),(.43,.21,.55),rubber,.041)
    box(body,'Tail lamp',(s*1,-2.224,4.43),(.315,.05,.108),red,.02)
    box(body,'Latch',(s*1,-2.183,4.17),(.23,.08,.078),rod,.01)

# W1I's short, unstriped lower plate and deeply inset amber slit.
chin=bone('Cabin',body,(0,1.69,4.1))
shell(chin,'Lower sill',0,[(.56,3.92,1.88,.71,.15),(1.54,3.79,1.72,.66,.14),
      (2.02,3.79,1.54,.6,.095),(2.16,3.835,1.34,.47,.06)],sand,.028)
rivets(chin,[-.505,.505],2.16,3.865,.052)
shell(chin,'Sight hood',0,[(1.8,4.22,1.62,.65,.18),(2.12,4.232,1.34,.51,.11)],dark)
shell(chin,'Laminated glass',0,[(2.10,4.28,1.1,.394,.086),(2.15,4.28,1,.303,.058)],glass,.008)
shell(chin,'Amber lens',0,[(2.145,4.269,.968,.253,.04),(2.167,4.269,.88,.185,.025)],amber,.008)
box(chin,'Lens highlight',(0,2.18,4.218),(.79,.017,.04),hot,.004)

# A continuous stripe follows each of the three distinct roof slopes.
roof=bone('Roof',body,(0,0,5.05))
stations=[(-.656,5.58,4.71,2.13),(-.20,5.56,4.71,2.14),
          (1.12,5.21,4.55,2.04),(2.23,4.72,4.4,1.77)]
def hood(p,q):
    a,b=V(p).lerp(V(q),.008),V(q).lerp(V(p),.008)
    def loop(line):
        y,t,f,w=line
        k=w/2
        return [(x,y,z) for x,z in [(-k+.075,t),(k-.075,t),(k,t-.075),(k,f-.084),
                (k-.13,f-.084),(k-.16,f),(-k+.16,f),(-k+.13,f-.084),(-k,f-.084),(-k,t-.075)]]
    loft(roof,'Folded roof',[loop(a),loop(b)],sand,.016)
    loft(roof,'Oxide stripe',[[(x,y,z+dz) for x,dz in [(-.32,-.027),(.32,-.027),(.32,.006),(-.32,.006)]]
                          for y,z,_,_ in (a,b)],red)
for p,q in zip(stations,stations[1:]): hood(p,q)
box(roof,'Stripe return',(0,2.228,4.555),(.64,.03,.30),red,.006)
# Twin aft-leaning ventilation stacks. Open frames and inset louvres on
# both faces keep the silhouette readable when the player flanks the boss.
for s,p in [(1,'R_'),(-1,'L_')]:
    x=s*.69
    stack=bone(p+'Stack',body,(x,-1.4,5.15))
    section=[(-2.09,4.85),(-.59,4.92),(-1.13,6.56),(-1.97,6.56),(-2.21,5.07)]
    plate(stack,'Intake core',x,1.03,section,dark,.046)
    for k in (-1,1):
        plate(stack,'Folded shroud',x+k*.566,.14,[(-2.12,4.83),(-.62,4.87),(-1.02,6.59),
            (-1.12,6.67),(-2.08,6.67),(-2.33,5.06)],gun,.024)
        box(stack,'Crown side',(x+k*.392,-1.57,6.617),(.29,1.03,.117),steel,.022)
    for y in (-1.165,-1.975):
        box(stack,'Crown lip',(x,y,6.608),(1.12,.238,.135),steel,.025)
    for k in range(2):
        box(stack,'Crown vent',(x,-1.45-k*.23,6.573),(.51,.048,.04),gun,.009)
    for i in range(6):
        z=5.22+i*.211
        box(stack,'Intake louvre',(x,-.645-.068*i,z),(.976,.141,.096),gun,.013,(.23,0,0))
        box(stack,'Exhaust louvre',(x,-2.215+.033*i,z),(.953,.157,.11),steel,.014,(-.24,0,0))
    box(stack,'Aft rim',(x,-2.124,6.49),(1.02,.122,.154),gun,.02)
    for i in range(3):
        box(stack,'Side slot',(x+s*.638,-1.62,5.78+.225*i),(.028,.65,.087),dark,.005)

# Pilot's right. W1A's angular sloping gun shield, not a hanging arm.
arm=bone('R_Shoulder',body,(1.54,.1,4.36))
shell(arm,'Recoil carriage',1.87,[(-1.54,4.48,.96,.91,.13),(-.99,4.49,1.33,1.37,.17),
      (.82,4.4,1.26,1.22,.16),(1.55,4.18,1.05,.88,.105)],gun,.045)
plate(arm,'Mantlet',1.90,1.452,[(-1.43,4.53),(-1.27,5.31),(.56,5.36),(1.47,5.09),
      (2.04,4.67),(2.05,4.45),(1.88,4.43),(1.28,4.69),(.25,4.858),(-1.2,4.51)],sand,.046)
plate(arm,'Raised top rail',1.89,.943,[(-1.42,5.17),(-1.18,5.54),(.38,5.57),
      (.796,5.407),(.99,5.211),(.472,5.24)],sand,.036)
box(arm,'Service slot',(1.89,.888,5.32),(.555,.04,.098),rubber,.014,(.775,0,0))
box(arm,'Grip',(1.89,.26,5.563),(.51,.064,.023),shade,.005)
pin(arm,'Gun pivot',(2.49,.14,4.48),.385,.17,rubber)
pin(arm,'Traverse cap',(2.584,.14,4.48),.286,.057,steel)
pin(arm,'Hex bolt',(2.62,.14,4.48),.149,.048,gun,0,6)
box(arm,'Breech cover',(1.91,-1.495,4.67),(1.03,.256,1.01),sand,.065)
for i in range(3):
    box(arm,'Breech slot',(1.91,-1.63,4.38+.2*i),(.675,.04,.065),rubber,.008)
mount=bone('R_Weapon_Hardpoint',arm,(1.85,.26,4.02))
shell(mount,'Recoil block',1.85,[(.4,4.02,.81,.82,.08),(1.61,4.02,.89,.88,.09),
      (2.04,4.02,.85,.84,.09),(2.11,4.02,.76,.77,.05)],steel,.025)
box(mount,'Barrel recess',(1.85,2.11,4.02),(.648,.05,.639),rubber,.032)
box(mount,'Receiver inset',(2.294,1.679,4.02),(.022,.479,.391),gun,.005)
roundel(mount,'Sliding collar',1.85,2.21,4.02,.316,.25,gun)
roundel(mount,'Collar band',1.85,2.31,4.02,.307,.095,bronze)
cannon=bone('R_Cannon',mount,(1.85,2.14,4.02))
roundel(cannon,'Autocannon',1.85,2.49,4.02,.251,1.226,steel)
# Hollow muzzle with a recessed bore and a machined rim.
def bore(y,r):
    return [(1.85+r*cos(i*pi/10),y,4.02+r*sin(i*pi/10)) for i in range(20)]
rings=[bore(3.073,.25),bore(3.48,.25),bore(3.5,.228),bore(3.5,.178),bore(3.462,.155),bore(3.12,.155)]
def sleeve(n,outer,inner,c):
    rows=outer+inner
    faces=[]
    for k in range(len(rows)):
        a,b=k*20,((k+1)%len(rows))*20
        for i in range(20):
            j=(i+1)%20
            faces.append([a+i,a+j,b+j,b+i])
    geo(cannon,n,sum(rows,[]),faces,c)
sleeve('Outer tube',rings[:2],[bore(3.48,.195),bore(3.073,.195)],steel)
sleeve('Bore wall',[bore(3.081,.2),bore(3.48,.2)],rings[4:],dark)
sleeve('Machined rim',rings[1:4],[bore(3.48,.16)],rod)
roundel(cannon,'Bore floor',1.85,3.115,4.02,.18,.02,dark)
bone('R_Muzzle',cannon,(1.85,3.5,4.02))

# The four live cells are bolted to the torso. The left arm is the separate
# outer armor shell and lower service cradle, so its loss never disarms SRM4.
left=bone('L_Shoulder',body,(-1.74,.22,4.52))
plate(left,'Launcher roof',-1.993,1.612,[(-1.47,5.08),(-1.43,5.395),(-1.21,5.51),
      (.98,5.53),(1.42,5.382),(1.45,5.22),(.95,5.281),(-1.18,5.26)],sand,.025)
shell(left,'Outboard shield',-2.696,[(-1.58,4.69,.54,1.31,.12),(-1.24,4.69,.7,1.625,.155),
      (1.12,4.71,.72,1.572,.146),(1.43,4.68,.642,1.38,.13)],sand,.027)
box(left,'Outer channel',(-3.056,-.026,5.167),(.037,2.153,.124),gun,.015)
box(left,'Channel return',(-3.073,-.026,5.122),(.023,2.1,.018),trim,.004)
box(left,'Access slot',(-2.56,1.443,4.65),(.064,.024,.39),gun,.008)
box(left,'Rear shield',(-1.948,-1.444,4.721),(1.42,.369,1.431),sand,.092)
for yy in (-1.03,.94):
    for zz in (4.214,4.913):
        pin(left,'Service bolt',(-3.057,yy,zz),.045,.022,bolt,0,8)
box(left,'Magazine recess',(-1.939,-1.633,4.72),(1.032,.061,.834),gun,.066)
for k in range(2):
    box(left,'Magazine latch',(-1.943,-1.687,4.519+.4*k),(.775,.105,.129),steel,.02)
box(left,'Hinge',(-1.981,.19,3.98),(.84,1.84,.51),gun,.073)
plate(left,'Lower guard',-2.09,.924,[(-.89,3.54),(-.81,3.945),(.76,4.032),
      (1.59,3.594),(1.57,3.413),(1.19,3.34),(-.645,3.356)],sand,.036)
bay=bone('Missile_Bay',body,(-1.84,.01,4.625))
shell(bay,'Launch cassette',-1.82,[(-1.32,4.635,1.28,1.245,.11),(1.57,4.635,1.28,1.245,.112)],gun)
shell(bay,'Launch bezel',-1.82,[(1.27,4.638,1.335,1.29,.13),(1.58,4.638,1.29,1.251,.129),
      (1.66,4.638,1.15,1.133,.11)],sand,.018)
shell(bay,'Launch face',-1.82,[(1.65,4.638,1.02,1.03,.095),(1.688,4.638,.994,1,.092)],rubber,.01)
cells=[(-1.82+dx,4.637+dz) for dx,dz in [(-.231,.227),(.231,-.227),(.231,.227),(-.231,-.227)]]
for x,z in cells:
    roundel(bay,'Tube',x,1.697,z,.207,.045,dark)
for i,(x,z) in enumerate(cells):
    cap=bone('Cell'+str(i),bay,(x,1.737,z))
    roundel(cap,'Round',x,1.74,z,.164,.083,bronze)
    roundel(cap,'Cap',x,1.782,z,.137,.02,rod)

# Load-bearing double links and broad, flat split-toe boots.
legs=[]
for s,p in [(1,'R_'),(-1,'L_')]:
    x=s*axle
    H,K,F=V((s*1.38,0,hip_z)),V((s*1.53,.956,1.962)),V((x,-.12,ankle_z))
    hip=bone(p+'Hip',pelvis,H)
    pin(hip,'Hip pivot',H,.443,.883,rubber)
    bar(hip,'Upper spar',H,K,.818,.786,gun,.064)
    # Thigh side plates bridge the hip and knee castings.
    plate(hip,'Thigh frame',s*1.827,.204,[(-.203,3.09),(.17,3.435),(1.04,2.348),
         (1.13,2.006),(.667,1.896),(.355,2.14)],rubber,.032)
    pin(hip,'Hip hub',(s*1.83,.015,hip_z),.398,.136,steel)
    pin(hip,'Bearing',(s*1.92,.015,hip_z),.299,.071,gun)
    knee=bone(p+'Knee',hip,K)
    bar(knee,'Lower strut',K,F,.737,.704,rubber,.069)
    plate(knee,'Slide rail',s*1.64,.384,[(.01,.64),(.56,.904),(1.036,1.534),
        (.917,1.8),(.609,1.717),(-.069,.781)],gun,.021)
    # Narrow hydraulic return line nested in the back of each shin.
    pin_line=V((-.14*s,-.299,.226))
    tube(knee,'Return sleeve',K.lerp(F,.13)+pin_line,K.lerp(F,.544)+pin_line,.111,steel)
    tube(knee,'Return rod',K.lerp(F,.5)+pin_line,K.lerp(F,.893)+pin_line,.07,rod)
    pin(knee,'Knuckle',K,.47,1.133,gun)
    for r,d,c in [(.447,2.092,rubber),(.36,2.124,steel),(.301,2.162,gun),(.216,2.191,rubber)]:
        pin(knee,'Knee bearing',(s*d,K.y,K.z),r,.064,c)
    # Outboard cheek and a squared, forward projecting knee block.
    shell(knee,'Knee block',K.x,[(.64,2.111,1.026,1.072,.068),(1.026,2.116,1.132,1.161,.082),
          (1.722,1.897,1.091,.82,.055)],sand,.041)
    rivets(knee,[K.x-.365,K.x+.365],1.724,1.638,.035)
    plate(knee,'Ankle guard',s*1.991,.307,[(-.492,.525),(-.421,1.092),(.346,1.522),
          (.631,1.443),(.69,1.14),(.237,.69),(-.127,.79),(-.298,.498)],sand,.03)
    pin(knee,'Lower pivot recess',(s*2.141,.286,1.252),.091,.033,bolt)
    pin(knee,'Lower pivot cap',(s*2.164,.286,1.252),.062,.036,steel,0,8)
    foot=bone(p+'Ankle',knee,F)
    pin(foot,'Ankle spindle',F,.262,.872,steel)
    box(foot,'Ankle deck',(x,-.143,.364),(1.397,1.144,.58),gun,.08)
    box(foot,'Ankle bridge',(x,.362,.523),(1.181,.31,.254),steel,.045)
    box(foot,'Heel tread',(x,-.701,.087),(1.447,.895,.174),rubber,.037)
    shell(foot,'Heel',x,[(-1.09,.276,1.393,.31,.038),(-.884,.385,1.421,.531,.068),
          (-.492,.38,1.393,.52,.069)],shade,.02)
    for k in (-1,1):
        tx=x+.432*k
        box(foot,'Toe tread',(tx,.779,.076),(.788,1.366,.152),rubber,.031)
        shell(foot,'Toe cap',tx,[(.17,.308,.741,.35,.049),(.409,.409,.775,.553,.063),
              (.695,.393,.762,.532,.049),(1.339,.272,.736,.292,.047),
              (1.438,.218,.677,.171,.031)],sand,.017)
    legs.append((s,p,H,K,F))

base={n:objs[n].location.copy() for n in names}
def rotate(axis,a): return M.Rotation(a,4,axis)
def place(n,delta=(0,0,0),r=None):
    return M.Translation(base[n]+V(delta)) @ (r if r is not None else M.Identity(4))

def links(h,f,l1,l2):
    delta=f-h
    axis=delta.normalized()
    lateral=axis.cross(V((0,1,0))).normalized()
    forward=lateral.cross(axis)
    d=delta.length
    a=(l1*l1-l2*l2+d*d)/(2*d)
    assert abs(l1-l2)<d<l1+l2,(d,l1+l2)
    k=h+axis*a+forward*sqrt(l1*l1-a*a)
    def frame(span):
        z=-span.normalized()
        return M((lateral,z.cross(lateral),z)).transposed().to_4x4()
    return frame(k-h),frame(f-k)

def solve(fr,p,h,k,f,shift,step,shoe):
    lengths=((k-h).length,(f-k).length)
    u,v=links(h,f,*lengths)
    a,b=links(h+shift,f+step,*lengths)
    thigh=a@u.transposed()
    shin=b@v.transposed()
    fr[p+'Hip']=place(p+'Hip',r=thigh)
    fr[p+'Knee']=place(p+'Knee',r=thigh.transposed()@shin)
    fr[p+'Ankle']=place(p+'Ankle',r=shin.transposed()@shoe)

cycle_tiles=1.32
travel=cycle_tiles*32*sqrt(2)/(12.5*1.18)
support=35/60

def pivot_step(t,s,turn):
    # Four short steps. Hold each planted ankle fixed in world space,
    # absorbing the yaw applied to the root by the game.
    u=min(3,int(4*t))
    moving=(u%2==0)==(s==1)
    a=max(0,u-1) if moving else u
    end=min(u+1,4)
    phase=4*t-u if moving else 0
    z=turn*pi/2
    return (t-(a+(end-a)*ease(phase))*.25)*z, .48*sin(pi*phase)**2

def pose(name,t):
    fr={n:place(n) for n in names}
    shift=V((0,0,0))
    phase=2*pi*t
    tilt=roll=0
    walk=name in ('Patrol','Reverse') or 'Limp_' in name
    pivot=name.startswith('Pivot')
    direction=-1 if name.startswith('Reverse') else 1
    if walk:
        load=cos(phase*2-.84)
        shift=V((.164*sin(phase-.23),direction*(.055-.069*sin(phase*2)),-.104-.151*load))
        tilt=-direction*(.046+.028*cos(phase*2-1.09))
        roll=.034*sin(phase-.44)
    elif pivot:
        shift.z=-.062-.056*cos(phase*4)
    elif name=='Ready':
        shift.z=.023*sin(phase)
    elif name in ('Shutdown','Restart','Power_Up','Collapse'):
        u=ease(1-t if name in ('Restart','Power_Up') else t)
        shift.z=-(1.43 if name=='Collapse' else .47)*u
        tilt=-(.41 if name=='Collapse' else .234)*u
    elif name.startswith('Hit_'):
        j=.132*sin(phase)*(1-t)**2
        tilt=j if name=='Hit_Front' else -j if name=='Hit_Rear' else 0
        roll=j if name=='Hit_Right' else -j if name=='Hit_Left' else 0
    elif name=='Cannon_Right':
        j=ease(t/.128)*(1-ease((t-.19)/.81))
        fr[cannon]=place(cannon,(0,-.452*j,0))
        fr[mount]=place(mount,(0,-.116*j,0),rotate('X',.052*j))
    elif name.startswith('Loss_'):
        s=1 if name=='Loss_Right' else -1
        n=arm if s==1 else left
        f=min(1,t/.82)
        bounce=max(0,(t-.82)/.18)
        # The free ear of the mantlet and outer edge of the shield hit first.
        drop=(2.751 if s==1 else 2.59)*f*f
        fr[n]=place(n,(s*1.78*ease(t),-.624*f,1.29*f*(1-f)-drop+.51*bounce*(1-bounce)),
                    rotate('Y',s*1.47*ease(f))@rotate('Z',s*.47*f))
    fr[pelvis]=place(pelvis,shift)
    fr[body]=place(body,r=rotate('Y',roll)@rotate('X',tilt))
    if walk:
        # Elevation drive keeps the cannon level through compression.
        fr[mount]=place(mount,r=rotate('X',-tilt))
    for s,p,H,K,F in legs:
        step=V((0,0,0))
        shoe=M.Identity(4)
        if walk:
            ph=(t+(.5 if s<0 else 0))%1
            u=max(0,(ph-support)/(1-support))
            reach=u**3*(10+u*(-15+6*u))
            step.y=direction*travel*(support/2-ph+reach)
            hurt=name.endswith('Limp_'+('Left' if s<0 else 'Right'))
            lift=ease(u/.39)*ease((1-u)/.61)
            step.z=(.286 if hurt else .82)*lift
            shoe=rotate('X',direction*step.z*(-.43+.72*ease((u-.29)/.41)))
        if pivot:
            angle,up=pivot_step(t,s,1 if name.endswith('Right') else -1)
            shoe=rotate('Z',angle)
            step=shoe@F-F
            step.z+=up
        solve(fr,p,H,K,F,shift,step,shoe)
    return fr

clips={'Ready':48,'Patrol':60,'Reverse':60,'Pivot_Left':48,'Pivot_Right':48,
       'Limp_Left':60,'Limp_Right':60,'Reverse_Limp_Left':60,'Reverse_Limp_Right':60,
       'Shutdown':21,'Restart':26,'Power_Up':21,'Collapse':42,
       'Loss_Left':24,'Loss_Right':24,'Cannon_Right':15,
       **{'Hit_'+side:19 for side in ('Front','Rear','Left','Right')}}
shared('studio.py')
shared('export.py')
triangles=np.array(idx).reshape(-1,3)
owners=np.frombuffer(b''.join(vtx),dtype='u1').reshape(-1,16)[triangles[:,0],9]
for i,n in enumerate(names):
    ids=np.flatnonzero(owners==i)
    if ids.size:
        assert ids[-1]-ids[0]+1==ids.size
        print(n,ids[0],ids.size)
