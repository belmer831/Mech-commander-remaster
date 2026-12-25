"""S3/P2 concept-locked two-part isometric game sprite. Original fictional game asset."""
import bpy, math, os, sys
from mathutils import Vector
from math import pi, cos, sin
out=sys.argv[sys.argv.index('--')+1]
os.makedirs(out,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
S=.1
def v(p):return tuple(q*S for q in p)
def srgb(h):
 c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
 return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)
def mat(name,color):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*srgb(color),1)
 nt=m.node_tree;nt.nodes.clear();o=nt.nodes.new('ShaderNodeOutputMaterial');e=nt.nodes.new('ShaderNodeEmission')
 g=nt.nodes.new('ShaderNodeNewGeometry');dot=nt.nodes.new('ShaderNodeVectorMath');dot.operation='DOT_PRODUCT';dot.inputs[1].default_value=Vector((.35,-.65,1)).normalized();nt.links.new(g.outputs['Normal'],dot.inputs[0])
 mx=nt.nodes.new('ShaderNodeMath');mx.operation='MAXIMUM';mx.inputs[1].default_value=0;nt.links.new(dot.outputs['Value'],mx.inputs[0])
 mul=nt.nodes.new('ShaderNodeMath');mul.operation='MULTIPLY_ADD';mul.inputs[1].default_value= .81;mul.inputs[2].default_value=.57;nt.links.new(mx.outputs[0],mul.inputs[0])
 noise=nt.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=20;noise.inputs['Detail'].default_value=2
 n=nt.nodes.new('ShaderNodeMath');n.operation='MULTIPLY_ADD';n.inputs[1].default_value=.13;n.inputs[2].default_value=.94;nt.links.new(noise.outputs['Fac'],n.inputs[0])
 sh=nt.nodes.new('ShaderNodeMath');sh.operation='MULTIPLY';nt.links.new(n.outputs[0],sh.inputs[0]);nt.links.new(mul.outputs[0],sh.inputs[1])
 mix=nt.nodes.new('ShaderNodeVectorMath');mix.operation='SCALE';mix.inputs[0].default_value=srgb(color);nt.links.new(sh.outputs[0],mix.inputs[3]);nt.links.new(mix.outputs['Vector'],e.inputs['Color']);nt.links.new(e.outputs[0],o.inputs[0]);return m
sand=mat('P2 desert enamel','DCB77D');cap=mat('P2 roof sand','F6D99F');graphite=mat('P2 graphite armor','414455');red=mat('P2 oxide flank accent','FF4F30');plinth=mat('P2 foundation cast steel','787681');joint=mat('dark traverse joint','2A2932');barrel=mat('cannon graphite','626172');black=mat('optic/muzzle recess','12141C');edge=mat('subtle machined edges','B3B0A6')
base=[];head=[]
def mesh(name,verts,faces,ma,group,bevel=.25,smooth=False):
 me=bpy.data.meshes.new(name);me.from_pydata([v(p) for p in verts],[],faces);me.update()
 ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);me.materials.append(ma);group.append(ob)
 if smooth:
  for f in me.polygons: f.use_smooth=abs(f.normal.z)<.95
 if bevel:
  m=ob.modifiers.new('soft manufactured edges','BEVEL');m.width=bevel*S;m.segments=2
  m=ob.modifiers.new('weighted normals','WEIGHTED_NORMAL');m.keep_sharp=True
 return ob
def rings(name,levels,ma,group,bevel=.25,smooth=False):
 n=len(levels[0]);faces=[tuple(reversed(range(n)))]
 for j in range(len(levels)-1):
  for i in range(n):faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
 faces.append(tuple(range((len(levels)-1)*n,len(levels)*n)))
 return mesh(name,sum(levels,[]),faces,ma,group,bevel,smooth)
def disc(name,levels,ma,group,bevel=.22):
 return rings(name,[[(r*cos(i*2*pi/64),r*sin(i*2*pi/64),z) for i in range(64)] for r,z in levels],ma,group,bevel,True)
def block(name,p,d,ma,group=head,b=.3):
 bpy.ops.mesh.primitive_cube_add(size=1,location=v(p));o=bpy.context.object;o.name=name;o.dimensions=v(d);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(ma);group.append(o)
 if b:
  mod=o.modifiers.new('beveled armor edges','BEVEL');mod.width=b*S;mod.segments=2
  mod=o.modifiers.new('weighted normals','WEIGHTED_NORMAL');mod.keep_sharp=True
 return o
# Single tile circular foundation, broad continuous casting and visible traverse seam.
disc('anchored circular foundation',[(17.7,0),(17.7,4.8),(17.05,5.5)],plinth,base,.22)
disc('stationary traverse bearing',[(13.7,5.5),(13.7,6.5),(13.15,6.8)],joint,base,.16)
disc('rotating drum lower rim',[(13.0,6.55),(13.0,7.7)],joint,head,.16)
disc('main sand-painted cylindrical drum',[(12.9,7.5),(12.9,20.1),(11.9,22.5)],sand,head,.26)
disc('single broad beveled roof',[(11.8,22.15),(11.65,22.72),(10.65,23.08)],cap,head,.14)
# The one offset armor pod is deliberately a single chunky asymmetrical casting.
def pod_outline(z):
 return [(-12.3,-8,z),(-9.7,-13.1,z),(-3.5,-15.3,z),(4.5,-15.06,z),(5.2,-14.2,z),(5.2,-7.6,z),(-7.8,-7.5,z)]
outline=pod_outline(7.8)
# Use a convex clipped shape with tapered shoulder; the accent covers only the broad rear flank.
rings('offset graphite cheek armor',[outline,[(x,y,18.8) for x,y,_ in outline],[(x*.98,y*.98,20.0) for x,y,_ in outline]],graphite,head,.42)
# Visible red flank inset, deliberately narrow compared with the graphite cheek.
p0=(-9.7,-13.1);p1=(-3.5,-15.3)
dx,dy=p1[0]-p0[0],p1[1]-p0[1];ln=math.hypot(dx,dy);nx,ny=dy/ln,-dx/ln
p=[(p0[0]+dx*t+nx*.10,p0[1]+dy*t+ny*.10) for t in (.10,.93)]
rings('oxide red side identification panel', [[(p[0][0],p[0][1],8.5),(p[1][0],p[1][1],8.5),(p[1][0]-nx*.12,p[1][1]-ny*.12,8.5),(p[0][0]-nx*.12,p[0][1]-ny*.12,8.5)],[(p[0][0],p[0][1],18.4),(p[1][0],p[1][1],18.4),(p[1][0]-nx*.12,p[1][1]-ny*.12,18.4),(p[0][0]-nx*.12,p[0][1]-ny*.12,18.4)]],red,head,.045)
# Broad service details stay legible at the battlefield's portrait zoom.
# The rear cassette projects slightly beyond the cylinder, inside the base radius.
cool=mat('Cold metal fins','84939B')
ivory=mat('Wear edges','F8E4B0')
def boxring(x0,x1,y0,y1,c,z):
 return [(x0+c,y0,z),(x1-c,y0,z),(x1,y0+c,z),(x1,y1-c,z),
         (x1-c,y1,z),(x0+c,y1,z),(x0,y1-c,z),(x0,y0+c,z)]
def plate(name,x0,x1,y0,y1,c,lo,hi,ma,group=head):
 return rings(name,[boxring(x0,x1,y0,y1,c,lo),boxring(x0,x1,y0,y1,c,hi)],ma,group,.13)
rings('cast rear service hood',[
 boxring(-14.5,-8.5,-7,7,1.25,8.7),
 boxring(-15.4,-8.5,-7.6,7.6,1.35,10),
 boxring(-15.4,-8.5,-7.6,7.6,1.35,17.8),
 boxring(-13.75,-8.5,-7.1,7.1,1.15,20.5)],graphite,head,.23)
block('inset radiator',(-15.42,0,14.0),(.32,10.6,6.75),black,b=.14)
for i in range(3):
 louver=block('sloped cooling louver',(-15.86,0,11.75+2.22*i),(1.25,9.8,.9),cool,b=.12)
 louver.rotation_euler.y=-.24
for side in (-1,1):
 block('sand enamel rear guard',(-14.6,side*6.65,14),(2.55,1.85,9.6),sand,b=.35)
# Offset panel on the previously bare flank with an enamel stripe carried up onto the roof.
def band(name,levels,a0,a1,ma):
 def row(r,z):
  return [(r*cos(a),r*sin(a),z) for a in [a0+(a1-a0)*i/12 for i in range(13)]]
 vertices=[];faces=[]
 for j,(r,z) in enumerate(levels):
  vertices.extend(row(r,z))
  if j:
   for i in range(12):
    k=(j-1)*13+i
    faces.append((k,k+1,k+14,k+13))
 return mesh(name,vertices,faces,ma,head,0)
band('oxide identification sash',[(12.96,8.3),(12.96,20.1),(11.97,22.5),(11.73,22.80),(10.66,23.16)],1.36,1.92,red)
# Painted continuation on the roof. Flank band is centered slightly aft of the pivot.
mesh('roof identification panel',[(-3.65,10.07,23.18),(2.19,10.45,23.18),(2.32,4.4,23.18),(-3.65,4.4,23.18)],[(0,1,2,3)],red,head,0)
plate('recess around upper hatch',-7.9,4.5,-5.4,5.4,2.3,22.85,23.42,graphite)
plate('armored roof hatch',-7.1,3.9,-4.65,4.65,1.95,23.35,24.05,sand)
block('raised hatch hinge',(-6.25,0,24.3),(1.65,6.55,1.05),cool,b=.25)
# Low opposed hold-down shoes reinforce the stationary footing.
for i in range(4):
 a=i*pi/2
 shoe=plate('base anchor shoe',13.65,17.8,-3.05,3.05,.85,2.45,5.95,graphite,base)
 shoe.rotation_euler.z=a
 lid=plate('anchor wear plate',14.2,17.45,-2.62,2.62,.66,5.86,6.26,edge,base)
 lid.rotation_euler.z=a

# Simple recess, weapon jacket and opening, matching the concept's short fictional autocannon silhouette.
block('recessed optic housing',(12.05,0,18.65),(1.7,5.8,2.5),joint,b=.35)
block('dark optic slit',(12.97,0,18.65),(.2,4.55,1.38),black,b=.15)
block('square gun mantle',(12.65,0,12.6),(4.1,6.6,5.9),graphite,b=.38)
gun=block('rectangular cannon jacket',(19.1,0,12.6),(10.3,4.8,4.5),barrel,b=.35)
tip=block('recessed dark muzzle',(24.31,0,12.6),(.18,3.15,2.85),black,b=.17)
# Carry the unit color through the shoulder and add a single sight highlight.
block('amber lens',(13.12,0,18.65),(.20,3.15,.81),ivory,b=.08)
plate('oxide upper shoulder',-6.8,3.55,-14.05,-9.2,.8,19.8,20.52,red)
block('shoulder identification tab',(.55,-15.22,14.0),(4.5,.36,9.7),red,b=.13)
# Set a pivot at the bearing center; render the exact game projection.
root=bpy.data.objects.new('S3 revolving head',None);bpy.context.collection.objects.link(root)
for o in head:o.parent=root
bpy.ops.object.select_all(action='DESELECT')
for o in base+head:o.select_set(True)
bpy.context.view_layer.objects.active=base[0]
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT');bpy.ops.object.select_all(action='DESELECT')
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=False
scene.render.resolution_x=288;scene.render.resolution_y=288;scene.render.resolution_percentage=100
scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.view_settings.view_transform='Standard';scene.view_settings.look='None'
scene.render.use_freestyle=True
ls=bpy.context.view_layer.freestyle_settings.linesets[0];ls.select_silhouette=True;ls.select_border=True;ls.select_crease=False;ls.select_contour=True;ls.select_external_contour=True
ls.linestyle.color=(.012,.009,.008);ls.linestyle.thickness=2.7
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';scale=12.1;cam.data.ortho_scale=144/scale
eye=Vector((math.sqrt(3/8),-math.sqrt(3/8),.5));rot=(-eye).to_track_quat('-Z','Y');up=rot@Vector((0,1,0));cam.rotation_euler=rot.to_euler();cam.location=up*(32/scale)+eye*20
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,'Drum-S3-P2.blend'))
for o in base:o.hide_render=True
# Rest pose plus three barrel-only recoil poses. The mantle, drum and base never slide.
# Each pose is baked from the same model and camera so occlusion is correct in all directions.
for pose,travel in enumerate((0,1.5,3.0,4.5)):
 gun.location.x=(19.1-travel)*S
 tip.location.x=(24.31-travel)*S
 for i in range(16):
  root.rotation_euler.z=-i*2*pi/16
  name=f'head{i:02}.png' if pose==0 else f'recoil{pose}_{i:02}.png'
  scene.render.filepath=os.path.join(out,name);bpy.ops.render.render(write_still=True)
for o in head:o.hide_render=True
for o in base:o.hide_render=False
scene.render.filepath=os.path.join(out,'base.png');bpy.ops.render.render(write_still=True)
