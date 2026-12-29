"""Bake short-range occlusion on the permanent lower hull into the paint atlas."""
from mathutils.bvhtree import BVHTree

def shade_hull():
    # The stock 07A doesn't sample Brass. Use that unused tile for eight
    # material ramps, leaving the existing UVs and texture size intact.
    assert all(paint != och for _,_,paint in pieces)
    shades = {iv:'c6b8a3', sand:'b3a38d', oxide:'8d8a82', gun:'44474d',
              blk:'25292f', steel:'797773', rod:'c3beb2', dark:'101319'}
    ramp = (och % 4)*256, (och // 4)*256
    rng = np.random.default_rng(723)
    for row,h in enumerate(shades.values()):
        col = np.array(list(bytes.fromhex(h)),float)
        # Cool floor bounce in recesses, neutral metal on outward-facing lands.
        values = np.linspace(.18,1.23,256)[:,None]
        tone = col * values + (1.15-values) * np.array([0,2,5])
        grain = rng.normal(0,1.6,(32,256,1))
        y,x = ramp[1]+32*row,ramp[0]
        atlas[y:y+32,x:x+256,:3] = np.clip((tone[None,:,:]+grain)/255,0,1)
    im.pixels.foreach_set(atlas.ravel())
    im.save()
    im.pack()

    # Treat the slew bearing and the swinging hull as separate assemblies.
    # Exclude the removable kit so the empty sockets never inherit barrel shadows.
    for joints in [(body,'L_Shoulder','R_Shoulder'),(pel,)]:
        group = [item for item in pieces if item[1] in joints]
        verts,faces = [],[]
        for obj,joint,_ in group:
            base = len(verts)
            verts.extend(v.co + rest[joint] for v in obj.data.vertices)
            faces.extend(tuple(i+base for i in f.vertices) for f in obj.data.polygons)
        tree = BVHTree.FromPolygons(verts,faces,all_triangles=True)
        sample = []
        for i in range(32):
            r = sqrt((i+.5)/32)
            a = i*2.39996323
            sample.append(V((r*cos(a),r*sin(a),sqrt(1-r*r))))
        # Cache by split normal so opposing sides of a lip shade independently.
        def value(point,normal):
            q = normal.to_track_quat('Z','Y')
            start = point + .004*normal
            cover = 0
            for ray in sample:
                distance = tree.ray_cast(start,q@ray,.49)[3]
                if distance is not None:
                    cover += 1-distance/.49
            return max(.05, .88 - cover*.87/len(sample))

        for obj,joint,paint in group:
            if paint not in shades:
                continue
            if joint == body and min(v.co.z+rest[joint].z for v in obj.data.vertices)>5.3:
                continue
            row = list(shades).index(paint)
            mesh = obj.data
            uv = mesh.uv_layers.active.data
            cache = {}
            for f in mesh.polygons:
                for loop in f.loop_indices:
                    index = mesh.loops[loop].vertex_index
                    key = (index,tuple(round(c*127) for c in f.normal))
                    if key not in cache:
                        p = mesh.vertices[index].co+rest[joint]
                        cache[key] = value(p,f.normal)
                    grain = (uv[loop].uv[1]*4%1-.5)*22
                    uv[loop].uv = ((ramp[0]+256*cache[key])/1024,(ramp[1]+32*row+16+grain)/1024)
shade_hull()
