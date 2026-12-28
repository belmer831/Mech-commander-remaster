"""Rebuild the static garage layers. Run from Blender against mesa-zinc.blend."""
from pathlib import Path
import json
import os

import bpy

scene = bpy.context.scene
source = Path(bpy.data.filepath).parent
src = source.parents[1] / 'src'
lens = json.loads((src / 'discovery/bayCamera.json').read_text())
render = scene.render
camera = scene.camera.data
# Level projection, optical centre on the shared horizon. The crop is off-axis.
width, height = 1280, 1240
top = 100
horizon = lens['deck'] - lens['pixelsPerUnit'] * lens['eyeHeight']
scene.camera.location = (0, -lens['distance'], lens['eyeHeight'])
scene.camera.rotation_euler = (1.5707963267948966, 0, 0)
camera.sensor_fit = 'VERTICAL'
camera.lens = lens['distance'] * lens['pixelsPerUnit'] * camera.sensor_height / height
camera.shift_y = (horizon + top) / height - .5
render.resolution_x, render.resolution_y = width, height
render.resolution_percentage = 100
render.use_border = render.use_crop_to_border = True
render.film_transparent = True
render.image_settings.color_mode = 'RGBA'
external = os.getenv('EXTERNAL_DENOISE') == '1'
scene.cycles.use_denoising = not external
render.image_settings.file_format = 'PNG' if external else 'WEBP'
render.image_settings.quality = 95

# Horizontal offsets from bay centre. Room includes 20 px of parallax each side.
layers = {
    'room': (-640, -100, 1280, 1240, 24),
    'portal': (-620, -100, 1240, 1140, 32),
    'hoist': (-180, 212, 128, 266, 48),
    'heavy-room': (-640, -100, 1280, 1240, 24),
    'heavy-portal': (-620, -100, 1240, 1140, 32),
}
groups = {'05': 'hoist', '08': 'pilot', '10': 'portal'}
directory = source / 'out' if external else src / 'assets/hangar'
directory.mkdir(exist_ok=True, parents=True)
geometry = [o for o in scene.objects if o.type in {'MESH', 'CURVE'} and not o.hide_render]


def clear_heavy_bay():
    # Bay 03 has a clear span. Set the booth behind the shoulder sweep,
    # including its door fittings and lights. Keep the same camera and deck.
    for obj in scene.objects:
        group = obj.users_collection[0].name
        if group.startswith('06') or (group.startswith('03c') and
                obj.name.startswith(('Access box', 'Reader', 'Vent', 'Door lamp'))):
            obj.location.y += 3.6
        if obj.name.startswith(('Knee brace', 'Angled flange')) and obj.location.y < 2:
            # Shorten both ends along their bearing faces, preserving 45 degrees.
            side = 1 if obj.location.x > 0 else -1
            for vertex in obj.data.vertices:
                if vertex.co.z + obj.location.z > 9.2:
                    vertex.co.x += side * .85
                else:
                    vertex.co.z += .85
            obj.data.update()


for name, (x, y, w, h, samples) in layers.items():
    # Finish all standard layers before modifying the in-memory scene.
    if name == 'heavy-room':
        clear_heavy_bay()
    if os.getenv('LAYER', name) != name:
        continue
    heavy = name.startswith('heavy-')
    layer = name.removeprefix('heavy-')
    for obj in geometry:
        collection = obj.users_collection[0].name
        group = groups.get(collection[:2], 'room')
        rail = layer == 'hoist' and collection.startswith('04')
        crane = collection.startswith('04') or (collection.startswith('03c') and
                obj.name.startswith(('Stud', 'Label', 'Inset', 'Winch')))
        obj.is_holdout = rail
        obj.hide_render = group == 'pilot' or (group == 'hoist' and group != layer) or (heavy and crane)
        obj.visible_camera = layer == group or rail
    render.border_min_x = (width / 2 + x + .1) / width
    render.border_max_x = (width / 2 + x + w + .1) / width
    render.border_min_y = (height - top - y - h + .1) / height
    render.border_max_y = (height - top - y + .1) / height
    render.filepath = str(directory / (name + render.file_extension))
    scene.cycles.samples = int(os.environ.get('SAMPLES', samples))
    bpy.ops.render.render(write_still=True)
