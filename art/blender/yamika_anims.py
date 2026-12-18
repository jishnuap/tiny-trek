"""Keyframes Yamika's animation clips on YamikaRig.

Run inside Blender with art/blender/yamika_rigged.blend open:
    exec(open('/Users/jishnua/Repos/tiny-trek/art/blender/yamika_anims.py').read())

Every clip is built from a pose function of normalised time t in [0, 1], keyed each frame.
Looping clips use periodic functions, so their first and last frames match.

Bone axes (degrees; forward is world -Y):
  hips/spine/chest/neck/head: +x leans forward, +y twists, +z leans to her right
  thigh: -x lifts the knee forward      shin: +x bends the knee
  foot:  +x points the toes down        upper_arm/forearm/hand: -x swings forward/up
  upper_arm z: outward/up is +z on .R and -z on .L (use `out`); raise arms with `out`,
  not with a large -x, which sweeps them across the face
Hips location is bone-local: +y is up, +z is forward.
"""

import bpy
from math import pi, sin, cos, radians

FPS = 30
rig = bpy.data.objects['YamikaRig']
P = rig.pose.bones
for b in P:
    b.rotation_mode = 'XYZ'

TAU = 2 * pi


def pos(x):
    return max(0.0, x)


def ease(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


class Pose:
    def __init__(self):
        self.rot = {}
        self.loc = {}

    def r(self, bone, x=0.0, y=0.0, z=0.0):
        a = self.rot.get(bone, (0.0, 0.0, 0.0))
        self.rot[bone] = (a[0] + x, a[1] + y, a[2] + z)
        return self

    def out(self, side, deg):
        """Swing an upper arm away from the body (side 'L' or 'R')."""
        return self.r(f'upper_arm.{side}', z=deg if side == 'R' else -deg)

    def l(self, bone, x=0.0, y=0.0, z=0.0):
        a = self.loc.get(bone, (0.0, 0.0, 0.0))
        self.loc[bone] = (a[0] + x, a[1] + y, a[2] + z)
        return self


def build(name, frames, pose_fn, loop=True):
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)
    rig.animation_data_create()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data.action = act
    for f in range(frames + 1):
        p = Pose()
        pose_fn(f / frames, p)
        for b in P:
            e = p.rot.get(b.name, (0, 0, 0))
            b.rotation_euler = tuple(radians(v) for v in e)
            b.location = p.loc.get(b.name, (0, 0, 0))
            b.keyframe_insert('rotation_euler', frame=f)
            b.keyframe_insert('location', frame=f)
    act.frame_range = (0, frames)
    act.use_frame_range = True
    act.use_cyclic = loop
    return act


# ───────────── shared layers ─────────────

def rest_arms(p, bend=8):
    for s in 'LR':
        p.r(f'forearm.{s}', x=-bend)


def breathe(p, t, cycles=1, amt=1.0):
    s = sin(TAU * t * cycles)
    p.r('chest', x=1.5 * s * amt).r('spine', x=0.5 * s * amt)
    p.l('hips', y=0.003 * s * amt)
    p.r('head', x=-1.0 * s * amt)
    for side in 'LR':
        p.r(f'upper_arm.{side}', x=2 * s * amt)
    p.r('hat', x=2.5 * sin(TAU * t * cycles - 0.7) * amt)


def legs_cycle(p, ph, thigh, knee, knee_base=6):
    """ph in radians; left leg forward while sin(ph) > 0."""
    s = sin(ph)
    c = cos(ph)
    tl = -thigh * s
    tr = thigh * s
    kl = knee_base + knee * pos(c)
    kr = knee_base + knee * pos(-c)
    p.r('thigh.L', x=tl).r('shin.L', x=kl).r('foot.L', x=-0.5 * (tl + kl) + 4)
    p.r('thigh.R', x=tr).r('shin.R', x=kr).r('foot.R', x=-0.5 * (tr + kr) + 4)


def arms_cycle(p, ph, swing, elbow, elbow_swing):
    s = sin(ph)
    p.r('upper_arm.L', x=swing * s).r('forearm.L', x=-elbow - elbow_swing * pos(-s))
    p.r('upper_arm.R', x=-swing * s).r('forearm.R', x=-elbow - elbow_swing * pos(s))
    for side in 'LR':
        p.out(side, 4)


def carry_arms(p):
    for side in 'LR':
        p.r(f'upper_arm.{side}', x=-55).out(side, -6)
        p.r(f'forearm.{side}', x=-60).r(f'hand.{side}', x=-10)


# ───────────── clips ─────────────

def idle(t, p):
    breathe(p, t)
    rest_arms(p)
    p.r('head', z=1.5 * sin(TAU * t))


def idle_look(t, p):
    breathe(p, t, cycles=2)
    rest_arms(p)
    look = sin(TAU * t)
    look = look * abs(look) ** 0.3  # dwell at each side
    p.r('head', y=30 * look, x=-4 * abs(look)).r('neck', y=8 * look).r('chest', y=6 * look)
    p.r('hat', z=-3 * sin(TAU * t - 0.6))


def walk(t, p):
    ph = TAU * t
    legs_cycle(p, ph, thigh=26, knee=38)
    arms_cycle(p, ph, swing=20, elbow=14, elbow_swing=14)
    p.l('hips', y=0.012 * cos(2 * ph))
    p.r('hips', y=6 * sin(ph), z=2.5 * sin(ph)).r('spine', x=3).r('chest', y=-8 * sin(ph))
    p.r('head', x=-1.5 * cos(2 * ph), y=2 * sin(ph))
    p.r('hat', x=4 * sin(2 * ph - 1.0))


def run(t, p):
    ph = TAU * t
    legs_cycle(p, ph, thigh=44, knee=75, knee_base=18)
    arms_cycle(p, ph, swing=42, elbow=70, elbow_swing=10)
    p.l('hips', y=0.022 * -cos(2 * ph) - 0.01)
    p.r('hips', y=9 * sin(ph)).r('spine', x=8).r('chest', x=5, y=-12 * sin(ph))
    p.r('head', x=-10, y=3 * sin(ph))
    p.r('hat', x=7 * sin(2 * ph - 1.0) - 4)


def crouch(p, k):
    p.r('thigh.L', x=-40 * k).r('shin.L', x=75 * k).r('foot.L', x=-35 * k)
    p.r('thigh.R', x=-40 * k).r('shin.R', x=75 * k).r('foot.R', x=-35 * k)
    p.l('hips', y=-0.07 * k)
    p.r('spine', x=14 * k).r('chest', x=6 * k).r('head', x=-12 * k)


def jump_up(t, p):
    # crouch (0-0.3) → push off (0.3-0.6) → rising tuck (0.6-1)
    c = 1 - ease(t / 0.35) if t > 0.0 else 1.0
    crouch(p, 0.8 * c)
    push = ease((t - 0.25) / 0.35)
    tuck = ease((t - 0.6) / 0.4)
    for side in 'LR':
        p.r(f'upper_arm.{side}', x=35 * c + 5 * push).out(side, 125 * push - 25 * tuck)
        p.r(f'forearm.{side}', x=-10 - 15 * push)
        p.r(f'thigh.{side}', x=-22 * tuck).r(f'shin.{side}', x=35 * tuck)
        p.r(f'foot.{side}', x=25 * push * (1 - tuck))
    p.r('head', x=-8 * push).r('hat', x=-10 * push + 6 * tuck)


def fall(t, p):
    ph = TAU * t
    for i, side in enumerate('LR'):
        k = sin(ph + i * pi)
        p.r(f'upper_arm.{side}', x=10 + 10 * k).out(side, 105 + 8 * k)
        p.r(f'forearm.{side}', x=-20 - 10 * k)
        p.r(f'thigh.{side}', x=-18 + 9 * k).r(f'shin.{side}', x=28 - 10 * k)
        p.r(f'foot.{side}', x=12)
    p.r('spine', x=-5).r('head', x=-6).r('hat', x=-10 + 3 * sin(2 * ph))


def land(t, p):
    # impact at 0, deepest at ~0.3, back to rest at 1
    k = ease(t / 0.3) * (1 - ease((t - 0.3) / 0.7))
    k = k if t < 0.3 else 1 - ease((t - 0.3) / 0.7)
    crouch(p, k)
    for side in 'LR':
        p.r(f'upper_arm.{side}', x=-20 * k).out(side, 35 * k)
        p.r(f'forearm.{side}', x=-8 - 20 * k)
    p.r('hat', x=12 * sin(pi * min(1, t / 0.6)) * (1 - t))


def carry_idle(t, p):
    breathe(p, t)
    carry_arms(p)
    p.r('spine', x=-3).r('head', x=-3)


def carry_walk(t, p):
    ph = TAU * t
    legs_cycle(p, ph, thigh=22, knee=32)
    carry_arms(p)
    p.l('hips', y=0.011 * cos(2 * ph))
    p.r('hips', y=5 * sin(ph), z=3 * sin(ph)).r('spine', x=-2).r('chest', y=-4 * sin(ph))
    for side in 'LR':
        p.r(f'upper_arm.{side}', x=3 * cos(2 * ph))
    p.r('hat', x=4 * sin(2 * ph - 1.0))


def lantern_raise(t, p):
    # lift (0-0.6) with a small overshoot, then hold
    up = ease(t / 0.6)
    over = sin(pi * min(1, t / 0.75)) * 0.08
    p.r('upper_arm.R', x=-8 * up).out('R', 104 * up + 104 * over)
    p.r('forearm.R', x=-8 - 8 * up).r('hand.R', x=12 * up)
    p.r('upper_arm.L', x=6 * up).out('L', 10 * up).r('forearm.L', x=-12)
    p.r('chest', x=-5 * up, z=-4 * up).r('head', x=-14 * up, y=-8 * up)
    p.r('hat', x=-6 * up + 4 * over)


def wave(t, p):
    breathe(p, t)
    up = 1.0
    w = sin(TAU * 2 * t)
    p.r('upper_arm.L', x=15 * up).out('L', 128 * up)
    p.r('forearm.L', x=-12, z=-22 * w).r('hand.L', z=-14 * w)
    p.r('forearm.R', x=-8)
    p.r('head', z=-6, y=6).r('chest', z=-3)
    p.r('hat', z=2 * w)


def celebrate(t, p):
    hop = sin(TAU * t)
    air = pos(hop)
    squash = pos(-hop)
    p.l('hips', y=0.09 * air - 0.03 * squash)
    for i, side in enumerate('LR'):
        k = sin(TAU * 2 * t + i * pi)
        p.r(f'upper_arm.{side}', x=20).out(side, 120 + 10 * k)
        p.r(f'forearm.{side}', x=-12 - 8 * k)
        p.r(f'thigh.{side}', x=-35 * air - 25 * squash).r(f'shin.{side}', x=60 * air + 45 * squash)
        p.r(f'foot.{side}', x=20 * air - 25 * squash)
    p.r('spine', x=-6 * air + 8 * squash).r('head', x=-10 * air)
    p.r('hat', x=-10 * air + 10 * squash)


def splash(t, p):
    jolt = ease(t / 0.15) * (1 - ease((t - 0.35) / 0.65))
    shake = sin(TAU * 7 * t) * pos(1 - t) * ease((t - 0.2) / 0.1)
    for side in 'LR':
        p.r(f'upper_arm.{side}', x=10 * jolt).out(side, 95 * jolt)
        p.r(f'forearm.{side}', x=-25 * jolt - 8)
        p.r(f'thigh.{side}', x=-10 * jolt).r(f'shin.{side}', x=18 * jolt)
    p.l('hips', y=0.03 * jolt * (1 - t))
    p.r('spine', x=-12 * jolt).r('chest', y=10 * shake)
    p.r('head', x=-14 * jolt, y=22 * shake).r('hat', y=-15 * shake, x=-12 * jolt)


CLIPS = [
    ('idle', 60, idle, True),
    ('idle_look', 120, idle_look, True),
    ('walk', 24, walk, True),
    ('run', 16, run, True),
    ('jump_up', 10, jump_up, False),
    ('fall', 18, fall, True),
    ('land', 10, land, False),
    ('carry_idle', 60, carry_idle, True),
    ('carry_walk', 24, carry_walk, True),
    ('lantern_raise', 20, lantern_raise, False),
    ('wave', 36, wave, True),
    ('celebrate', 36, celebrate, True),
    ('splash', 30, splash, False),
]

bpy.context.scene.render.fps = FPS
for name, frames, fn, loop in CLIPS:
    build(name, frames, fn, loop)
rig.animation_data.action = bpy.data.actions['idle']
for b in P:
    b.rotation_euler = (0, 0, 0)
    b.location = (0, 0, 0)
print('built', [c[0] for c in CLIPS])
