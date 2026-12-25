from pathlib import Path
tools = Path(__file__).resolve().parents[1]
runtime = tools.parent / 'public/kestrel/k02.bin'
outname = 'Kestrel-02'
speed_tiles = 2.7
exec(compile((tools / 'rig/glb.py').read_text(), 'glb.py', 'exec'))
