"""Wedge A2: reproducible two-part orthographic sprite bake, Blender 4.3.
Run: blender -b -t 4 -P render_wedge.py -- /path/to/output
Frame 0..15 = rotating head, frame 16 = anchored plinth.
Coordinates use x forward, -y right; the 2:1 game projection is exact.
"""
import bpy, math, os, sys
from mathutils import Vector
from math import cos,sin,pi
out = sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else '/tmp/wedge'
os.makedirs(out,exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
S=.1
def V(p): return tuple(v*S for v in p)
def material(name, base, light, metal=.45, rough=.63, noise=19):
    m=bpy.data.materials.new(name); m.diffuse_color=(*base,1); m.use_nodes=True
    nt=m.node_tree; bs=nt.nodes.get('Principled BSDF')
    bs.inputs['Metallic'].default_value=metal; bs.inputs['Roughness'].default_value=rough
    tex=nt.nodes.new('ShaderNodeTexNoise'); tex.inputs['Scale'].default_value=noise; tex.inputs['Detail'].default_value=3; tex.inputs['Roughness'].default_value=.75
    coord=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(coord.outputs['Generated'],tex.inputs['Vector'])
    ramp=nt.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position=.23; ramp.color_ramp.elements[0].color=(*base,1); ramp.color_ramp.elements[1].position=.77; ramp.color_ramp.elements[1].color=(*light,1)
    nt.links.new(tex.outputs['Fac'],ramp.inputs[0]); nt.links.new(ramp.outputs['Color'],bs.inputs['Base Color'])
    bump=nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=.18; bump.inputs['Distance'].default_value=.019; nt.links.new(tex.outputs['Fac'],bump.inputs['Height']); nt.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    return m
steel=material('graphite painted steel',(.028,.026,.022),(.090,.078,.065),.42,.63)
edge=material('machined grey edge',(.085,.076,.065),(.21,.19,.16),.52,.53)
dark=material('recessed gunmetal',(.022,.024,.024),(.066,.069,.068),.5,.5)
red=material('oxide red enamel',(.095,.013,.008),(.26,.045,.024),.26,.7)
dust=material('dusty pedestal steel',(.040,.034,.027),(.115,.090,.066),.32,.78)
black=material('sensor bezel',(.012,.014,.015),(.029,.03,.032),.3,.55)
amber=bpy.data.materials.new('amber optic'); amber.use_nodes=True
bs=amber.node_tree.nodes.get('Principled BSDF'); bs.inputs['Base Color'].default_value=(.95,.32,.035,1); bs.inputs['Emission Color'].default_value=(1,.26,.015,1); bs.inputs['Emission Strength'].default_value=.8; bs.inputs['Roughness'].default_value=.3
lens=material('optical glass',(.045,.07,.072),(.15,.24,.24),.65,.22)
base=[]; head=[]
def finish(o,ma,bevel=.3, group=head):
    o.data.materials.append(ma)
    if bevel:
        mod=o.modifiers.new('machined bevel','BEVEL'); mod.width=bevel*S; mod.segments=2
        mod=o.modifiers.new('weighted face normals','WEIGHTED_NORMAL'); mod.keep_sharp=True
    group.append(o); return o
def mesh(name,verts,faces,ma,bevel=.3,group=head):
    me=bpy.data.meshes.new(name); me.from_pydata([V(v) for v in verts],[],faces);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
    return finish(ob,ma,bevel,group)
def rings(name,levels,ma,bevel=.3,group=head):
    n=len(levels[0]); vertices=sum(levels,[]); faces=[tuple(reversed(range(n)))]
    for j in range(len(levels)-1):
        for i in range(n): faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    faces.append(tuple(range((len(levels)-1)*n,len(levels)*n)))
    return mesh(name,vertices,faces,ma,bevel,group)
def octrect(x0,x1,y0,y1,c,z):
    return [(x0+c,y0,z),(x1-c,y0,z),(x1,y0+c,z),(x1,y1-c,z),(x1-c,y1,z),(x0+c,y1,z),(x0,y1-c,z),(x0,y0+c,z)]
def block(name,p,d,ma,bevel=.35,group=head):
    bpy.ops.mesh.primitive_cube_add(size=1,location=V(p));o=bpy.context.object;o.name=name;o.dimensions=V(d);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return finish(o,ma,bevel,group)
def cyl(name,p,r,depth,ma,group=head,axis='Z',vertices=24,bevel=.25):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r*S,depth=depth*S,location=V(p))
    o=bpy.context.object;o.name=name
    if axis=='X':o.rotation_euler.y=pi/2
    return finish(o,ma,bevel,group)
# Fixed low plinth: chamfered square footprint, flat sloping shoulders, four corner bolted anchor ears.
rings('plinth',[octrect(-15,15,-15,15,4,0),octrect(-15,15,-15,15,4,3),octrect(-12,12,-12,12,4,7)],dust,.45,base)
for x in (-13,13):
 for y in (-13,13):
    rings('anchor ear',[octrect(x-3.4,x+3.4,y-3.4,y+3.4,.8,0),octrect(x-3,x+3,y-3,y+3,.7,4)],steel,.35,base)
    cyl('anchor cap',(x,y,4.35),1.35,.7,edge,base,vertices=6)
# Red side bands, not a glowing ring.
for x in (-15.05,15.05):
 block('oxide identification stripe',(x,0,1.8),(.2,9,1.35),red,.09,base)
for y in (-15.05,15.05):
 block('oxide identification stripe',(0,y,1.8),(9,.2,1.35),red,.09,base)
cyl('fixed bearing',(0,0,7.8),10.5,2,edge,base)
cyl('dark bearing gap',(0,0,9.1),9.5,1.4,dark,base)
# Rotating head. Sculpted stepped wedge with actual variable-height, chamfered surfaces.
cyl('rotating bearing',(0,0,10.35),9.65,1.8,steel)
lower=octrect(-12.8,12.7,-9.8,9.8,4,11.8)
belt=octrect(-15,14,-13,13,4.2,18.0)
roof0=octrect(-13.2,11.6,-10.1,10.1,3.4,0)
roof=[(x,y,26.0-.28*x) for x,y,_ in roof0]
rings('sculpted wedge shell',[lower,belt,roof],steel,.45)
# Additional sculpted cheek slabs: broad rear shoulders taper into front stepped notches.
for side in (-1,1):
    # Cheek overlays span actual volume; top follows the roof slope.
    pts=[(-12,side*11.3,15.4),(5.5,side*12.6,15.5),(11.8,side*9.1,12.6),(12.9,side*8.2,17.4),(5.4,side*13.5,20.3),(-11,side*12.8,24.0)]
    # Use a simple convex-ish prism with rails along the outside.
    inner=[(x,y-side*1.1,z) for x,y,z in pts]
    faces=[tuple(range(6)),tuple(reversed(range(6,12)))] + [(i,(i+1)%6,(i+1)%6+6,i+6) for i in range(6)]
    mesh('stepped cheek armor',pts+inner,faces,steel,.32)
# Oxide dorsal armor follows sloping roof, including angular neck near the cannon.
panel=[(-10.5,-6.4),(-10.5,6.4),(5.4,6.4),(10.4,2.8),(10.4,-2.8),(5.4,-6.4)]
# reverse winding if needed for correct top normal
panel=list(reversed(panel))
rings('red dorsal armor',[[(x,y,26-.28*x+.04) for x,y in panel],[(x,y,26-.28*x+.7) for x,y in panel]],red,.22)
# Rear dorsal cover slopes with roof.
o=block('raised rear maintenance cap',(-10,0,29.8),(5.2,9.4,1.6),red,.36);o.rotation_euler.y=math.atan(.28)
# Front offset optics and a short single cannon, recessed black cheek window.
block('optics armored surround',(13.3,5.9,20.1),(1.3,7.3,5.05),edge,.35)
block('recessed sensor window',(14.02,5.9,20.1),(.28,6.3,4.0),black,.23)
cyl('optical lens',(14.35,7.15,20.1),1.28,.68,lens,axis='X',vertices=20,bevel=.18)
block('amber status lamp',(14.25,4.0,20.2),(.40,1.35,1.4),amber,.14)
# Barrel center x-forward, slightly offset right. Hollow beveled muzzle, not a black decal.
by=-2.8;bz=20
block('cannon root mantle',(13.3,by,bz),(5,7.3,6.1),dark,.52)
block('cannon body',(19.6,by,bz),(10.4,5.3,4.8),steel,.48)
def muzzle_ring():
    def section(x,ry,rz):
        c=.6
        return [(x,by-ry+c,bz-rz),(x,by+ry-c,bz-rz),(x,by+ry,bz-rz+c),(x,by+ry,bz+rz-c),(x,by+ry-c,bz+rz),(x,by-ry+c,bz+rz),(x,by-ry,bz+rz-c),(x,by-ry,bz-rz+c)]
    vs=section(23.7,2.9,2.55)+section(26,2.7,2.4)+section(26,1.6,1.4)+section(24.4,1.6,1.4)
    faces=[]
    for j in range(3):
     for i in range(8):faces.append((j*8+i,j*8+(i+1)%8,(j+1)*8+(i+1)%8,(j+1)*8+i))
    o=mesh('hollow muzzle collar',vs,faces,edge,.14); o.data.materials.append(dark)
    for p in o.data.polygons:
        if p.index>=16:p.material_index=1
    block('bore interior',(24.35,by,bz),(.1,3.2,2.8),black,.05)
muzzle_ring()
# Broad service seams and rear trim remain readable at 1x.
block('rear lower service plate',(-14.8,0,18),(.6,12,3.7),dark,.2)
for y in (-4,0,4): block('rear cooling fin',(-15.2,y,18),(.45,1.65,2.6),edge,.1)
# All mesh transforms rotate together about the center of bearing.
root=bpy.data.objects.new('Wedge rotating assembly',None);bpy.context.collection.objects.link(root)
for o in head:o.parent=root
# Exact 2:1 game projection: x forward projects down-right at direction zero.
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=False
scene.render.resolution_x=288;scene.render.resolution_y=288;scene.render.resolution_percentage=100
scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO'
pixels_per_unit=1.21*10
cam.data.ortho_scale=144/pixels_per_unit
eye=Vector((math.sqrt(3/8),-math.sqrt(3/8),.5))
rot=(-eye).to_track_quat('-Z','Y'); up=rot@Vector((0,1,0))
target=up*(32/pixels_per_unit)
cam.location=target+eye*20;cam.rotation_euler=rot.to_euler()
def light(name,p,power,size,color):
    bpy.ops.object.light_add(type='AREA',location=p);o=bpy.context.object;o.name=name;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.data.color=color;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
light('warm key',(3,-5,8),1200,5,(1,.88,.73)); light('sky fill',(-3,3,6),750,6,(.77,.87,1));light('edge fill',(-4,-1,3),300,4,(1,.89,.77))
scene.world.color=(.17,.17,.17)
# Ensure vertex winding/normals are consistent on authored ring meshes.
for o in base+head:
 bpy.context.view_layer.objects.active=o;o.select_set(True)
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT');o.select_set(False)
# Save model with both assemblies visible, then bake.
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,'Wedge-A2.blend'))
for o in base:o.hide_render=True
for i in range(16):
 root.rotation_euler.z=-i*2*pi/16
 scene.render.filepath=os.path.join(out,f'head{i:02}.png');bpy.ops.render.render(write_still=True)
for o in head:o.hide_render=True
for o in base:o.hide_render=False
scene.render.filepath=os.path.join(out,'base.png');bpy.ops.render.render(write_still=True)
