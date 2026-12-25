# 보조 유닛(드론) 2판: 디자인 시트 기준으로 부품별로 다시 지은 것
# 좌표: 정면(눈) -Z, 위 +Y. 몸 반지름 0.5로 짓는다(실제 크기는 root.scale로 맞춘다)
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from .common import *
from .head2 import hard, plate, prism, turned, screw, stadium, chamfer_rect, circle_pts
from .sat import FONT

R = 0.5
EYE_R = 0.345                 # 눈 테 바깥 반지름
POD = (0.635, 0.3, 0.1)      # 팬 통 중심(x는 좌우 대칭)

def arc_solid(name, prof, a0, a1, mat, parent, loc=(0, 0, 0), seg=24, bevel=0.004):
    # 단면(prof: (반지름, 앞쪽 거리))을 -Z축 둘레로 a0~a1만큼만 돌린 조각(끝은 막는다)
    bm = bmesh.new(); rings = []
    for i in range(seg + 1):
        a = a0 + (a1 - a0) * i / seg
        rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), -h)) for (r, h) in prof])
    n = len(prof)
    for i in range(seg):
        for j in range(n): bm.faces.new((rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return hard(obj_from_bm(bm, name, mat, parent, loc, smooth=False), bevel, 35.0)

def on_sphere(o, direction, r=R, up=(0, 1, 0)):
    # 물체의 로컬 +Z를 구의 바깥 방향에 맞춰 표면에 앉힌다
    d = Vector(direction).normalized(); o.location = d * r
    x = Vector(up).cross(d)
    if x.length < 1e-5: x = Vector((1, 0, 0))
    x.normalize(); y = d.cross(x); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Matrix((x, y, d)).transposed().to_quaternion(); return o

def seam(name, axis, offset, mat, parent, r_tube=0.0035):
    # 몸의 패널 선: 축 방향으로 offset만큼 떨어진 작은 원(홈처럼 보이는 가는 고리)
    ax = Vector(axis).normalized(); rr = math.sqrt(max(R * R - offset * offset, 1e-6))
    o = torus(name, rr - 0.0005, r_tube, mat, parent, ax * offset, seg=128, rseg=6)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(ax); return o

def build_drone2(M, stage=3, arms='hover'):
    d = empty('drone2'); P = {}
    wht, met, dark, blk = M['paint'], M['metal'], M['dark'], M['black']
    # ── 몸: 살짝 눌린 공
    # 눈 자리는 뚫어 둔다(공 앞머리가 눈을 가리지 않게)
    th0 = math.asin((EYE_R - 0.03) / R); bp_ = [(R * math.sin(t), R * math.cos(t)) for t in np.linspace(th0, math.pi, 72)]
    body = turned('body', [(EYE_R - 0.05, R * math.cos(th0) - 0.03)] + bp_, wht, d, seg=128); body.scale = (1.0, 1.0, 0.97); P['body'] = body
    if stage >= 2:
        # 패널 선: 눈 둘레의 큰 원, 세로 띠, 위 뚜껑, 아래 판
        seam('seam_eye', (0, 0, -1), 0.235, M['groove'], d); seam('seam_mid', (0, 0, -1), -0.08, M['groove'], d)
        seam('seam_top', (0, 1, 0.12), 0.385, M['groove'], d); seam('seam_bot', (0, -1, 0.1), 0.4, M['groove'], d)
    # ── 눈: 바깥 테 → 안으로 내려앉는 컵 → 덮개 조각 넷 → 렌즈
    eye = empty('eye', d, (0, 0, -math.sqrt(R * R - EYE_R * EYE_R) + 0.012)); P['eye'] = eye
    turned('eye_flange', [(EYE_R + 0.012, -0.03), (EYE_R + 0.012, 0.012), (EYE_R - 0.004, 0.03), (EYE_R - 0.052, 0.03), (EYE_R - 0.06, 0.02), (EYE_R - 0.06, -0.03)], met, eye, bevel=0.004)
    if stage >= 2:
        turned('eye_cup', [(EYE_R - 0.06, 0.02), (EYE_R - 0.07, 0.0), (0.2, -0.22), (0.0, -0.22)], dark, eye, bevel=0.0)
        # 덮개 조각: 위 큰 것, 양옆, 아래(사이에 틈)
        sh = [(0.2, -0.03), (0.2, 0.06), (0.218, 0.085), (0.272, 0.085), (0.288, 0.05), (0.288, -0.03)]
        hood = [(0.196, -0.03), (0.196, 0.1), (0.215, 0.14), (0.275, 0.14), (0.29, 0.08), (0.29, -0.03)]
        arc_solid('shroud_top', hood, math.radians(32), math.radians(148), met, eye, bevel=0.008)
        arc_solid('shroud_l', sh, math.radians(150), math.radians(215), met, eye); arc_solid('shroud_r', sh, math.radians(-35), math.radians(30), met, eye)
        arc_solid('shroud_bot', sh, math.radians(223), math.radians(317), met, eye)
        # 렌즈
        LR = 0.19; lg = empty('lens', eye, (0, 0, 0.05))
        turned('lens_ring', [(LR * 0.9, -0.03), (LR * 0.9, 0.006), (LR * 0.94, 0.014), (LR * 1.02, 0.014), (LR * 1.06, 0.004), (LR * 1.06, -0.03)], M['polished'], lg, bevel=0.0015)
        prof = [(LR * 0.9, 0.004)]; r = LR * 0.9; z = 0.004
        for (dr, dz) in ((0.05, 0.008), (0.0, 0.03), (0.08, 0.006), (0.0, 0.045), (0.1, 0.006), (0.0, 0.06), (0.12, 0.006), (0.0, 0.07), (0.14, 0.006), (0.0, 0.08)):
            r -= LR * dr; z -= dz; prof.append((r, z))
        prof.append((0.0, z)); turned('lens_barrel', prof[::-1], M['barrel'], lg, bevel=0.0006)
        for i, (rr, zz, bulge) in enumerate(((0.84, 0.008, 0.3), (0.66, 0.075, 0.22), (0.48, 0.15, 0.3))): sphere('lens_glass%d' % i, LR * rr, M['glass'], lg, (0, 0, zz), (1, 1, bulge), 48)
        for (rr, zz) in ((0.76, 0.045), (0.58, 0.115), (0.42, 0.19)): torus('lens_retainer', LR * rr, LR * 0.02, M['polished'], lg, (0, 0, zz), seg=64, rseg=8)
        cyl('lens_iris', LR * 0.3, LR * 0.3, 0.003, M['iris'], lg, loc=(0, 0, -z - 0.006), axis='Z', seg=7)
    if stage >= 3:
        for a in (45, 135, 225, 315):
            ar = math.radians(a); tab = empty('tab', eye, ((EYE_R + 0.018) * math.cos(ar), (EYE_R + 0.018) * math.sin(ar), -0.012)); tab.rotation_euler = (0, 0, ar)
            box('eye_tab', (0.05, 0.05, 0.02), met, tab, bevel=0.006); screw(tab, met, blk, (0, 0, -0.011), (0, 0, -1), 0.011)
    # ── 주황 불빛(눈 왼쪽): 물방울 모양 받침 + 볼록한 등
    ldir = Vector((0.66, 0.0, -0.75)).normalized()
    lg_ = empty('led', d); on_sphere(lg_, ldir, R * 0.985)
    if stage >= 2:
        tear = [(0.075 * math.cos(a), 0.075 * math.sin(a)) for a in np.linspace(math.radians(45), math.radians(315), 24)] + [(0.14, 0.0)]
        pl = plate('led_seat', tear, [circle_pts(0, 0, 0.045, 32)], 0.022, met, lg_, bevel=0.004); pl.rotation_euler = (0, 0, math.pi)
        turned('led_ring', [(0.046, -0.012), (0.046, 0.014), (0.056, 0.014), (0.062, 0.004), (0.062, -0.012)], M['polished'], lg_, axis='+Z', bevel=0.001)
        sphere('led_dome', 0.044, M['led'], lg_, (0, 0, 0.006), (1, 1, 0.55), 32)
    else:
        cyl('led_block', 0.06, 0.06, 0.03, met, lg_, axis='Z', seg=24)
    # ── 옆구리 구멍(왼쪽 아래)
    port = empty('port', d); on_sphere(port, (0.8, -0.38, 0.05), R * 0.97)
    turned('port_stub', [(0.062, -0.02), (0.062, 0.085), (0.088, 0.085), (0.098, 0.07), (0.098, 0.0), (0.112, -0.012), (0.112, -0.02)], met, port, axis='+Z', bevel=0.004)
    if stage >= 2: turned('port_hole', [(0.0, 0.01), (0.062, 0.01), (0.062, 0.086), (0.0, 0.086)], blk, port, axis='+Z')
    # ── 팬 통 둘: 몸의 받침 고리 → 목 → 통
    for sx in (-1, 1):
        c = Vector((sx * POD[0], POD[1], POD[2])); sock = Vector((sx * 0.46, 0.24, 0.1)).normalized()
        sk = empty('pod_socket', d); on_sphere(sk, sock, R * 0.985, up=(0, 0, -1))
        turned('socket_ring', [(0.105, -0.02), (0.105, 0.012), (0.15, 0.012), (0.162, 0.0), (0.162, -0.02)], met, sk, axis='+Z', bevel=0.004)
        if stage >= 2:
            turned('socket_cup', [(0.0, 0.0), (0.105, 0.0), (0.105, 0.012), (0.0, 0.012)], dark, sk, axis='+Z')
            turned('pod_neck', [(0.0, 0.0), (0.085, 0.0), (0.085, 0.03), (0.07, 0.035), (0.07, 0.07), (0.09, 0.075), (0.09, 0.105), (0.074, 0.11), (0.074, 0.13), (0.0, 0.13)], met, sk, axis='+Z', bevel=0.003)
        else: cyl('pod_neck', 0.08, 0.08, 0.16, met, sk, loc=(0, 0, 0.08), axis='Z', seg=24)
        pod = empty('pod', d, c); pod.rotation_euler = (0.06, sx * -0.16, sx * 0.1); P['pod' + ('L' if sx > 0 else 'R')] = pod
        PR = 0.255
        # 통: 앞 입술이 둥근 짧은 덕트(겉과 속을 한 단면으로)
        nac = [(PR * 0.78, 0.17), (PR * 0.9, 0.19), (PR * 0.985, 0.165), (PR * 1.02, 0.1), (PR * 1.02, -0.1), (PR * 0.96, -0.2), (PR * 0.8, -0.24), (PR * 0.72, -0.24), (PR * 0.74, -0.16), (PR * 0.78, 0.0), (PR * 0.78, 0.17)]
        turned('nacelle', nac, wht, pod, bevel=0.003)
        if stage >= 2:
            turned('duct_inner', [(PR * 0.78, 0.16), (PR * 0.775, 0.0), (PR * 0.74, -0.16)], dark, pod)
            turned('spinner', [(0.0, 0.2), (0.012, 0.19), (0.05, 0.11), (0.066, 0.06), (0.07, 0.03), (0.07, -0.02), (0.0, -0.02)], M['dark'], pod, bevel=0.001)
            turned('fan_hub', [(0.0, 0.03), (0.072, 0.03), (0.072, -0.06), (0.0, -0.06)], met, pod)
            for i in range(15):
                a = i * 2 * math.pi / 15; b = empty('blade', pod, (0, 0, -0.045)); b.rotation_euler = (0, 0, a)
                bl = box('fan_blade', (PR * 0.78 - 0.068, 0.007, 0.085), M['polished'], b, (0.068 + (PR * 0.78 - 0.068) / 2, 0, 0), bevel=0.002); bl.rotation_euler = (0.62, 0, 0)
            turned('exhaust', [(PR * 0.72, -0.2), (PR * 0.74, -0.24), (PR * 0.7, -0.31), (PR * 0.6, -0.33), (PR * 0.55, -0.33), (PR * 0.62, -0.24), (PR * 0.62, -0.2)], M['dark'], pod, bevel=0.002)
            # 통 옆의 덧판
            pan = box('pod_panel', (0.02, 0.11, 0.17), wht, pod, (sx * PR * 1.01, -0.02, 0.02), bevel=0.006)
            turned('exhaust_glow', [(0.0, -0.25), (PR * 0.6, -0.25), (PR * 0.6, -0.252), (0.0, -0.252)], M['glow'], pod)
    # ── 등 태양전지: 가는 받침 둘 + 판
    sol = empty('solar', d, (0.04, 0.66, 0.2)); sol.rotation_euler = (-0.5, 0.25, 0.16); sol.scale = (1.25, 1.25, 1.25)
    fr = plate('solar_frame', chamfer_rect(0.5, 0.3, 0.012), [chamfer_rect(0.465, 0.265, 0.008)] if stage >= 2 else [], 0.022, met, sol, bevel=0.003); fr.rotation_euler = (math.pi / 2, 0, 0)
    if stage >= 2:
        ce = plate('solar_cells', chamfer_rect(0.468, 0.268, 0.008), [], 0.005, M['cells'], sol, bevel=0.0); ce.rotation_euler = (math.pi / 2, 0, 0); ce.location = (0, 0.006, 0)
        box('solar_back', (0.47, 0.006, 0.27), dark, sol, (0, -0.006, 0))
    for (x, z) in ((0.1, 0.02), (-0.06, 0.08)):
        top = sol.matrix_basis @ Vector((x * 0.8, -0.012, z * 0.8)); base = Vector((x * 0.5, 0.0, 0.12 + z)); base = Vector((base.x, math.sqrt(max(R * R * 0.94 - base.x ** 2 - base.z ** 2, 0.01)), base.z))
        tube('solar_strut', base, top, 0.011, met, d, seg=10); sphere('strut_foot', 0.02, met, d, base)
    # ── 글자와 주황 표식
    if stage >= 3:
        cu = bpy.data.curves.new('dtxt', 'FONT'); cu.body = '보조 유닛'; cu.font = bpy.data.fonts.load(FONT, check_existing=True); cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.size = 0.062; cu.extrude = 0.0006
        tp = Vector((0.78, -0.27, -0.4)).normalized(); t = bpy.data.objects.new('dtxt', cu); link(t, d); t.location = tp * (R * 0.992 + 0.002); t.rotation_mode = 'QUATERNION'
        xx = Vector((0, 1, 0)).cross(tp).normalized(); yy = tp.cross(xx); t.rotation_quaternion = Matrix((xx, yy, tp)).transposed().to_quaternion(); cu.materials.append(M['text'])
        for (dr, w, hgt) in (((0.86, 0.28, -0.3), 0.11, 0.03), ((0.9, 0.2, -0.26), 0.08, 0.028), ((0.2, -0.86, -0.42), 0.07, 0.03)):
            o = box('mark', (w, hgt, 0.003), M['orange'], d, bevel=0.0); on_sphere(o, dr, R * 0.992 + 0.001)
        for i in range(14):
            a = i * 0.9 + 0.2; p = Vector((math.cos(a) * 0.36, 0.86, math.sin(a) * 0.36 + 0.05)).normalized(); sc_ = screw(d, met, blk, p * (R * 0.985 + 0.001), p, 0.013)
        for i in range(12):
            a = i * math.pi / 6 + 0.26; p = Vector((math.cos(a) * 0.87, math.sin(a) * 0.87, -0.47)).normalized(); screw(d, met, blk, p * (R * 0.985 + 0.001), p, 0.012)
    # ── 팔 둘: 몸 아래 앞쪽의 우묵한 자리에서 나온다
    poses = dict(hover=((0.15, 1.25, 0.25, 0.5), (0.05, 1.0, 0.4, -0.75)), rest=((1.5, -1.6, 1.4, 0.0), (1.5, -1.6, 1.4, 0.0)))[arms]
    for sx, (a1, a2, a3, yaw) in zip((1, -1), poses):
        sd = Vector((sx * 0.42, -0.78, -0.3)).normalized(); sk = empty('arm_socket', d); on_sphere(sk, sd, R * 0.975, up=(0, 0, -1))
        if stage >= 2:
            op = plate('arm_recess', stadium(0.11, 0.075, 16), [], 0.03, dark, sk, bevel=0.004)
            rim = plate('arm_rim', stadium(0.12, 0.09, 16), [stadium(0.11, 0.073, 16)], 0.018, met, sk, bevel=0.003); rim.location = (0, 0, 0.012)
        sh = empty('shoulder', d, sd * (R + 0.01)); sh.rotation_euler = (a1, yaw, sx * -0.12); sh.rotation_mode = 'YXZ'; sh.scale = (1.45, 0.92, 1.45)
        turned('shoulder_joint', [(0.0, -0.05), (0.052, -0.05), (0.058, -0.04), (0.058, 0.04), (0.052, 0.05), (0.0, 0.05)], met, sh, axis='X', bevel=0.002)
        up_ = box('upper_arm', (0.082, 0.16, 0.075), wht, sh, (0, -0.105, 0), bevel=0.016)
        el = empty('elbow', sh, (0, -0.215, 0)); el.rotation_euler = (a2, 0, 0)
        turned('elbow_joint', [(0.0, -0.055), (0.05, -0.055), (0.056, -0.045), (0.056, 0.045), (0.05, 0.055), (0.0, 0.055)], met, el, axis='X', bevel=0.002)
        if stage >= 2: turned('elbow_cap', [(0.0, 0.0), (0.03, 0.0), (0.034, 0.004), (0.034, 0.012), (0.0, 0.012)], M['polished'], el, (sx * 0.056, 0, 0), axis='X' if sx > 0 else '-X')
        box('forearm', (0.078, 0.22, 0.07), wht, el, (0, -0.155, 0), bevel=0.014)
        if stage >= 2: box('forearm_line', (0.08, 0.006, 0.072), M['groove'], el, (0, -0.2, 0))
        wr = empty('wrist', el, (0, -0.29, 0)); wr.rotation_euler = (a3, 0, 0)
        turned('wrist_joint', [(0.0, -0.03), (0.036, -0.03), (0.04, -0.02), (0.04, 0.02), (0.036, 0.03), (0.0, 0.03)], met, wr, axis='Y', bevel=0.002)
        box('palm', (0.095, 0.075, 0.05), wht, wr, (0, -0.065, 0), bevel=0.012)
        if stage >= 2:
            for i, fx in enumerate((-0.032, 0.0, 0.032)):
                f1 = empty('f1', wr, (fx, -0.105, 0.0)); f1.rotation_euler = (0.35, 0, 0)
                turned('knuckle', [(0.0, -0.014), (0.014, -0.014), (0.014, 0.014), (0.0, 0.014)], met, f1, axis='X'); box('finger_a', (0.024, 0.062, 0.026), wht, f1, (0, -0.036, 0), bevel=0.006)
                f2 = empty('f2', f1, (0, -0.07, 0)); f2.rotation_euler = (0.6, 0, 0)
                turned('knuckle', [(0.0, -0.012), (0.012, -0.012), (0.012, 0.012), (0.0, 0.012)], met, f2, axis='X'); box('finger_b', (0.021, 0.05, 0.022), wht, f2, (0, -0.03, 0), bevel=0.005)
                f3 = empty('f3', f2, (0, -0.056, 0)); f3.rotation_euler = (0.5, 0, 0); box('finger_c', (0.018, 0.036, 0.019), M['metal'], f3, (0, -0.02, 0), bevel=0.005)
            th = empty('thumb', wr, (sx * 0.05, -0.05, 0.018)); th.rotation_euler = (-0.6, 0, sx * 0.7)
            box('thumb_a', (0.024, 0.06, 0.026), wht, th, (0, -0.034, 0), bevel=0.006); t2 = empty('t2', th, (0, -0.066, 0)); t2.rotation_euler = (0.7, 0, 0); box('thumb_b', (0.02, 0.045, 0.022), M['metal'], t2, (0, -0.026, 0), bevel=0.005)
    return dict(root=d, parts=P)
