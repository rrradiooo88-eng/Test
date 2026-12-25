# 꿀벌1호 몸체 2판: 디자인 시트 기준으로 부품별로 다시 지은 것
# 좌표: 창 -Z, 뒤 +Z, 위 +Y. 몸통 최대 반지름 1.75(면까지 1.62)
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from .common import *
from .head2 import hard, plate, prism, turned, stadium, chamfer_rect, circle_pts, build_head2
from .head2 import screw as _screw

def screw(parent, mat, dark_, loc, normal=(0, 0, -1), r=0.02):
    # 머리용 나사(반지름 5.5mm 기준)를 몸체 치수로 키워 쓴다
    g = _screw(parent, mat, dark_, loc, normal, 0.0055); k = r / 0.0055; g.scale = (k, k, k); return g
from . import mats

# 팔각 고리 (z, 꼭짓점 반지름): 창 테 → 어깨 → 몸통 앞 → 몸통 뒤 → 뒤 고리
RINGS = [(-2.5, 1.02), (-1.2, 1.75), (0.95, 1.75), (1.35, 1.6)]
APO = math.cos(math.pi / 8)
BOOM_BASE = Vector((0.0, 1.75 * APO, -0.72))

def ring_pt(z, r, k):
    a = math.pi / 8 + k * math.pi / 4
    return np.array([math.cos(a) * r, math.sin(a) * r, z])

def face_frame(k, z=0.0, r=1.75):
    # k번째 면(꼭짓점 k와 k+1 사이)의 가운데 점, 바깥 방향, 옆 방향
    a = math.pi / 4 + k * math.pi / 4; n = Vector((math.cos(a), math.sin(a), 0)); t = Vector((-math.sin(a), math.cos(a), 0))
    return n * (r * APO) + Vector((0, 0, z)), n, t

def on_face(o, k, z, out=0.0, r=1.75, spin=0.0):
    # 물체의 로컬 +Z를 면의 바깥 방향에, 로컬 +Y를 몸의 뒤(+Z)에 맞춘다
    c, n, t = face_frame(k, z, r); o.location = c + n * out
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Matrix((t, n.cross(t), n)).transposed().to_quaternion() @ Matrix.Rotation(spin, 4, 'Z').to_quaternion(); return o

def crumple(u, v, seed, n=26):
    # 구겨진 박: 접힌 자국은 곧은 금이고, 금 사이는 거의 평평한 조각이다
    rs = np.random.RandomState(seed); h = np.zeros_like(u)
    for i in range(n):
        a = rs.uniform(0, math.pi); c = rs.uniform(0.05, 0.95, 2); amp = rs.uniform(0.3, 1.0) * (1.0 if i < 8 else 0.45) * rs.choice([-1, 1])
        d = (u - c[0]) * math.cos(a) + (v - c[1]) * math.sin(a); along = -(u - c[0]) * math.sin(a) + (v - c[1]) * math.cos(a)
        ln = rs.uniform(0.18, 0.6); win = np.exp(-(along / ln) ** 2) * np.exp(-(d / rs.uniform(0.2, 0.5)) ** 2)
        h += amp * (0.12 - np.abs(d)).clip(-0.2, 0.12) * win
    return h

def foil_patch(name, p00, p10, p01, p11, seed, mat, parent, n=64, inset=0.012, amp=1.0, puff=0.03):
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n)); u3 = u[..., None]; v3 = v[..., None]
    P = (1 - u3) * (1 - v3) * p00 + u3 * (1 - v3) * p10 + (1 - u3) * v3 * p01 + u3 * v3 * p11
    c = (p00 + p10 + p01 + p11) / 4; P = c + (P - c) * (1 - inset)
    nr = np.cross(p10 - p00, p01 - p00); nr = nr / np.linalg.norm(nr)
    if np.dot(nr, c) < 0: nr = -nr; P = P[:, ::-1]; u = u[:, ::-1]
    edge = (1 - (2 * u - 1) ** 8) * (1 - (2 * v - 1) ** 8)
    fine = np.abs(fbm(u * 14 + seed, v * 14 + seed * 0.3, 3, seed) - 0.5)
    hh = edge * (puff + crumple(u, v, seed) * 0.33 * amp - fine * 0.03 * amp)
    return grid_mesh(name, P + hh[..., None] * nr, mat, parent)

def gold_foil(name, color=(1.0, 0.6, 0.17), rough=(0.12, 0.34), seed=0.0):
    # 금빛 박: 형태의 구김은 그물에 있고, 재질에는 잔주름과 거칠기 얼룩만 둔다
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord'); b.inputs['Metallic'].default_value = 1.0
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Location'].default_value = (seed, seed * 0.7, seed * 1.3); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    def noise(scale, detail=5, rough_=0.6):
        x = N(nt, 'ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough_; nt.links.new(mp.outputs['Vector'], x.inputs['Vector']); return x
    def rng(src, lo, hi, a=0.0, b_=1.0):
        r = N(nt, 'ShaderNodeMapRange'); r.inputs['From Min'].default_value = lo; r.inputs['From Max'].default_value = hi; r.inputs['To Min'].default_value = a; r.inputs['To Max'].default_value = b_; nt.links.new(src, r.inputs['Value']); return r
    broad = rng(noise(1.6, 6, 0.65).outputs[0], 0.4, 0.62); mid = rng(noise(7.0, 5).outputs[0], 0.42, 0.62)
    cm = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(broad.outputs['Result'], cm.inputs['Factor']); cm.inputs['A'].default_value = (color[0] * 0.92, color[1] * 0.85, color[2] * 0.75, 1); cm.inputs['B'].default_value = (*color, 1)
    ao = N(nt, 'ShaderNodeAmbientOcclusion'); ao.samples = 6; ao.inputs['Distance'].default_value = 0.12; cav = rng(ao.outputs['AO'], 0.5, 0.95)
    c2 = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(cav.outputs['Result'], c2.inputs['Factor']); c2.inputs['A'].default_value = (color[0] * 0.8, color[1] * 0.62, color[2] * 0.45, 1); nt.links.new(cm.outputs['Result'], c2.inputs['B']); nt.links.new(c2.outputs['Result'], b.inputs['Base Color'])
    rr = rng(mid.outputs['Result'], 0, 1, rough[0], rough[1]); nt.links.new(rr.outputs['Result'], b.inputs['Roughness'])
    # 잔주름: 한쪽으로 길게 늘인 잡음 + 고운 낟알
    mp2 = N(nt, 'ShaderNodeMapping'); mp2.inputs['Scale'].default_value = (1.0, 3.5, 1.0); mp2.inputs['Rotation'].default_value = (0.4, 0.7, 0.2); nt.links.new(mp.outputs['Vector'], mp2.inputs['Vector'])
    wr = N(nt, 'ShaderNodeTexNoise'); wr.inputs['Scale'].default_value = 9.0; wr.inputs['Detail'].default_value = 4; nt.links.new(mp2.outputs['Vector'], wr.inputs['Vector'])
    rid = N(nt, 'ShaderNodeMath', operation='ABSOLUTE'); sb = N(nt, 'ShaderNodeMath', operation='SUBTRACT'); sb.inputs[1].default_value = 0.5; nt.links.new(wr.outputs[0], sb.inputs[0]); nt.links.new(sb.outputs[0], rid.inputs[0])
    b1 = N(nt, 'ShaderNodeBump'); b1.inputs['Strength'].default_value = 0.35; b1.inputs['Distance'].default_value = 0.03; nt.links.new(rid.outputs[0], b1.inputs['Height'])
    b2 = N(nt, 'ShaderNodeBump'); b2.inputs['Strength'].default_value = 0.07; b2.inputs['Distance'].default_value = 0.004; nt.links.new(noise(90, 3).outputs[0], b2.inputs['Height']); nt.links.new(b1.outputs['Normal'], b2.inputs['Normal']); nt.links.new(b2.outputs['Normal'], b.inputs['Normal'])
    return m

def body_materials():
    H = mats.head_materials()
    M = dict(golds=[gold_foil('gold%d' % i, c, r, i * 3.7) for i, (c, r) in enumerate((((1.0, 0.5, 0.09), (0.07, 0.24)), ((1.0, 0.46, 0.075), (0.1, 0.28)), ((1.0, 0.54, 0.11), (0.06, 0.22)), ((0.96, 0.43, 0.07), (0.1, 0.3))))],
        metal=mats.metal('bmetal', (0.34, 0.342, 0.346), (0.3, 0.55), 0.8, 0.5, scan_scale=0.5, ao_dist=0.2), light=mats.metal('blight', (0.5, 0.505, 0.51), (0.34, 0.55), 0.6, 0.4, scan_scale=0.5, ao_dist=0.15),
        dark=mats.metal('bdark', (0.045, 0.047, 0.05), (0.35, 0.55), 0.5, 0.6, scan_scale=0.5, bump=0.2, ao_dist=0.2), black=pbr('bblack', (0.01, 0.01, 0.012), 0.3, 0.5),
        brass=mats.metal('brass', (0.62, 0.42, 0.14), (0.22, 0.45), 0.8, 0.5, scan_scale=0.5, ao_dist=0.12), cells=mats.cells('bcells'), bladegold=None, cable=pbr('bcable', (0.012, 0.012, 0.014), 0.0, 0.5), head=H)
    # 날개의 금빛 면: 고운 격자 줄이 있는 매끈한 판
    m, nt, b = new_mat('bladegold'); tc = N(nt, 'ShaderNodeTexCoord'); b.inputs['Metallic'].default_value = 1.0; b.inputs['Base Color'].default_value = (0.95, 0.62, 0.2, 1)
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (5.0, 5.0, 5.0); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    br = N(nt, 'ShaderNodeTexBrick'); br.offset = 0.0; br.inputs['Scale'].default_value = 1.0; br.inputs['Mortar Size'].default_value = 0.03; br.inputs['Brick Width'].default_value = 1.0; br.inputs['Row Height'].default_value = 1.0; nt.links.new(mp.outputs['Vector'], br.inputs['Vector'])
    ns = N(nt, 'ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1.2; ns.inputs['Detail'].default_value = 6; nt.links.new(tc.outputs['Object'], ns.inputs['Vector'])
    rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['From Min'].default_value = 0.38; rr.inputs['From Max'].default_value = 0.64; rr.inputs['To Min'].default_value = 0.18; rr.inputs['To Max'].default_value = 0.42; nt.links.new(ns.outputs[0], rr.inputs['Value'])
    rm = N(nt, 'ShaderNodeMix'); nt.links.new(br.outputs['Fac'], rm.inputs['Factor']); nt.links.new(rr.outputs['Result'], rm.inputs['A']); rm.inputs['B'].default_value = 0.6; nt.links.new(rm.outputs['Result'], b.inputs['Roughness'])
    cm = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(br.outputs['Fac'], cm.inputs['Factor']); cm.inputs['A'].default_value = (0.9, 0.5, 0.1, 1); cm.inputs['B'].default_value = (0.2, 0.1, 0.02, 1); nt.links.new(cm.outputs['Result'], b.inputs['Base Color'])
    bp = N(nt, 'ShaderNodeBump'); bp.invert = True; bp.inputs['Strength'].default_value = 0.4; bp.inputs['Distance'].default_value = 0.004; nt.links.new(br.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    M['bladegold'] = m
    cb = M['cells'].node_tree.nodes['Principled BSDF']; cb.inputs['Coat Weight'].default_value = 0.12; cb.inputs['Specular IOR Level'].default_value = 0.2
    g, nt, b = new_mat('winglass'); b.inputs['Transmission Weight'].default_value = 1.0; b.inputs['Roughness'].default_value = 0.0; b.inputs['IOR'].default_value = 1.45; b.inputs['Thin Wall'].default_value = True; M['winglass'] = g
    M['room'] = pbr('roomwhite', (0.75, 0.74, 0.7), 0.0, 0.6); M['grass'] = pbr('grass', (0.035, 0.09, 0.02), 0.0, 0.9); M['trunk'] = pbr('trunk', (0.1, 0.055, 0.03), 0.0, 0.8); M['blossom'] = pbr('blossom', (0.85, 0.42, 0.5), 0.0, 0.6)
    return M

def thruster(M, parent, stage, scale=1.0):
    # 작은 분사구: 네모 받침 + 볼트 넷 + 짧은 대롱(로컬 +Z가 바깥)
    g = empty('thruster', parent); g.scale = (scale,) * 3
    plate('th_base', chamfer_rect(0.34, 0.34, 0.05), [], 0.035, M['dark'], g, bevel=0.006)
    turned('th_pipe', [(0.07, 0.0), (0.07, 0.05), (0.085, 0.06), (0.085, 0.2), (0.105, 0.21), (0.105, 0.25), (0.078, 0.25), (0.078, 0.08), (0.0, 0.08)], M['metal'], g, axis='+Z', bevel=0.004)
    if stage >= 3:
        for sx in (-1, 1):
            for sy in (-1, 1): screw(g, M['metal'], M['black'], (sx * 0.125, sy * 0.125, 0.018), (0, 0, 1), 0.02)
    return g

def cable(name, pts, r, mat, parent):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = 3
    for j, p in enumerate(pts): sp.points[j].co = (*p, 1)
    o = bpy.data.objects.new(name, cu); link(o, parent); cu.materials.append(mat); return o

def spring(name, p, q, r, wire, turns, mat, parent):
    p = Vector(p); q = Vector(q); dd = (q - p).normalized(); x = dd.orthogonal().normalized(); y = dd.cross(x); L = (q - p).length; n = int(turns * 18)
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = wire; cu.bevel_resolution = 2; sp = cu.splines.new('POLY'); sp.points.add(n - 1)
    for i in range(n):
        t = i / (n - 1); a = t * 2 * math.pi * turns; c = p + dd * (t * L) + (x * math.cos(a) + y * math.sin(a)) * r; sp.points[i].co = (c.x, c.y, c.z, 1)
    o = bpy.data.objects.new(name, cu); link(o, parent); cu.materials.append(mat); return o

def build_sat3(stage=3, tree=True):
    root = empty('sat'); ext = empty('ext', root); M = body_materials(); G = M['golds']; met, dark = M['metal'], M['dark']
    # ── 속 몸통(박 사이 틈으로 보이는 어두운 면)
    cyl('core', 1.7, 1.7, RINGS[2][0] - RINGS[1][0], M['black'], ext, loc=(0, 0, (RINGS[1][0] + RINGS[2][0]) / 2), seg=8, axis='Z', caps=False).rotation_euler = (0, 0, math.pi / 8)
    # ── 금박: 어깨(창 테에서 몸통까지), 몸통 앞 절반·뒤 절반, 뒤 어깨
    seed = 3; zmid = -0.1
    def panel(nm, a, b_, c, d_, amp=1.0, n=64):
        nonlocal seed
        if stage >= 2: foil_patch(nm, a, b_, c, d_, seed, G[seed % 4], ext, n=n, amp=amp)
        else: grid_mesh(nm, np.array([[a, b_], [c, d_]]), G[seed % 4], ext)
        seed += 1
    for k in range(8):
        (z0, r0), (z1, r1), (z2, r2), (z3, r3) = RINGS
        # 어깨는 대각선으로 접힌 두 조각처럼 보이게 가운데 점을 조금 올린다
        panel('sh%d' % k, ring_pt(z0, r0, k), ring_pt(z0, r0, k + 1), ring_pt(z1, r1, k), ring_pt(z1, r1, k + 1), 1.15)
        panel('ba%d' % k, ring_pt(z1, r1, k), ring_pt(z1, r1, k + 1), ring_pt(zmid, r1, k), ring_pt(zmid, r1, k + 1))
        panel('bb%d' % k, ring_pt(zmid, r1, k), ring_pt(zmid, r1, k + 1), ring_pt(z2, r2, k), ring_pt(z2, r2, k + 1))
        panel('rs%d' % k, ring_pt(z2, r2, k), ring_pt(z2, r2, k + 1), ring_pt(z3, r3, k), ring_pt(z3, r3, k + 1), 0.6, 40)
    # ── 태양전지: 몸통 앞 절반의 면마다 한 장(틀 + 전지)
    for k in range(8):
        if k == 1: continue          # 맨 윗면 앞쪽은 목 받침 자리
        g = empty('cellpanel', ext); on_face(g, k, (RINGS[1][0] + zmid) / 2 + 0.02, 0.11)
        plate('cell_frame', chamfer_rect(1.02, 0.94, 0.03), [chamfer_rect(0.96, 0.88, 0.02)] if stage >= 2 else [], 0.03, met, g, bevel=0.005)
        if stage >= 2:
            plate('cell_face', chamfer_rect(0.965, 0.885, 0.02), [], 0.012, M['cells'], g, (0, 0, 0.004), bevel=0.0); box('cell_back', (0.98, 0.9, 0.02), dark, g, (0, 0, -0.012))
    g = empty('cellpanel_top', ext); on_face(g, 1, 0.42, 0.11); plate('cell_frame', chamfer_rect(0.9, 0.8, 0.03), [chamfer_rect(0.84, 0.74, 0.02)] if stage >= 2 else [], 0.03, met, g, bevel=0.005)
    if stage >= 2: plate('cell_face', chamfer_rect(0.845, 0.745, 0.02), [], 0.012, M['cells'], g, (0, 0, 0.004), bevel=0.0)
    # ── 온실 창: 두툼한 황동 테(단면을 돌린 한 덩어리) + 죔쇠 + 유리 돔
    zf = RINGS[0][0]; W = 0.78
    turned('porthole', [(W + 0.26, -0.06), (W + 0.26, 0.05), (W + 0.21, 0.1), (W + 0.1, 0.1), (W + 0.08, 0.16), (W + 0.02, 0.2), (W - 0.04, 0.2), (W - 0.06, 0.15), (W - 0.06, -0.06)], M['brass'], ext, (0, 0, zf), bevel=0.012)
    if stage >= 2:
        turned('port_inner', [(W - 0.06, 0.12), (W - 0.1, 0.12), (W - 0.12, 0.08), (W - 0.12, -0.3), (W - 0.06, -0.3)], M['brass'], ext, (0, 0, zf), bevel=0.006)
        for i in range(8):
            a = i * math.pi / 4; lug = empty('lug', ext, (math.cos(a) * (W + 0.17), math.sin(a) * (W + 0.17), zf - 0.11)); lug.rotation_euler = (0, 0, a)
            box('port_lug', (0.15, 0.13, 0.06), M['brass'], lug, bevel=0.012)
            if stage >= 3: screw(lug, M['brass'], M['black'], (0, 0, -0.032), (0, 0, -1), 0.03)
    if stage >= 3:
        for i in range(16):
            a = (i + 0.5) * math.pi / 8; screw(ext, M['brass'], M['black'], (math.cos(a) * (W + 0.155), math.sin(a) * (W + 0.155), zf - 0.102), (0, 0, -1), 0.022)
    dome = sphere('dome', W - 0.1, M['winglass'], root, (0, 0, zf - 0.04), (1, 1, 0.34), 64)
    # 창 안의 방(자리 표시): 흰 벽, 풀 바닥, 꽃나무
    cyl('roomshell', W - 0.02, W - 0.02, 2.2, M['room'], root, loc=(0, 0, zf + 1.2), seg=48, axis='Z', caps=False); cyl('roomback', W - 0.02, W - 0.02, 0.02, M['room'], root, loc=(0, 0, zf + 2.3), seg=48, axis='Z')
    box('roomfloor', (1.5, 0.05, 2.1), M['grass'], root, (0, -0.62, zf + 1.2))
    if tree:
        import os
        gp = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'tree_small_02', 'tree_small_02.gltf')
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=gp); new = [o for o in bpy.data.objects if o not in before]; holder = empty('tree', root)
        for o in new:
            if o.parent is None: o.parent = holder
        k = 0.31; holder.scale = (k, k, k); holder.rotation_euler = (-math.pi / 2, 2.2, 0); holder.location = (-0.1, -0.7, zf + 0.85)
        done = set()
        for o in new:
            if o.type != 'MESH': continue
            for mt in o.data.materials:
                if mt is None or mt.name in done or not mt.use_nodes: continue
                done.add(mt.name); pb = mt.node_tree.nodes.get('Principled BSDF')
                if pb and pb.inputs['Alpha'].is_linked and pb.inputs['Base Color'].is_linked:
                    src = pb.inputs['Base Color'].links[0].from_socket; mxp = mt.node_tree.nodes.new('ShaderNodeMix'); mxp.data_type = 'RGBA'; mxp.inputs['Factor'].default_value = 0.82
                    mt.node_tree.links.new(src, mxp.inputs['A']); mxp.inputs['B'].default_value = (0.9, 0.42, 0.5, 1); mt.node_tree.links.new(mxp.outputs['Result'], pb.inputs['Base Color'])
    rl = bpy.data.lights.new('roomlight', 'POINT'); rl.energy = 260; rl.color = (1, 0.92, 0.78); rl.shadow_soft_size = 0.2; ro = link(bpy.data.objects.new('roomlight', rl), root); ro.location = (0, 0.5, zf + 0.55)
    ro.visible_camera = False
    # ── 뒤: 회색 팔각 고리(덧판) + 검은 분사구
    zr = RINGS[3][0]; oct8 = lambda r: [(math.cos(math.pi / 8 + i * math.pi / 4) * r, math.sin(math.pi / 8 + i * math.pi / 4) * r) for i in range(8)]
    prism('rear_ring', oct8(1.72), zr, zr + 0.62, M['light'], ext, 0.03)
    prism('rear_step', oct8(1.5), zr + 0.62, zr + 0.78, met, ext, 0.02)
    if stage >= 2:
        for k in range(8):
            g = empty('rearplate', ext); on_face(g, k, zr + 0.31, 0.0, 1.72)
            box('rear_plate', (1.0, 0.44, 0.03), M['light'], g, (0, 0, 0.012), bevel=0.006)
            if stage >= 3:
                box('rear_inset', (0.55, 0.26, 0.012), met, g, (-0.12, 0, 0.03), bevel=0.004)
                for sx in (-1, 1):
                    for sy in (-1, 1): screw(g, met, M['black'], (sx * 0.45, sy * 0.17, 0.028), (0, 0, 1), 0.018)
    turned('nozzle', [(0.0, zr + 0.7), (0.7, zr + 0.7), (0.7, zr + 0.86), (0.6, zr + 0.9), (0.6, zr + 1.0), (0.72, zr + 1.04), (0.78, zr + 1.3), (0.78, zr + 1.42), (0.7, zr + 1.42), (0.64, zr + 1.3), (0.5, zr + 1.0), (0.0, zr + 1.0)], dark, ext, axis='+Z', bevel=0.01)
    # ── 작은 분사구들(어깨 면마다 번갈아), 더듬이
    for k, zc, rr in ((0, -1.85, 1.385), (2, -1.75, 1.44), (4, -1.85, 1.385), (7, -1.85, 1.385), (3, -2.0, 1.3), (5, -1.75, 1.44)):
        t = thruster(M, ext, stage, 0.9); c, n, tt = face_frame(k, zc, rr); nn = (n * 1.3 + Vector((0, 0, -0.73))).normalized()   # 어깨 면의 기울기
        t.location = c + nn * 0.07; t.rotation_mode = 'QUATERNION'; t.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(nn)
    tube('antenna', (0.35, 1.6, 0.9), (0.42, 2.05, 1.0), 0.03, met, ext, seg=10); sphere('antenna_tip', 0.05, M['brass'], ext, (0.42, 2.05, 1.0))
    # ── 까딱춤 회전축(옆면) + 굵은 선
    g = empty('waggle', ext); on_face(g, 3, 0.45, 0.05)
    turned('waggle_boss', [(0.0, 0.0), (0.3, 0.0), (0.3, 0.05), (0.24, 0.07), (0.24, 0.13), (0.17, 0.15), (0.17, 0.3), (0.13, 0.33), (0.0, 0.33)], met, g, axis='+Z', bevel=0.008)
    if stage >= 2:
        turned('waggle_cap', [(0.0, 0.3), (0.12, 0.3), (0.12, 0.36), (0.0, 0.36)], dark, g, axis='+Z', bevel=0.004)
        for dx in (-0.05, 0.04): cable('waggle_cable', [(-0.2 + dx, 0.05, 0.1), (-0.34 + dx, -0.05, 0.16), (-0.36 + dx, -0.5, 0.1), (-0.3 + dx, -0.95, 0.07), (-0.34 + dx, -1.35, 0.05)], 0.028, M['cable'], g)
        box('cable_clamp', (0.2, 0.07, 0.09), met, g, (-0.34, -0.6, 0.08), bevel=0.01)
    # ── 풍차 날개 넷: 받침쇠 → 경첩 → 세모 살대 → 금빛 날개
    hub = empty('pinwheel', root, (0, 0, 0.55)); blades = []
    for i in range(4):
        k = 2 * i; arm = empty('bladearm', hub); c, n, t = face_frame(k, 0.0); a = math.atan2(n.y, n.x); arm.rotation_euler = (0, 0, a); r0 = 1.75 * APO
        plate('blade_seat', chamfer_rect(0.6, 0.42, 0.06), [], 0.05, met, arm, (r0 + 0.1, 0, 0), (0, math.pi / 2, 0), bevel=0.008)
        for dy in (-0.13, 0.13): plate('blade_ear', stadium(0.2, 0.11, 12), [circle_pts(0.1, 0, 0.04, 16)] if stage >= 2 else [], 0.045, met, arm, (r0 + 0.2, dy, 0), (math.pi / 2, 0, 0), bevel=0.006)
        turned('blade_pin', [(0.0, -0.2), (0.05, -0.2), (0.05, 0.2), (0.0, 0.2)], dark, arm, (r0 + 0.3, 0, 0), axis='Y')
        tip = r0 + 1.05
        if stage >= 2:
            for dy in (-0.34, 0.34):
                tube('truss', (tip, dy, 0), (r0 + 0.3, 0, 0), 0.026, met, arm, seg=8); tube('truss', (tip, dy, 0), (tip - 0.38, 0, 0), 0.02, met, arm, seg=8)
            tube('truss', (tip, -0.38, 0), (tip, 0.38, 0), 0.03, met, arm, seg=8); tube('truss', (r0 + 0.3, 0, 0), (tip, 0, 0), 0.03, met, arm, seg=8)
        else: box('truss_block', (0.75, 0.7, 0.05), met, arm, (r0 + 0.68, 0, 0))
        bl = empty('blade', arm, (tip + 0.04, 0, 0)); L = 6.2; Wd = 0.86
        box('blade_frame', (L, Wd, 0.035), met, bl, (L / 2, 0, 0), bevel=0.006)
        if stage >= 2:
            box('blade_gold', (L - 0.08, Wd - 0.08, 0.012), M['bladegold'], bl, (L / 2, 0, -0.016)); box('blade_back', (L - 0.08, Wd - 0.08, 0.012), M['bladegold'], bl, (L / 2, 0, 0.016))
            for j in range(1, 6): box('blade_rib', (0.03, Wd, 0.042), met, bl, (j * L / 6, 0, 0))
            for x in (0.04, L - 0.04):
                for y in (-Wd / 2, Wd / 2): box('blade_corner', (0.12, 0.1, 0.05), met, bl, (x, y * 0.96, 0), bevel=0.01)
        blades.append(bl)
    # ── 목 받침: 판 + 귀 둘 + 굵은 축
    boom = empty('boom', root); bb = empty('boombase', boom, BOOM_BASE)
    plate('boom_plate', chamfer_rect(0.95, 0.75, 0.08), [], 0.06, met, bb, (0, 0.03, 0), (-math.pi / 2, 0, 0), bevel=0.01)
    for sx in (-1, 1): plate('boom_ear', stadium(0.26, 0.17, 14), [], 0.09, met, bb, (sx * 0.27, 0.2, 0.0), (0, math.pi / 2, 0), bevel=0.012)
    turned('boom_axle', [(0.0, -0.36), (0.1, -0.36), (0.12, -0.33), (0.12, 0.33), (0.1, 0.36), (0.0, 0.36)], dark, bb, (0, 0.24, 0.0), axis='X', bevel=0.006)
    if stage >= 3:
        for sx in (-1, 1):
            for sz in (-1, 1): screw(bb, met, M['black'], (sx * 0.4, 0.065, sz * 0.3), (0, 1, 0), 0.028)
    S = dict(root=root, ext=ext, M=M, hub=hub, blades=blades, boom=boom, parts=[], dome=dome, stage=stage)
    return S

def set_blades(S, spin=0.0, feather=(0, 0, 0, 0)):
    S['hub'].rotation_euler = (0, 0, spin)
    for b, f in zip(S['blades'], feather): b.rotation_euler = (f, 0, 0)

def set_head(S, pos, lookat, visor=0.0, pole=(0, 0.3, 1), head_scale=2.5, link_len=None):
    # 목: 두 마디. 마디마다 옆판 둘 + 그 사이의 완충 스프링. 끝에 머리 2판을 단다
    for o in S['parts']:
        try: bpy.data.objects.remove(o, do_unlink=True)
        except ReferenceError: pass
    S['parts'] = []; P = S['parts']; M = S['M']; boom = S['boom']; stage = S['stage']; met, dark = M['metal'], M['dark']
    B = BOOM_BASE + Vector((0, 0.24, 0)); head_pos = Vector(pos); f = (Vector(lookat) - head_pos).normalized(); hq = aim_quat(f)
    W_ = head_pos + hq @ Vector((0, -0.564 * head_scale, 0.13 * head_scale))     # 짐벌 발 자리
    d = W_ - B; L1 = L2 = link_len or max(1.0, d.length * 0.56); dl = min(d.length, L1 + L2 - 0.02); dn = d.normalized(); W2 = B + dn * dl
    a = (L1 * L1 - L2 * L2 + dl * dl) / (2 * dl); hh = math.sqrt(max(L1 * L1 - a * a, 0)); pv = Vector(pole); pv = (pv - dn * pv.dot(dn)).normalized(); E = B + dn * a + pv * hh
    for (p, q) in ((B, E), (E, W2)):
        dd = (q - p).normalized(); side = dd.cross(pv).normalized()
        if side.length < 0.1: side = Vector((1, 0, 0))
        L = (q - p).length; g = empty('link', boom, p); g.rotation_mode = 'QUATERNION'; g.rotation_quaternion = Matrix((side, dd, side.cross(dd))).transposed().to_quaternion(); P.append(g)
        for sx in (-1, 1):
            o = plate('boom_side', stadium(L, 0.11, 14), [stadium(L * 0.5, 0.045, 10)] if stage >= 2 else [], 0.045, met, g, (sx * 0.2, L / 2, 0), (math.pi / 2, 0, math.pi / 2), bevel=0.008); P.append(o)
        if stage >= 2:
            P.append(tube('shock_rod', (0, L * 0.12, 0.0), (0, L * 0.88, 0.0), 0.04, dark, g, seg=16)); P.append(tube('shock_body', (0, L * 0.12, 0.0), (0, L * 0.42, 0.0), 0.075, met, g, seg=20))
            P.append(spring('shock_spring', (0, L * 0.3, 0), (0, L * 0.86, 0), 0.105, 0.019, 9, M['light'], g))
            for t in (0.3, 0.86): P.append(tube('shock_seat', (0, L * t - 0.02, 0), (0, L * t + 0.02, 0), 0.13, met, g, seg=24))
    for c, r in ((E, 0.13), (W2, 0.11)):
        j = empty('joint', boom, c); j.rotation_mode = 'QUATERNION'; j.rotation_quaternion = Vector((1, 0, 0)).rotation_difference((dn.cross(pv)).normalized()); P.append(j)
        P.append(turned('boom_joint', [(0.0, -0.3), (r * 0.8, -0.3), (r, -0.27), (r, 0.27), (r * 0.8, 0.3), (0.0, 0.3)], dark, j, axis='X', bevel=0.006))
    H = build_head2(M['head'], boom, visor, stage); h = H['root']; h.location = head_pos; h.rotation_mode = 'QUATERNION'; h.rotation_quaternion = hq; h.scale = (head_scale,) * 3
    def collect(o):
        P.append(o)
        for c in o.children: collect(c)
    collect(h); S['head'] = H
