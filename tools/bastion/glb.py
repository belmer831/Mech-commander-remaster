from pathlib import Path
tools = Path(__file__).resolve().parents[1]
runtime = tools.parent / 'public/bastion/h1-07a.bin'
outname = 'Bastion-H1-07A'
speed_tiles = 1.35
exec(compile((tools / 'rig/glb.py').read_text(), 'glb.py', 'exec'))
