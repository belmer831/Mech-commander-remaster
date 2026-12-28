"""R1 radar. Use the drum sentry's scale, palette, cel shader and ground anchor.
blender -b -t 4 --python art/relay/render_relay.py -- /tmp/r1
magick montage /tmp/r1/part*.png -background none -tile 8x9 -geometry 144x144+0+0 -depth 8 -strip src/assets/relay-r1.png
blender -b -t 4 --python art/relay/render_relay.py -- /tmp/r1 --satellite
magick /tmp/r1/satellite.png -resize 144x144 -strip -depth 8 src/assets/relay-post.png
"""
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
# Stationary casting. Keep the broad sash and the fin cassette legible at 1x.
disc('steel foot ring',[(16,0),(16,3.4),(14,4)],joint,base)
disc('desert drum',[(14.6,3.4),(14.6,14),(13.8,15)],sand,base)
disc('service lid',[(14,14.9),(13.5,15.6),(12.7,15.9)],cap,base)
for i in range(4):
 a=i*pi/2
 for name,r,z,size,m in [('anchor',15,2.6,(5.6,5,5.2),graphite),('bolt',15,5.3,(2,2,.5),edge)]:
  block(name,(r*cos(a),r*sin(a),z),size,m,base).rotation_euler.z=a
for z,d,m in [(9.3,(3,12,8),joint)]+[(z,(1.8,10,1),edge) for z in (7,9.2,11.4)]:
 block('heat exchanger',(14.9 if m==edge else 13.6,0,z),d,m,base)
def strip(name,paths,m,group):
 n=len(paths[0])
 faces=[]
 for j in range(len(paths)-1):
  for i in range(n-1):
   k=i+j*n; faces.append((k,k+1,k+n+1,k+n))
 return mesh(name,sum(paths,[]),faces,m,group,0)
strip('oxide sash',[[(r*cos(a/20),r*sin(a/20),z) for a in range(-31,-20)]
 for r,z in [(14.75,3.5),(14.75,14),(14,15.2),(12.8,16),(6,16)]],red,base)
disc('yaw bearing',[(9.3,15.8),(9.3,18),(7.8,19)],joint,base)
# The forks carry a common spindle through the hub, behind the bowl.
disc('rotor',[(7.5,18.7),(8.1,20),(7.5,21)],graphite,head)
block('trunnion',(-1,0,26.5),(8,11,13),joint,b=1.6)
def rod(name,a,b,r,m,n=12):
 d=Vector(b)-Vector(a)
 bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r*S,depth=d.length*S,location=v((Vector(a)+Vector(b))*.5))
 ob=bpy.context.object;ob.name=name;ob.rotation_euler=d.to_track_quat('Z','Y').to_euler()
 ob.data.materials.append(m);head.append(ob)
for s in (-1,1):
 block('oxide fork',(-1,s*7,25.5),(8,3.5,13),red,b=1.35)
 rod('hinge cap',(-1,s*5,31),(-1,s*9,31),4,red,24)
 rod('hinge pin',(-1,s*9,31),(-1,s*9.7,31),2.5,joint)
# Local paraboloid coordinates. A high tilt keeps the aperture open from above.
pitch=math.radians(38)
axis=Vector((cos(pitch),0,sin(pitch)))
up=Vector((-sin(pitch),0,cos(pitch)))
def point(r,a,z):
 return Vector((2,0,34))+up*(r*sin(a))+Vector((0,r*cos(a),0))+axis*z
def sector(name,profile,m,start=0,span=2*pi,n=48):
 return strip(name,[[point(r,start+span*k/n,z) for k in range(n+1)] for r,z in profile],m,head)
rod('backplate',point(0,0,-8),point(0,0,-2),7.5,graphite,24)
sector('ribbed shell',[(6,-5),(12,-3),(17,0),(21,4),(21,6)],joint)
for i in range(10):
 a=2*pi*i/10
 rod('rib',point(6,a,-5.1),point(19,a,1.7),1.05,graphite,6)
sector('outer lip',[(20.8,3.4),(21.7,4),(21.7,6.5),(21,7.3),(18.7,7.3),(18.5,6.1)],cap)
inner=mat('reflector','E9BC87'); highlight=mat('reflector light','FFDDA6')
for i in range(10):
 a=2*pi*i/10
 sector('dish panel',[(.1,0),(8,.9),(14,3.2),(18.7,6.2)],red if i==1 else inner if i%2==0 else highlight,a,pi/5,6)
 if i==1:sector('rim stripe',[(21,3.4),(21.84,4),(21.84,6.6),(21,7.45),(18.66,7.45),(18.38,6.1)],red,a,pi/5,6)
for i in range(3):
 rod('feed brace',point(17,pi/2+2*pi*i/3,5),point(0,0,14),1.04,joint)
rod('feed',point(0,0,12.5),point(0,0,15.5),3.55,black)
rod('amber beacon',point(0,0,15.55),point(0,0,17),2.96,mat('amber','FF9C09'))
rod('hotspot',point(0,0,17),point(0,0,17.5),1.65,mat('lamp','FFF69B'))
# A smaller matching pedestal with two fixed aerials and a stacked signal lamp.
satellite='--satellite' in sys.argv
if satellite:
 for o in head:bpy.data.objects.remove(o,do_unlink=True)
 head.clear()
 for o in base:
  o.scale*=.8;o.location*=.8
 disc('mast socket',[(7,14),(7,19),(5,21)],graphite,head)
 disc('signal core',[(5,19),(5,36),(4,37)],mat('amber lens','FFA211'),head)
 disc('cap',[(6,36),(6,38),(4,39)],cap,head)
 for h in (23,28.5,34):
  disc('lamp band',[(5.6,h),(5.6,h+1.5)],joint,head)
 for sign in (-1,1):
  q=sign*6.7
  block('aerial yoke',(q,q,18),(6,6,12),red,b=1)
  rod('aerial',(q,q,23),(q,q,41),1.85,joint)
  rod('insulator',(q,q,39),(q,q,43),2,cap)
# Set a pivot at the bearing center; render the exact game projection.
root=bpy.data.objects.new('R1 gimbal',None);bpy.context.collection.objects.link(root)
for o in head:o.parent=root
bpy.ops.object.select_all(action='DESELECT')
for o in base+head:o.select_set(True)
bpy.context.view_layer.objects.active=base[0]
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT');bpy.ops.object.select_all(action='DESELECT')
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=5;scene.cycles.use_denoising=False
scene.render.resolution_x=288;scene.render.resolution_y=288;scene.render.resolution_percentage=100
scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.view_settings.view_transform='Standard';scene.view_settings.look='None'
scene.render.use_freestyle=True
ls=bpy.context.view_layer.freestyle_settings.linesets[0];ls.select_silhouette=True;ls.select_border=True;ls.select_crease=False;ls.select_contour=True;ls.select_external_contour=True
ls.linestyle.color=(.012,.009,.008);ls.linestyle.thickness=2.7
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';scale=12.1;cam.data.ortho_scale=144/scale
eye=Vector((math.sqrt(3/8),-math.sqrt(3/8),.5));rot=(-eye).to_track_quat('-Z','Y');up=rot@Vector((0,1,0));cam.rotation_euler=rot.to_euler();cam.location=up*(32/scale)+eye*20
if satellite:
 bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,'Relay-Post.blend'))
 scene.render.filepath=os.path.join(out,'satellite.png')
 bpy.ops.render.render(write_still=True)
 sys.exit(0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,'Relay-R1.blend'))
for o in base:o.hide_render=True
for i in range(65):
 if i==64:
  for o in head:o.hide_render=True
  for o in base:o.hide_render=False
 root.rotation_euler.z=-i*2*pi/64
 scene.render.filepath=os.path.join(out,f'part{i:02}.png')
 bpy.ops.render.render(write_still=True)
