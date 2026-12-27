"""Import the exchange mesh into Blender 4.3 or newer and open on a patrol cycle."""
import bpy,os,math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=48
scene.name='Warden   /   03C   •   P1'
bpy.ops.import_scene.gltf(filepath=os.path.abspath('Warden-03C-P1.glb'))
objects=list(scene.objects)
meshes=[obj for obj in objects if obj.type=='MESH']
assert len(objects)==37
triangles=sum(len(poly.vertices)-2 for o in meshes for poly in o.data.polygons)
print('VERIFIED',len(meshes),triangles)
assert triangles==19904
assert all(im.packed_file for im in bpy.data.images)
for ob in objects:
 if ob.type=='EMPTY':ob.empty_display_size=.12
 ob.rotation_mode='QUATERNION'
 if ob.animation_data:
  ad=ob.animation_data
  for track in ad.nla_tracks:track.mute=True
  ad.action=bpy.data.actions.get('Patrol_'+ob.name)
 if ob.name.endswith('Toe_Cylinder'):ob['anchor']='Shin trunnion. Drives foot pitch about the ankle.'
 if ob.name.endswith('Toe_Rod'):ob['anchor']='Clevis on the bridge connecting the split toe plates.'
scene.frame_start=0;scene.frame_end=49;scene.frame_set(0)
scene.view_settings.view_transform='Standard'
def orient(p,target):return (Vector(target)-Vector(p)).to_track_quat('-Z','Y')
c=bpy.data.cameras.new('Inspection');c.type='ORTHO';c.ortho_scale=9
cam=bpy.data.objects.new('Inspection camera',c);scene.collection.objects.link(cam);scene.camera=cam;cam.location=(-11,-15,9);cam.rotation_euler=orient(cam.location,(0,0,3.55)).to_euler()
for name,pos,pow,size in [('Softbox',(-5,-5,11),1200,7),('Bounce',(7,-6,5),700,5),('Rim',(1,6,9),1150,4)]:
 l=bpy.data.lights.new(name,'AREA');l.energy=pow;l.shape='DISK';l.size=size
 ob=bpy.data.objects.new(name,l);scene.collection.objects.link(ob);ob.location=pos;ob.rotation_euler=orient(pos,(0,0,3)).to_euler()
scene.world=bpy.data.worlds.new('Slate');scene.world.color=(.27,.29,.30)
scene.render.resolution_x=1200;scene.render.resolution_y=1200
bpy.ops.object.select_all(action='DESELECT')
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type!='VIEW_3D':continue
  sp=area.spaces.active
  sp.overlay.show_overlays=False;sp.shading.type='SOLID';sp.shading.color_type='TEXTURE';sp.shading.light='STUDIO'
  sp.shading.show_cavity=True;sp.shading.cavity_type='WORLD';sp.region_3d.view_perspective='ORTHO';sp.region_3d.view_distance=11.8
  sp.region_3d.view_rotation=orient((-11,-15,9),(0,0,3.5));sp.region_3d.view_location=(0,0,3.5)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('Warden-03C-P1.blend'),compress=True)
