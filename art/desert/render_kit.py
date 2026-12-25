"""Bake modular desert reclamation assets at the exact 2:1 battlefield projection.
Run: blender -b -t 8 -P art/desert/render_kit.py -- /tmp/desert-render
Pack: for f in /tmp/desert-render/*.png; do magick "$f" -define webp:lossless=true "src/assets/desert/$(basename "$f" .png).webp"; done
Dimensions are render pixels at zoom 1; output is supersampled 2x.
"""
import bpy, math, random, sys, pathlib
from mathutils import Vector
OUT=pathlib.Path(sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'src/assets/desert')
OUT.mkdir(parents=True,exist_ok=True)
random.seed(61)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES';s.cycles.samples=48;s.cycles.use_denoising=False
s.render.film_transparent=True;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA'
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
s.world=bpy.data.worlds.new('warm sky');s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.72,.82,1)
s.world.node_tree.nodes['Background'].inputs[1].default_value=.36
def light(name,loc,energy,size,color):
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.name=name;o.data.energy=energy;o.data.shape='DISK';o.data.size=size;o.data.color=color;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
light('sun key',(-4,-5,8),2200,3,(1,.77,.53))
light('sky fill',(5,2,6),950,5,(.62,.78,1))
light('edge',(1,-4,3),500,3,(1,.85,.69))
bpy.ops.object.camera_add();cam=bpy.context.object;s.camera=cam;cam.data.type='ORTHO'
D=Vector((.612372,.612372,.5));rot=(-D).to_track_quat('-Z','Y');cam.rotation_euler=rot.to_euler();UP=rot@Vector((0,1,0))
P=32*math.sqrt(2);Z=P*math.sqrt(.75)
keep=set(bpy.data.objects)
def srgb(x): return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
def col(h): return tuple(srgb(int(h[i:i+2],16)/255) for i in (0,2,4))
def mat(name,a,b=None,scale=9,metal=.35,rough=.66,bump=.1):
    m=bpy.data.materials.new(name);m.use_nodes=True
    ns=m.node_tree.nodes;links=m.node_tree.links;bs=ns.get('Principled BSDF')
    bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
    bs.inputs['Base Color'].default_value=(*col(a),1)
    if b:
        tex=ns.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=scale;tex.inputs['Detail'].default_value=4;tex.inputs['Roughness'].default_value=.7
        co=ns.new('ShaderNodeTexCoord');links.new(co.outputs['Object'],tex.inputs['Vector'])
        ramp=ns.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.28;ramp.color_ramp.elements[0].color=(*col(a),1);ramp.color_ramp.elements[1].position=.76;ramp.color_ramp.elements[1].color=(*col(b),1)
        links.new(tex.outputs['Fac'],ramp.inputs[0]);links.new(ramp.outputs[0],bs.inputs['Base Color'])
        bu=ns.new('ShaderNodeBump');bu.inputs['Strength'].default_value=bump;bu.inputs['Distance'].default_value=.025;links.new(tex.outputs['Fac'],bu.inputs['Height']);links.new(bu.outputs[0],bs.inputs['Normal'])
    return m
frame=mat('charcoal oxide','514136','96735a',16,.45,.64,.22)
edge=mat('rubbed steel','6f6559','b29c86',24,.7,.55,.14)
panel=[mat('rust painted panel','564b43','875c42',8,.4,.73,.15),mat('burnt blue-grey steel','46504e','78675a',9,.4,.72,.16),mat('dark iron','3f3c37','746453',11,.55,.7,.15)]
dark=mat('deep recess','252727','53463c',14,.3,.85)
gold=mat('ochre safety paint','a96425','e5af51',19,.29,.6,.15)
gold2=mat('worn amber','805024','c79749',8,.35,.76)
concrete=mat('warm cracked concrete','806c58','baa58a',19,.03,.86,.24)
rubber=mat('rubber seals','302a28','605149',16,.05,.83)
rock=mat('faceted sandstone','9a5836','ce9867',5,.01,.91,.25)
rust=mat('oxidized pipe','75442e','ba7e51',15,.5,.66,.2)
glass=mat('smoked industrial glass','35464b','526667',14,.6,.32,.03)
def finish(o,m,bevel=0):
    o.data.materials.append(m)
    if bevel:
        mod=o.modifiers.new('manufactured chamfer','BEVEL');mod.width=bevel;mod.segments=2
        mod=o.modifiers.new('weighted normals','WEIGHTED_NORMAL')
    return o
def box(name,loc,size,m,bev=.018):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,m,bev)
def rod(name,a,b,r,m,verts=12):
    a,b=Vector(a),Vector(b);d=b-a
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=d.length,location=(a+b)/2);o=bpy.context.object;o.name=name;o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    return finish(o,m,.009)
def beam(name,a,b,width,depth,m):
    a,b=Vector(a),Vector(b);d=b-a;o=box(name,(a+b)/2,(width,depth,d.length),m,.012)
    o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return o
def wedge(name,loc,bottom,top,h,m):
    bx,by=bottom;tx,ty=top;z=h/2
    vs=[(-bx/2,-by/2,-z),(bx/2,-by/2,-z),(bx/2,by/2,-z),(-bx/2,by/2,-z),(-tx/2,-ty/2,z),(tx/2,-ty/2,z),(tx/2,ty/2,z),(-tx/2,ty/2,z)]
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);o.location=loc;return finish(o,m,.035)
def clear():
    for o in list(bpy.data.objects):
        if o not in keep:bpy.data.objects.remove(o,do_unlink=True)
def bolt(x,y,z,axis='x'):
    d=(.027,0,0) if axis=='x' else (0,.027,0)
    rod('bolt',(x-d[0]/2,y-d[1]/2,z),(x+d[0]/2,y+d[1]/2,z),.024,edge,6)
def rail_faces(h,variant):
    # Solid bulkhead stays full height (no apparent holes). Recessed panels and external beams are within the tile.
    box('solid armored core',(0,0,h/2),(.83,.83,h-.1),panel[variant],.028)
    for z in [.045,h-.048]:
        box('perimeter frame',(0,0,z),(.94,.94,.09),frame,.023)
    for x in [-.429,.429]:
        for y in [-.429,.429]:
            box('corner girder',(x,y,h/2),(.08,.08,h-.08),edge,.014)
    for axis in ['x','y']:
        for v in [-1,1]:
            def p(t,z,n=.445): return (v*n,t,z) if axis=='x' else (t,v*n,z)
            for t in [-.25,.25]:
                box('panel web',p(t,h/2,.425),(.03,.085,h-.23) if axis=='x' else (.085,.03,h-.23),frame,.01)
            for t in [-.41,.41]:
                for z in [.15,h-.16]: bolt(*p(t,z,.47),axis)
            for t1,t2 in [(-.36,.36),(.36,-.36)]:
                if variant==1 and t1>0:continue
                beam('diagonal reinforcing strut',p(t1,.13),p(t2,h-.13),.064,.054,edge)
            # contrasting painted heel band
            if v==1:
                for t in [-.26,.02,.3]:
                    box('ochre edge plate',p(t,h-.135,.455),(.031,.18,.095) if axis=='x' else (.18,.031,.095),gold,.008)
    # segmented top with inset lid and tie-down cleats.
    box('upper armor',(0,0,h-.052),(.79,.79,.062),panel[(variant+1)%3],.02)
    for x in [-.32,.32]:
        box('roof wear strip',(x,0,h-.009),(.10,.69,.018),gold,.005)
    for y in [-.26,.26]: box('top joint',(0,y,h-.015),(.54,.022,.012),frame,.003)
def low(h,i):
    box('low cast foundation',(0,0,.045),(.91,.85,.09),frame,.025)
    wedge('cast revetment',(0,0,.09+(h-.13)/2),(.80,.74),(.61,.57),h-.13,concrete if i!=1 else panel[1])
    box('crown cap',(0,0,h-.024),(.61,.57,.048),gold2 if i==2 else edge,.022)
    for x in [-.23,.23]:
        box('replaceable yellow corner',(x,.349,h*.53),(.16,.052,.36),gold,.018)
    box('dark access inset',(0,.357,h*.44),(.19,.025,.21),frame,.016)
    for y in [-.25,.25]:
        box('lift slot',(0,y,h-.008),(.25,.06,.012),dark,.005)
    for z in [.12,h*.65]:
        for x in [-.30,.30]: bolt(x,.39 if z<.2 else .34,z,'y')
def salvage(h,i):
    if i==0:
        # broad grounded sandstone outcrop, not a crystal or narrow pillar.
        def crag(name,cx,cy,rx,ry,height,seed):
            rng=random.Random(seed)
            angles=[j*math.tau/7 for j in range(7)]
            vs=[]
            for z,r,ox,oy in [(0,1,0,0),(.48,.93,-.03,.02),(.86,.72,.03,-.02),(1,.48,.03,.02)]:
                for t in angles:
                    f=rng.uniform(.81,1.05)*r;vs.append((cx+ox+math.cos(t)*rx*f,cy+oy+math.sin(t)*ry*f,height*z))
            faces=[tuple(reversed(range(7))),tuple(range(21,28))]
            for ring in range(3):
                for j in range(7):
                    a=ring*7+j;b=ring*7+(j+1)%7;c=b+7;d=a+7
                    faces.extend([(a,b,c),(a,c,d)] if (j+ring)%2 else [(a,b,c,d)])
            mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],faces);mesh.update()
            o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);finish(o,rock)
        crag('main sandstone slab',-.09,-.08,.36,.36,h,41)
        crag('fractured rock',.25,.18,.22,.24,h*.62,12)
        crag('small debris',-.24,.25,.15,.19,h*.31,89)
    elif i==1:
        # upright sections of salvaged industrial pipe clamped into a common footprint
        box('steel skid',(0,0,.06),(.92,.92,.12),frame)
        for x,y,r,hh in [(-.19,-.19,.235,h),(.23,.18,.175,h*.87),(-.20,.25,.14,h*.72)]:
            rod('pipe casing',(x,y,.12),(x,y,hh-.05),r,rust,16)
            for z in [.2,hh-.06]:
                rod('flange',(x,y,z-.035),(x,y,z+.035),r+.027,edge,16)
            rod('dark end cap',(x,y,hh-.02),(x,y,hh),r*.69,dark,16)
        for z in [.25,.68*h]:box('compression brace',(0,0,z),(.91,.91,.07),frame,.015)
    else:
        box('scrap bale core',(0,0,h/2),(.84,.84,h-.07),dark,.04)
        for j in range(9):
            z=.10+j*(h-.2)/8
            x=random.uniform(-.065,.065);y=random.uniform(-.065,.065)
            o=box('crushed sheet',(x,y,z),(.79,.79,.15),[rust,panel[0],panel[1],edge][j%4],.026)
            o.rotation_euler[2]=random.uniform(-.08,.08)
        for x in [-.24,.24]:
            for y in [-.44,.44]:box('bale strap',(x,y,h/2),(.07,.036,h),edge,.008)
            box('bale top strap',(x,0,h-.017),(.07,.89,.034),edge,.008)
def building(h):
    box('workshop foundation',(0,0,.07),(1.97,1.97,.14),concrete,.035)
    box('workshop core',(0,0,h/2),(1.83,1.83,h-.13),panel[1],.045)
    for x in [-.89,.89]:
        for y in [-.89,.89]:box('structural column',(x,y,h/2),(.13,.13,h-.04),frame,.024)
    for z in [.2,h*.53,h-.09]:box('perimeter frame',(0,0,z),(1.94,1.94,.12),frame,.025)
    for x in [-.64,-.39,-.14,.11,.36,.61]:
        box('service wall corrugation',(x,.93,h*.70),(.075,.045,h*.28),edge,.015)
    for y in [-.66,-.33,0,.33,.66]:box('side rib',(.93,y,h*.49),(.045,.075,h*.84),frame,.015)
    # two inset service doors on the south elevation
    box('recess doorway',(0,.95,h*.31),(1.01,.07,h*.53),dark,.02)
    for x in [-.25,.25]:
        box('door leaf',(x,.996,h*.31),(.46,.033,h*.51),panel[0],.02)
        for z in [.28,.52,.76]:box('rolled horizontal rib',(x,1.012,z*h*.56),(.40,.02,.06),edge,.007)
    for x in [-.57,.57]:box('door jamb',(x,.985,h*.32),(.075,.065,h*.57),gold2,.013)
    box('side inspection slit',(.97,0,h*.76),(.04,1.26,.29),dark,.025)
    for y in [-.43,0,.43]:box('inspection glass',(1.0,y,h*.76),(.025,.36,.22),glass,.022)
    box('roof',(0,0,h-.015),(1.89,1.89,.09),panel[0],.04)
    for y in [-.68,.68]:box('roof safety stripe',(0,y,h+.02),(1.55,.12,.025),gold,.008)
    # roof service equipment, contained within the small visual allowance above the full-occlusion crest
    box('roof ventilation',(0,-.32,h+.12),(.78,.55,.24),panel[1],.035)
    for x in [-.25,0,.25]:box('vent',(x,-.31,h+.248),(.16,.39,.022),dark,.008)
    for x in [-.70,.70]:box('roof handrail', (x,.62,h+.08),(.055,.46,.055),gold2,.012)
    for x,y in [(.64,.48),(-.64,.48)]:
        rod('roof anchor',(x,y,h),(x,y,h+.25),.035,edge)
def render(name,w,h,ground):
    # Height and width in logical game pixels; center ground anchor matches Canvas art.
    s.render.resolution_x=w*2;s.render.resolution_y=h*2;s.render.resolution_percentage=100
    cam.data.ortho_scale=max(w,h)/P
    target=UP*((ground-h/2)/P);cam.location=target+D*12
    s.render.filepath=str(OUT/(name+'.png'));bpy.ops.render.render(write_still=True)
if __name__=='__main__':
    for i in range(3):
        clear();rail_faces(54/Z,i);render('wall-'+str(i),64,86,70)
        clear();low(36/Z,i);render('low-'+str(i),64,68,52)
        clear();salvage(54/Z,i);render('scrap-'+str(i),64,86,70)
    clear();building(106/Z);render('workshop',136,182,150)
