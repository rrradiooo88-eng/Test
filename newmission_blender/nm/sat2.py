# 꿀벌1호 새 디자인: 풍차 날개 넷, 각진 금박 몸체, 온실 창, 쌍안 머리
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from .common import *
from .sat import foil_mat, paint_mat, cell_mat, mirror_tile_mat, FONT

RINGS = [(-2.55, 0.98), (-1.55, 1.75), (1.15, 1.75), (2.15, 1.12)]   # (z, 반지름)
BOOM_BASE = Vector((0.0, 1.62, -0.75))

def ring_pt(z, r, k):
    a = math.pi / 8 + k * math.pi / 4
    return np.array([math.cos(a) * r, math.sin(a) * r, z])

def patch(name, p00, p10, p01, p11, seed, mat, parent, n=48, inset=0.02, amp=1.0):
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n)); u3 = u[..., None]; v3 = v[..., None]
    P = (1 - u3) * (1 - v3) * p00 + u3 * (1 - v3) * p10 + (1 - u3) * v3 * p01 + u3 * v3 * p11
    c = (p00 + p10 + p01 + p11) / 4; P = c + (P - c) * (1 - inset)
    nr = np.cross(p10 - p00, p01 - p00); nr = nr / np.linalg.norm(nr)
    if np.dot(nr, c) < 0: nr = -nr; P = P[:, ::-1]
    edge = (1 - (2 * u - 1) ** 6) * (1 - (2 * v - 1) ** 6)
    n1 = fbm(u * 3.1 + seed, v * 3.1 + seed * 0.7, 3, seed); n2 = np.abs(fbm(u * 8 + seed * 2, v * 8, 3, seed + 9) - 0.5); n3 = np.abs(fbm(u * 22 + seed, v * 22, 2, seed + 5) - 0.5)
    hh = edge * (0.02 + n1 * 0.06 - n2 * 0.05 - n3 * 0.014) * amp
    return grid_mesh(name, P + hh[..., None] * nr, mat, parent)

import os as _os
ASSETS = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'assets')
def scan_mat(name, asset, tint=(1, 1, 1), tint_fac=1.0, metallic=0.0, scale=3.0, rough_mul=1.0, bump=1.0, use_color=True, sheen=0.0, extra_bump=None):
    # 스캔 재질: 색·거칠기·요철 사진을 상자 투영으로 입힌다
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord'); mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale, scale, scale); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    def tex(kind, cs):
        d = _os.path.join(ASSETS, asset); f = [x for x in _os.listdir(d) if x.startswith(kind + '.')]
        if not f: return None
        n = N(nt, 'ShaderNodeTexImage'); n.image = image(_os.path.join(d, f[0]), cs); n.projection = 'BOX'; n.projection_blend = 0.25; nt.links.new(mp.outputs['Vector'], n.inputs['Vector']); return n
    dif = tex('Diffuse', 'sRGB'); rgh = tex('Rough', 'Non-Color'); nor = tex('nor_gl', 'Non-Color')
    mx = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mx.inputs['Factor'].default_value = 1.0; mx.inputs['B'].default_value = (*tint, 1)
    if use_color and dif: nt.links.new(dif.outputs['Color'], mx.inputs['A'])
    else:
        # 색은 단색으로 두고, 사진의 밝기 변화만 얼룩으로 쓴다
        bw = N(nt, 'ShaderNodeRGBToBW'); nt.links.new(dif.outputs['Color'], bw.inputs['Color']); mr = N(nt, 'ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 1 - tint_fac; mr.inputs['To Max'].default_value = 1.0; nt.links.new(bw.outputs['Val'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], mx.inputs['A'])
    nt.links.new(mx.outputs['Result'], b.inputs['Base Color']); b.inputs['Metallic'].default_value = metallic; b.inputs['Sheen Weight'].default_value = sheen
    if rgh:
        rm = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); rm.use_clamp = True; rm.inputs[1].default_value = rough_mul; nt.links.new(rgh.outputs['Color'], rm.inputs[0]); nt.links.new(rm.outputs['Value'], b.inputs['Roughness'])
    if nor:
        nm_ = N(nt, 'ShaderNodeNormalMap'); nm_.inputs['Strength'].default_value = bump; nt.links.new(nor.outputs['Color'], nm_.inputs['Color']); last = nm_
        if extra_bump:
            # 누빔 무늬: 마름모 박음질
            wv = N(nt, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE', distance='CHEBYCHEV'); wv.inputs['Scale'].default_value = extra_bump; wv.inputs['Randomness'].default_value = 0.0
            rot = N(nt, 'ShaderNodeMapping'); rot.inputs['Rotation'].default_value = (0.785, 0.785, 0.785); nt.links.new(tc.outputs['Object'], rot.inputs['Vector']); nt.links.new(rot.outputs['Vector'], wv.inputs['Vector'])
            mr2 = N(nt, 'ShaderNodeMapRange'); mr2.inputs['From Max'].default_value = 0.18; nt.links.new(wv.outputs['Distance'], mr2.inputs['Value'])
            bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.9; bp.inputs['Distance'].default_value = 0.012; nt.links.new(mr2.outputs['Result'], bp.inputs['Height']); nt.links.new(nm_.outputs['Normal'], bp.inputs['Normal']); last = bp
        nt.links.new(last.outputs['Normal'], b.inputs['Normal'])
    return m

def fabric_mat(name='fabric', color=(0.8, 0.8, 0.78)):
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = 0.85; b.inputs['Sheen Weight'].default_value = 0.4
    wv1 = N(nt, 'ShaderNodeTexWave'); wv1.inputs['Scale'].default_value = 140; nt.links.new(tc.outputs['Object'], wv1.inputs['Vector'])
    wv2 = N(nt, 'ShaderNodeTexWave'); wv2.inputs['Scale'].default_value = 140; wv2.bands_direction = 'Y'; nt.links.new(tc.outputs['Object'], wv2.inputs['Vector'])
    mx = N(nt, 'ShaderNodeMath', operation='ADD'); nt.links.new(wv1.outputs[0], mx.inputs[0]); nt.links.new(wv2.outputs[0], mx.inputs[1])
    ns = N(nt, 'ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 7; ns.inputs['Detail'].default_value = 6; nt.links.new(tc.outputs['Object'], ns.inputs['Vector'])
    b1 = N(nt, 'ShaderNodeBump'); b1.inputs['Strength'].default_value = 0.25; b1.inputs['Distance'].default_value = 0.002; nt.links.new(mx.outputs[0], b1.inputs['Height'])
    b2 = N(nt, 'ShaderNodeBump'); b2.inputs['Strength'].default_value = 0.5; b2.inputs['Distance'].default_value = 0.03; nt.links.new(ns.outputs[0], b2.inputs['Height']); nt.links.new(b1.outputs['Normal'], b2.inputs['Normal']); nt.links.new(b2.outputs['Normal'], b.inputs['Normal'])
    cm = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); cm.inputs['Factor'].default_value = 0.25; cm.inputs['A'].default_value = (*color, 1); nt.links.new(ns.outputs[0], cm.inputs['B']); nt.links.new(cm.outputs['Result'], b.inputs['Base Color'])
    return m

def brushed(name='brushed', color=(0.55, 0.56, 0.57)):
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord'); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = 1.0
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2, 220, 2); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    ns = N(nt, 'ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 6; ns.inputs['Detail'].default_value = 4; nt.links.new(mp.outputs['Vector'], ns.inputs['Vector'])
    n2 = N(nt, 'ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 9; n2.inputs['Detail'].default_value = 8; nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
    rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.22; rr.inputs['To Max'].default_value = 0.5; nt.links.new(n2.outputs[0], rr.inputs['Value']); nt.links.new(rr.outputs['Result'], b.inputs['Roughness'])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.06; bp.inputs['Distance'].default_value = 0.002; nt.links.new(ns.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    cm = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); cm.inputs['Factor'].default_value = 0.35; cm.inputs['A'].default_value = (*color, 1); nt.links.new(n2.outputs[0], cm.inputs['B']); nt.links.new(cm.outputs['Result'], b.inputs['Base Color'])
    return m

def blade_mat():
    m, nt, b = new_mat('bladegold'); tc = N(nt, 'ShaderNodeTexCoord'); b.inputs['Base Color'].default_value = (1.0, 0.63, 0.2, 1); b.inputs['Metallic'].default_value = 1.0
    br = N(nt, 'ShaderNodeTexBrick'); br.offset = 0.0; br.inputs['Scale'].default_value = 6.0; br.inputs['Mortar Size'].default_value = 0.01; br.inputs['Brick Width'].default_value = 0.5; br.inputs['Row Height'].default_value = 0.5; nt.links.new(tc.outputs['Object'], br.inputs['Vector'])
    ns = N(nt, 'ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 5; ns.inputs['Detail'].default_value = 6; nt.links.new(tc.outputs['Object'], ns.inputs['Vector'])
    n2 = N(nt, 'ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 40; n2.inputs['Detail'].default_value = 4; nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
    rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.1; rr.inputs['To Max'].default_value = 0.26; nt.links.new(ns.outputs[0], rr.inputs['Value']); nt.links.new(rr.outputs['Result'], b.inputs['Roughness'])
    b1 = N(nt, 'ShaderNodeBump'); b1.inputs['Strength'].default_value = 0.5; b1.inputs['Distance'].default_value = 0.004; nt.links.new(br.outputs['Fac'], b1.inputs['Height']); b1.invert = True
    b2 = N(nt, 'ShaderNodeBump'); b2.inputs['Strength'].default_value = 0.25; b2.inputs['Distance'].default_value = 0.03; nt.links.new(ns.outputs[0], b2.inputs['Height']); nt.links.new(b1.outputs['Normal'], b2.inputs['Normal'])
    b3 = N(nt, 'ShaderNodeBump'); b3.inputs['Strength'].default_value = 0.08; b3.inputs['Distance'].default_value = 0.004; nt.links.new(n2.outputs[0], b3.inputs['Height']); nt.links.new(b2.outputs['Normal'], b3.inputs['Normal']); nt.links.new(b3.outputs['Normal'], b.inputs['Normal'])
    return m

def lens(parent, loc, r, mats, depth=0.12):
    g = empty('lens', parent, loc)
    b_ = cyl('barrel', r * 1.12, r * 1.12, depth, mats['dark'], g, loc=(0, 0, -depth / 2), axis='Z', seg=48, caps=False); b_.modifiers.new('s', 'SOLIDIFY').thickness = r * 0.12
    cyl('lback', r * 1.05, r * 1.05, 0.004, mats['coat'], g, loc=(0, 0, 0.0), axis='Z', seg=32)
    torus('lrim', r * 1.1, r * 0.09, mats['metal'], g, (0, 0, -depth), seg=64, rseg=10)
    for i, (rr, zz) in enumerate(((0.95, 0.85), (0.8, 0.6), (0.62, 0.35))):
        torus('lstep', r * rr, r * 0.05, mats['black'], g, (0, 0, -depth * zz), seg=48, rseg=8)
    sphere('lglass', r * 0.96, mats['glass'], g, (0, 0, -depth * 0.55), (1, 1, 0.42), 40)
    cyl('liris', r * 0.45, r * 0.45, 0.004, mats['coat'], g, loc=(0, 0, -depth * 0.2), axis='Z', seg=32)
    return g

def build_head(parent, M, visor=0.5):
    # 머리: 정면은 -Z. 큰 렌즈는 화면 왼쪽(+X 쪽에서 보면 반대) — 시트대로 큰 렌즈가 머리 오른쪽(-X)
    h = empty('head', parent)
    box('hfront', (0.56, 0.36, 0.3), M['brushed'], h, (0, 0, -0.1), bevel=0.045)
    box('hplate', (0.6, 0.4, 0.035), M['brushed'], h, (0, 0, -0.262), bevel=0.012)
    for sx in (-1, 1):
        for sy in (-1, 1): cyl('hbolt', 0.012, 0.012, 0.02, M['dark'], h, loc=(sx * 0.26, sy * 0.165, -0.282), axis='Z', seg=10)
        for sy in (-0.06, 0.06): cyl('hbolt', 0.009, 0.009, 0.02, M['dark'], h, loc=(sx * 0.283, sy, -0.282), axis='Z', seg=10)
    lens(h, (-0.115, -0.01, -0.278), 0.118, M, 0.11); lens(h, (0.155, -0.02, -0.278), 0.072, M, 0.08)
    ring = torus('ringlight', 0.139, 0.0045, M['ring'], h, (-0.115, -0.01, -0.385), seg=64, rseg=8)
    cyl('hdot', 0.018, 0.018, 0.02, M['black'], h, loc=(0.045, -0.125, -0.282), axis='Z', seg=16)
    sphere('hled', 0.012, M['led'], h, (0.035, 0.14, -0.282))
    # 뒤쪽 흰 누빔 덮개와 끈
    cov = box('hcover', (0.6, 0.42, 0.5), M['fabric'], h, (0, 0.0, 0.26), bevel=0.07)
    sub = cov.modifiers.new('sub', 'SUBSURF'); sub.levels = 2; sub.render_levels = 2
    for z in (0.12, 0.4): box('hstrap', (0.625, 0.44, 0.018), M['strap'], h, (0, 0, z), bevel=0.004)
    box('hstrap', (0.018, 0.44, 0.52), M['strap'], h, (0, 0, 0.26), bevel=0.004)
    # 차양: 윗면 태양전지, 아랫면 금박
    vp = empty('visorpivot', h, (0, 0.02, 0.0)); vp.rotation_euler = (-visor * 0.9, 0, 0)
    for sx in (-1, 1):
        cyl('vjoint', 0.045, 0.045, 0.05, M['metal'], h, loc=(sx * 0.31, 0.02, 0.0), axis='X', seg=24)
        cyl('vjoint2', 0.02, 0.02, 0.06, M['dark'], h, loc=(sx * 0.315, 0.02, 0.0), axis='X', seg=12)
        box('varm', (0.018, 0.045, 0.34), M['metal'], vp, (sx * 0.325, 0.16, -0.06), (1.1, 0, 0), bevel=0.005)
        tube('vspring', (sx * 0.3, 0.05, 0.1), (sx * 0.3, 0.3, -0.1), 0.007, M['metal'], vp, seg=8)
    vz = -0.16
    box('vframe', (0.7, 0.022, 0.46), M['metal'], vp, (0, 0.31, vz), bevel=0.006)
    box('vcells', (0.66, 0.006, 0.42), M['cells'], vp, (0, 0.324, vz))
    patch('vgold', np.array([-0.33, 0.296, vz - 0.21]), np.array([0.33, 0.296, vz - 0.21]), np.array([-0.33, 0.296, vz + 0.21]), np.array([0.33, 0.296, vz + 0.21]), 31, M['goldfine'], vp, n=40, inset=0.0, amp=-0.25)
    # 짐벌 목
    cyl('gplate', 0.1, 0.1, 0.03, M['metal'], h, loc=(0, -0.2, 0.05), seg=28)
    cyl('gneck', 0.07, 0.07, 0.1, M['brushed'], h, loc=(0, -0.26, 0.05), seg=28)
    for sx in (-1, 1): box('gyoke', (0.03, 0.16, 0.12), M['brushed'], h, (sx * 0.09, -0.36, 0.05), bevel=0.012)
    cyl('gaxle', 0.05, 0.05, 0.24, M['metal'], h, loc=(0, -0.38, 0.05), axis='X', seg=24)
    cyl('gbase', 0.085, 0.085, 0.1, M['brushed'], h, loc=(0, -0.47, 0.05), seg=28)
    cyl('gfoot', 0.13, 0.13, 0.03, M['metal'], h, loc=(0, -0.535, 0.05), seg=32)
    for i in range(3):
        cu = bpy.data.curves.new('hc', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.008; sp = cu.splines.new('NURBS'); sp.points.add(4); sp.use_endpoint_u = True
        pts = [(0.08 + i * 0.02, -0.1, 0.4), (0.14 + i * 0.03, -0.25, 0.32), (0.16, -0.38, 0.2 - i * 0.03), (0.12, -0.5, 0.12), (0.06, -0.53, 0.1)]
        for j, p in enumerate(pts): sp.points[j].co = (*p, 1)
        o = bpy.data.objects.new('hc', cu); link(o, h); cu.materials.append(M['black'])
    return dict(root=h, visor=vp, ring=ring)

def build_sat2(docked=False):
    root = empty('sat'); ext = empty('ext', root)
    golds = [foil_mat('gold0'), foil_mat('gold1', (1.0, 0.58, 0.17), (0.14, 0.4), 30, 0.5), foil_mat('gold2', (1.0, 0.66, 0.24), (0.08, 0.28), 16, 0.6), foil_mat('gold3', (0.95, 0.54, 0.16), (0.18, 0.45), 26, 0.45)]
    M = dict(golds=golds, goldfine=foil_mat('goldfine', (1.0, 0.64, 0.2), (0.1, 0.3), 60, 0.4), metal=pbr('metal', (0.62, 0.64, 0.66), 1.0, 0.36), dark=pbr('darkmetal', (0.03, 0.032, 0.036), 0.9, 0.45), black=pbr('black', (0.008, 0.008, 0.01), 0.2, 0.6),
             brass=pbr('brass', (0.78, 0.52, 0.2), 1.0, 0.28), white=paint_mat('white'), cells=cell_mat(), brushed=scan_mat('housing', 'metal_plate_02', (0.62, 0.63, 0.64), 0.35, 1.0, 2.2, 0.75, 0.6, False), fabric=scan_mat('cover', 'terlenka', (0.92, 0.92, 0.9), 0.25, 0.0, 9.0, 1.0, 1.0, False, 0.5, 11.0), strap=pbr('strap', (0.45, 0.45, 0.43), 0.0, 0.8),
             glass=pbr('lensglass', (0.01, 0.012, 0.03), 0.0, 0.0, **{'Coat Weight': 1.0, 'Coat Tint': (0.55, 0.45, 1.0, 1), 'Thin Film Thickness': 380.0}), coat=pbr('iris', (0.002, 0.002, 0.004), 0.5, 0.2),
             ring=emit('ring', (1.0, 0.6, 0.1), 3.0), led=emit('led', (1.0, 0.45, 0.05), 25.0), tape=pbr('tape', (0.5, 0.26, 0.05), 0.9, 0.4))
    # ── 몸체: 팔각 고리 넷을 잇는 금박 조각
    cyl('core', 1.55, 1.55, 2.6, M['dark'], ext, loc=(0, 0, -0.2), seg=8, axis='Z', caps=False).rotation_euler = (0, 0, math.pi / 8)
    seed = 1
    for s in range(3):
        (z0, r0), (z1, r1) = RINGS[s], RINGS[s + 1]
        for k in range(8):
            p00, p10, p01, p11 = ring_pt(z0, r0, k), ring_pt(z0, r0, k + 1), ring_pt(z1, r1, k), ring_pt(z1, r1, k + 1)
            if s == 1:
                zm = (z0 + z1) / 2; pm0, pm1 = ring_pt(zm, r0, k), ring_pt(zm, r0, k + 1)
                patch(f'pa{s}{k}', p00, p10, pm0, pm1, seed, golds[seed % 4], ext); seed += 1
                patch(f'pb{s}{k}', pm0, pm1, p01, p11, seed, golds[seed % 4], ext); seed += 1
            else:
                patch(f'p{s}{k}', p00, p10, p01, p11, seed, golds[seed % 4], ext); seed += 1
            tube('edge', p00, p01, 0.022, M['metal'], ext, seg=8)
    for (z, r) in RINGS:
        for k in range(8): tube('ringedge', ring_pt(z, r, k), ring_pt(z, r, k + 1), 0.024, M['metal'], ext, seg=8)
    # 몸통 옆면의 검은 태양전지 조각(번갈아 네 면)
    for k in (0, 2, 4, 6):
        a = math.pi / 4 + k * math.pi / 4; nx, ny = math.cos(a), math.sin(a); F = 1.75 * math.cos(math.pi / 8)
        for zc in (-0.85, 0.45):
            o = box('bodycells', (0.95, 0.012, 1.05), M['cells'], ext, (nx * (F + 0.085), ny * (F + 0.085), zc), (0, 0, a - math.pi / 2))
            box('bodycellframe', (1.01, 0.03, 1.11), M['metal'], ext, (nx * (F + 0.065), ny * (F + 0.065), zc), (0, 0, a - math.pi / 2), bevel=0.006)
    # 분사구, 작은 장비
    rs = np.random.RandomState(5)
    for k in (1, 3, 5, 7):
        a = math.pi / 4 + k * math.pi / 4; nx, ny = math.cos(a), math.sin(a); F = 1.75 * math.cos(math.pi / 8)
        for zc in (-1.1, 0.75):
            o = cyl('nz', 0.03, 0.07, 0.14, M['dark'], ext, loc=(nx * (F + 0.12), ny * (F + 0.12), zc), seg=20, caps=False); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 1, 0)).rotation_difference(Vector((nx, ny, 0))); o.modifiers.new('sol', 'SOLIDIFY').thickness = 0.005
            cyl('nzbase', 0.085, 0.085, 0.05, M['metal'], ext, loc=(nx * (F + 0.04), ny * (F + 0.04), zc), seg=20).rotation_euler = (0, 0, a - math.pi / 2)
        tube('ant', (nx * F, ny * F, -0.1), (nx * (F + 0.35), ny * (F + 0.35), -0.25), 0.012, M['metal'], ext)
        sphere('antb', 0.03, M['dark'], ext, (nx * (F + 0.35), ny * (F + 0.35), -0.25))
    # ── 온실 창(앞): 황동 테와 유리 돔
    zf = RINGS[0][0]
    for k in range(8):
        a0 = math.pi / 8 + k * math.pi / 4; a1 = a0 + math.pi / 4
        p = [np.array([math.cos(a0) * 0.8, math.sin(a0) * 0.8, zf]), np.array([math.cos(a1) * 0.8, math.sin(a1) * 0.8, zf]), ring_pt(zf, RINGS[0][1], k), ring_pt(zf, RINGS[0][1], k + 1)]
        P = np.array([[p[0], p[1]], [p[2], p[3]]]); grid_mesh('frontring', P, golds[k % 4], ext)
    torus('wframe', 0.8, 0.085, M['brass'], ext, (0, 0, zf - 0.04), seg=72, rseg=16)
    torus('wframe2', 0.71, 0.035, M['brass'], ext, (0, 0, zf - 0.1), seg=72, rseg=12)
    for i in range(16):
        a = i * math.pi / 8; cyl('wbolt', 0.02, 0.02, 0.03, M['dark'], ext, loc=(math.cos(a) * 0.8, math.sin(a) * 0.8, zf - 0.125), axis='Z', seg=10)
    gm, nt, b = new_mat('winglass'); b.inputs['Transmission Weight'].default_value = 1.0; b.inputs['Roughness'].default_value = 0.0; b.inputs['IOR'].default_value = 1.45
    dome = sphere('dome', 0.7, gm, root, (0, 0, zf - 0.02), (1, 1, 0.3), 48)
    # 창 안쪽(자리 표시): 밝은 방
    rw = paint_mat('roomwhite', (0.8, 0.8, 0.78), 0.8, 0, 0.1); cyl('roomshell', 0.74, 0.74, 2.2, rw, root, loc=(0, 0, zf + 1.12), seg=48, axis='Z', caps=False); cyl('roomback', 0.74, 0.74, 0.02, rw, root, loc=(0, 0, zf + 2.22), seg=48, axis='Z')
    rl = bpy.data.lights.new('roomlight', 'POINT'); rl.energy = 60; rl.color = (1, 0.93, 0.82); rl.shadow_soft_size = 0.2; ro = link(bpy.data.objects.new('roomlight', rl), root); ro.location = (0, 0.4, zf + 0.9)
    # ── 뒤: 기계부와 도킹구
    cyl('rear', 1.0, 0.95, 0.5, M['brushed'], ext, loc=(0, 0, 2.4), seg=48, axis='Z'); torus('rearring', 1.02, 0.04, M['metal'], ext, (0, 0, 2.18))
    cyl('dockport', 0.62, 0.62, 0.45, M['metal'], ext, loc=(0, 0, 2.85), axis='Z', seg=48); torus('dockring', 0.66, 0.05, M['dark'], ext, (0, 0, 3.08))
    for i in range(12):
        a = i * math.pi / 6; box('rearbox', (0.14, 0.1, 0.3), M['dark'], ext, (math.cos(a) * 1.0, math.sin(a) * 1.0, 2.4), (0, 0, a), bevel=0.01)
    # ── 풍차 날개 넷
    hub = empty('pinwheel', root, (0, 0, 0.75)); blades = []
    blademat = blade_mat()
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2; arm = empty('bladearm', hub); arm.rotation_euler = (0, 0, a)
        r0 = 1.75
        for dz in (-0.3, 0.3): tube('btruss', (r0 - 0.1, 0, dz), (r0 + 0.55, 0, 0), 0.022, M['metal'], arm, seg=8)
        tube('btruss', (r0 - 0.1, 0, 0), (r0 + 0.55, 0, 0), 0.03, M['metal'], arm, seg=8); tube('btruss', (r0 - 0.1, 0, -0.3), (r0 - 0.1, 0, 0.3), 0.02, M['metal'], arm, seg=8)
        cyl('bhinge', 0.07, 0.07, 0.14, M['dark'], arm, loc=(r0 + 0.55, 0, 0), axis='X', seg=20)
        bl = empty('blade', arm, (r0 + 0.62, 0, 0)); L = 6.4; Wd = 0.95
        box('bframe', (L, Wd, 0.03), M['metal'], bl, (L / 2, 0, 0), bevel=0.004)
        box('bgold', (L - 0.06, Wd - 0.06, 0.012), blademat, bl, (L / 2, 0, -0.016))
        box('bcells', (L - 0.06, Wd - 0.06, 0.012), M['cells'], bl, (L / 2, 0, 0.016))
        for j in range(1, 8): box('brib', (0.025, Wd, 0.036), M['metal'], bl, (j * L / 8, 0, 0))
        box('bspine', (L, 0.03, 0.04), M['metal'], bl, (L / 2, 0, 0))
        blades.append(bl)
    # ── 머리와 스프링 목(붐)
    arm = empty('boom', root)
    cyl('boombase', 0.2, 0.24, 0.12, M['brushed'], arm, loc=BOOM_BASE + Vector((0, 0.04, 0))); sphere('boomj0', 0.12, M['dark'], arm, BOOM_BASE + Vector((0, 0.12, 0)))
    S = dict(root=root, ext=ext, M=M, hub=hub, blades=blades, boom=arm, parts=[], dome=dome)
    if docked:
        from . import sat as _s
    return S

def set_blades(S, spin=0.0, feather=(0, 0, 0, 0)):
    S['hub'].rotation_euler = (0, 0, spin)
    for b, f in zip(S['blades'], feather): b.rotation_euler = (f, 0, 0)

def set_head(S, pos, lookat, visor=0.5, ring=1.0, pole=(0, 0.3, 1)):
    for o in S['parts']:
        try: bpy.data.objects.remove(o, do_unlink=True)
        except ReferenceError: pass
    S['parts'] = []; P = S['parts']; M = S['M']; arm = S['boom']
    B = BOOM_BASE + Vector((0, 0.12, 0)); head_pos = Vector(pos); f = (Vector(lookat) - head_pos).normalized()
    hq = aim_quat(f); W = head_pos + hq @ Vector((0, -0.55, 0.05))     # 짐벌 발 자리
    L1 = L2 = 1.5; d = W - B; dl = min(d.length, L1 + L2 - 0.02); dn = d.normalized(); W2 = B + dn * dl
    a = (L1 * L1 - L2 * L2 + dl * dl) / (2 * dl); hh = math.sqrt(max(L1 * L1 - a * a, 0)); pv = Vector(pole); pv = (pv - dn * pv.dot(dn)).normalized(); E = B + dn * a + pv * hh
    for (p, q) in ((B, E), (E, W2)):
        dd = (q - p).normalized()
        P.append(tube('link', p, q, 0.04, M['brushed'], arm, seg=20)); P.append(tube('link2', p + dd * 0.12, q - dd * 0.12, 0.05, M['dark'], arm, seg=12)); P.append(tube('rod', p + pv * 0.09 + dd * 0.1, q + pv * 0.09 - dd * 0.1, 0.014, M['metal'], arm, seg=8))
        # 스프링
        cu = bpy.data.curves.new('spring', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.008; sp = cu.splines.new('POLY'); n = 140; sp.points.add(n - 1)
        x = dd.orthogonal().normalized(); y = dd.cross(x); p0 = p + dd * 0.2; Ls = (q - p).length - 0.4
        for i in range(n):
            t = i / (n - 1); ang = t * 2 * math.pi * 11; c = p0 + dd * (t * Ls) + (x * math.cos(ang) + y * math.sin(ang)) * 0.075; sp.points[i].co = (c.x, c.y, c.z, 1)
        so = bpy.data.objects.new('spring', cu); link(so, arm); cu.materials.append(M['metal']); P.append(so)
    P.append(sphere('boomj1', 0.085, M['dark'], arm, E)); P.append(cyl('boomj1b', 0.06, 0.06, 0.22, M['metal'], arm, loc=E, axis='X', seg=20)); P.append(sphere('boomj2', 0.08, M['dark'], arm, W2))
    H = build_head(arm, M, visor); H['root'].location = head_pos; H['root'].rotation_mode = 'QUATERNION'; H['root'].rotation_quaternion = hq
    M['ring'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.3 + ring * 30
    def collect(o):
        P.append(o)
        for c in o.children: collect(c)
    collect(H['root']); S['head'] = H
