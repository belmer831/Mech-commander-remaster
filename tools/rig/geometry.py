"""Rigid joint, grain atlas and mesh helpers shared by the Blender build scripts."""
# Native axes: Y forward, X starboard, Z up. Game axes: X left, Y up, Z forward.
C=M(((-1,0,0,0),(0,0,1,0),(0,1,0,0),(0,0,0,1)))
objs={};names=[];pars=[];rest={};pieces=[]
def bone(n,parent=None,at=(0,0,0)):
 o=bpy.data.objects.new(n,None);S.collection.objects.link(o);o.empty_display_type='PLAIN_AXES';o.empty_display_size=.11
 if parent:o.parent=objs[parent]
 o.location=V(at)-(rest[parent] if parent else V((0,0,0)));rest[n]=V(at)
 objs[n]=o;pars.append(names.index(parent) if parent else -1);names.append(n);return n
texsz=1024
im=bpy.data.images.new(paint_code+' | field enamel',texsz,texsz,alpha=False)
np.random.seed(186)
atlas=np.ones((texsz,texsz,4),np.float32)
for i,h in enumerate(colors):
 c=np.array(list(bytes.fromhex(h)),float);x=i%4*256;y=i//4*256
 patch=atlas[y:y+256,x:x+256,:3]
 fil=np.random.normal(0,2.6,(256,256,1))+np.random.normal(0,1.45,(256,1,1))
 for a in range(150):
  u,v=np.random.randint(0,254,2);fil[u:u+np.random.randint(1,3),v:v+np.random.randint(2,9),:]+=np.random.uniform(-45,22)
 if i in (amber,hot,glass,dark):fil*=.09
 patch[:]=np.clip((c+fil)/255,0,1)
im.pixels.foreach_set(atlas.ravel());im.filepath_raw=os.path.abspath('atlas.png');im.file_format='PNG';im.save();im.pack()
mats=[]
for i,n in enumerate(labels):
 mat=bpy.data.materials.new(paint_code+' | '+n);mat.use_nodes=True
 t=mat.node_tree.nodes.new('ShaderNodeTexImage');t.image=im;t.location=(-490,320);b=mat.node_tree.nodes.get('Principled BSDF');mat.node_tree.links.new(t.outputs[0],b.inputs['Base Color'])
 b.inputs['Roughness'].default_value=.22 if i==glass else .46;b.inputs['Metallic'].default_value=.48 if i in (steel,rod,gun) else .09
 if i in (hot,amber):mat.node_tree.links.new(t.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=.58 if i==amber else 1.25
 mat.diffuse_color=tuple((np.array(list(bytes.fromhex(colors[i])))/255)**2.2)+(1,);mats.append(mat)
def geo(b,n,points,faces,paint,bev=0):
 bm=bmesh.new();vs=[bm.verts.new(V(p)-rest[b]) for p in points]
 for f in faces:bm.faces.new([vs[j] for j in f])
 bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
 if bev:bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=1,affect='EDGES',clamp_overlap=True)
 bmesh.ops.triangulate(bm,faces=bm.faces[:]);me=bpy.data.meshes.new(n);bm.to_mesh(me);bm.free()
 ob=bpy.data.objects.new(n,me);S.collection.objects.link(ob);ob.parent=objs[b];me.materials.append(mats[paint]);uv=me.uv_layers.new();me.update()
 for f in me.polygons:
  a=max(range(3),key=lambda j:abs(f.normal[j]));i=(a+1)%3;j=(a+2)%3
  for t in f.loop_indices:
   v=me.vertices[me.loops[t].vertex_index].co
   uv.data[t].uv=((paint%4+.5+v[i]*.136)/4,(paint//4+.5+v[j]*.136)/4)
 pieces.append((ob,b,paint));return ob
def loft(b,n,rings,m,bev=0):
 l=len(rings[0]);F=[list(range(l)),list(range((len(rings)-1)*l,len(rings)*l))]
 for r in range(len(rings)-1):
  for i in range(l):
   a=r*l+i;j=r*l+(i+1)%l;F.append([a,j,j+l,a+l])
 return geo(b,n,sum(rings,[]),F,m,bev)
def box(b,n,p,d,m,be=.025,rot=(0,0,0)):
 R=Euler(rot).to_matrix()
 return loft(b,n,[[V(p)+R@V((i*d[0]/2,j*d[1]/2,k*d[2]/2)) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for k in [-1,1]],m,min(be,min(d)*.26))
def shell(b,n,x,sections,m,be=.02):
 # fore/aft station, center height, width, depth, corner
 return loft(b,n,[[(x+a,y,z+d) for a,d in [(-w/2+c,h/2),(w/2-c,h/2),(w/2,h/2-c),(w/2,-h/2+c),(w/2-c,-h/2),(-w/2+c,-h/2),(-w/2,-h/2+c),(-w/2,h/2-c)]] for y,z,w,h,c in sections],m,be)
def tube(b,n,a,e,r,m,s=10,be=.012,r2=None):
 axis=V(e)-V(a);R=axis.to_track_quat('Z','Y').to_matrix()
 return loft(b,n,[[V(o)+R@V((rad*cos(i*2*pi/s),rad*sin(i*2*pi/s),0)) for i in range(s)] for o,rad in [(a,r),(e,r2 or r)]],m,min(be,axis.length*.2,r*.2))
def pin(b,n,p,r,l,m,axis=0,s=12):
 d=V((0,0,0));d[axis]=l*.5;tube(b,n,V(p)-d,V(p)+d,r,m,s)
def bar(b,n,a,e,w,h,m,be=.026):
 v=V(e)-V(a);box(b,n,(V(a)+V(e))*.5,(w,v.length,h),m,be,v.to_track_quat('Y','X').to_euler() if abs(v.x)>.001 else (atan2(v.z,v.y),0,0))
