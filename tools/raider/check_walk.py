"""Check the packed Raider gait at and between the keys sampled by Rig.clip."""
import gzip
import json
from pathlib import Path

import numpy as np

data = gzip.decompress((Path(__file__).resolve().parents[2] / "public/raider/r16c.bin").read_bytes())
start = 4 + int.from_bytes(data[:4], "little")
layout = json.loads(data[4:start])
names = layout["names"]
vertices = np.frombuffer(data, "u1", layout["vertices"] * 16, start).reshape(-1, 16)
keys = np.frombuffer(data, "<i2", offset=start + vertices.size + 2 * layout["indices"]) / 4096
travel = layout["cycleTiles"] * 32 * np.sqrt(2) / 12.5


def transforms(clip):
    start, count, joints = layout["clips"][clip]
    local = np.zeros((count, len(names), 4, 4))
    local[:, :, 3, 3] = 1
    local[:, :, :3] = keys[:len(names)*12].reshape(-1, 4, 3).transpose(0, 2, 1)
    samples = keys[start:start+count*len(joints)*12].reshape(count, -1, 4, 3)
    local[:, joints, :3] = samples.transpose(0, 1, 3, 2)
    # The renderer interpolates local matrices before walking the hierarchy.
    frame = np.arange((count-1)*4+1) / 4
    lo, hi = frame.astype(int), np.ceil(frame).astype(int)
    world = local[lo] + (frame-lo)[:, None, None, None] * (local[hi]-local[lo])
    for i, parent in enumerate(layout["parents"]):
        if parent >= 0:
            world[:, i] = world[:, parent] @ world[:, i]
    return dict(zip(names, world.transpose(1, 0, 2, 3)))


def check_walk(clip):
    world = transforms(clip)
    for bone, frames in world.items():
        assert np.allclose(frames[0], frames[-1], atol=.001), (clip, bone, "seam")
    assert np.ptp(world["Torso_Yaw"][:, 1, 3]) > .19, (clip, "weight transfer")
    assert abs(world["R_Muzzle"][:, :2, 2]).max() < .001, (clip, "cannon drift")
    direction = -1 if clip.startswith("Reverse") else 1
    for side in ("R", "L"):
        foot = side + "_Ankle"
        ankle = world[foot]
        sole = vertices[vertices[:, 9] == names.index(foot), :6].copy().view("<i2") / 4096
        bottom = (ankle[:, 1, :3] @ sole.T + ankle[:, 1, 3, None]).min(axis=1)
        assert bottom.min() > -.003, (clip, side, "ground penetration")
        # Each leg supports the mech for just over half a cycle. Reapply
        # the unit's travel and check the entire planted shoe transform.
        n = len(ankle) - 1
        ordered = np.roll(ankle[:-1], 0 if side == "R" else -n//2, axis=0)
        stance = ordered[:round(n * 26/48)+1].copy()
        stance[:, 2, 3] += direction * travel * np.arange(len(stance)) / n
        assert np.ptp(stance, axis=0).max() < .004, (clip, side, "sliding")
        injured = clip.endswith("Limp_Left" if side == "L" else "Limp_Right")
        if injured:
            assert .15 < bottom.max() < .4, (clip, side, "limp")
        else:
            assert bottom.max() > .50, (clip, side, "clearance")
            tilt = direction * ordered[:, 2, 1]
            assert tilt.max() > .25 and tilt.min() < -.15 and tilt.argmax() < tilt.argmin(), (clip, side, "toe roll")
    print(clip, "OK")


def check_ready():
    world = transforms("Ready")
    for side in ("R", "L"):
        hip, knee, foot = (world[side + joint][:, :3, 3]
                           for joint in ("_Hip", "_Knee", "_Ankle"))
        # Zero is a locked knee. Keep a little spring without returning
        # to the original deep crouch during the idle weight shift.
        thigh, shin = knee - hip, foot - knee
        cosine = (thigh * shin).sum(1) / (np.linalg.norm(thigh, axis=1) * np.linalg.norm(shin, axis=1))
        flexion = np.degrees(np.arccos(np.clip(cosine, -1, 1)))
        assert flexion.min() > 44 and flexion.max() < 54, (side, "neutral bend")
        assert np.ptp(foot, axis=0).max() < .002, (side, "idle drift")
        assert np.max(np.abs(foot[:, 1] - .4)) < .002, (side, "idle heel")
        assert np.max(np.abs(knee[:, 0] - hip[:, 0])) < .002, (side, "knee tracking")
        print(side, "neutral flexion", round(flexion[0], 1), "degrees")


check_ready()
assert 1.2 < layout["cycleTiles"] < 1.45, "short or overextended stride"
for name in ("Patrol", "Reverse", "Limp_Left", "Limp_Right",
             "Reverse_Limp_Left", "Reverse_Limp_Right"):
    check_walk(name)
