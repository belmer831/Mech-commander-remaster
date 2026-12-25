"""First Contact landmark and dressing module bake. Same calibrated camera as render_kit.
Run blender -b -t 8 -P art/desert/render_landmarks.py -- /tmp/desert-landmarks
All solid scrap remains within the 54 px cover crest. Ground props never exceed 7 px.
"""
import sys, pathlib, math
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from render_kit import *
# Geometry utilities. Flat steel plates project in the exact ground plane.
def ring(name,inner,outer,z0,z1,material,a=0,b=math.tau,n=48):
    n=max(3,int(n*(b-a)/math.tau));verts=[]
    for j in range(n+1):
        t=a+(b-a)*j/n
        for r,z in [(inner,z0),(outer,z0),(outer,z1),(inner,z1)]:
            verts.append((r*math.cos(t),r*math.sin(t),z))
    faces=[]
    for j in range(n):
        k=4*j;l=k+4
        for i in range(4):faces.append((k+i,k+(i+1)%4,l+(i+1)%4,l+i))
    faces.extend([(0,3,2,1),(4*n,4*n+1,4*n+2,4*n+3)])
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);finish(o,material,.006);return o
def disc(name,r,z0,z1,m):
    return rod(name,(0,0,z0),(0,0,z1),r,m,64)
def mark(text,loc,size,material,angle=0):
    cu=bpy.data.curves.new('paint stencil','FONT');cu.body=text;cu.align_x='CENTER';cu.align_y='CENTER';cu.size=size;cu.extrude=.0002
    o=bpy.data.objects.new(text,cu);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler[2]=angle;cu.materials.append(material)
def torus(name,loc,major,minor,m,angle=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=32,minor_segments=8,location=loc,major_radius=major,minor_radius=minor,rotation=angle)
    o=bpy.context.object;o.name=name;finish(o,m);return o
# Add stronger daylight-readable paint; industrial markings are world details, not UI.
paint=mat('old yellow stencil','c38427','f1c35c',22,.1,.77,.08)
cream=mat('dusty white stencil','b6a58a','e5d5b1',18,.1,.78,.07)
def deployment():
    # Ground level plate, ring segments and chevrons. Raised crest is only 3 logical px.
    disc('foundation collar',2.61,0,.025,frame)
    disc('inset diamond plate',2.25,.018,.047,panel[1])
    for j in range(12):
        a=j*math.tau/12+.012;b=(j+1)*math.tau/12-.012
        ring('12 bolted rim segments',2.26,2.60,.018,.075,edge if j%3==0 else frame,a,b)
        ring('yellow safety segments',2.34,2.53,.075,.083,gold if j%2==0 else gold2,a+.04,b-.04)
        for t in [a+.035,b-.035]:
            x,y=2.29*math.cos(t),2.29*math.sin(t)
            rod('flush bolt',(x,y,.074),(x,y,.09),.022,dark,8)
    ring('inner circular pad boundary',1.72,1.75,.048,.052,cream)
    for a in [0,math.pi/2,math.pi,3*math.pi/2]:
        # center guides point inward without dominating the deployment.
        for j in [-1,1]:
            p=lambda r,d:(r*math.cos(a)-d*math.sin(a),r*math.sin(a)+d*math.cos(a),.056)
            beam('painted alignment chevron',p(2.04,j*.16),p(1.8,0),.042,.008,paint)
        for r in [1.83,2.04]:
            t=a+math.pi/4; x=r*math.cos(t);y=r*math.sin(t)
            rod('deck fastening',(x,y,.047),(x,y,.055),.034,edge,8)
    # panel seams low enough to remain perfectly walkable.
    for a in [math.pi/4,3*math.pi/4]:
        beam('deck joint',(-2.22*math.cos(a),-2.22*math.sin(a),.049),(2.22*math.cos(a),2.22*math.sin(a),.049),.021,.004,dark)
    mark('01',(.0,-.66,.056),.70,cream,math.pi/2)
    mark('DEPLOY',(.0,-1.17,.056),.22,paint,math.pi/2)
def hatch(open):
    # Aperture exactly matches the existing R=1.15 shaft, opening remains transparent.
    r=1.15;outer=1.43
    for sign in [-1,1]:
        box('recessed foundation rail',(sign*(r+outer)/2,0,.025),(outer-r,2*outer,.05),frame,.015)
        box('cross beam',(0,sign*(r+outer)/2,.027),(2*r,outer-r,.054),frame,.012)
        box('steel rim cap',(sign*(r+.12),0,.07),(.17,2.78,.04),edge,.012)
        box('cross cap',(0,sign*(r+.12),.07),(2.27,.17,.04),edge,.01)
        for t in [-.93,-.62,-.31,0,.31,.62,.93]:
            box('rim hazard inset',(sign*(r+.13),t,.095),(.128,.15,.008),gold if int(round(t/.31))%2==0 else dark,.003)
            box('cross runner',(t,sign*(r+.13),.095),(.15,.128,.008),gold if int(round(t/.31))%2 else dark,.003)
        for t in [-1.29,1.29]:
            x=sign*1.29;y=t;box('corner casting',(x,y,.085),(.22,.22,.08),frame,.018)
            for dx,dy in [(-.06,-.06),(.06,.06)]:
                rod('corner bolt',(x+dx,y+dy,.115),(x+dx,y+dy,.14),.025,edge,8)
        # Each plate slides from the center into an underfloor recess.
        left=r*open;span=r-left
        if span>.002:
            xc=sign*(left+r)/2
            box('retracting door',(xc,0,.028),(span,2*r-.025,.057),panel[1],min(.014,span*.18))
            # ribs use reduced visible width; a recessed stripe slides out with leaf.
            for y in [-.81,-.41,0,.41,.81]:
                if span>.07:box('welded leaf web',(xc,y,.065),(span-.04,.032,.018),edge,.004)
            box('leading brass edge',(sign*(left+min(span/2,.035)),0,.068),(min(.065,span),2.23,.028),gold,.006)
            if span>.38:
                for y in [-.59,.59]:
                    box('recessed handgrip',(xc,y,.073),(.14,.30,.018),dark,.016)
                    box('handle',(xc,y,.091),(.045,.23,.028),edge,.008)
    if open<.001:
        mark('LIFT',(.59,0,.091),.28,cream,math.pi/2)
# A full cover-tier discarded tracked drive frame. Dense gearbox body, not hollow.
def tracked(h):
    box('drive core',(0,0,h*.49),(.83,.8,h*.95),panel[0],.035)
    for x in [-.37,.37]:
        box('tracked assembly',(x,0,h*.50),(.20,.91,h*.94),dark,.045)
        for y in [-.28,.06,.3]:
            rod('exposed track roller',(x-.115,y,h*.43),(x+.115,y,h*.43),.125,rust,16)
        for j in range(8):
            z=h*(.08+j*.115)
            box('track shoes',(x,.455,z),(.20,.045,.105),edge,.009)
    for y in [-.29,0,.29]:
        box('ribbed gearbox cap',(0,y,h-.045),(.51,.18,.09),edge,.022)
    for y in [-.32,.32]:rod('drive axle',(-.48,y,h*.58),(.48,y,h*.58),.072,rust)
    box('hazard cap',(0,0,h-.012),(.16,.44,.024),gold,.005)
def tank(h):
    box('scrap tank skid',(0,0,.055),(.93,.90,.11),frame,.025)
    rod('salvaged pressure vessel',(0,0,.10),(0,0,h-.06),.405,panel[0],24)
    for z in [.19,h*.50,h-.065]:
        rod('vessel reinforcing band',(0,0,z-.035),(0,0,z+.035),.438,edge,24)
    rod('blind flange',(0,0,h-.075),(0,0,h),.19,rust,16)
    for t in range(0,360,60):
        a=math.radians(t);x=.155*math.cos(a);y=.155*math.sin(a)
        rod('bolt',(x,y,h-.02),(x,y,h),.023,edge,8)
    for x in [-.28,.28]:box('stiffener strap',(x,.31,h/2),(.076,.077,h-.15),frame,.01)
def sheetstack(h):
    box('heavy compactor core',(0,0,h/2),(.84,.85,h-.06),panel[1],.03)
    for j in range(7):
        z=h*(.06+j*.13)
        box('compressed corrugated layers',(0,.43,z),(.86,.064,.12),[edge,panel[0],rust][j%3],.015)
        box('side compressed beam',(.435,0,z),(.063,.83,.12),[panel[0],edge,panel[1]][j%3],.016)
    for x in [-.32,.32]:
        box('steel retaining band',(x,.47,h/2),(.09,.052,h-.04),edge,.01)
        box('top strap',(x,0,h-.016),(.09,.92,.032),edge,.007)
    box('top surface',(0,0,h-.05),(.83,.85,.05),panel[0],.017)
    box('old receiving stencil',(0,.478,h*.62),(.20,.023,.20),gold,.009)
# Purely visual, foot-high salvage with no new collision or cover cells.
def flat_scrap(i):
    if i==0:
        torus('flattened hose coil',(-.13,-.04,.035),.21,.027,rubber)
        torus('smaller cable coil',(-.13,-.04,.038),.15,.023,rust)
        for x,y in [(.19,.17),(.25,-.16),(.02,.25)]:
            box('stray metal plates',(x,y,.037),(.21,.13,.055),edge,.013)
    elif i==1:
        for j in range(4):
            box('discarded tread',(-.28+j*.17,.01,.044),(.16,.42,.072),frame,.016)
            for y in [-.13,.13]:box('tread ridge',(-.28+j*.17,y,.095),(.13,.08,.03),rust,.01)
    else:
        for j in range(3):
            x=-.23+j*.19
            rod('fallen pipe',(x,-.28,.065),(x,.18,.065),.061,rust,12)
            for y in [-.21,.13]:rod('small pipe clamp',(x,y-.025,.065),(x,y+.025,.065),.075,edge,12)
        box('discarded gasket',(.27,.18,.033),(.15,.16,.045),dark,.009)
if __name__=="__main__":
    clear();deployment();render('deployment',246,132,68)
    for i in range(9):
        clear();hatch(i/8);render('hatch-%02d'%i,192,112,58)
    for i,fn in enumerate([tracked,tank,sheetstack],3):
        clear();fn(54/Z);render('scrap-'+str(i),64,86,70)
    for i in range(3):
        clear();flat_scrap(i);render('dressing-'+str(i),58,36,20)
