"""Sunken relay station and salvage for First Contact.
Uses the kit's projection, supersampling and ink pass. See README for packing.
"""
import sys, pathlib
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from render_reclamation import *

oxide=mat('blooming rust','502a2f','b65026',5,.27,.77,.36)
sienna=mat('old red enamel','612f2a','df713b',6,.12,.80,.28)
grease=mat('tar deposits','18121e','2d2531',9,.08,.91)
stain=mat('heat burn','201921','503334',6,.18,.86)
sand=mat('aeolian sand','e48541','ffbd67',9,.01,.91,.18)
cliff=mat('redrock','984025','d7683c',4,.01,.91,.17)
ochre=mat('rimstone','bd5e33','f3a260',6,.01,.92,.21)
bone=mat('worn paint','b78961','ffe0a7',12,.02,.81,.26)
weathered=mat('pitted shell','423842','99604c',7,.31,.85,.39)
oldgold=mat('faded yellow','894025','e5a033',7,.2,.8,.31)

def shape(name,verts,faces,m,bev=0):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces);me.update()
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    return finish(o,m,bev)

def cable(points,m=grease,r=.016):
    curve=bpy.data.curves.new('conduit','CURVE');curve.dimensions='3D'
    curve.bevel_depth=r;curve.bevel_resolution=1
    spline=curve.splines.new('BEZIER');spline.bezier_points.add(len(points)-1)
    for p,coord in zip(spline.bezier_points,points):
        p.co=coord;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
    ob=bpy.data.objects.new('slack cable',curve)
    bpy.context.collection.objects.link(ob);curve.materials.append(m)

def lump(pos,rx,ry,h,m,seed=0,angle=0):
    rng=random.Random(seed)
    vs=[];fs=[];N=7
    for i,(scale,z) in enumerate([(1,0),(.9,.4),(.7,.83),(.49,1)]):
        for j in range(N):
            a=j*math.tau/N
            r=scale*rng.uniform(.87,1.09)
            vs.append((rx*r*math.cos(a)+rx*z*.22,ry*r*math.sin(a),h*z*rng.uniform(.95,1)))
            if i:
                u=(i-1)*N+j;v=(i-1)*N+(j+1)%N
                fs.append((u,v,v+N,u+N))
    fs.append(tuple(range(N*3,N*4)))
    ob=shape('fracture',vs,fs,m,.008);ob.location=pos;ob.rotation_euler.z=angle

def brokenDish(base):
    # Mount sheared sideways, buckled reflector with a section torn away.
    x,y,z=base
    box('ripped base',base,(.41,.36,.18),weathered)
    center=Vector((x+.08,y+.226,z+.33))
    beam('mast',base,center,.115,.125,iron)
    axis=Vector((.266,1,.77)).normalized();rot=axis.to_track_quat('Z','Y')
    def p(r,t,d):return center+rot@Vector((r*math.cos(t),r*math.sin(t),d))
    N=28;vs=[];fs=[]
    for i,(r,d) in enumerate([(.025,0),(.20,.025),(.38,.093),(.494,.182)]):
        for j in range(N):
            torn=j in [4,5,6,7,8] and i>1
            vs.append(p(r*(.55 if torn else 1),j*math.tau/N,d-(.19 if torn else 0)))
            if i and not (i==3 and 4<=j<8):
                u=(i-1)*N+j;v=(i-1)*N+(j+1)%N
                fs.append((u,u+N,v+N,v))
    ob=shape('receiver',vs,fs,cast);ob.data.materials.append(oxide)
    for f in ob.data.polygons:
        if f.index in [30,31,32,33,43,58,59,73]:f.material_index=1
    for j in range(0,N,2):
        a=j*math.tau/N;b=(j+2)*math.tau/N
        if j in [4,6]:continue
        rod('beaded rim',p(.489,a,.182),p(.489,b,.182),.022,iron)
        if j%4==0:rod('rib',p(.2,a,.028),p(.49,a,.184),.009,trim)
    tip=center+axis*.434+Vector((.055,0,-.032))
    for j in [0,10,20]:rod('bent strut',p(.42,j*math.tau/N,.135),tip,.012,iron)
    rod('dead feed',tip-axis*.06,tip+axis*.086,.052,stain)
    cable([tip,center+Vector((.19,.385,.014)),center])

def depot(h):
    # Intact concrete shell behind the ruined facades. Preserve roof crest.
    box('rear shell',(-.12,-.107,h/2),(1.55,1.53,h-.06),stain)
    for x in [-.864,.862]:
        for y in [-.864,.862]:
            box('post',(x,y,h*.5),(.173,.173,h-.05),weathered)
            for z in [.192,1.51,h-.228]:
                box('socket',(x,y,z),(.225,.225,.25),oxide)
    for z in [.106,1.524,h-.149]:
        box('flange',(0,0,z),(1.928,1.928,.179),iron)
        box('weather lip',(0,0,z+.077),(1.967,1.967,.038),trim,.006)
    # Service wing. Missing cladding, tilted grilles, underfloor braces.
    box('burnt interior',(.743,0,.826),(.086,1.611,1.284),grease)
    for sign in [-1,1]:
        beam('exposed diagonal',(.845,.786*sign,.21),(.845,-.786*sign,1.457),.108,.079,weathered)
    for j,y in enumerate([-.647,-.343,-.039,.265,.569]):
        if j in [1,2,3]:continue
        box('skin',(.924,y,.846),(.056,.295,1.17),oxide if j==0 else blue)
        box('seam',(.956,y,.841),(.029,.059,1.152),trim)
    for y in [-.482,.471]:
        rod('upstand',(.95,y,.25),(.95,y,1.453),.046,trim)
    box('buckled cladding',(.924,.306,.427),(.092,.548,.578),weathered).rotation_euler.x=.36
    box('burnt glass',(.918,0,2.046),(.066,1.57,.782),grease)
    for j in range(5):
        y=-.627+.312*j
        if j in [0,3]:box('smoked glass',(.954,y,2.06),(.018,.282,.592),blue)
        if j in [1,3]:
            shape('glass shard',[(.966,y-.138,2.38),(.966,y-.136,1.951),(.966,y+.106,2.38)],[(0,1,2)],sky)
        box('mullion',(.966,y+.145,2.06),(.042,.046,.785),iron).rotation_euler.x=.179 if j==1 else 0
    box('rusted sill',(.973,0,1.75),(.04,1.635,.118),oxide)
    # Dead doors, swallowed by a bank of sand, behind a twisted half-shutter.
    box('blind opening',(0,.728,.823),(1.61,.116,1.28),grease)
    for x in [-.695,.695]:
        box('door guide',(x,.911,.803),(.129,.125,1.40),oldgold)
        for z in [.691,.897,1.103,1.309]:
            box('paint remnants',(x,.981,z),(.113,.018,.098),iron,.004).rotation_euler.y=.41
    for j in range(4):
        box('metal shutter',(0,.845,1.37-.146*j),(1.27,.077,.125),sienna if j<2 else oxide,.009)
    beam('crooked edge',(-.615,.878,.725),(.621,.85,.942),.083,.142,weathered)
    beam('torn edge',(-.475,.885,.566),(.406,.874,.866),.063,.119,sienna)
    for j in range(11):
        x=-.55+j*.109
        z=.16+.22*math.cos(j*.42)+.15
        lump((x,.869,.062),.19,.124,z,sand,j)
    for j in range(4):
        lump((.873,-.634+j*.257,.044),.136,.23,.176+j*.065,ochre,j)
    # Big faded unit insignia over the doors, visible at normal game zoom.
    box('cladding',(0,.864,2.074),(1.608,.153,.846),weathered)
    box('faded warning',(0,.951,2.079),(1.016,.036,.841),sienna)
    for z in [1.872,2.124]:
        for sign in [-1,1]:
            beam('old chevron',(sign*.301,.972,z),(0,.972,z+.17),.026,.086,bone)
    for j in range(17):
        x=random.uniform(-.698,.698)
        length=random.uniform(.025,.175)
        box('runoff',(x,.972,2.466-length/2),(.008+random.random()*.019,.006,length),oxide,0)
    # Partial roof collapse: open black trench with warped understructure.
    box('open trench',(0,0,h-.119),(1.801,1.85,.085),grease)
    for i in range(5):
        x=-.781+i*.389
        y=0 if i<2 else .618 if i<4 else -.14
        d=1.923 if i<2 else .705 if i<4 else 1.58
        box('roof section',(x,y,h-.038),(.368,d,.069),deck if i%2 else weathered)
    for j in range(4):beam('beams',(-.184,-.835+.292*j,h-.052),(.745,-.835+.292*j,h-.037),.061,.071,iron)
    box('crumpled roof',(.312,-.312,h+.053),(.582,.306,.044),oxide).rotation_euler=(.434,.17,-.398)
    for a,b in [((-.88,-.87),(-.88,.817)),((-.89,.885),(.173,.885)),((.875,.82),(.875,.136))]:
        for x,y in [a,b]:rod('handrail',(x,y,h),(x,y,h+.209),.029,oldgold)
        rod('guard',(*a,h+.218),(*b,h+.218),.029,oldgold)
    rod('broken guard',(.173,.885,h+.218),(.608,.953,h-.029),.029,oldgold)
    rod('crooked antenna',(-.464,-.572,h),(-.211,-.821,h+.84),.051,iron)
    rod('snapped aerial',(-.211,-.821,h+.84),(.097,-.843,h+.929),.019,oldgold)
    cable([(-.212,-.822,h+.839),(-.46,-.718,h+.28),(-.672,-.339,h+.061)],grease,.02)
    cable([(.871,-.471,h+.014),(1.009,-.349,h-.461),(1.024,.578,h-.702),(.938,.854,h-.14)])
    cable([(-.244,.963,h-.144),(-.578,.998,h-.897),(-.812,.99,h-.206)])
    brokenDish((-.467,.118,h+.069))

def strata(h):
    # A rock spur on the existing solid cell beside the west wash.
    for x,y,rx,ry,z,t,seed in [(-.138,-.102,.36,.354,h,.17,11),(.218,-.13,.238,.375,.75*h,-.14,18),
                                (.126,.224,.326,.241,.48*h,.21,9),(-.298,.26,.181,.146,.335*h,.04,13)]:
        vs=[];fs=[]
        rng=random.Random(seed)
        outline=[(-1,-.63),(-.54,-1),(.78,-.87),(1,-.29),(.942,.717),(.25,1),(-.731,.77),(-.88,.24)]
        for i,(level,size) in enumerate([(0,1),(.39,.902),(.431,.961),(.56,.86),(.87,.784),(.91,.724),(1,.669)]):
            for j,(u,v) in enumerate(outline):
                vs.append((rx*(u*size+level*.081),ry*(v*size-level*.079),z*level*(.961+.028*u+rng.uniform(-.009,.009))))
                if i:
                    a=(i-1)*8+j;b=(i-1)*8+(j+1)%8
                    fs.append((a,b,b+8,a+8))
        fs.append(tuple(range(48,56)))
        ob=shape('stratified spur',vs,fs,cliff,.009);ob.location=(x,y,0);ob.rotation_euler.z=t
        ob.data.materials.append(ochre);ob.data.materials.append(oxide)
        for f in ob.data.polygons:
            f.material_index=1 if f.index>=40 or f.index//8==2 else 2 if f.index//8==1 else 0
    for i in range(6):
        lump((.315-.133*i,.384,.009),.099,.105,.092+.06*(i%3),ochre,i)

def windblownSand():
    # Fade at the toe so terrain grain and the underlying cast shadow show
    # through. Generated coordinates give the same fade on any size drift.
    m=mat('silt','b47342','eda85d',14,.02,.93,.26)
    nodes=m.node_tree.nodes;links=m.node_tree.links
    coord=nodes.new('ShaderNodeTexCoord')
    split=nodes.new('ShaderNodeSeparateXYZ')
    fade=nodes.new('ShaderNodeValToRGB')
    fade.color_ramp.elements[0].position=.05
    fade.color_ramp.elements[1].position=.81
    links.new(coord.outputs['Generated'],split.inputs[0])
    links.new(split.outputs['Z'],fade.inputs[0])
    links.new(fade.outputs['Color'],nodes.get('Principled BSDF').inputs['Alpha'])
    return m

silt=windblownSand()

def drift(x,y,rx,ry,h,angle,seed):
    # Smooth shallow slip face with a ragged windward toe. Omit the ink
    # outline so the outer edge can disappear into the sand on the board.
    rng=random.Random(seed)
    n=27
    vs=[(0,0,h)]
    fs=[]
    radius=[rng.uniform(.82,1.18) for j in range(n)]
    for row,(r,z) in enumerate([(.29,.84),(.59,.44),(.84,.12),(1,0)]):
        for j in range(n):
            t=math.tau*j/n
            v=r*radius[j]
            vs.append(((v*math.cos(t)+r*.27)*rx,v*math.sin(t)*ry,z*h*rng.uniform(.92,1.1)))
            a=1+row*n+j;b=1+row*n+(j+1)%n
            fs.append((a-n,a,b,b-n) if row else (0,a,b))
    ob=shape('sand tongue',vs,fs,silt)
    ob.location=(x,y,.006)
    ob.rotation_euler.z=angle
    for f in ob.data.polygons:f.use_smooth=True
    if bpy.app.build_options.freestyle:
        group=bpy.data.collections.get('loose sand') or bpy.data.collections.new('loose sand')
        group.objects.link(ob)
        lines=s.view_layers[0].freestyle_settings.linesets[0]
        lines.select_by_collection=True
        lines.collection=group
        lines.collection_negation='EXCLUSIVE'

def conduit(h,front):
    # Low in the sand, with the bottom few degrees of the shell buried.
    # The split is at the clamp. No plinth, saddle or supporting boulders.
    count=24
    center=h*.431
    def p(j,y,r=1):
        t=math.tau*j/count
        return (r*.561*math.sin(t),y,max(.003,center+r*h*.533*math.cos(t)))
    tear=[-.162,-.231,-.05,-.16,-.14,-.39,-.22,-.113,-.19,-.025,-.06,-.03,
          -.04,-.06,-.01,-.02,-.12,-.178,-.136,-.08,-.27,-.29,-.18,-.11]
    def shell(name,profile,m,torn=False):
        vs=[];fs=[]
        for k,(y,r) in enumerate(profile):
            for j in range(count):
                dy=tear[j] if torn and k in [1,2] else 0
                vs.append(p(j,y+dy,r))
                if k:
                    a=(k-1)*count+j;b=(k-1)*count+(j+1)%count
                    fs.append((a,b,b+count,a+count))
        ob=shape(name,vs,fs,m,.005)
        for mat in [oxide,trim,stain]:ob.data.materials.append(mat)
        if torn:
            for f in ob.data.polygons:
                if f.index<count:f.material_index=int(f.index in [3,4,7,8,17,21])
                else:f.material_index=2 if f.index<2*count else 3
    def flange(y,w,m):
        shell('coupling',[(y-w,.986),(y-w,1.067),(y+w,1.067),(y+w,.986)],m)
    if front:
        shell('fractured pipe',[(-.502,1),(.494,1),(.494,.905),(-.471,.905)],sienna,True)
        shape('deep interior',[p(j,-.428,.932) for j in range(count)],[tuple(range(count))],grease)
        flange(-.388,.046,iron)
        for j in range(0,count,2):
            if 8<j<16:continue
            rod('bolt',p(j,-.352,1.037),p(j,-.31,1.037),.025,trim,6)
        for j in [1,5,20]:
            start=p(j,.057,.94)
            cable([start,(start[0]*.88,.124,start[2]-.175),(start[0]*.69,.212,.201)],iron,.017)
        drift(.166,.421,.498,.288,.192,-.241,12)
    else:
        shell('trunk',[(-.496,1),(.504,1)],oxide)
        flange(-.408,.056,weathered)
        flange(.223,.029,iron)
        shell('faded stripe',[(.131,1.004),(.173,1.004)],oldgold)
        for j in [1,4,6]:rod('seam',p(j,-.348),p(j,.191),.012,trim)
        shape('plug',[p(j,.497,.995) for j in range(count)],[tuple(range(count))],stain)

def salvageBay(h):
    # Compressed cargo in an old container, fatigued on its open side.
    box('cargo',(0,0,h*.482),(.856,.855,h*.917),stain)
    for z in [.087,h-.081]:
        box('rail',(0,0,z),(.942,.935,.135),weathered)
    for t in [-.407,.407]:
        for u in [-.411,.411]:
            box('stanchion',(t,u,h*.5),(.09,.087,h-.022),trim)
    for j in range(6):
        y=-.313+.126*j
        box('wall',(.433,y,h*.48),(.066,.119,h-.218),sienna if j!=3 else oxide)
        box('cap',(.006,y,h-.029),(.74,.091,.043),oxide if j%2 else sienna)
    for x in [-.21,.21]:
        box('cargo door',(x,.431,h*.5),(.377,.057,h-.32),oxide).rotation_euler.y=.127 if x>0 else -.022
        rod('latch',(x,.463,.258),(x,.463,h-.22),.029,trim)
    box('unit marking',(.47,-.155,h*.716),(.02,.211,.155),bone)
    for z in [.16,h-.176]:
        for y in [-.412,.412]:box('post cap',(.422,y,z),(.115,.118,.133),oldgold)
    cable([(.426,.406,h-.02),(.438,.282,h-.55),(.449,-.285,h-.191)])
    for j in range(4):
        lump((.388,-.318+.176*j,.01),.096,.169,.293-j*.054,sand,5+j)

def batteredWall(h,v):
    # The same top and lower rails identify full height even where the facing
    # is all that remains of the original container.
    bulkhead(h,v)
    rng=random.Random(51+v)
    for ob in list(bpy.data.objects):
        if ob in keep:continue
        if ob.active_material==amber:
            ob.active_material=oldgold if v else amber
        if v==1 and ob.name.split('.')[0] in ['web','boss','pin','gills']:
            bpy.data.objects.remove(ob,do_unlink=True)
    if v==1:
        for j in range(6):
            t=-.304+.121*j
            box('corrugation',(.462,t,h*.473),(.036,.102,h-.349),oxide if j==2 else sienna,.008)
            box('corrugation',(t,.462,h*.473),(.102,.036,h-.349),oxide,.008)
            box('ribs',(t*.781,0,h-.031),(.066,.473,.036),weathered,.009)
        for t in [-.203,.203]:
            rod('bolts',(t,.482,.218),(t,.482,h-.285),.021,trim)
        box('old tag',(.483,.141,h*.683),(.008,.244,.137),bone,.005)
        box('split',(.491,.192,h*.683),(.009,.03,.14),oxide,0)
    for face in range(2):
        for i in range(4+v):
            u=rng.uniform(-.317,.315);width=rng.uniform(.012,.056)
            depth=rng.uniform(.008,.078)
            def point(t,n,z):return (n,t,z) if face else (t,n,z)
            verts=[point(u-width*.66,.5,h-.027),point(u+width*.52,.5,h-.024),
                   point(u+width*.22,.501,h-.056-depth*.23),point(u,.5,h-.042-depth)]
            shape('paint loss',verts,[(0,1,2,3)],weathered if i%2 else oxide)
            verts=[point(u-width*.84,.467,h),point(u+width*.57,.473,h),
                   point(u+width*.29,.452-depth*.56,h),point(u-.023,.438,h)]
            shape('chipped cap',verts,[(0,1,2,3)],oxide if i%3 else deck)
    for j in range(5):
        y=-.22+j*.14
        lump((.42,y,.008),.064,.109,rng.uniform(.064,.225),ochre if j==1 else sand,8+j)

if __name__=='__main__':
    random.seed(721)
    clear();depot(106/Z);render('workshop',136,198,166)
    for i,fn in [(7,strata),(8,lambda h:conduit(h,False)),(9,lambda h:conduit(h,True)),(10,salvageBay)]:
        clear();fn(54/Z);render('scrap-'+str(i),88 if i in (8,9) else 64,94 if i in (8,9) else 86,70)
    for i in range(3):
        clear();batteredWall(54/Z,i);render('wall-'+str(i),64,86,70)
