"""Original reactor volume flipbook. NumPy/SciPy/Pillow, no external assets.
Run from the game repository: python tools/vfx/bake_reactor.py.
Output is an embedded WebP sheet so Pages builds remain self-contained.
Coordinates are in screen space (right, up, toward camera)."""
import base64, math
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates
from PIL import Image

W,H,D=144,160,60
N,COLS=40,8
DURATION=2.65
f=np.float32
X,Y,Z=np.meshgrid(np.linspace(-1.5,1.5,W,dtype=f),np.linspace(3.0,-.05,H,dtype=f),np.linspace(1.35,-1.35,D,dtype=f),indexing='xy',sparse=False)
rng=np.random.default_rng(71)
# A periodic, three octave noise field. Track material as the hot core rises.
noisegrid=rng.random((30,30,30),dtype=f)*2-1
def noise(x,y,z,scale,phase=0):
    coords=np.array([(x*scale+9.7+phase)%29,(y*scale+13.3-phase*.4)%29,(z*scale+14.2+phase*.5)%29],dtype=f)
    return map_coordinates(noisegrid,coords,order=1,mode='wrap',prefilter=False)
def smooth(a,b,x):
    v=np.clip((x-a)/(b-a),0,1);return v*v*(3-2*v)
def ease(t):return 1-math.exp(-t)
def render(t):
    rise=ease(5.2*t)
    # Impact origin is the upper hull; the cap does not start at floor level.
    cy=.68+1.22*rise+.19*ease(t)
    scale=.20+.79*ease(t*5.7)
    u=(X-.065*rise)/scale;v=(Y-cy)/scale;w=Z/scale
    angle=np.arctan2(w,u)
    rad=np.sqrt(u*u+w*w)
    # Toroidal rolling crown, eccentric lobes, puckered hollow beneath its lip.
    n1=noise(u,v,w,3.5,t*.40)
    n2=noise(u,v,w,8.6,-t*.82)
    n3=noise(u,v,w,18.2,t*.73)
    n=n1*.24+n2*.105+n3*.038
    ring=.48+.10*rise+.07*np.sin(3*angle+.7)+.044*np.sin(5*angle-1.1)
    rolling=.35+.045*np.sin(4*angle+t*1.9)
    rim=rolling-np.sqrt((rad-ring)**2+((v+.06)/.85)**2)
    crown=.58-np.sqrt((u*.82)**2+(v*1.35-.16)**2+(w*.84)**2)
    cap=np.maximum(rim,crown*.88)
    # Pull up a narrow hot stem, wider and ragged just above the chassis.
    stemtop=cy-.04
    zrel=np.clip((Y-.15)/max(stemtop-.15,.1),0,1)
    stemrad=(.14+.11*(1-zrel)+.10*np.exp(-((zrel-.85)/.25)**2))*min(1.1,.45+rise)
    stemx=.07*np.sin(zrel*6.2+t*2.4)*rise
    sr=np.sqrt((X-stemx)**2+Z**2)
    stem=np.minimum(stemrad*smooth(.01,.21,Y)-sr,np.minimum(Y-.03,stemtop-Y))*1.55
    stem+=noise(X,Y,Z,7.5,t*.9)*.057
    # Brief violent incandescent pear-shaped core, replaced by the crown.
    br=.15+.49*ease(10*t)
    ball=br-np.sqrt((X*.92)**2+((Y-(.67+.52*rise))*.91)**2+(Z*.91)**2)
    ball+=noise(X,Y,Z,7.8,t)*.075
    ball-=smooth(.14,.55,t)*.48
    # Ground-hugging dust collar follows the first pressure wave, with a
    # thin irregular skirt rather than a solid disk.
    dustR=.14+.86*ease(6*t)
    dust=.095*(1-smooth(.29,.75,t))-np.sqrt((np.sqrt(X*X+Z*Z)-dustR)**2+((Y-.12)/.58)**2)
    dust+=noise(X,Y,Z,10,t*.6)*.06
    shape=np.maximum(np.maximum(np.maximum(cap+n,stem*1.4),ball),dust)
    density=smooth(-.11,.13,shape)*(.7+.35*np.clip(n1+.45,0,1))
    # Break the skirt into outward rolling tongues, not hovering circles.
    density*=smooth(.03,.16,Y)
    density*=1.0-smooth(2.03,2.66,t)
    density*=smooth(0,.04,t)
    # Directional surface light: shadow cavities and soft rim, plus self-shadow
    # from the material above. The color is independent of the emission.
    gy,gx,gz=np.gradient(density)
    grad=np.sqrt(gx*gx+gy*gy+gz*gz)+.001
    lam=np.clip((gx*.56+gy*.68+gz*.38)/grad,0,1)
    occlusion=np.exp(-np.cumsum(density,axis=0)*.072)
    smokeLight=np.clip(.12+.38*lam+.40*occlusion+.14*(n2+.25),.10,.94)
    smoke=np.stack((33+130*smokeLight,30+119*smokeLight,28+107*smokeLight),axis=-1)
    # White-gold pressure core gives way to deep orange folds beneath an
    # opaque smoke crown. Fire remains visible through hotter cavities.
    coreHeat=(1-smooth(.31,1.33,t))
    lower=(1.08-.66*smooth(-.22,.50,v))*(1-.42*smooth(.55,1.0,rad))
    hot=coreHeat*lower*(.47+.72*smooth(-.30,.62,n1+n2*.65))
    jet=(1-smooth(.19,.82,t))*np.exp(-((X/.30)**2+(Z/.30)**2))*smooth(.3,.6,Y)
    hot=np.maximum(hot,jet)
    hot=np.maximum(hot,(1-smooth(.05,.23,t))*smooth(-.02,.22,ball))
    hot=np.clip(hot,0,1)
    flame=np.stack((np.full_like(hot,255),np.clip(42+248*hot**1.8,0,255),np.clip(6+250*hot**4,0,255)),axis=-1)
    amount=smooth(.12,.65,hot)*.98
    rgb=smoke*(1-amount[...,None])+flame*amount[...,None]
    alpha=1-np.exp(-density*.27)
    # Front-to-back optical compositing, transparent sky.
    trans=np.cumprod(1-alpha,axis=2)
    before=np.concatenate([np.ones_like(trans[:,:,:1]),trans[:,:,:-1]],axis=2)
    weight=alpha*before
    outA=1-trans[:,:,-1]
    outRGB=(rgb*weight[...,None]).sum(axis=2)/np.maximum(outA[...,None],1e-6)
    return Image.fromarray(np.clip(np.concatenate([outRGB,outA[...,None]*255],axis=-1),0,255).astype(np.uint8),'RGBA')

root=Path(__file__).resolve().parents[2]
sheet=Image.new('RGBA',(W*COLS,H*math.ceil(N/COLS)))
for i in range(N):
    # Sample the detonation densely, then the slower collapse and cooldown.
    t=DURATION*(i/(N-1))**1.65
    im=render(t);sheet.paste(im,((i%COLS)*W,(i//COLS)*H))
    if i%8==0:print(i,round(t,2),flush=True)
out=root/'src'/'reactorVolume.ts'
import io
buf=io.BytesIO();sheet.save(buf,format='WEBP',quality=82,method=6,alpha_quality=90)
encoded=base64.b64encode(buf.getvalue()).decode()
out.write_text('// Generated by tools/vfx/bake_reactor.py. Original volume animation.\n'+f'export const REACTOR_FRAMES={N}, REACTOR_W={W}, REACTOR_H={H}, REACTOR_DURATION={DURATION};\n'+ 'export const reactorAtlas = "data:image/webp;base64,'+encoded+'";\n')
print('atlas bytes',len(buf.getvalue()),flush=True)
sheet.save('/tmp/reactor-atlas.png')
