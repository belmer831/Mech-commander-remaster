"""Pack the artist-reviewed 4x4 RGBA explosion contact sheet for Phaser.
The input is an isolated cloud-only art atlas. Cell padding keeps filtering
from sampling a neighbor; dimensions and anchor are shared across all cels.
Usage: python tools/vfx/pack_reactor_cels.py path/to/approved-atlas.png
"""
from pathlib import Path
from PIL import Image
from scipy.ndimage import label
import numpy as np
import base64, io, sys

src = Image.open(sys.argv[1]).convert('RGBA')
n = 160
out = Image.new('RGBA', (n*4,n*4))
for i in range(16):
    col,row=i%4,i//4
    bounds=(round(col*src.width/4),round(row*src.height/4),
            round((col+1)*src.width/4),round((row+1)*src.height/4))
    a=np.array(src.crop(bounds))
    # Import alpha: discard isolated matte specks; retain disconnected
    # authored smoke curls and the original antialiased edges.
    alpha=a[:,:,3]
    alpha[alpha<48]=0
    groups,count=label(alpha>0)
    sizes=np.bincount(groups.ravel())
    tiny=sizes<36
    tiny[0]=False
    alpha[tiny[groups]]=0
    a[:,:,3]=alpha
    cell=Image.fromarray(a,'RGBA').resize((n-6,n-6),Image.Resampling.LANCZOS)
    out.paste(cell,(col*n+3,row*n+3))
buf=io.BytesIO()
out.save(buf,format='WEBP',quality=92,method=6,exact=True)
payload=base64.b64encode(buf.getvalue()).decode()
root=Path(__file__).resolve().parents[2]
if '--studies' in sys.argv:
    target=root/'src/reactorStudies.ts'
    target.write_text('// Packed from original illustrated study atlas.\nexport const STUDY_CELL=160;\n'
                      'export const studyAtlas="data:image/webp;base64,'+payload+'";\n')
    print(target,len(buf.getvalue()),'bytes')
    sys.exit(0)
target=root/'src/reactorCel.ts' 
target.write_text('// Packed by tools/vfx/pack_reactor_cels.py from original illustrated cels.\n'
                  'export const CEL_W=160,CEL_H=160,CEL_DURATION=2.45;\n'
                  'export const CEL_FRAME_TIMES=[0,.035,.075,.125,.18,.28,.40,.54,.70,.86,1.03,1.19,1.40,1.65,1.88,2.10];\n'
                  'export const celAtlas="data:image/webp;base64,'+payload+'";\n')
print(target, len(buf.getvalue()),'bytes')
