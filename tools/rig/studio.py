def camlight():
 S.world=bpy.data.worlds.new('Studio');S.world.use_nodes=True;S.world.node_tree.nodes['Background'].inputs[0].default_value=(.48,.55,.69,1)
 S.world.node_tree.nodes['Background'].inputs[1].default_value=.68
 S.render.engine='CYCLES';S.cycles.samples=int(os.getenv('SAMPLES','26'));S.cycles.use_denoising=False;S.render.film_transparent=True
 S.render.resolution_x=850;S.render.resolution_y=850;S.render.resolution_percentage=100
 S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast'
 for p,power,c in [((-4,4,10),1050,(1,.9,.76)),((5,-5,8),1150,(.74,.84,1)),((6,6,5),375,(1,.94,.88))]:
  bpy.ops.object.light_add(type='AREA',location=p);l=bpy.context.object;l.data.energy=power;l.data.size=5;l.data.color=c;l.rotation_euler=(V((0,0,3))-V(p)).to_track_quat('-Z','Y').to_euler()
 bpy.ops.object.camera_add();cam=bpy.context.object;S.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=8.86
 return cam
cam=camlight()
def shoot(name,loc):
 center=V((0,.12,3.26));cam.location=center+V(loc);cam.rotation_euler=(-V(loc)).to_track_quat('-Z','Y').to_euler()
 if name:
  S.render.filepath=os.path.abspath(name+'.png');bpy.ops.render.render(write_still=True)
shoot(None,(-8,9,6.94))
if os.getenv('VIEWS'):
 for n,loc in [('study',(-7,11,4.1)),('iso',(-8,9,6.94)),('front',(0,10,0)),('side',(-10,0,0)),('rear',(0,-10,0)),('aft',(9,-8,6.94))]:
  if os.getenv('VIEWS')=='1' or n in os.getenv('VIEWS').split(','):shoot(n,loc)
