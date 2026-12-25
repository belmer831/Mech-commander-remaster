"""S3 directional sprites: rest 0..15, stationary base 16, recoil poses 17..64."""
from PIL import Image
from pathlib import Path
import sys
p=Path(sys.argv[1]); dst=Path(sys.argv[2]); dst.parent.mkdir(parents=True,exist_ok=True)
names=[f'head{i:02}.png' for i in range(16)]+['base.png']+[f'recoil{pose}_{i:02}.png' for pose in range(1,4) for i in range(16)]
imgs=[Image.open(p/name).convert('RGBA').resize((144,144),Image.Resampling.LANCZOS) for name in names]
atlas=Image.new('RGBA',(144*8,144*9))
for i,im in enumerate(imgs):atlas.paste(im,((i%8)*144,(i//8)*144))
atlas.save(dst,optimize=True)
print(dst,dst.stat().st_size,len(imgs),'frames')
