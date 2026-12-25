"""First Contact. Reclamation depot, interlocking bulkheads and lift.
Run AFTER the base / landmark bakes. See README for the pack commands.
"""
import sys, pathlib
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from render_kit import *

# Warm grazes on the right edges, violet sky in the occluded faces.
for o in list(keep):
    if o.type=='LIGHT':
        keep.remove(o)
        bpy.data.objects.remove(o,do_unlink=True)
light('sun',(-4,2,7),630,1.8,(1,.64,.36))
light('sky',(4,1,5),115,5,(.58,.67,1))
light('bounce',(3,5,1),72,4,(1,.52,.29))
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.57,.62,1,1)
s.world.node_tree.nodes['Background'].inputs[1].default_value=.32
s.view_settings.view_transform='Standard'
s.view_settings.look='None'
s.cycles.samples=32
keep.update(bpy.data.objects)
# A fine ink keyline holds the silhouette at the native phone zoom.
if bpy.app.build_options.freestyle:
    s.render.use_freestyle=True
    config=s.view_layers[0].freestyle_settings
    lines=config.linesets[0] if config.linesets else config.linesets.new('cut edges')
    lines.select_crease=False
    if lines.linestyle is None:lines.linestyle=bpy.data.linestyles.new('depot ink')
    lines.linestyle.color=(.018,.012,.018)
    lines.linestyle.thickness=1.5
    lines.linestyle.alpha=.88

ink=mat('carbon black','191929','372d30',12,.25,.74)
blue=mat('navy primer','2d3042','525362',7,.31,.63)
iron=mat('riveted iron','484251','866155',13,.47,.66)
trim=mat('rubbed edges','93644c','c59873',22,.51,.55)
red=mat('terracotta enamel','993826','ec6a38',11,.12,.62)
amber=mat('safety paint','db6f05','ffc437',13,.08,.65)
deck=mat('sunbaked deck','774e44','ab8070',9,.42,.71)
cast=mat('sandblasted limestone','ad8870','e8ccac',12,.03,.88,.26)
slate=mat('basalt concrete','766458','a58a76',13,.02,.83,.20)
sky=mat('tinted window','45556a','8795a4',5,.15,.36)

def bulkhead(h,v):
    box('double skin',(0,0,h/2),(.862,.862,h-.1),ink)
    for z in [.062,h-.115]:
        box('structural channel',(0,0,z),(.97,.97,.117),iron)
    for side in range(2):
        def p(t,z,n=.456): return (n,t,z) if side==0 else (t,n,z)
        def face(t,z,n,w,d,l,m):
            box('armour',p(t,z,n),(d,w,l) if side==0 else (w,d,l),m,.009)
        face(0,h*.48,.434,.72,.022,.94,blue if v==1 else iron)
        for z in [.27,h-.35]:
            face(0,z,.45,.76,.03,.093,ink)
        if v==1:
            for j in range(6):
                face(0,.37+j*.127,.458,.62,.034,.074,blue)
        else:
            for t in [-.24,0,.24]: face(t,h*.48,.448,.048,.035,.89,ink)
        for sign in [-1,1]:
            t=sign*.354
            beam('web',(p(t,.116)),p(-t,h-.209),.078,.065,trim if v==2 else edge)
        rod('boss',p(0,h*.47,.478),p(0,h*.47,.502),.068,iron,8)
        rod('pin',p(0,h*.47,.5),p(0,h*.47,.511),.029,trim,6)
        face(0,h-.089,.477,.84,.035,.135,amber)
        for t in [.26,-.26]:
            face(t,h-.135,.496,.053,.009,.05,iron)
    for x in [-.424,.424]:
        for y in [-.424,.424]:
            box('post',(x,y,h/2),(.102,.102,h-.065),iron,.017)
            box('toe',(x,y,.083),(.135,.135,.133),trim,.017)
            box('casting',(x,y,h-.09),(.144,.144,.18),trim,.013)
            rod('countersink',(x,y,h-.012),(x,y,h+.001),.037,ink,8)
    box('recessed lid',(0,0,h-.069),(.844,.844,.069),deck)
    for sign in [-1,1]:
        box('cap lip',(sign*.434,0,h-.035),(.104,.71,.064),amber,.01)
        box('cap lip',(0,sign*.435,h-.035),(.77,.098,.064),amber if v!=2 else trim,.01)
    box('recess',(0,0,h-.033),(.556,.545,.018),ink,.017)
    if v==0:
        box('service panel',(0,0,h-.024),(.5,.487,.021),deck)
        for t in [-.16,.16]:box('latch',(t,0,h-.012),(.044,.14,.014),iron)
    else:
        for j in range(5):
            t=(j-2)*.099
            box('gills',(t,0,h-.023) if v==1 else (0,t,h-.023),
                (.052,.46,.033) if v==1 else (.46,.052,.033),iron,.006)

def barrier(h,v):
    box('foot',(0,0,.067),(.925,.848,.134),iron,.021)
    wedge('precast',(0,0,(h+.114)/2),(.844,.79),(.66,.619),h-.114,cast if v!=1 else slate)
    for x in [-.155,.155]:
        box('seal',(x,.377,h*.5),(.31,.055,.446),ink,.026).rotation_euler.x=.11
        box('replaceable rubbing plate',(x,.405,h*.5),(.266,.059,.39),amber,.019).rotation_euler.x=.11
        for z in [.34,.56]:
            rod('stud',(x,.414,z),(x,.444-.11*(z-.44),z),.024,iron,6)
    for j in range(3):
        box('heel paint',(.465,-.225+j*.22,.067),(.012,.108,.106),amber,.002).rotation_euler.x=-.41
    for y in [-.23,.23]:
        for z in [.26,.69]: rod('form tie',(.32,y,z),(.45-.114*z,y,z),.025,iron,8)
    for x in [-.241,.241]:
        for y in [-.226,.226]:
            rod('tie socket',(x,y,h-.014),(x,y,h),.025,deck,8)
    if v==2:box('cast anchor',(0,0,h-.009),(.239,.048,.018),iron,.008)

import render_landmarks as landmarks
def pulley(h):
    # Discarded reduction gear in its old steel shipping saddle.
    box('foot',(0,0,.072),(.93,.968,.14),iron)
    box('cradle',(0,0,.338),(.806,.846,.505),blue,.03)
    z=h-.47
    rod('gear',(-.331,0,z),(.211,0,z),.426,deck,24)
    for i in range(14):
        t=i*math.tau/14
        box('tooth',(-.03,.418*math.sin(t),z+.418*math.cos(t)),(.576,.129,.092),trim,.01).rotation_euler.x=-t
    rod('gear face',(.211,0,z),(.231,0,z),.354,ink,24)
    for i in range(6):
        t=i*math.tau/6
        rod('spoke',(.247,0,z),(.247,math.sin(t)*.356,z+math.cos(t)*.356),.045,iron)
    rod('bushing',(.211,0,z),(.343,0,z),.163,iron,16)
    rod('bore',(.337,0,z),(.356,0,z),.093,ink,16)
    for y in [-.34,.34]:
        beam('support',(.399,y,.133),(.399,y*.46,.689),.109,.118,trim)
        box('heel',(.407,y,.167),(.127,.21,.156),iron)

def receiver(base):
    # Shallow faceted paraboloid. The feed arm and rim follow its local axis.
    x,y,z=base
    rod('swivel mount',base,(x,y,z+.54),.072,iron)
    box('turntable',(x,y,z+.084),(.38,.38,.16),blue)
    center=Vector((x,y,z+.56))
    normal=Vector((.14,1,.56)).normalized()
    rot=normal.to_track_quat('Z','Y')
    def pt(r,t,d): return center+rot@Vector((r*math.cos(t),r*math.sin(t),d))
    rings=[(.015,-.038),(.19,.004),(.338,.098),(.354,.145),(.324,.142),(.196,.054),(.014,.008)]
    vs=[pt(r,j*math.tau/24,d) for r,d in rings for j in range(24)]
    fs=[(i*24+j,i*24+(j+1)%24,(i+1)*24+(j+1)%24,(i+1)*24+j) for i in range(6) for j in range(24)]
    mesh=bpy.data.meshes.new('receiver');mesh.from_pydata(vs,[],fs);mesh.update()
    dish=bpy.data.objects.new('parabolic receiver',mesh);bpy.context.collection.objects.link(dish)
    for m in [iron,trim,cast]:mesh.materials.append(m)
    for f in mesh.polygons:f.material_index=0 if f.index<48 else 1 if f.index<96 else 2
    rod('feed',center,center+normal*.32,.018,ink)
    rod('pickup',center+normal*.31,center+normal*.38,.046,amber)
    for j in range(3):rod('truss',pt(.29,j*math.tau/3,.12),center+normal*.32,.008,iron,6)

def workshop(h):
    box('plinth',(0,0,.083),(1.96,1.96,.166),iron,.035)
    box('building',(0,0,h/2),(1.822,1.822,h-.18),blue,.032)
    for x in [-.884,.884]:
        for y in [-.884,.884]:
            box('column',(x,y,h/2),(.154,.154,h-.08),iron)
            box('sleeve',(x,y,.223),(.201,.201,.431),deck)
            box('roof joint',(x,y,h-.15),(.206,.206,.255),trim)
    for z in [.17,1.57,h-.137]:
        box('horizontal girder',(0,0,z),(1.945,1.945,.115),iron)
        box('flashing',(0,0,z+.05),(1.954,1.954,.034),trim,.008)
    for y in [-.69,-.23,.23,.69]:
        box('folded steel',(.922,y,.86),(.06,.081,1.33),iron)
        for z in [.41,1.31]:
            rod('lock',(.95,y,z),(.985,y,z),.026,trim,6)
    for side in [0,1]:
        def face(t,z,n,w,d,l,m):
            box('clerestory',(n,t,z) if not side else (t,n,z),(d,w,l) if not side else (w,d,l),m,.009)
        face(0,2.074,.917,1.63,.044,.784,ink)
        for j in range(4):
            t=(j-1.5)*.39
            face(t,2.16,.943,.332,.017,.473,sky)
            face(t,1.811,.942,.32,.023,.146,blue)
            face(t,1.933,.96,.362,.03,.033,trim)
            face(t+.186,2.068,.961,.044,.043,.769,iron)
    box('door frame',(0,.924,.825),(1.342,.1,1.34),ink)
    for j in range(7):
        box('rolled shutter',(0,.977,.266+j*.169),(1.103,.046,.156),red,.02)
    box('door sill',(0,.99,.136),(1.145,.061,.12),iron)
    for sign in [-1,1]:
        x=sign*.693
        box('guide',(x,.957,.839),(.155,.108,1.399),amber)
        for j in range(5):
            box('warning',(x,1.013,.35+j*.23),(.152,.02,.092),iron,.005).rotation_euler.y=sign*.39
        box('stop',(x,.97,.175),(.181,.135,.293),iron)
    for y in [-.61,.51]:
        rod('drain',(1,y,.22),(1,y,1.43),.054,trim)
        for z in [.4,1.22]:rod('clamp',(1,y,z),(1,y,z+.059),.072,iron)
    box('roof deck',(0,0,h-.048),(1.984,1.984,.096),deck)
    for sign in [-1,1]:
        for v in [-.895,0,.895]:
            rod('stanchion',(sign*.895,v,h),(sign*.895,v,h+.257),.025,amber)
            box('shoe',(sign*.895,v,h+.037),(.092,.089,.072),iron)
        rod('stanchion',(0,sign*.895,h),(0,sign*.895,h+.257),.026,amber)
        for z in [h+.062,h+.252]:
            rod('railing',(sign*.895,-.918,z),(sign*.895,.918,z),.027,amber)
            rod('railing',(-.918,sign*.895,z),(.918,sign*.895,z),.027,amber)
    box('condenser',(.421,-.277,h+.16),(.593,.823,.285),iron,.03)
    box('shroud',(.421,-.277,h+.3),(.64,.851,.066),trim)
    for i in range(6):
        box('louver',(.42,-.552+i*.11,h+.332),(.417,.069,.023),ink,.006)
    for i in range(3):box('louver',(.423,.141,h+.075+.082*i),(.439,.025,.057),ink,.006)
    receiver((-.534,.277,h))
    for x,y,l in [(-.68,-.354,.961),(-.47,-.51,.63)]:
        rod('radio', (x,y,h),(x,y,h+l),.026,iron)
        rod('radio', (x,y,h),(x,y,h+.31),.068,blue)
        rod('beacon',(x,y,h+l-.095),(x,y,h+l),.032,amber)

def hatch(opening):
    # Clip metal ribs at the rim as the two leaves slide apart.
    landmarks.hatch(opening)
    r=1.15
    for sign in [-1,1]:
        for a,b in [(0,.124),(.19,1.04)]:
            left=r*opening+a
            right=min(r,r*opening+b)
            if right-left<.01: continue
            x=sign*(left+right)/2
            if not a:
                box('caution stripe',(x,0,.098),(right-left,2.25,.031),amber,.006)
            else:
                for y in [-.795,-.268,.268,.795]:
                    box('grating well',(x,y,.106),(right-left,.423,.028),ink,.009)
                    for i in range(7):
                        u=left+.061+i*.119
                        if u+.031<right:box('slat',(sign*u,y,.126),(.062,.376,.036),iron,.007)
                    box('lip',(x,y+.214,.126),(right-left,.039,.04),trim,.008)

if __name__=='__main__':
    clear();workshop(106/Z);render('workshop',136,198,166)
    for v in range(3):
        clear();bulkhead(54/Z,v);render('wall-'+str(v),64,86,70)
        clear();barrier(36/Z,v);render('low-'+str(v),64,68,52)
    for v,fn in [(6,pulley),(1,lambda h:salvage(h,1)),(4,landmarks.tank),(5,landmarks.sheetstack)]:
        clear();fn(54/Z);render('scrap-'+str(v),64,86,70)
    for i in range(3):
        clear();landmarks.flat_scrap(i);render('dressing-'+str(i),58,36,20)
    for i in range(9):
        clear();hatch(i/8);render('hatch-%02d'%i,192,112,58)
