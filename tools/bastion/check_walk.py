"""Regression check for Bastion's feet and gun mounts in runtime coordinates."""
import gzip
import json
from pathlib import Path

import numpy as np

data = gzip.decompress((Path(__file__).resolve().parents[2] / "public/bastion/h1-07a.bin").read_bytes())
offset = 4 + int.from_bytes(data[:4], "little")
layout = json.loads(data[4:offset])
names = layout["names"]
vertices = np.frombuffer(data, "u1", count=layout["vertices"]*16, offset=offset).reshape(-1, 16)
offset += 16*len(vertices) + 2*layout["indices"]
keys = np.frombuffer(data, "<i2", offset=offset)/4096
travel = layout["cycleTiles"] * 32 * np.sqrt(2) / (12.5 * 1.18)


def transforms(clip, subdivisions=1):
    start, count, joints = layout["clips"][clip]
    local = np.zeros((count, len(names), 4, 4))
    local[:, :, 3, 3] = 1
    local[:, :, :3] = keys[:len(names)*12].reshape(-1, 4, 3).transpose(0, 2, 1)
    samples = keys[start:start+count*len(joints)*12].reshape(count, -1, 4, 3)
    local[:, joints, :3] = samples.transpose(0, 1, 3, 2)
    if subdivisions>1:
        # Match Rig.clip, which mixes local affine keys before composing.
        t=np.arange((count-1)*subdivisions+1)/subdivisions
        lo,hi=np.floor(t).astype(int),np.ceil(t).astype(int)
        local=local[lo]+(local[hi]-local[lo])*(t-lo)[:,None,None,None]
    for i, parent in enumerate(layout["parents"]):
        if parent >= 0:
            local[:, i] = local[:, parent] @ local[:, i]
    return dict(zip(names, local.transpose(1, 0, 2, 3)))


def points(bone):
    return vertices[vertices[:,9]==names.index(bone),:6].copy().view('<i2')/4096

def xyz(bone,world):
    m=world[bone][:,:3,:]
    return points(bone)@m[:,:,:3].transpose(0,2,1)+m[:,None,:,3]

def check_stance():
    world=transforms('Ready')
    for p,side in [('L_',1),('R_',-1)]:
        hip,knee,ankle=[world[p+n][0,:3,3] for n in ('Hip','Knee','Ankle')]
        thigh,shin=knee-hip,ankle-knee
        assert abs(hip[1]-ankle[1]-3.413*1.15)<.001, (p,'leg height')
        assert abs(np.degrees(np.arctan2(side*thigh[0],thigh[2]))-5)<.03, (p,'knee cant')
        assert np.linalg.norm(thigh)<2 and np.linalg.norm(shin)>2.48, (p,'link lengths')
        assert np.allclose(world[p+'Ankle'][0,:3,:3],np.eye(3),atol=.001), (p,'shoe yaw')

def check_feet(clip):
    world=transforms(clip,4)
    # A separating plane between the complete shoes, including lifted toes.
    left=xyz('L_Ankle',world)[:,:,0].min(axis=1)
    right=xyz('R_Ankle',world)[:,:,0].max(axis=1)
    gap=left-right
    assert gap.min()>.4,(clip,'shoe clearance',gap.min(),gap.argmin())
    if not clip.startswith('Pivot_'):
        return
    # Add live heading back to the clip. During each quarter of the
    # animation, the opposite ankle must hold both position and heading.
    yaw=np.linspace(0,np.pi/2 if clip=='Pivot_Right' else -np.pi/2,len(gap))
    c,s=np.cos(yaw),np.sin(yaw)
    rot=np.stack([c,-s,s,c],axis=1).reshape(-1,2,2)
    step=(len(gap)-1)//4
    for i,side in enumerate('LRLR'):
        ankle=world[side+'_Ankle']
        support=slice(i*step,(i+1)*step+1)
        planted=rot[support]@ankle[support][:,[0,2],:]
        assert np.ptp(planted,axis=0).max()<.004,(clip,i,'pivot sliding')
        assert np.ptp(ankle[support,1,3])<.004,(clip,i,'pivot lift')
    print(clip,'minimum shoe clearance',round(gap.min(),3))

check_stance()
for clip in layout['clips']:
    check_feet(clip)
    world=transforms(clip)
    floor,side,top,bottom=1e3,0,0,0
    for bone in names:
        pts=xyz(bone,world)
        if not pts.size:continue
        r=np.hypot(pts[:,:,0],pts[:,:,2])
        y=pts[:,:,1]
        floor=min(floor,y.min())
        top=max(top,(.8660254*y+.5*r).max()*12.5)
        bottom=max(bottom,(.5*r-.8660254*y).max()*12.5)
        side=max(side,r.max()*12.5)
    assert floor >= -.003, (clip,'ground penetration',floor)
    assert top<103 and bottom<39 and side<71, (clip,'sprite clipping')
    for p in ('R_','L_'):
        sleeve,rod=[world[p+n] for n in ('Sleeve','Rod')]
        span=rod[:,:3,3]-sleeve[:,:3,3]
        d=np.linalg.norm(span,axis=1)
        # The new rod measures 1.43 and its sleeve 1.35. Allow room for
        # the clevis at full compression and retain 0.1 of engagement.
        assert d.min()>1.43+.10 and d.max()<1.43+1.35-.10, (clip,p,'actuator length',d.min(),d.max())
        axis=(sleeve[:,:3,:3].transpose(0,2,1)@(span/d[:,None])[:,:,None])[:,:,0]
        assert np.ptp(axis,axis=0).max()<.003, (clip,p,'sleeve drift')
        assert np.abs(sleeve[:,:3,:3]-rod[:,:3,:3]).max()<.003, (clip,p,'rod drift')
        if clip in ('Patrol','Reverse','Limp_Left','Limp_Right'):
            ankle=world[p+'Ankle']
            assert np.max(np.abs(ankle[0]-ankle[-1]))<.002, (clip,p,'seam')
            ordered=np.roll(ankle[:-1,:3,3],0 if p=='R_' else -30,axis=0)
            stance=ordered[:37].copy()
            stance[:,2]+=np.arange(37)/60*travel*(-1 if clip=='Reverse' else 1)
            assert np.ptp(stance,axis=0).max()<.004, (clip,p,'sliding')
            assert np.max(np.abs(world[p+'Muzzle'][:,1,2]))<.001, (clip,p,'pitch')
            assert ankle[:,1,3].max()>.6, (clip,p,'toe clearance')
    print(clip, 'OK')
for p,other,clip in [('L_','R_','Cannon_Left'),('R_','L_','Cannon_Right')]:
    world=transforms(clip)
    assert np.ptp(world[p+'Muzzle'][:,2,3])>.4
    assert np.ptp(world[other+'Muzzle'][:,2,3])<.001
salvo=transforms('SRM6')
assert len({tuple(salvo['Cell'+str(i)][0,:3,3]) for i in range(6)})==6
print('PASS',len(layout['clips']),'clips, 2 guns, 6 ports')
