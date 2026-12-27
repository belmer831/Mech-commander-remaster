"""Salvage 02B. Blender 4.3, no plugins. Run blender -b -t 4 -P model.py -- <output-dir>."""
from pathlib import Path
import math as m
import sys
import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index('--')+1]).resolve()
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=36
scene.cycles.use_denoising=False
scene.cycles.max_bounces=3
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.view_settings.view_transform='Standard'
scene.world=bpy.data.worlds.new('Soft fill')
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.56,.61,.74,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.61
part=bpy.data.collections.new('02B   /   Recovery gear')
scene.collection.children.link(part)

def color(code):
    def lin(k):
        x=k/255
        return x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4
    return tuple(lin(int(code[i:i+2],16)) for i in (0,2,4))+(1,)

def paint(name,code,metal=.16,rough=.53):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    mat.diffuse_color=color(code)
    p=mat.node_tree.nodes['Principled BSDF'].inputs
    p['Base Color'].default_value=mat.diffuse_color
    p['Metallic'].default_value=metal
    p['Roughness'].default_value=rough
    # Two scales of uneven oxidation and a contact shade on the milled surfaces.
    if name in ('Reclaimed brass','Bronze edge','Forged steel','Blued iron','Orange insulation','Milled facet'):
        nt=mat.node_tree
        def node(kind,x,y):
            q=nt.nodes.new('ShaderNode'+kind)
            q.location=(x,y)
            return q
        noise=node('TexNoise',-1170,410)
        noise.inputs['Scale'].default_value=10
        noise.inputs['Detail'].default_value=4
        noise.inputs['Roughness'].default_value=.73
        ramp=node('ValToRGB',-900,400)
        ramp.color_ramp.elements[0].position=.31
        ramp.color_ramp.elements[0].color=color('7a3918' if name=='Reclaimed brass' else '402321')
        ramp.color_ramp.elements[1].position=.6
        ramp.color_ramp.elements[1].color=color(code)
        ramp.color_ramp.elements.new(.41).color=tuple(c*.8 for c in color(code)[:3])+(1,)
        nt.links.new(noise.outputs['Fac'],ramp.inputs['Fac'])
        ao=node('AmbientOcclusion',-590,345)
        ao.inputs['Distance'].default_value=.45
        ao.samples=8
        nt.links.new(ramp.outputs[0],ao.inputs['Color'])
        nt.links.new(ao.outputs['Color'],p['Base Color'])
    return mat

brass=paint('Reclaimed brass','cf8323')
lip=paint('Worn rim','ffcf75')
side=paint('Bronze edge','78432a')
ink=paint('Oxide shadow','241a20',.02)
iron=paint('Forged steel','574348')
cool=paint('Blued iron','3c3844')
light=paint('Milled facet','978183')
nickel=paint('Bright fracture','f3dbb5',.27)
red=paint('Orange insulation','e95113',.02)
black=paint('Black insulation','302834',.02)
cu=paint('Exposed copper','ff9437',.35)
def mesh(name, verts, faces, mats):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    for mat in dict.fromkeys(mats):data.materials.append(mat)
    for p,mat in zip(data.polygons,mats): p.material_index=data.materials.find(mat.name)
    data.update()
    ob=bpy.data.objects.new(name,data)
    part.objects.link(ob)
    return ob

# Counterclockwise profiles. Each section carries the finish up to the next loop.
def shell(name, sections):
    verts=[];faces=[];mats=[]
    n=len(sections[0][0])
    for i,(ring,mat) in enumerate(sections):
        verts+=ring
        for j in range(n):
            a=i*n; b=((i+1)%len(sections))*n; k=(j+1)%n
            faces.append((a+j,a+k,b+k,b+j))
            mats.append(mat[j%len(mat)] if isinstance(mat,list) else mat)
    return mesh(name,verts,faces,mats)
def polar(a,r,h):
    return (r*m.cos(a),r*m.sin(a),h)
def ring(n,r,h,off=0):
    return [polar(m.tau*j/n+off,r,h) for j in range(n)]
def turned(name,n,keys,off=0):
    return shell(name,[(ring(n,r,z,off),mat) for r,z,mat in keys])
# Flats on tooth tips, clipped corners and recessed roots. No teeth missing.
profile=[(-22.5,.734),(-16,.734),(-13.5,.756),(-10.8,.975),(-9.5,1),(9.5,1),(10.8,.975),(13.5,.756),(16,.734)]
def gear_loop(z,s):
    return [polar(m.radians(45*k+a), r*s,z) for k in range(8) for a,r in profile]
def center_loop(z,r):
    return [polar(m.radians(45*k+a),r,z) for k in range(8) for a,_ in profile]
shell('01 • Eight-tooth gear',[
    (gear_loop(-.074,.947),ink),(gear_loop(-.042,1),side),
    (gear_loop(.192,1),lip),(gear_loop(.228,.963),brass),
    (center_loop(.228,.421),side),(center_loop(.228,.192),ink),(center_loop(-.074,.192),ink)])
turned('02 • Seat',24,[(.388,.228,ink),(.388,.245,side),(.352,.261,ink),(.19,.261,ink),(.19,.228,ink)])
turned('03 • Hex locknut',6,[(.367,.244,ink),(.401,.266,iron),(.401,.429,light),(.365,.464,iron),(.234,.464,ink),(.211,.443,ink),(.211,.244,ink)],.058)
# An open tube with a raking, fractured rim and a dark bore.
n=18
heights=[.91,.883,.92,.843,.86,.797,.743,.788,.718,.736,.715,.768,.754,.818,.81,.876,.858,.916]
def cut(r,offset):
    return [polar(m.tau*j/n,r,z+offset) for j,z in enumerate(heights)]
shell('04 • Sheared shaft',[
    (ring(n,.205,.247),cool),(ring(n,.205,.47),[iron,cool,cool,cool,iron,cool]),
    (cut(.205,-.024),light),(cut(.201,0),[nickel,light,nickel,nickel]),
    (cut(.135,-.009),ink),(ring(n,.135,.247),ink)])
turned('05 • Cavity',16,[(.17,.531,ink),(.17,.544,ink),(.001,.544,ink),(.001,.531,ink)])
# Round insulated cable with separately modeled, flared conductor ends.
def wire(name,pts,r,mat,steps=14,sides=8):
    a,b,c,d=map(Vector,pts)
    loops=[]
    for i in range(steps+1):
        t=i/steps; u=1-t
        p=u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d
        tangent=(u*u*(b-a)+2*t*u*(c-b)+t*t*(d-c)).normalized()
        x=tangent.cross(Vector((0,1,0))).normalized()
        y=tangent.cross(x)
        loops.append([tuple(p+r*(m.cos(m.tau*j/sides)*x+m.sin(m.tau*j/sides)*y)) for j in range(sides)])
    faces=[(i*sides+j,i*sides+(j+1)%sides,(i+1)*sides+(j+1)%sides,(i+1)*sides+j) for i in range(steps) for j in range(sides)]
    faces+=[tuple(reversed(range(sides))),tuple(range(sides*steps,sides*(steps+1)))]
    mesh(name,sum(loops,[]),faces,[mat]*(len(faces)-1)+[ink])
    return d,tangent,x,y
for num,mat,pts in [
        (1,red,[(.012,-.058,.6),(-.02,-.1,1.29),(.395,-.139,1.136),(.516,-.16,.92)]),
        (2,black,[(.036,.035,.62),(.034,.061,1.21),(.323,-.005,1.03),(.357,-.09,.826)])]:
    end,tan,x,y=wire('06 • Lead '+str(num),pts,.052,mat)
    for j in range(3):
        a=m.tau*j/3; v=m.cos(a)*x+m.sin(a)*y
        f=end+v*.017-tan*.01
        tip=end+tan*[.128,.092,.112][j]+v*.055
        wire('07 • Copper %d.%d'%(num,j),[f,f+tan*.06,tip-tan*.04,tip],.014,cu,3,6)

# Put the origin on the ground and keep the same framing as the blockout.
for obj in part.objects:
    for v in obj.data.vertices: v.co.z+=.074
# Orthographic game camera. The diameter in the game is just under one tile.
def aim(obj,at=(0,0,.344)):
    obj.rotation_euler=(Vector(at)-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(0,-8.660254,5.344))
cam=bpy.context.object;scene.camera=cam;aim(cam)
cam.name='Battlefield • 30 degrees'
cam.data.type='ORTHO';cam.data.ortho_scale=2.32
for x,y,z,energy,size in [(-3,-4,6,340,4),(2,3,3,196,3),(-1,-2,1,14,2)]:
    bpy.ops.object.light_add(type='AREA',location=(x,y,z))
    o=bpy.context.object;o.data.energy=energy;o.data.shape='DISK';o.data.size=size
    aim(o)
bpy.ops.object.select_all(action='DESELECT')
for ob in part.objects:ob.select_set(True)
bpy.context.view_layer.objects.active=part.objects[0]
print('Model triangles',sum(len(p.vertices)-2 for o in part.objects for p in o.data.polygons))
# glTF has no Blender noise or contact shaders. Export their painted base
# colors, then reconnect the procedural finishes for the native model.
finishes = []
for mat in bpy.data.materials:
    if mat.use_nodes:
        base = mat.node_tree.nodes['Principled BSDF'].inputs['Base Color']
        for link in list(base.links):
            finishes.append((mat.node_tree, link.from_socket, base))
            mat.node_tree.links.remove(link)
bpy.ops.export_scene.gltf(filepath=str(out/'Salvage-02B.glb'),export_format='GLB',use_selection=True,export_yup=True)
for tree, output, base in finishes:
    tree.links.new(output, base)

def render(res,stem):
    scene.render.resolution_x=scene.render.resolution_y=res
    scene.render.filepath=str(out/(stem+'.png'))
    bpy.ops.render.render(write_still=True)
render(720,'studio')
scene.cycles.samples=48
render(128,'pickup')
scene.cycles.samples=32
scene.render.resolution_x=scene.render.resolution_y=1024
scene.render.filepath='//Salvage.png'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Salvage-02B.blend'),compress=True)
