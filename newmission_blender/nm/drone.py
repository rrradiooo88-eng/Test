# 보조 유닛(드론): 둥근 몸, 큰 카메라 눈, 양옆 팬, 등 태양전지, 작은 팔 둘
# 몸 반지름 0.5로 짓고 root.scale로 실제 크기(13cm)에 맞춘다
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from .common import *
from .sat import paint_mat, cell_mat, FONT
from .sat2 import brushed, scan_mat

def build_drone(scale=1.0, arms='hover', lid=0.0):
    root = empty('drone'); root.scale = (scale, scale, scale)
    white = scan_mat('dwhite', 'blue_metal_plate', (0.8, 0.8, 0.77), 0.45, 0.0, 1.6, 0.85, 0.8, False)
    metal = scan_mat('dmetal', 'metal_plate_02', (0.5, 0.51, 0.52), 0.4, 1.0, 2.0, 0.7, 0.6, False); dark = pbr('ddark', (0.03, 0.032, 0.036), 0.8, 0.4); black = pbr('dblack', (0.006, 0.006, 0.008), 0.2, 0.5)
    orange = pbr('dorange', (0.75, 0.42, 0.08), 0.0, 0.6); led = emit('dled', (1.0, 0.45, 0.05), 30.0); cells = cell_mat()
    glass = pbr('dglass', (0.01, 0.012, 0.03), 0.0, 0.0, **{'Coat Weight': 1.0, 'Coat Tint': (0.6, 0.45, 1.0, 1), 'Thin Film Thickness': 420.0})
    # 몸
    body = sphere('body', 0.5, white, root, (0, 0, 0), (1.0, 0.96, 1.0), 64)
    # 패널 선(홈)
    for (ax, ang) in (('X', 0.0), ('Y', 0.35), ('Y', -0.5)):
        t = torus('seam', 0.501, 0.004, dark, root, seg=96, rseg=6); t.rotation_euler = (math.pi / 2 if ax == 'X' else 0, ang, 0) if ax == 'X' else (0, math.pi / 2 + ang, 0)
    for i in range(10):
        a = i * 0.63; p = Vector((math.cos(a) * 0.3, 0.44 * math.sin(i * 1.3), math.sin(a) * 0.3 + 0.1)).normalized() * 0.497
        o = cyl('rivet', 0.012, 0.012, 0.012, metal, root, loc=p, seg=10); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 1, 0)).rotation_difference(p.normalized())
    for (p, s) in (((-0.3, 0.2, -0.35), (0.1, 0.035)), ((0.36, -0.28, -0.2), (0.07, 0.03)), ((0.28, 0.33, 0.2), (0.09, 0.035))):
        pv = Vector(p).normalized(); o = box('patch', (s[0], 0.004, s[1]), orange, root, pv * 0.5); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 1, 0)).rotation_difference(pv)
    # 눈: 정면 -Z
    eye = empty('eye', root, (0, 0.0, -0.46))
    torus('eyerim', 0.3, 0.034, metal, eye, (0, 0, -0.06), seg=72, rseg=14); torus('eyerim2', 0.335, 0.012, dark, eye, (0, 0, -0.035), seg=72, rseg=8)
    cyl('eyewell', 0.3, 0.3, 0.14, dark, eye, loc=(0, 0, 0.0), axis='Z', seg=64)
    for i, (rr, zz) in enumerate(((0.26, -0.1), (0.22, -0.075), (0.18, -0.05))): torus('eyestep', rr, 0.014, black if i else metal, eye, (0, 0, zz), seg=64, rseg=8)
    # 조리개식 눈꺼풀 조각 셋
    for i in range(3):
        a = i * 2.094 + 0.5; o = box('lidblade', (0.2, 0.012, 0.06), metal, eye, (math.cos(a) * 0.235, math.sin(a) * 0.235, -0.115), (math.pi / 2, 0, a + math.pi / 2), bevel=0.004)
    sphere('eyeglass', 0.2, glass, eye, (0, 0, -0.06), (1, 1, 0.45), 48)
    cyl('eyeiris', 0.09, 0.09, 0.004, pbr('diris', (0.002, 0.002, 0.004), 0.5, 0.2), eye, loc=(0, 0, -0.075), axis='Z', seg=32)
    if lid > 0:
        sphere('eyelid', 0.215, metal, eye, (0, 0.2 * (1 - lid), -0.035), (1, 1, 0.52), 40)
    # 주황 불빛
    lp = Vector((-0.36, 0.0, -0.37)).normalized() * 0.5
    torus('ledrim', 0.035, 0.01, metal, root, lp + Vector((0, 0, -0.005)), seg=24).rotation_euler = (0, 0.75, 0)
    sphere('led', 0.026, led, root, lp)
    # 옆구리 구멍
    sp = Vector((-0.42, -0.2, 0.18)).normalized(); o = cyl('port', 0.07, 0.07, 0.08, metal, root, loc=sp * 0.5, seg=24, caps=False); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 1, 0)).rotation_difference(sp); o.modifiers.new('s', 'SOLIDIFY').thickness = 0.012
    # 글자
    cu = bpy.data.curves.new('dtxt', 'FONT'); cu.body = '보조 유닛'; cu.font = bpy.data.fonts.load(FONT, check_existing=True); cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.size = 0.07; cu.extrude = 0.001
    tp = Vector((-0.4, -0.12, -0.2)).normalized(); t = bpy.data.objects.new('dtxt', cu); link(t, root); t.location = tp * 0.503; t.rotation_mode = 'QUATERNION'; t.rotation_quaternion = aim_quat(-tp); cu.materials.append(pbr('dtext', (0.25, 0.25, 0.24), 0, 0.7))
    # 팬 둘
    for s in (-1, 1):
        pod = empty('pod', root, (s * 0.64, 0.2, 0.1)); pod.rotation_euler = (0.0, s * 0.12, s * -0.12)
        cyl('podjoint', 0.1, 0.1, 0.16, metal, root, loc=(s * 0.48, 0.14, 0.08), axis='X', seg=28); cyl('podjoint2', 0.13, 0.13, 0.04, dark, root, loc=(s * 0.44, 0.13, 0.08), axis='X', seg=28)
        prof = [(0.17, 0.26), (0.205, 0.2), (0.225, 0.05), (0.22, -0.12), (0.19, -0.24), (0.15, -0.3), (0.13, -0.3), (0.165, -0.2), (0.175, 0.0), (0.165, 0.2), (0.17, 0.26)]
        n = lathe('nacelle', prof, white, pod, rot=(-math.pi / 2, 0, 0), seg=48)
        cyl('fanhub', 0.05, 0.05, 0.1, metal, pod, loc=(0, 0, -0.1), axis='Z', seg=20)
        o = cyl('spinner', 0.0, 0.055, 0.1, dark, pod, loc=(0, 0, -0.2), axis='Z', seg=24)
        for i in range(14):
            a = i * 2 * math.pi / 14; b = box('fanblade', (0.115, 0.004, 0.07), metal, pod, (math.cos(a) * 0.108, math.sin(a) * 0.108, -0.12)); b.rotation_euler = (0.6, 0, a); b.rotation_mode = 'ZXY'
        cyl('exhaust', 0.13, 0.1, 0.08, dark, pod, loc=(0, 0, 0.32), axis='Z', seg=32, caps=False)
        box('podpatch', (0.01, 0.1, 0.16), metal, pod, (s * 0.222, -0.03, 0.0), bevel=0.003)
    # 등 태양전지
    tube('solstrut', (0.05, 0.45, 0.1), (0.1, 0.62, 0.16), 0.014, metal, root, seg=10); tube('solstrut', (-0.05, 0.46, 0.05), (0.02, 0.63, 0.1), 0.01, metal, root, seg=10)
    sg = empty('solar', root, (0.06, 0.66, 0.14)); sg.rotation_euler = (-0.35, 0.25, 0.25)
    box('solframe', (0.46, 0.022, 0.32), metal, sg, bevel=0.005); box('solcells', (0.43, 0.006, 0.29), cells, sg, (0, 0.013, 0))
    # 팔 둘
    poses = dict(hover=((0.5, 0.2), (0.55, -0.25)), rest=((1.3, 1.2), (1.3, 1.2)), work=((0.2, -0.6), (0.9, 0.3)))[arms]
    for s, (a1, a2) in zip((-1, 1), poses):
        sh = empty('shoulder', root, (s * 0.2, -0.44, -0.12)); sh.rotation_euler = (a1 + 0.6, 0, s * 0.3); sh.scale = (0.7, 0.7, 0.7)
        cyl('shj', 0.055, 0.055, 0.09, metal, sh, axis='X', seg=20); box('upper', (0.07, 0.2, 0.06), white, sh, (0, -0.13, 0), bevel=0.015)
        el = empty('elbow', sh, (0, -0.26, 0)); el.rotation_euler = (-1.25 + a2, 0, 0)
        cyl('elj', 0.045, 0.045, 0.085, metal, el, axis='X', seg=20); box('fore', (0.06, 0.2, 0.05), white, el, (0, -0.13, 0), bevel=0.012)
        wr = empty('wrist', el, (0, -0.25, 0)); cyl('wrj', 0.035, 0.035, 0.07, metal, wr, axis='X', seg=16); box('palm', (0.075, 0.06, 0.03), white, wr, (0, -0.045, 0), bevel=0.008)
        for i, fx in enumerate((-0.025, 0.0, 0.025)):
            f1 = empty('f1', wr, (fx, -0.08, 0)); f1.rotation_euler = (-0.5, 0, 0); box('fseg', (0.018, 0.06, 0.018), white, f1, (0, -0.03, 0), bevel=0.004); cyl('fj', 0.011, 0.011, 0.022, metal, f1, axis='X', seg=10)
            f2 = empty('f2', f1, (0, -0.062, 0)); f2.rotation_euler = (-0.7, 0, 0); box('fseg', (0.016, 0.05, 0.016), white, f2, (0, -0.025, 0), bevel=0.004); cyl('fj', 0.01, 0.01, 0.02, metal, f2, axis='X', seg=10)
        th = empty('thumb', wr, (s * -0.04, -0.03, -0.015)); th.rotation_euler = (0.9, 0, s * 0.5); box('fseg', (0.018, 0.06, 0.018), white, th, (0, -0.03, 0), bevel=0.004)
    return dict(root=root)
