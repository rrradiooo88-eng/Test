# 꿀벌1호 머리(2판): 디자인 시트 기준으로 부품별로 다시 지은 것
# 좌표: 정면 -Z, 위 +Y, 큰 렌즈 쪽 +X. 단위 m. 앞판 바깥 폭 0.50, 높이 0.32
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from .common import *

W, H = 0.54, 0.375           # 앞판 바깥
BODY_D = 0.27                # 금속 몸 깊이(z 0 → 0.27)
BIG = (0.114, -0.004, 0.108) # 큰 렌즈 중심 x, y, 바깥 반지름
SMALL = (-0.098, -0.012, 0.069)
PIVOT = (0.0, 0.205)         # 차양 팔 회전축 y, z
VISOR_Y = 0.335

def chamfer_rect(w, h, c):
    x, y = w / 2, h / 2
    return [(-x + c, -y), (x - c, -y), (x, -y + c), (x, y - c), (x - c, y), (-x + c, y), (-x, y - c), (-x, -y + c)]

def circle_pts(cx, cy, r, n=64):
    return [(cx + r * math.cos(i * 2 * math.pi / n), cy + r * math.sin(i * 2 * math.pi / n)) for i in range(n)]

def stadium(l, r, n=20):
    pts = [(l / 2 + r * math.cos(a), r * math.sin(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, n)]
    pts += [(-l / 2 + r * math.cos(a), r * math.sin(a)) for a in np.linspace(math.pi / 2, 3 * math.pi / 2, n)]
    return pts

def hard(o, width=0.002, angle=32.0, seg=2):
    # 모서리 둥글림 + 평면이 울지 않게 하는 처리
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ar = math.radians(angle)
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = (len(e.link_faces) == 2 and e.calc_face_angle(0.0) <= ar)
    bm.to_mesh(me); bm.free(); me.update()
    if width > 0:
        b = o.modifiers.new('bv', 'BEVEL'); b.width = width; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = ar; b.harden_normals = False
    wn = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True; wn.weight = 50
    return o

def plate(name, outline, holes, thick, mat, parent, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.002):
    # 바깥 윤곽 + 구멍들을 가진 판. 윤곽은 로컬 XY, 두께는 로컬 Z(가운데 정렬)
    bm = bmesh.new()
    def loop(pts): return [bm.verts.new((p[0], p[1], 0)) for p in pts]
    edges = []
    for pts in [outline] + list(holes):
        vs = loop(pts)
        for i in range(len(vs)): edges.append(bm.edges.new((vs[i], vs[(i + 1) % len(vs)])))
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
    # 구멍 안쪽에 생긴 면 지우기
    def inside(p, poly):
        c = False; n = len(poly)
        for i in range(n):
            x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
            if (y1 > p[1]) != (y2 > p[1]) and p[0] < (x2 - x1) * (p[1] - y1) / (y2 - y1) + x1: c = not c
        return c
    dead = [f for f in bm.faces if any(inside(f.calc_center_median(), h) for h in holes) or not inside(f.calc_center_median(), outline)]
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.001, verts=bm.verts, edges=bm.edges)
    r = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:]); vs = [v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, thick), verts=vs); bmesh.ops.translate(bm, vec=(0, 0, -thick / 2), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from_bm(bm, name, mat, parent, loc, rot, smooth=False)
    return hard(o, bevel)

def prism(name, outline, z0, z1, mat, parent, bevel=0.003, sections=None):
    # 윤곽을 z로 밀어낸 덩어리. sections=[(z, 배율x, 배율y)]로 단면을 바꿀 수 있다
    secs = sections or [(z0, 1, 1), (z1, 1, 1)]; bm = bmesh.new(); rings = []
    for (z, sx, sy) in secs: rings.append([bm.verts.new((p[0] * sx, p[1] * sy, z)) for p in outline])
    n = len(outline)
    for k in range(len(rings) - 1):
        for i in range(n): bm.faces.new((rings[k][i], rings[k][(i + 1) % n], rings[k + 1][(i + 1) % n], rings[k + 1][i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return hard(obj_from_bm(bm, name, mat, parent, smooth=False), bevel)

def turned(name, prof, mat, parent, loc=(0, 0, 0), axis='-Z', seg=96, bevel=0.0):
    # 선반으로 깎은 부품: prof=[(반지름, 축 방향 거리)]
    o = lathe(name, prof, mat, parent, loc, seg=seg)
    o.rotation_euler = {'-Z': (-math.pi / 2, 0, 0), '+Z': (math.pi / 2, 0, 0), 'Y': (0, 0, 0), 'X': (0, 0, -math.pi / 2), '-X': (0, 0, math.pi / 2)}[axis]
    for m in list(o.modifiers): o.modifiers.remove(m)
    return hard(o, bevel, 40.0)

def screw(parent, mat, dark, loc, normal=(0, 0, -1), r=0.0055):
    g = empty('screw', parent, loc); g.rotation_mode = 'QUATERNION'; g.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(Vector(normal).normalized())
    turned('screwhead', [(0, 0.0035), (r * 0.8, 0.0035), (r, 0.0027), (r, 0.0), (0, 0.0)], mat, g, seg=20)
    cyl('screwhex', r * 0.48, r * 0.48, 0.0012, dark, g, loc=(0, 0, -0.0036), axis='Z', seg=6)
    return g

def build_head2(M, parent=None, visor_angle=0.0, stage=3):
    """stage 1: 큰 덩어리만 / 2: 형태 세부 / 3: 나사·배선 등 잔 세부까지"""
    h = empty('head2', parent); P = {}
    met, dark, blk = M['housing'], M['dark'], M['black']
    # ── 몸통(금속): 모서리를 크게 딴 팔각 단면
    body_out = chamfer_rect(0.486, 0.336, 0.1)
    P['body'] = prism('body', body_out, 0.0, BODY_D, met, h, 0.004, [(0.0, 1, 1), (BODY_D - 0.02, 1, 1), (BODY_D, 0.97, 0.96)])
    # ── 앞판: 테두리 + 안쪽으로 한 단 내려앉은 면
    bez_out = chamfer_rect(W, H, 0.058); bez_in = chamfer_rect(W - 0.08, H - 0.08, 0.04)
    P['bezel'] = plate('bezel', bez_out, [bez_in], 0.078, met, h, (0, 0, -0.031), bevel=0.011)
    P['bezel_lip'] = plate('bezel_lip', chamfer_rect(W - 0.05, H - 0.05, 0.047), [chamfer_rect(W - 0.086, H - 0.086, 0.038)], 0.012, met, h, (0, 0, -0.052), bevel=0.003)
    holes = [] if stage < 2 else [circle_pts(BIG[0], BIG[1], BIG[2] * 0.985), circle_pts(SMALL[0], SMALL[1], SMALL[2] * 0.985), circle_pts(0.006, -0.122, 0.0155, 32)]
    P['face'] = plate('faceplate', chamfer_rect(W - 0.076, H - 0.076, 0.041), holes, 0.012, M['face'], h, (0, 0, -0.046), bevel=0.0015)
    P['collar'] = prism('collar', chamfer_rect(0.514, 0.35, 0.082), 0.0, 0.022, met, h, 0.003)
    P['back'] = plate('faceback', chamfer_rect(W - 0.06, H - 0.06, 0.04), [], 0.004, blk, h, (0, 0, 0.06))
    # ── 렌즈 둘
    def lens(c, R, name, depth):
        g = empty(name, h, (c[0], c[1], -0.052))
        if stage < 2:
            cyl(name + '_block', R, R, 0.05, met, g, loc=(0, 0, 0.0), axis='Z', seg=48); return g
        # 바깥 고정 고리(연마한 금속)
        turned(name + '_ring', [(R * 0.86, -0.02), (R * 0.86, 0.006), (R * 0.9, 0.012), (R * 0.985, 0.012), (R * 1.035, 0.006), (R * 1.035, -0.004), (R * 0.99, -0.008), (R * 0.99, -0.02)], M['polished'], g, bevel=0.0008)
        # 안쪽 검은 통: 계단 + 잔 홈
        prof = [(R * 0.86, 0.004)]; r = R * 0.86; z = 0.004
        for i, (dr, dz) in enumerate(((0.05, 0.004), (0.0, 0.012), (0.07, 0.003), (0.0, 0.018), (0.08, 0.003), (0.0, 0.022), (0.1, 0.003), (0.0, 0.03), (0.12, 0.003), (0.0, depth * 0.35))):
            r -= R * dr; z -= dz; prof.append((r, z))
        prof.append((0.0, z)); turned(name + '_barrel', prof[::-1], M['barrel'], g, bevel=0.0004)
        # 유리알 셋: 앞알은 볼록, 뒤로 갈수록 작다
        for i, (rr, zz, bulge) in enumerate(((0.80, 0.004, 0.26), (0.62, 0.03, 0.2), (0.46, 0.06, 0.3))):
            e = sphere(name + '_glass%d' % i, R * rr, M['glass'], g, (0, 0, zz), (1, 1, bulge), 48)
        for (rr, zz) in ((0.74, 0.018), (0.56, 0.046)): torus(name + '_retainer', R * rr, R * 0.022, M['polished'], g, (0, 0, zz), seg=64, rseg=8)
        cyl(name + '_iris', R * 0.34, R * 0.34, 0.002, M['iris'], g, loc=(0, 0, -z - 0.004), axis='Z', seg=7)
        return g
    P['lensB'] = lens(BIG, BIG[2], 'lensB', 0.12); P['lensS'] = lens(SMALL, SMALL[2], 'lensS', 0.09)
    if stage >= 2:
        # 큰 렌즈 둘레의 가는 고리등(시나리오의 노란 고리등)
        P['ring'] = torus('ringlight', BIG[2] * 1.075, 0.0028, M['ring'], h, (BIG[0], BIG[1], -0.0535), seg=96, rseg=8)
        turned('ringseat', [(BIG[2] * 1.04, 0.0), (BIG[2] * 1.04, 0.004), (BIG[2] * 1.11, 0.004), (BIG[2] * 1.11, 0.0)], met, h, (BIG[0], BIG[1], -0.052), bevel=0.0005)
        # 주황 불빛, 아래 감지기
        turned('ledseat', [(0.0, 0.002), (0.011, 0.002), (0.013, 0.0), (0.0, 0.0)], dark, h, (0.012, 0.118, -0.052))
        sphere('led', 0.0085, M['led'], h, (0.012, 0.118, -0.0535), (1, 1, 0.5))
        turned('sensor', [(0.0, -0.01), (0.0085, -0.01), (0.0085, 0.001), (0.0125, 0.001), (0.0155, 0.004), (0.0155, -0.004)], dark, h, (0.006, -0.122, -0.052))
        sphere('sensorglass', 0.0085, M['glass'], h, (0.006, -0.122, -0.053), (1, 1, 0.35))
    if stage >= 3:
        for (x, y) in ((0.212, 0.132), (-0.212, 0.132), (0.212, -0.132), (-0.212, -0.132), (0.228, 0.0), (-0.228, 0.0), (0.06, 0.146), (-0.09, 0.146), (0.07, -0.146), (-0.1, -0.146)):
            screw(h, met, blk, (x, y, -0.0525))
        # 모서리 따낸 면의 삼각 홈과 나사(앞쪽 네 귀)
        for sx in (-1, 1):
            for sy in (-1, 1):
                bw, bh, bc = 0.486, 0.336, 0.1
                n = Vector((sx, sy, 0)).normalized(); t = Vector((sx, -sy, 0)).normalized(); zax = Vector((0, 0, 1))
                c = Vector((sx * (bw / 2 - bc / 2), sy * (bh / 2 - bc / 2), 0.05))
                tri = prism('cornernotch', [(-0.02, -0.015), (0.024, 0.0), (-0.02, 0.015)], -0.005, 0.0006, dark, h, 0.0008)
                tri.location = c; tri.rotation_mode = 'QUATERNION'; tri.rotation_quaternion = Matrix((zax, n.cross(zax), n)).transposed().to_quaternion()
                screw(h, met, blk, c + n * 0.0002 + zax * -0.006, -n, 0.006)
            for z in (0.07, 0.19): screw(h, met, blk, (sx * 0.2265, -0.05, z), (-sx, 0, 0), 0.005)
    # ── 흰 누빔 덮개(뒤쪽): 부풀고 끈에 눌린 천
    P['cover'] = build_cover(M, h, stage)
    # ── 차양: 회전축, 팔, 판
    piv = empty('visor_pivot', h, (0, PIVOT[0], PIVOT[1])); piv.rotation_euler = (visor_angle, 0, 0); P['visor'] = piv
    for sx in (-1, 1):
        x0 = sx * 0.245
        # 몸에 붙은 축 받침(선반 부품)
        turned('pivot_base', [(0.0, 0.0), (0.078, 0.0), (0.078, 0.012), (0.07, 0.017), (0.07, 0.026), (0.0, 0.026)], met, h, (x0, PIVOT[0], PIVOT[1]), '-X' if sx < 0 else 'X', bevel=0.0012)
        turned('pivot_cap', [(0.0, 0.0), (0.06, 0.0), (0.063, 0.005), (0.063, 0.016), (0.042, 0.021), (0.042, 0.028), (0.02, 0.028), (0.02, 0.022), (0.0, 0.022)], M['polished'] if stage >= 2 else met, piv, (sx * 0.287, 0, 0), '-X' if sx < 0 else 'X', bevel=0.0008)
        if stage >= 3:
            for i in range(6):
                a = i * math.pi / 3; screw(piv, met, blk, (sx * 0.3085, 0.052 * math.cos(a), 0.052 * math.sin(a)), (sx, 0, 0), 0.0042)
        # 팔: 긴 구멍이 난 납작한 막대(회전축 → 차양 뒤 모서리)
        a0 = Vector((0, 0.0, 0.0)); a1 = Vector((0, VISOR_Y - PIVOT[0] - 0.012, -0.152)); L = (a1 - a0).length; ang = math.atan2(a1.z, a1.y)
        out = stadium(L, 0.037); slot = [] if stage < 2 else [stadium(L * 0.36, 0.0075)]
        arm = plate('visor_arm', out, slot, 0.02, met, piv, bevel=0.003)
        arm.location = (sx * 0.279, a1.y / 2, a1.z / 2); arm.rotation_euler = (ang, math.pi / 2, math.pi / 2); arm.rotation_mode = 'ZYX'
        arm.rotation_euler = (0, 0, 0); arm.rotation_mode = 'QUATERNION'
        # 판의 긴 축(로컬 X)을 팔 방향으로, 두께(로컬 Z)를 좌우(X)로
        xa = (a1 - a0).normalized(); za = Vector((sx, 0, 0)); ya = za.cross(xa)
        arm.rotation_quaternion = Matrix((xa, ya, za)).transposed().to_quaternion()
        turned('arm_hinge', [(0.0, 0.0), (0.028, 0.0), (0.03, 0.004), (0.03, 0.026), (0.016, 0.029), (0.0, 0.029)], M['polished'] if stage >= 2 else met, piv, (sx * 0.273, a1.y, a1.z), '-X' if sx < 0 else 'X', bevel=0.0006)
        if stage >= 2:
            # 앞쪽 가는 받침대 둘(나사산 난 봉)
            for k, (dz, dx) in enumerate(((-0.4, 0.0), (-0.375, 0.012))):
                p0 = Vector((sx * (0.279 + dx), a1.y - 0.006, dz)); p1 = Vector((sx * (0.254), 0.085 - PIVOT[0], dz + 0.215))
                tube('strut', p0, p1, 0.0042, M['polished'], piv, seg=12)
                if k == 0:
                    cu = bpy.data.curves.new('thread', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0011; sp = cu.splines.new('POLY'); n = 260; sp.points.add(n - 1)
                    d = (p1 - p0); dn = d.normalized(); ux = dn.orthogonal().normalized(); uy = dn.cross(ux)
                    for i in range(n):
                        t = i / (n - 1); a = t * 2 * math.pi * 34; c = p0 + d * (0.12 + 0.76 * t) + (ux * math.cos(a) + uy * math.sin(a)) * 0.0052; sp.points[i].co = (c.x, c.y, c.z, 1)
                    o = bpy.data.objects.new('thread', cu); link(o, piv); cu.materials.append(M['polished'])
    # 차양 판: 앞 모서리를 딴 틀 + 윗면 태양전지 + 아랫면 금박
    vy = VISOR_Y - PIVOT[0]; vz0, vz1 = -0.55, -0.135; vw = 0.625; vd = vz1 - vz0; zc = (vz0 + vz1) / 2
    vo = [(-vw / 2, -vd / 2 + 0.06), (-vw / 2 + 0.06, -vd / 2), (vw / 2 - 0.06, -vd / 2), (vw / 2, -vd / 2 + 0.06), (vw / 2, vd / 2 - 0.018), (vw / 2 - 0.018, vd / 2), (-vw / 2 + 0.018, vd / 2), (-vw / 2, vd / 2 - 0.018)]
    vi = [(p[0] * (1 - 0.052 / (vw / 2) * (1 if abs(p[0]) > 0.2 else 1)), p[1] * (1 - 0.052 / (vd / 2))) for p in vo]
    vi = [(x * 0.915, y * 0.86) for (x, y) in vo]
    fr = plate('visor_frame', vo, [vi] if stage >= 2 else [], 0.022, met, piv, bevel=0.003)
    fr.location = (0, vy, zc); fr.rotation_euler = (math.pi / 2, 0, 0)     # 판의 로컬 Y → 세계 Z(앞뒤), 로컬 Z → 위아래
    if stage >= 2:
        cells = plate('visor_cells', [(x * 1.004, y * 1.006) for (x, y) in vi], [], 0.004, M['cells'], piv, bevel=0.0)
        cells.location = (0, vy + 0.0062, zc); cells.rotation_euler = (math.pi / 2, 0, 0)
        # 아랫면 금박: 틀 안에 구겨 넣은 얇은 막
        n = 70; u, v = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n))
        hh = (fbm(u * 2.2 + 3, v * 2.2, 3, 5) - 0.5) * 0.02 - np.abs(fbm(u * 6 + 1, v * 6, 3, 9) - 0.5) * 0.02
        X = u * vw / 2 * 0.905; Z = zc + v * vd / 2 * 0.85
        # 딴 모서리 밖으로 나가지 않게
        cut = (np.abs(X) + (-(Z - zc))) > (vw / 2 * 0.905 + vd / 2 * 0.85 - 0.062); edge = (1 - np.abs(u) ** 8) * (1 - np.abs(v) ** 8)
        Pm = np.stack([X, vy - 0.005 + hh * edge * 0.6, Z], -1)
        gm = grid_mesh('visor_gold', Pm[:, ::-1], M['gold'], piv)
        # 모서리 바깥 조각은 틀 뒤에 가려지므로 그대로 둔다
    if stage >= 3:
        for (x, z) in ((0.29, 0.14), (-0.29, 0.14), (0.29, -0.11), (-0.29, -0.11), (0.0, 0.158), (0.0, -0.158), (0.15, 0.158), (-0.15, 0.158)):
            screw(piv, met, blk, (x, vy + 0.0112, zc + z), (0, 1, 0), 0.004)
    # ── 받침판과 짐벌 목
    build_gimbal(M, h, stage)
    return dict(root=h, parts=P, pivot=piv)

def build_cover(M, h, stage):
    # 상자를 잘게 나눠 모서리를 둥글리고, 끈 자리는 눌리고 그 사이는 부푼 모양으로
    z0, z1 = 0.235, 0.72; w, hh = 0.565, 0.42
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=47 if stage >= 2 else 9, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co * 2            # -1..1
        # 둥근 상자(초타원)로 부드럽게
        k = (abs(x) ** 9 + abs(y) ** 9 + abs(z) ** 9) ** (1 / 9); x, y, z = x / k, y / k, z / k
        v.co = Vector((x, y, z))
    co = np.array([v.co[:] for v in bm.verts]); x, y, z = co[:, 0], co[:, 1], co[:, 2]
    puff = np.ones_like(x)
    if stage >= 2:
        # 끈: 가운데를 한 바퀴 두르는 끈(z=0)과 옆면 가로 솔기(y=0)
        strap = np.exp(-(z / 0.07) ** 2); seam_h = np.exp(-(y / 0.06) ** 2) * (np.abs(x) > 0.6); seam_v = np.exp(-((z - 0.55) / 0.05) ** 2) * 0.5
        strap = np.exp(-((z - 0.12) / 0.035) ** 2); seam_h = np.exp(-(y / 0.03) ** 2) * (np.abs(x) > 0.6)
        puff = 1 + 0.012 * (1 - strap) - 0.022 * strap - 0.008 * seam_h
        # 당겨진 주름: 끈에서 비스듬히 퍼지는 잔주름
        wr = (fbm(x * 2.2 + z * 2.0 + 7, y * 3 + 3, 4, 11) - 0.5) * 0.055 - np.abs(fbm(x * 5 + z * 4 + 2, y * 5 + 1, 3, 17) - 0.5) * 0.04 + (fbm(x * 14 + 2, y * 14 + z * 9, 3, 23) - 0.5) * 0.008
        ang = np.arctan2(y, x); pull = (fbm(ang * 7.0 + 3, z * 1.3 + 2, 3, 31) - 0.5) * 0.05 * np.exp(-np.abs(z - 0.12) / 0.55)
        puff = puff + wr * (0.4 + 0.6 * (1 - strap)) + pull
    co = co * puff[:, None]
    for v, c in zip(bm.verts, co): v.co = Vector((c[0] * w / 2, c[1] * hh / 2, (z0 + z1) / 2 + c[2] * (z1 - z0) / 2)) + Vector((0, -0.012, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from_bm(bm, 'cover', M['fabric'], h)
    if stage >= 2:
        zs = (z0 + z1) / 2
        # 회색 끈(가는 줄)과 흰 버클
        def loop_curve(name, pts, r, mat, cyclic=True):
            cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = cyclic; sp.order_u = 4
            for i, p in enumerate(pts): sp.points[i].co = (p[0], p[1], p[2], 1)
            ob = bpy.data.objects.new(name, cu); link(ob, h); cu.materials.append(mat); return ob
        def ring_at(zz, ox=0.0, oy=0.0, n=40, inset=0.0):
            pts = []
            for i in range(n):
                a = i * 2 * math.pi / n; cx, cy = math.cos(a), math.sin(a); k = (abs(cx) ** 9 + abs(cy) ** 9) ** (1 / 9)
                pts.append((cx / k * (w / 2 * (0.985 - inset)) + ox, cy / k * (hh / 2 * (0.985 - inset)) + oy - 0.012, zz + 0.004 * math.sin(a * 3)))
            return pts
        loop_curve('cord', ring_at(zs + 0.03), 0.0028, M['cord'])
        box('buckle', (0.012, 0.03, 0.02), M['buckle'], h, (-w / 2 * 0.99, -0.01, zs + 0.03), bevel=0.003)
        # 박음질 선(두 줄): 앞 테두리와 옆면 가로 솔기
        for dz in (0.03, 0.036): loop_curve('stitch', ring_at(z0 + dz, inset=-0.004), 0.0009, M['stitch'])
        for sx in (-1, 1):
            for dy in (-0.004, 0.004):
                loop_curve('stitch_h', [(sx * w / 2 * 0.998, dy - 0.012, z0 + 0.05 + t * (z1 - z0 - 0.1)) for t in np.linspace(0, 1, 9)], 0.0009, M['stitch'], False)
    return o

def build_gimbal(M, h, stage):
    met, dark, blk = M['housing'], M['dark'], M['black']
    # 짐벌 전체를 받침판 자리를 기준으로 키운다(원본 비례)
    sG = 1.3; g = empty('gimbal', h, (0, -0.158 * (1 - sG), 0.13 * (1 - sG))); g.scale = (sG, sG, sG); h = g
    # 받침판(몸 아래)
    mp = box('mount_plate', (0.25, 0.016, 0.2), met, h, (0, -0.158, 0.13), bevel=0.003)
    # 수평 회전부(위)
    turned('pan', [(0.0, 0.0), (0.082, 0.0), (0.082, -0.012), (0.074, -0.018), (0.074, -0.05), (0.066, -0.056), (0.0, -0.056)], met, h, (0, -0.166, 0.13), 'Y', bevel=0.0015)
    # 갈래(포크): 좌우 판 + 위 다리
    yk = -0.29
    for sx in (-1, 1):
        out = [(-0.05, 0.085), (0.05, 0.085), (0.05, -0.03), (0.032, -0.075), (-0.032, -0.075), (-0.05, -0.03)]
        a = plate('yoke_arm', out, [], 0.03, met, h, bevel=0.004); a.location = (sx * 0.098, yk, 0.13); a.rotation_euler = (0, math.pi / 2, 0)
        turned('tilt_cap', [(0.0, 0.0), (0.04, 0.0), (0.043, 0.004), (0.043, 0.014), (0.03, 0.018), (0.012, 0.018), (0.012, 0.014), (0.0, 0.014)], met, h, (sx * 0.113, yk, 0.13), '-X' if sx < 0 else 'X', bevel=0.0008)
        if stage >= 3:
            for i in range(4):
                an = math.pi / 4 + i * math.pi / 2; screw(h, met, blk, (sx * 0.1275, yk + 0.034 * math.cos(an), 0.13 + 0.034 * math.sin(an)), (sx, 0, 0), 0.004)
    box('yoke_bridge', (0.226, 0.03, 0.1), met, h, (0, yk + 0.075, 0.13), bevel=0.004)
    # 기울임 통(가로 원통)과 그 아래 몸
    turned('tilt_barrel', [(0.0, -0.066), (0.05, -0.066), (0.05, -0.02), (0.056, -0.016), (0.056, 0.016), (0.05, 0.02), (0.05, 0.066), (0.0, 0.066)], met, h, (0, yk, 0.13), 'X', bevel=0.002)
    box('tilt_block', (0.075, 0.09, 0.085), met, h, (0, yk - 0.06, 0.13), bevel=0.006)
    # 기둥과 바닥 원판(한 단면으로 깎은 부품)
    turned('base', [(0.0, 0.0), (0.066, 0.0), (0.07, -0.008), (0.074, -0.052), (0.088, -0.05), (0.094, -0.058), (0.124, -0.062), (0.128, -0.066), (0.128, -0.08), (0.0, -0.08)], met, h, (0, yk - 0.1, 0.13), 'Y', bevel=0.0015)
    if stage >= 3:
        for i in range(6):
            a = i * math.pi / 3 + 0.3; screw(h, met, blk, (0.108 * math.cos(a), yk - 0.162 + 0.0005, 0.13 + 0.108 * math.sin(a)), (0, 1, 0), 0.0065)
        for (x, z) in ((0.1, 0.07), (-0.1, 0.07), (0.1, -0.07), (-0.1, -0.07)): screw(h, met, blk, (x, -0.1665, 0.13 + z), (0, -1, 0), 0.005)
        # 배선 세 가닥: 덮개 아래 뒤쪽에서 짐벌 옆으로
        for i in range(3):
            pts = [(-0.12 - i * 0.012, -0.172, 0.3), (-0.135 - i * 0.012, -0.205, 0.285), (-0.15 - i * 0.008, -0.245, 0.24), (-0.146 - i * 0.004, -0.285, 0.185), (-0.134, -0.32 - i * 0.012, 0.15), (-0.124, -0.36 - i * 0.012, 0.14), (-0.118, -0.43 - i * 0.008, 0.16), (-0.1, -0.47, 0.19)]
            cu = bpy.data.curves.new('cable', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0046; cu.bevel_resolution = 4; sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = 4
            for j, p in enumerate(pts): sp.points[j].co = (*p, 1)
            o = bpy.data.objects.new('cable', cu); link(o, h); cu.materials.append(M['cable'])
        box('cable_clamp', (0.042, 0.016, 0.026), M['kapton'], h, (-0.142, -0.262, 0.215), (0.5, 0.2, 0.25), bevel=0.004)
        turned('cable_gland', [(0.0, 0.0), (0.024, 0.0), (0.024, 0.012), (0.018, 0.016), (0.0, 0.016)], met, h, (-0.13, -0.158, 0.3), 'Y', bevel=0.0008)
