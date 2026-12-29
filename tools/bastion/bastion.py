"""Bastion H1, approved study 07A. Build in a clean directory with Blender 4.3."""
import os, sys, math, struct, gzip, json
from pathlib import Path
from math import pi, sin, cos, sqrt, atan2, acos
import bpy, bmesh, numpy as np
from mathutils import Matrix as M, Vector as V, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.fps = 24
folder = Path(__file__).resolve().parent
shared = folder.parent / 'rig'
title, filename, asset = 'Bastion H1 07A', 'Bastion-H1-07A', 'h1-07a'
out = str(folder.parents[1] / 'public/bastion')
Path(out).mkdir(parents=True, exist_ok=True)
assets = str(Path.cwd()) + os.sep
paint_code = 'H1'
colors = ['c6b8a3','b3a38d','868075','413f3f','2b292a','766f67','bfb9af','efa527',
          'ac6924','b76812','ff6504','ffa913','dc6022','f9e7c3','17181d','ffa452']
labels = ['Ivory','Putty','Oxide','Graphite','Carbon','Steel','Nickel','Saffron',
          'Brass','Tint','Amber','Arc','Signal orange','Stencil','Recess','Fold edge']
iv,sand,oxide,gun,blk,steel,rod,gold,och,glass,amber,hot,orange,white,dark,edge_paint = range(16)
def run(path):
    exec(compile(path.read_text(), str(path), 'exec'), globals())
run(shared/'geometry.py')

def profile(b,n,x,thick,outline,m,be=.02):
    return loft(b,n,[[(x+d,y,z) for y,z in outline] for d in [-thick/2,thick/2]],m,be)

def rx(a):
    return M.Rotation(a,3,'X')

root = bone('Bastion_Root')
pel = bone('Pelvis', root, (0,0,3.79))
body = bone('Torso_Yaw', pel, (0,0,4.22))
# Low turntable and the keel visible between the hip journals.
box(pel,'Transaxle',(0,0,3.79),(2.67,.72,.64),gun,.11)
pin(pel,'Azimuth ring',(0,0,4.12),.86,.33,blk,2,20)
pin(pel,'Bearing land',(0,0,4.19),.89,.086,steel,2,20)
shell(pel,'Keel',0,[(-.36,3.83,1.24,.68,.16),(.34,3.85,1.31,.71,.16),
                      (.88,3.93,.95,.38,.08)],steel,.038)
box(pel,'Keel tab',(0,.881,3.93),(.31,.033,.32),gold,.01)

# Pull the pressure cell inboard ahead of the shoulders. The windshield
# lives between the projecting sill and roof, clear of both gun slides.
shell(body,'Pressure hull',0,[(-1.85,5.13,3.19,1.14,.24),(-1.53,5.13,3.64,1.58,.27),
      (.43,5.08,3.28,1.43,.21),(1.03,5.17,2.28,1.23,.18),
      (1.53,5.17,1.445,.93,.123)],gun,.034)
shell(body,'Chin',0,[(.81,4.83,1.89,.83,.12),(1.91,4.896,1.538,.548,.092),
                     (2.208,4.964,1.175,.421,.066)],blk,.022)
box(body,'Chin pad',(0,2.216,4.963),(1.091,.056,.252),steel,.019)
box(body,'Chin recess',(0,2.247,4.963),(.948,.016,.159),gun,.007)
shell(body,'Sill',0,[(1.20,5.083,1.705,.16,.057),(1.79,5.123,1.63,.14,.052),
                     (2.205,5.153,1.164,.096,.034)],oxide,.011)
# Hexagonal wraparound glazing. Keep one continuous amber band all the
# way around the two clipped corners instead of a thin front strip.
def visor(n,bottom,top,w,front,mat):
    outline=[(-w,1.315),(-w,1.759),(-.556,front),(.556,front),(w,1.759),(w,1.315)]
    loft(body,n,[[(x*(1+(z-5.19)*.175),y+(z-5.19)*.17,z) for x,y in outline]
                  for z in (bottom,top)],mat,.011)
visor('Rubber surround',5.158,5.677,.821,2.084,dark)
visor('Tinted corners',5.21,5.585,.849,2.115,glass)
# The amber pane wraps around the front corners and steps back to the
# tinted quarter windows beside the slides. Keep the glint on the front.
for name,lo,hi,outline,mat in [
        ('Amber glass',5.221,5.568,[(.811,1.842),(.807,1.901),(.555,2.139)],amber),
        ('Glass highlight',5.28,5.344,[(.554,2.123),(.534,2.146)],hot)]:
    pane=outline+[(-x,y) for x,y in reversed(outline)]
    loft(body,name,[[(x*(1+(z-5.19)*.175),y+(z-5.19)*.17,z) for x,y in pane]
                    for z in [lo,hi]],mat,.005)
# A thin outer flange runs into a separate sloping crown. The shoulder
# cutback at the front makes room for the exposed top of each arm.
# Station, half beam, half crown, bottom, upper edge, ridge height.
stations = [
    (-1.78,1.548,1.394,5.822,5.923,6.018),
    (-1.51,1.913,1.541,5.793,5.885,6.064),
    (-.36,1.896,1.384,5.787,5.868,6.079),
    (.406,1.797,1.133,5.745,5.828,6.057),
    (.867,1.485,1.119,5.658,5.738,6.022),
    (1.655,1.212,1.015,5.642,5.719,5.903),
    (2.269,1.029,.893,5.636,5.702,5.787),
    (2.452,.862,.797,5.619,5.681,5.731)]
def cap_ring(st):
    y,w,r,base,edge,crown=st
    half=[(r,crown),(w,edge),(w-.018,base),(w-.077,base-.022)]
    return [(x,y,z) for x,z in half]+[(-x,y,z) for x,z in reversed(half)]
loft(body,'Tapered roof',list(map(cap_ring,stations)),iv,.011)
loft(body,'Shadowline',[[(-w+.079,y,z+.023),(w-.079,y,z+.023),(w-.122,y,z-.054),
                        (-w+.122,y,z-.054)] for y,w,r,z,edge,top in stations],blk,.012)
for z,w,m in [(6.022,1.592,steel),(6.034,1.539,iv)]:
    box(body,'Flush hatch',(0,.774,z),(w,.636 if m==steel else .587,.024),m,.006,(-.097,0,0))
box(body,'Latch',(-.593,1.257,5.988),(.155,.06,.02),steel,.006,(-.127,0,0))
# Scribe the two longitudinal breaks between the canopy and its chines.
for s in [-1,1]:
    edge=[(s*(r-.017),y,z) for y,w,r,b,e,z in stations[2:]]
    for start,end in zip(edge,edge[1:]):
        tube(body,'Crown joint',start,end,.009,oxide,5,0)

# One asymmetric six-port cassette and one low, vented heat exchanger.
rack = bone('Missile_Bay',body,(.794,-1.046,6.01))
profile(rack,'Six-cell cassette',.794,1.36,[(-1.6,6),(-1.6,6.53),(-1.41,6.69),
        (-.24,6.69),(.32,6.07),(.32,5.97)],gun,.045)
box(rack,'Cassette lid',(.794,-.875,6.696),(1.15,1.03,.045),steel,.02)
axis=V((0,1,.90)).normalized()
panel=V((.794,.042,6.38))
rot=(atan2(axis.z,axis.y),0,0)
box(rack,'Bay face',panel,(1.29,.047,.804),blk,.012,rot)
for i in range(6):
    c=panel+V(((i%3-1)*.411,0,0))+V((0,-axis.z,axis.y))*(.192 if i<3 else -.192)
    cell=bone('Cell'+str(i),rack,c+axis*.103)
    tube(rack,'Port rim',c,c+axis*.068,.176,oxide,12,.009)
    tube(rack,'Port recess',c+axis*.062,c+axis*.076,.144,dark,12,.002)
    tube(cell,'Cell cap',c+axis*.072,c+axis*.106,.115,steel,10,.009,.093)
profile(body,'Radiator',-.789,1.15,[(-1.66,5.99),(-1.66,6.45),(-1.49,6.59),
        (-.36,6.59),(.172,5.98)],gun,.04)
profile(body,'Ramp',-.789,1.155,[(-.39,6.575),(-.283,6.556),(.25,5.992),(.065,5.96)],sand,.01)
box(body,'Vent well',(-1.36,-.927,6.276),(.062,1.09,.415),dark,.02)
for i in range(3):
    box(body,'Fin',(-1.404,-.925,6.126+.144*i),(.116,.899,.045),oxide,.01)
pin(body,'Aerial base',(-1.624,-1.24,6.113),.12,.157,gun,2)
pin(body,'Whip',(-1.624,-1.24,6.548),.028,.79,blk,2,7)
pin(body,'Tip',(-1.624,-1.24,6.935),.047,.085,steel,2,8)
for side,s in [('L',-1),('R',1)]:
    p=side+'_'
    box(body,'Rear exhaust',(s*.84,-1.846,5.19),(1.37,.117,.854),blk,.034)
    for i in range(4):
        box(body,'Rear fin',(s*.84,-1.909,4.913+.18*i),(1.22,.113,.075),oxide,.012,(-.39,0,0))
    # Each shoulder carries the cheek and a detachable weapon assembly.
    sh=bone(p+'Shoulder',body,(s*1.51,.018,5.04))
    mount=bone(p+'Weapon_Hardpoint',sh,(s*1.325,1.52,4.909))
    ac=bone(p+'Cannon',mount,(s*1.325,1.884,4.909))
    bone(p+'Muzzle',ac,(s*1.325,4.062,4.909))
    # Folded 07A shroud. Sweep the open C-section from the muzzle to
    # the exhaust. Each station runs from the guide rail, over the top
    # shoulder, along the outer face and back under the gun carriage.
    # The trailing diagonal leaves a wedge of cooling fins visible.
    rake=.092
    def skin(y,z):
        return 2.031+rake*(z-5.12)
    def fold(top,ridge,keel,bottom):
        x,y,z=top
        u,v=ridge
        a,b=keel
        h,j,k=bottom
        outside=[top,(skin(u,v),u,v),(skin(a,b),a,b),bottom]
        inside=[(x,y,z-.066),(skin(u,v)-.093,u,v-.04),
                (skin(a,b)-.092,a,b+.044),(h,j,k+.060)]
        return [(s*l,m,n) for l,m,n in outside+inside[::-1]]
    shroud=[
        fold((1.782,1.399,5.277),(1.406,5.017),(1.908,4.447),(1.655,1.617,4.419)),
        fold((1.797,.544,5.706),(.54,5.549),(.422,4.555),(1.544,.346,4.426)),
        fold((1.851,-1.49,5.772),(-1.494,5.669),(-.973,4.695),(1.611,-.947,4.566))]
    loft(sh,'Folded signal plate',shroud,orange,.013)
    # The folded edges expose a fine line of brighter enamel.
    for start,end in [(shroud[0][1],shroud[1][1]),(shroud[1][1],shroud[2][1]),
                      (shroud[1][0],shroud[1][1]),(shroud[0][1],shroud[0][2])]:
        tube(sh,'Fold edge',start,end,.011,edge_paint,5,0)
    # A recessed frame carries the fins and gives the orange lips a
    # visible shadow line. All of these pieces leave with the shoulder.
    profile(sh,'Cheek frame',s*1.686,.203,
            [(-1.764,5.467),(-1.515,5.758),(.509,5.709),(1.419,5.268),
             (1.405,5.04),(1.656,4.49),(-1.512,4.562),(-1.764,4.852)],blk,.026)
    profile(sh,'Exhaust surround',s*1.819,.187,
            [(-1.793,5.461),(-1.516,5.741),(-.785,4.585),
             (-1.522,4.586),(-1.793,4.853)],blk,.022)
    profile(sh,'Exhaust recess',s*1.894,.057,
            [(-1.741,5.433),(-1.523,5.696),(-.888,4.644),
             (-1.466,4.644),(-1.741,4.89)],dark,.015)
    for i in range(5):
        z=4.79+i*.158
        rear=-1.563 if i==0 else -1.688
        end=-.954-.088*i
        box(sh,'Exhaust vane',(s*1.913,(rear+end)/2,z),
            (.082,end-rear,.056),oxide,.009,(0,s*.38,0))
    for start,end in [((-1.508,5.719),(-1.757,5.439)),
                      ((-1.757,5.439),(-1.757,4.865)),
                      ((-1.757,4.865),(-1.494,4.61))]:
        tube(sh,'Vent rim',(s*1.908,*start),(s*1.908,*end),.045,gun,6,.004)
    # Orient flush lettering and fasteners to the inclined side face.
    pitch=s*atan2(rake,1)
    normal=M.Rotation(pitch,3,'Y')@V((s,0,0))
    for y,z in [(-1.316,5.522),(1.604,4.582),(1.30,4.958),(-.875,4.802)]:
        seat=V((s*skin(y,z),y,z))
        tube(sh,'Retainer',seat-normal*.008,seat+normal*.012,.033,gun,8,.003)
    for j,segments in enumerate(('abcdef','abcdg')):
        for k,(u,v,w,h) in zip('abcdefg',[(0,1,1.08,.25),(.5,.5,.25,1),
                (.5,-.5,.25,1),(0,-1,1.08,.25),(-.5,-.5,.25,1),(-.5,.5,.25,1),(0,0,1.04,.25)]):
            if k in segments:
                y=-.163+s*(u+(j-.5)*1.64)*.245
                z=5.123+v*.245
                box(sh,'03',(s*(skin(y,z)+.007),y,z),
                    (.014,w*.245,h*.245),white,0,(0,pitch,0))
    x=s*1.325
    shell(mount,'Recoil cradle',x,[(.647,4.955,.818,.827,.135),(1.571,4.957,.747,.832,.124),
                      (2.04,4.917,.626,.621,.112)],gun,.021)
    shell(mount,'Guide rail',x,[(.741,5.371,.569,.19,.061),(1.564,5.36,.525,.139,.059),
                      (1.846,5.271,.413,.087,.026)],blk,.014)
    box(mount,'Slide inset',(x,1.383,5.446),(.267,.411,.03),steel,.011,(-.036,0,0))
    for edge in [-1,1]:
        box(mount,'Guide edge',(x+edge*.216,1.289,5.417),(.058,.661,.049),steel,.01,(-.036,0,0))
    shell(mount,'Muzzle collar',x,[(1.913,4.921,.693,.724,.105),
                      (2.121,4.922,.646,.669,.105)],steel,.019)
    for y,r,l,m in [(1.99,.302,.22,steel),(2.13,.244,.213,blk)]:
        pin(mount,'Sleeve',(x,y,4.909),r,l,m,1)
    pin(ac,'Barrel',(x,2.919,4.909),.139,2.159,steel,1)
    for y,r,l,m in [(2.288,.186,.204,gun),(3.31,.16,.061,blk),(3.858,.17,.391,gun),
                    (4.042,.176,.049,rod),(4.069,.13,.014,dark)]:
        pin(ac,'Muzzle brake',(x,y,4.909),r,l,m,1)

# Author in hull space before the lift. Append the triangles last so the
# original combat fracture ranges still address exactly the same parts.
trim_start=len(pieces)
run(folder/'underside.py')
trim=pieces[trim_start:]
del pieces[trim_start:]

# Lift the complete upper assembly without scaling the turret or feet.
# Upper body meshes are already expressed in their own joint frames.
ankle=V((0,.018,.377))
rise=(rest[pel].z-ankle.z)*.15
objs[pel].location.z+=rise
for name in names:
    if name!=root:
        rest[name].z+=rise
hip=rest[pel].copy()
knee=V((0,1.063,2.644))
length1,length2=(knee-hip).length,(ankle-knee).length
a0,b0=[atan2(d.y,-d.z) for d in (knee-hip,ankle-knee)]
track=1.34
knee_cant=math.radians(5)
# Widen both axes perpendicular to each link. Never scale the line
# between the pivots, the actuator stroke or the foot targets.
gauge=1.10
def reinforce(start,angle):
    basis=rx(angle)
    widen=basis@M.Diagonal((gauge,gauge,1))@basis.transposed()
    for obj,_,_ in pieces[start:]:
        obj.data.transform(widen.to_4x4())
        obj.data.update()

bend_frames={}
sleeve_length=1.35
rod_length=1.43
for side,s in [('L',-1),('R',1)]:
    p=side+'_'
    leg_start=len(pieces)
    x=track*s
    dx=V((x,0,0))
    a,k,f=hip+dx,knee+dx,ankle+dx
    thigh=bone(p+'Hip',pel,a)
    shin=bone(p+'Knee',thigh,k)
    foot=bone(p+'Ankle',shin,f)
    top=a+rx(a0)@V((0,-.679,-.246))
    tail=k+rx(b0)@V((0,-.392,-1.525))
    piston=bone(p+'Sleeve',thigh,top)
    slider=bone(p+'Rod',shin,tail)
    for d,r,l,m in [(-.252,.492,.614,blk),(.104,.488,.254,gun),(.285,.48,.105,gold),
                     (.374,.464,.091,blk),(.446,.409,.116,sand),(.524,.23,.057,steel),
                     (.572,.139,.045,gun)]:
        pin(thigh,'Hip drive',a+V((s*d,0,0))*gauge,r*gauge,l*gauge,m,0,18)
    for i in range(6):
        pin(thigh,'Hub screw',a+V((s*.512,.329*cos(i*pi/3),.329*sin(i*pi/3)))*gauge,.031,.025*gauge,gun,0,6)
    upper_start=len(pieces)
    bar(thigh,'Upper spar',a,k,.503,.447,gun,.047)
    # 07A single folded plate, widening over the upper beam before it
    # scallops around the side of the pivot and extends into the brow.
    def station(u,d=0):
        return a+rx(a0)@V((0,d,-u*length1/2.053))
    sections=[(.36,.291,.142,.344),(.55,.354,.051,.378),(1.44,.359,.031,.382),
              (1.69,.339,.201,.39),(1.98,.28,.364,.451),(2.27,.239,.318,.403)]
    rings=[]
    for u,w,lo,hi in sections:
        rings.append([station(u,d)+V((l,0,0)) for l,d in
          [(-w,lo),(w,lo),(w,hi-.061),(w-.067,hi),(-w+.067,hi),(-w,hi-.061)]])
    loft(thigh,'07A knee brow',rings,iv,.015)
    for d,w,h,m in [(.379,.493,.713,oxide),(.387,.46,.665,iv)]:
        box(thigh,'Inspection cover',station(1.02,d),(w,.015,h),m,.003,(a0,0,0))
    for i in [-1,1]:
        z=station(1.314,.395)+V((i*.193,0,0))
        tube(thigh,'Fastener',z,z+rx(a0)@V((0,.014,0)),.015,steel,6,.001)
    reinforce(upper_start,a0)
    pin(shin,'Inside cap',k+V((-s*.342,0,0))*gauge,.233*gauge,.042*gauge,gun,0,16)
    pin(shin,'Inner axle',k+V((-s*.375,0,0))*gauge,.139*gauge,.035*gauge,steel,0,16)
    for d,r,l,m in [(0,.346,.665,blk),(.354,.3,.061,gun),(.418,.247,.084,oxide),
                    (.472,.155,.047,blk),(.502,.109,.038,steel)]:
        pin(shin,'Knee bearing',k+V((s*d,0,0))*gauge,r*gauge,l*gauge,m,0,16)
    # The dark spar is broad under the pin and gets finer at the ankle.
    def lower(t):
        return k.lerp(f,t)
    def spar(t,extra=0):
        w=.234-.043*t+extra
        d=.198-.029*t+extra
        c=.049
        profile=[(-w+c,d),(w-c,d),(w,d-c),(w,-d+c),(w-c,-d),(-w+c,-d),(-w,-d+c),(-w,d-c)]
        return [lower(t)+rx(b0)@V((x,y,0)) for x,y in profile]
    lower_start=len(pieces)
    loft(shin,'Return spar',[spar(0),spar(1)],gun,.008)
    loft(shin,'Witness band',[spar(.601,.006),spar(.648,.006)],gold,.002)
    reinforce(lower_start,b0)
    for name,joint,cen,start in [('Fork',thigh,top,a),('Link',shin,tail,lower(.616))]:
        bar(joint,name,start,cen,.293*gauge,.222*gauge,gun,.03)
        pin(joint,'Clevis',cen,.16*gauge,.367*gauge,blk)
        pin(joint,'Pivot',cen+V((s*.197,0,0))*gauge,.098*gauge,.042*gauge,oxide)
    rod_axis=(tail-top).normalized()
    tube(piston,'Lift cylinder',top,top+rod_axis*sleeve_length,.158*gauge,gold,12)
    for t in [.152,sleeve_length-.006]:
        tube(piston,'Gland',top+rod_axis*(t-.072),top+rod_axis*(t+.049),.186*gauge,gun)
    tube(slider,'Bright rod',tail,tail-rod_axis*rod_length,.104*gauge,rod,12)
    pin(foot,'Ankle journal',f,.265,.607,blk)
    shoe_start=len(pieces)
    box(foot,'Foot bridge',(x,0,.26),(.854,1.41,.402),gun,.075)
    for i in [-1,1]:
        u=x+i*.343
        box(foot,'Toe tread',(u,.837,.078),(.554,1.29,.156),blk,.037)
        toe=[(.159,.145),(.159,.484),(.383,.674),(.891,.617),(1.39,.336),(1.497,.14)]
        profile(foot,'Split toe',u,.554,toe,iv,.036)
        # Recessed inboard wear faces separate the toes from oblique views.
        profile(foot,'Toe liner',u-i*.278,.018,
                [(.187,.157),(.187,.471),(.396,.651),(.882,.595),(1.367,.32),(1.456,.157)],gun,.003)
    box(foot,'Heel tread',(x,-.789,.078),(1.069,.886,.156),blk,.032)
    heel=[(-1.245,.142),(-1.167,.41),(-.933,.585),(-.574,.584),(-.322,.4),(-.322,.142)]
    for i in [-1,1]:
        profile(foot,'Heel',x+i*.321,.443,heel,sand,.023)
    profile(foot,'Heel stripe',x,.216,[(y,z+.012) for y,z in heel],gold,.015)

    # Tuck both heel and toes in toward the ankle. Keep the sole at z=0
    # and leave the pin center fixed for the IK solver and contact shadow.
    size=M.Diagonal((.864,.824,.866,1))
    about_sole=M.Translation((0,0,-f.z))@size@M.Translation((0,0,f.z))
    for ob,_,_ in pieces[shoe_start:]:
        ob.data.transform(about_sole)
        ob.data.update()

    # Cant the linkage and its pivots together, from hip through ankle
    # journal. The split shoe stays square to the ground and travel axis.
    bend_frames[p]=cant=M.Rotation(-s*knee_cant,3,'Z')
    for obj,_,_ in pieces[leg_start:shoe_start]:
        obj.data.transform(cant.to_4x4())
        obj.data.update()
    for joint in (shin,foot,piston,slider):
        rest[joint]=a+cant@(rest[joint]-a)
        objs[joint].location=cant@objs[joint].location

pieces.extend(trim)
run(folder/'occlusion.py')
bpy.context.view_layer.update()
print('PARTS',len(pieces),len(names),flush=True)
run(shared/'studio.py')
if not os.getenv('SHAPE_ONLY'):
    run(folder/'animate.py')
