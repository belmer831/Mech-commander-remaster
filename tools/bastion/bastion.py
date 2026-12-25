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
          'ac6924','372727','ff990b','ffda65','dc6022','f9e7c3','17181d','b64113']
labels = ['Ivory','Putty','Oxide','Graphite','Carbon','Steel','Nickel','Saffron',
          'Brass','Seal','Amber','Arc','Signal orange','Stencil','Recess','Primer']
iv,sand,oxide,gun,blk,steel,rod,gold,och,glass,amber,hot,orange,white,dark,primer = range(16)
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

# Distinct overhanging brow, recessed amber visor and swept orange cheeks.
shell(body,'Pressure hull',0,[(-1.85,5.13,3.19,1.14,.24),(-1.53,5.13,3.64,1.58,.27),
      (.86,5.08,3.48,1.48,.21),(1.73,5.11,2.50,1.02,.16)],gun,.045)
shell(body,'Chin',0,[(.9,4.83,1.86,.84,.12),(1.88,4.89,1.54,.57,.105),
                     (2.1,4.92,1.27,.39,.065)],blk,.028)
box(body,'Chin pad',(0,2.112,4.925),(1.12,.078,.235),steel,.035)
shell(body,'Optic gasket',0,[(1.44,5.34,2.75,.61,.14),(2.12,5.31,1.53,.41,.065)],dark)
shell(body,'Rangefinder',0,[(1.5,5.34,2.7,.436,.105),(2.15,5.316,1.44,.30,.045)],amber,.018)
box(body,'Optic filament',(0,2.15,5.357),(1.32,.018,.09),hot,.004)
shell(body,'Brow gasket',0,[(-1.67,5.724,3.56,.28,.073),(.81,5.596,3.54,.29,.063),
      (1.76,5.509,2.83,.23,.055),(2.205,5.472,1.65,.15,.038)],blk)
shell(body,'Ivory mantle',0,[(-1.79,5.87,3.24,.25,.07),(-1.53,5.89,3.87,.34,.115),
      (.36,5.821,3.845,.412,.115),(1.46,5.717,3.25,.33,.11),
      (2.18,5.58,2.08,.222,.072),(2.32,5.55,1.68,.151,.05)],iv,.025)
for z,w,m in [(5.987,1.04,sand),(6.003,.963,iv)]:
    box(body,'Service hatch',(0,.77,z),(w,.62,.033),m,.008,(-.127,0,0))
box(body,'Latch',(0,.536,6.055),(.21,.066,.024),steel,.006,(-.127,0,0))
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
        box(body,'Side fin',(s*1.8,-1.37,4.887+.187*i),(.147,.679,.078),steel,.014)
    # Each shoulder carries the cheek and a detachable weapon assembly.
    sh=bone(p+'Shoulder',body,(s*1.51,.018,5.04))
    mount=bone(p+'Weapon_Hardpoint',sh,(s*1.236,1.52,4.909))
    ac=bone(p+'Cannon',mount,(s*1.236,1.884,4.909))
    bone(p+'Muzzle',ac,(s*1.236,4.062,4.909))
    cheek=[(-1.706,5.58),(-1.45,5.80),(.64,5.684),(1.376,5.354),
           (1.642,4.513),(-.91,4.513),(-1.491,4.863)]
    profile(sh,'Cheek gasket',s*1.826,.17,cheek,blk,.032)
    profile(sh,'Signal plate',s*1.911,.146,cheek,orange,.047)
    profile(sh,'Lower return',s*1.988,.018,[(-1.445,4.893),(-.89,4.542),
            (1.56,4.542),(1.39,4.653),(-.78,4.678)],primer,.005)
    for y,z in [(-1.452,5.591),(1.393,4.701),(.705,5.489),(-.781,4.702)]:
        pin(sh,'Retainer',(s*1.996,y,z),.034,.026,gun,0,6)
    for j,segments in enumerate(('abcdef','abcdg')):
        for k,(u,v,w,h) in zip('abcdefg',[(0,1,1.08,.25),(.5,.5,.25,1),
                (.5,-.5,.25,1),(0,-1,1.08,.25),(-.5,-.5,.25,1),(-.5,.5,.25,1),(0,0,1.04,.25)]):
            if k in segments:
                box(sh,'03',(s*1.994,-.159+s*(u+(j-.5)*1.64)*.245,5.19+v*.245),
                    (.014,w*.245,h*.245),white,0)
    x=s*1.236
    shell(mount,'Recoil cradle',x,[(.68,4.915,.819,.795,.13),(1.673,4.916,.818,.795,.13),
                      (1.987,4.91,.704,.657,.125)],gun,.036)
    for y,r,l,m in [(1.99,.302,.22,steel),(2.13,.244,.213,blk)]:
        pin(mount,'Sleeve',(x,y,4.909),r,l,m,1)
    pin(ac,'Barrel',(x,2.919,4.909),.139,2.159,steel,1)
    for y,r,l,m in [(2.288,.186,.204,gun),(3.31,.16,.061,blk),(3.858,.17,.391,gun),
                    (4.042,.176,.049,rod),(4.069,.13,.014,dark)]:
        pin(ac,'Muzzle brake',(x,y,4.909),r,l,m,1)

hip=V((0,0,3.79))
knee=V((0,1.086,2.048))
ankle=V((0,.018,.377))
length1,length2=(knee-hip).length,(ankle-knee).length
a0,b0=[atan2(d.y,-d.z) for d in (knee-hip,ankle-knee)]
track=1.286
for side,s in [('L',-1),('R',1)]:
    p=side+'_'
    x=track*s
    dx=V((x,0,0))
    a,k,f=hip+dx,knee+dx,ankle+dx
    thigh=bone(p+'Hip',pel,a)
    shin=bone(p+'Knee',thigh,k)
    foot=bone(p+'Ankle',shin,f)
    top=a+rx(a0)@V((0,-.583,-.379))
    tail=k+rx(b0)@V((0,-.399,-1.274))
    piston=bone(p+'Sleeve',thigh,top)
    slider=bone(p+'Rod',shin,tail)
    for d,r,l,m in [(-.252,.492,.614,blk),(.104,.488,.254,gun),(.285,.48,.105,gold),
                     (.374,.464,.091,blk),(.446,.409,.116,sand),(.524,.23,.057,steel),
                     (.572,.139,.045,gun)]:
        pin(thigh,'Hip drive',a+V((s*d,0,0)),r,l,m,0,18)
    for i in range(6):
        pin(thigh,'Hub screw',a+V((s*.512,.329*cos(i*pi/3),.329*sin(i*pi/3))),.031,.025,gun,0,6)
    bar(thigh,'Upper spar',a,k,.566,.492,gun,.054)
    # 07A single folded plate, widening over the upper beam before it
    # scallops around the side of the pivot and extends into the brow.
    def station(u,d=0):
        return a+rx(a0)@V((0,d,-u))
    sections=[(.36,.31,.16,.34),(.55,.392,.055,.383),(1.44,.397,.037,.384),
              (1.69,.371,.216,.39),(1.98,.306,.389,.488),(2.27,.269,.345,.448)]
    rings=[]
    for u,w,lo,hi in sections:
        rings.append([station(u,d)+V((l,0,0)) for l,d in
          [(-w,lo),(w,lo),(w,hi-.061),(w-.067,hi),(-w+.067,hi),(-w,hi-.061)]])
    loft(thigh,'07A knee brow',rings,iv,.015)
    for d,w,h,m in [(.384,.559,.758,sand),(.395,.519,.704,iv)]:
        box(thigh,'Inspection cover',station(1.02,d),(w,.015,h),m,.003,(a0,0,0))
    for i in [-1,1]:
        z=station(1.314,.401)+V((i*.213,0,0))
        tube(thigh,'Fastener',z,z+rx(a0)@V((0,.014,0)),.015,steel,6,.001)
    for d,r,l,m in [(0,.361,.778,blk),(.409,.319,.061,gun),(.47,.251,.084,oxide),
                    (.531,.162,.047,blk),(.562,.112,.044,steel)]:
        pin(shin,'Knee bearing',k+V((s*d,0,0)),r,l,m,0,16)
    bar(shin,'Return spar',k,f,.492,.427,gun,.049)
    def lower(t):
        return k.lerp(f,t)
    box(shin,'Witness band',lower(.64),(.501,.439,.087),gold,.013,(b0,0,0))
    for name,joint,cen,start in [('Fork',thigh,top,a),('Link',shin,tail,lower(.623))]:
        bar(joint,name,start,cen,.293,.222,gun,.03)
        pin(joint,'Clevis',cen,.16,.367,blk)
        pin(joint,'Pivot',cen+V((s*.197,0,0)),.098,.042,oxide)
    axis=(tail-top).normalized()
    tube(piston,'Lift cylinder',top,top+axis*1.143,.158,gold,12)
    for t in [.152,1.137]:
        tube(piston,'Gland',top+axis*(t-.072),top+axis*(t+.049),.186,gun)
    tube(slider,'Bright rod',tail,tail-axis*1.26,.104,rod,12)
    pin(foot,'Ankle journal',f,.304,.705,blk)
    box(foot,'Foot bridge',(x,0,.26),(.854,1.41,.402),gun,.075)
    for i in [-1,1]:
        u=x+i*.325
        box(foot,'Toe tread',(u,.837,.078),(.589,1.29,.156),blk,.037)
        profile(foot,'Split toe',u,.593,[(.159,.145),(.159,.484),(.383,.674),
             (.891,.617),(1.39,.336),(1.497,.14)],iv,.036)
    box(foot,'Heel tread',(x,-.789,.078),(1.069,.886,.156),blk,.032)
    heel=[(-1.245,.142),(-1.167,.41),(-.933,.585),(-.574,.584),(-.322,.4),(-.322,.142)]
    for i in [-1,1]:
        profile(foot,'Heel',x+i*.321,.443,heel,sand,.023)
    profile(foot,'Heel stripe',x,.216,[(y,z+.012) for y,z in heel],gold,.015)

bpy.context.view_layer.update()
print('PARTS',len(pieces),len(names),flush=True)
run(shared/'studio.py')
if not os.getenv('SHAPE_ONLY'):
    run(folder/'animate.py')
