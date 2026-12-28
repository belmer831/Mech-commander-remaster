"""Regression check for Warlord's feet and gun mounts in runtime coordinates."""
import gzip
import json
from pathlib import Path

import numpy as np

data = gzip.decompress((Path(__file__).resolve().parents[2] / "public/warlord/w1.bin").read_bytes())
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


assert len(names) < 65
assert len({tuple(transforms('Ready')[f'Cell{i}'][0,:3,3]) for i in range(4)}) == 4
assert np.ptp(transforms('Cannon_Right')['R_Muzzle'][:,2,3]) > .48
assert layout['parents'][names.index('Missile_Bay')] == names.index('Torso_Yaw')

def check_walk(name):
    world=transforms(name,4)
    n=len(world['L_Ankle'])-1
    sign=-1 if name.startswith('Reverse') else 1
    for side in 'RL':
        foot=side+'_Ankle'
        frames=np.roll(world[foot][:-1],0 if side=='R' else -n//2,axis=0)
        hold=n*35//60+1
        stance=frames[:hold].copy()
        stance[:,2,3]+=sign*travel*np.arange(hold)/n
        assert np.ptp(stance,axis=0).max()<.004,(name,foot,'planted foot drift')
        clearance=xyz(foot,world)[:,:,1].min(axis=1)
        hurt=name.endswith('Limp_'+('Left' if side=='L' else 'Right'))
        assert clearance.min()>-.003 and clearance.max()>(.15 if hurt else .55),(name,foot,clearance.max())
    assert abs(world['R_Muzzle'][:,1,2]).max()<.001,(name,'stabilization')
    for bone in names:
        assert np.allclose(world[bone][0],world[bone][-1],atol=.001),(name,bone,'loop')

def check_turn(name):
    world=transforms(name,4)
    n=len(world['R_Ankle'])-1
    theta=np.linspace(0,np.pi/2 if name.endswith('Right') else -np.pi/2,n+1)
    c,s=np.cos(theta),np.sin(theta)
    rot=np.stack([c,-s,s,c],axis=1).reshape(-1,2,2)
    for i,side in enumerate('LRLR'):
        ankle=world[side+'_Ankle']
        phase=slice(i*n//4,(i+1)*n//4+1)
        assert np.ptp(rot[phase]@ankle[phase][:,[0,2],:],axis=0).max()<.004,(name,i,'pivot slip')
        assert np.ptp(ankle[phase,1,3])<.003

for clip in layout['clips']:
    if clip in ['Patrol','Reverse'] or 'Limp_' in clip: check_walk(clip)
    if clip.startswith('Pivot'): check_turn(clip)
    w=transforms(clip)
    floor,top,bottom,side=1e3,0,0,0
    for bone in names:
        pts=xyz(bone,w)
        if not pts.size:continue
        r=np.hypot(pts[:,:,0],pts[:,:,2])
        y=pts[:,:,1]
        floor=min(floor,y.min())
        top=max(top,(.8660254*y+.5*r).max()*12.5)
        bottom=max(bottom,(.5*r-.8660254*y).max()*12.5)
        side=max(side,r.max()*12.5)
    print(clip,'floor, top, bottom, side',*np.round([floor,top,bottom,side],3))
    assert floor>=-.003,(clip,'ground penetration')
    assert top<103 and bottom<39 and side<71,(clip,'sprite clipping')
