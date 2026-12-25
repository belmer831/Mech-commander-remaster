"""Regression check for Kestrel's feet and gun mounts in runtime coordinates."""
import gzip
import json
from pathlib import Path

import numpy as np

data = gzip.decompress((Path(__file__).resolve().parents[2] / "public/kestrel/k02.bin").read_bytes())
offset = 4 + int.from_bytes(data[:4], "little")
layout = json.loads(data[4:offset])
names = layout["names"]
vertices = np.frombuffer(data, "u1", count=layout["vertices"]*16, offset=offset).reshape(-1, 16)
offset += 16*len(vertices) + 2*layout["indices"]
keys = np.frombuffer(data, "<i2", offset=offset)/4096
travel = layout["cycleTiles"] * 32 * np.sqrt(2) / (12.5 * .85)


def transforms(clip):
    start, count, joints = layout["clips"][clip]
    local = np.zeros((count, len(names), 4, 4))
    local[:, :, 3, 3] = 1
    local[:, :, :3] = keys[:len(names)*12].reshape(-1, 4, 3).transpose(0, 2, 1)
    samples = keys[start:start+count*len(joints)*12].reshape(count, -1, 4, 3)
    local[:, joints, :3] = samples.transpose(0, 1, 3, 2)
    for i, parent in enumerate(layout["parents"]):
        if parent >= 0:
            local[:, i] = local[:, parent] @ local[:, i]
    return dict(zip(names, local.transpose(1, 0, 2, 3)))


for clip in ("Patrol", "Reverse", "Limp_Left", "Limp_Right", "Start", "Stop"):
    world = transforms(clip)
    phase = np.linspace(0, 1, len(world["Pelvis"]))
    cockpit = world["Torso_Yaw"][:, 1, 3]
    pelvis = world["Pelvis"][:, 1, 3]
    assert .24 < np.ptp(pelvis) < .26, (clip, "pelvis travel", np.ptp(pelvis))
    assert .31 < np.ptp(cockpit) < .34, (clip, "cockpit travel", np.ptp(cockpit))
    if clip not in ("Start", "Stop"):
        assert np.ptp(cockpit[:len(cockpit)//2]) > .31, (clip, "first step")
        assert np.ptp(cockpit[len(cockpit)//2:]) > .31, (clip, "second step")
    for side in ("R", "L"):
        gun = world[side+"_Muzzle"]
        assert np.max(np.abs(gun[:, 1, 2])) < .001, (clip, side, "barrel pitch")
        assert np.ptp(gun[:, 1, 3] - cockpit) < .001, (clip, side, "muzzle offset")
        bone = side+"_Ankle"
        ankle = world[bone]
        foot = vertices[vertices[:, 9] == names.index(bone), :6].copy().view("<i2")/4096
        bottom = (ankle[:, 1, :3] @ foot.T + ankle[:, 1, 3, None]).min(axis=1)
        assert bottom.min() > -.003, (clip, side, "ground penetration")
        if clip in ("Start", "Stop"):
            continue
        assert np.max(np.abs(ankle[0]-ankle[-1])) < .001, (clip, side, "loop seam")
        direction = -1 if clip == "Reverse" else 1
        # Rotate the samples so each foot starts at its own touchdown.
        ordered = np.roll(ankle[:-1, :3, 3], 0 if side == "R" else -(len(phase)//2), axis=0)
        planted = phase[:-1] <= 9/16
        stance = ordered[planted].copy()
        stance[:, 2] += phase[:-1][planted]*direction*travel
        assert np.ptp(stance, axis=0).max() < .004, (clip, side, "stance slide")
        assert bottom.max() > .14, (clip, side, "lift")
    print(clip, "OK")


# Test the impact poses in the same coordinates used by the sprite shader.
# Include the whole mesh so a detached weapon cannot disappear off the edge
# when viewed from a different heading.
jump = transforms("Jump")
land = transforms("Land")
wreck = transforms("Collapse")
for bone in names:
    assert np.max(np.abs(jump[bone][-1] - land[bone][0])) < .001, (bone, "touchdown")
assert np.ptp(land["Pelvis"][:, 1, 3]) > .95
for side in ("L", "R"):
    ankle = side + "_Ankle"
    assert np.ptp(land[ankle][:, :3, 3], axis=0).max() < .004, (side, "skid")
    loss = transforms("Loss_Left" if side == "L" else "Loss_Right")
    gun = loss[side+"_Laser"][:, :3, 3]
    assert abs(gun[-1, 0] - gun[0, 0]) > 1.9 and gun[-1, 1] < .35
    assert gun[29, 1] > gun[25, 1], (side, "rebound")
spread = wreck["L_Ankle"][:, 0, 3] - wreck["R_Ankle"][:, 0, 3]
assert spread[-1] > 2.3 * spread[0], "wreck stance"
for clip in ("Jump", "Land", "Loss_Left", "Loss_Right", "Collapse"):
    world = transforms(clip)
    for i, bone in enumerate(names):
        verts = vertices[vertices[:, 9] == i, :6].copy().view("<i2") / 4096
        if not len(verts):
            continue
        poses = world[bone][:, :3, :]
        xyz = verts @ poses[:, :, :3].transpose(0, 2, 1) + poses[:, None, :, 3]
        y = xyz[:, :, 1]
        radius = np.hypot(xyz[:, :, 0], xyz[:, :, 2])
        assert y.min() >= -.004, (clip, bone, "below ground")
        assert np.max(radius)*12.5 < 71, (clip, bone, "side clipping")
        assert np.max(.5*radius - .8660254*y)*12.5 < 39, (clip, bone, "bottom clipping")
        assert np.max(.5*radius + .8660254*y)*12.5 < 103, (clip, bone, "top clipping")
    print(clip, "OK")
