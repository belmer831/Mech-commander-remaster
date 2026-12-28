"""Pack the pilot's rigid joints for the live garage draw. Run in Blender."""
import struct
from math import sqrt
from pathlib import Path

import bpy
from mathutils import Matrix

scene = bpy.context.scene
scene.frame_set(1)
pilot = bpy.data.collections['08   /   Pilot']
joints = sorted((o for o in pilot.objects if 'joint' in o), key=lambda o: o['joint'])
assert [o['joint'] for o in joints] == list(range(len(joints)))
# Map Blender's (right, away, up) to the chassis renderer's diagonal axes.
k = 1 / sqrt(2)
basis = Matrix(((k, k, 0, 0), (0, 0, 1, 0), (k, -k, 0, 0), (0, 0, 0, 1)))
paint = {'Flight': 'ba4e1a', 'Helmet': 'd5c3a5', 'Visor': '182333',
         'Suit': '242332', 'Mask': '453839', 'Alloy': '687274'}

# Rigid parts share indexed vertices where the face normal and color agree.
vertices = {}
indices = []
deps = bpy.context.evaluated_depsgraph_get()
for obj in pilot.objects:
    if obj.type != 'MESH' or obj.hide_render:
        continue
    bone = obj.parent
    transform = bone.matrix_world.inverted() @ obj.matrix_world
    normal = transform.to_3x3().inverted().transposed()
    evaluated = obj.evaluated_get(deps)
    mesh = evaluated.to_mesh()
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        if tri.area < 1e-9:
            continue
        color = bytes.fromhex(paint[mesh.materials[tri.material_index].name])
        n = [round(127 * v) for v in (normal @ tri.normal).normalized()]
        for index in tri.vertices:
            xyz = [round(4096 * v) for v in transform @ mesh.vertices[index].co]
            packed = struct.pack('<3h3bB3sx', *xyz, *n, bone['joint'], color)
            indices.append(vertices.setdefault(packed, len(vertices)))
    evaluated.to_mesh_clear()

# Bake world-space joint matrices at 12 Hz. The runtime interpolates the
# keys on the mech's existing animation clock. Omit the repeated final key.
step = 2
frames = range(1, scene.frame_end, step)
data = bytearray(struct.pack('<6H', 1, len(vertices), len(indices), len(joints),
                             len(frames), scene.render.fps // step))
data.extend(b''.join(vertices))
data.extend(struct.pack('<%dH' % len(indices), *indices))
for frame in frames:
    scene.frame_set(frame)
    for bone in joints:
        matrix = basis @ bone.matrix_world
        data.extend(struct.pack('<12h', *(round(matrix[r][c] * 4096)
                                         for c in range(4) for r in range(3))))
out = Path(bpy.data.filepath).parents[2] / 'src/assets/hangar/pilot.bin'
out.write_bytes(data)
print(len(vertices), 'vertices,', len(indices) // 3, 'triangles,', len(frames), 'poses')
