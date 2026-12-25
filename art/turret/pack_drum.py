"""Pack S3 directional head + base rendered by render_drum.py into Phaser sprite atlas."""
from PIL import Image
from pathlib import Path
import sys
p=Path(sys.argv[1]); dst=Path(sys.argv[2]); dst.parent.mkdir(parents=True,exist_ok=True)
imgs=[Image.open(p/f'head{i:02}.png').convert('RGBA').resize((144,144),Image.Resampling.LANCZOS) for i in range(16)]
base=Image.open(p/'base.png').convert('RGBA').resize((144,144),Image.Resampling.LANCZOS)
imgs.append(base)
atlas=Image.new('RGBA',(144*4,144*5))
for i,im in enumerate(imgs): atlas.paste(im,((i%4)*144,(i//4)*144))
atlas.save(dst,optimize=True)
preview=Image.new('RGBA',(144*4,144*4),(143,114,82,255))
for i in range(16):
  im=Image.alpha_composite(base,imgs[i]);preview.alpha_composite(im,((i%4)*144,(i//4)*144))
preview.resize((864,864),Image.Resampling.NEAREST).save(p/'preview.png')
print(dst, dst.stat().st_size, 'frame bboxes:',[im.getbbox() for im in imgs])
