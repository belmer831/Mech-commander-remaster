from pathlib import Path
tools = Path(__file__).resolve().parents[1]
runtime = tools.parent / 'public/kestrel/k02.bin'
exec(compile((tools / 'rig/check_pose.py').read_text(), 'check_pose.py', 'exec'))
