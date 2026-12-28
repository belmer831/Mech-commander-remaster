"""Run with Blender 4.3 against mesa-zinc.blend. See README.md for usage."""
from pathlib import Path
import os

import bpy

scene = bpy.context.scene
render = scene.render
camera = scene.camera.data
# Keep the same focal length in pixels, shift and deck origin as the study.
# Give the camera 20 px of side travel and extra headroom under the status bar.
width, height = 820, 1180
left, top = 20, 160
camera.sensor_height *= height / render.resolution_y
camera.shift_y = ((camera.shift_y + .5) * render.resolution_y + top) / height - .5
render.resolution_x, render.resolution_y = width, height
render.resolution_percentage = 100
render.use_border = render.use_crop_to_border = True
render.film_transparent = True
render.image_settings.color_mode = 'RGBA'
external = os.getenv('EXTERNAL_DENOISE') == '1'
scene.cycles.use_denoising = not external
render.image_settings.file_format = 'PNG' if external else 'WEBP'
render.image_settings.quality = 95

# Bounds relative to the 780 x 941 hero view. The deck is at (390, 814.08).
layers = {
    'room': (-20, -160, 820, 1180, 24),
    'portal': (0, -160, 780, 1080, 32),
    'hoist': (206, 4, 122, 270, 48),
    'pilot': (110, 715, 120, 160, 64),
}
groups = {'05': 'hoist', '08': 'pilot', '10': 'portal'}
source = Path(bpy.data.filepath).parent
directory = source / 'out' if external else source.parents[1] / 'src/assets/hangar'
directory.mkdir(exist_ok=True, parents=True)
geometry = [o for o in scene.objects if o.type in {'MESH', 'CURVE'} and not o.hide_render]
for name, (x, y, w, h, samples) in layers.items():
    if os.getenv('LAYER', name) != name:
        continue
    for obj in geometry:
        group = groups.get(obj.users_collection[0].name[:2], 'room')
        # Keep the bridge in front of the moving wheels. Exclude both moving
        # objects from the static room so they leave no duplicate shadows.
        rail = name == 'hoist' and obj.users_collection[0].name.startswith('04')
        obj.is_holdout = rail
        obj.hide_render = group in {'hoist', 'pilot'} and group != name
        catcher = name == 'pilot' and obj.name.startswith('Deck plate')
        # Only the pilot should cast onto the transparent shadow catcher.
        if name == 'pilot' and not catcher and group != 'pilot':
            obj.hide_render = True
        obj.is_shadow_catcher = catcher
        obj.visible_camera = name == group or rail or catcher
    render.border_min_x = (left + x + .1) / width
    render.border_max_x = (left + x + w + .1) / width
    render.border_min_y = (height - top - y - h + .1) / height
    render.border_max_y = (height - top - y + .1) / height
    render.filepath = str(directory / (name + render.file_extension))
    scene.cycles.samples = int(os.environ.get('SAMPLES', samples))
    bpy.ops.render.render(write_still=True)
