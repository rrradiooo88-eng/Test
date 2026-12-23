# 꿀벌1호 외부
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, Matrix
from .common import *

HULL_R = 1.75; FLAT = HULL_R * math.cos(math.pi / 8); FW = 2 * HULL_R * math.sin(math.pi / 8)
ARM_BASE = Vector((0.55, -1.66, -2.25))
FONT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'newmission3d', 'node_modules', 'pretendard', 'dist', 'public', 'static', 'alternative', 'Pretendard-Bold.ttf')

def foil_mat(name, color=(1.0, 0.62, 0.2), rough=(0.1, 0.32), crease=22.0, bump=0.55):
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = 1.0
    # 구김: 조각난 면들의 경계가 접힌 자국이 된다
    # 좌표를 잡음으로 휘어서 조각 모양이 규칙적으로 보이지 않게
    wn = N(nt, 'ShaderNodeTexNoise'); wn.inputs['Scale'].default_value = crease * 0.35; wn.inputs['Detail'].default_value = 2; nt.links.new(tc.outputs['Object'], wn.inputs['Vector'])
    wm = N(nt, 'ShaderNodeVectorMath', operation='SCALE'); wm.inputs['Scale'].default_value = 0.22; nt.links.new(wn.outputs['Color'], wm.inputs[0])
    wa = N(nt, 'ShaderNodeVectorMath', operation='ADD'); nt.links.new(tc.outputs['Object'], wa.inputs[0]); nt.links.new(wm.outputs['Vector'], wa.inputs[1])
    class _W: outputs = {'Object': wa.outputs['Vector']}
    tc0 = tc; tc = _W
    v1 = N(nt, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); v1.inputs['Scale'].default_value = crease; v1.inputs['Randomness'].default_value = 1.0; nt.links.new(tc.outputs['Object'], v1.inputs['Vector'])
    r1 = N(nt, 'ShaderNodeMapRange'); r1.inputs['From Max'].default_value = 0.12; nt.links.new(v1.outputs['Distance'], r1.inputs['Value'])
    v2 = N(nt, 'ShaderNodeTexVoronoi', feature='F1'); v2.inputs['Scale'].default_value = crease; nt.links.new(tc.outputs['Object'], v2.inputs['Vector'])
    ns = N(nt, 'ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = crease * 5; ns.inputs['Detail'].default_value = 5; nt.links.new(tc.outputs['Object'], ns.inputs['Vector'])
    ns2 = N(nt, 'ShaderNodeTexNoise'); ns2.inputs['Scale'].default_value = crease * 0.5; ns2.inputs['Detail'].default_value = 6; ns2.inputs['Roughness'].default_value = 0.65; nt.links.new(tc.outputs['Object'], ns2.inputs['Vector'])
    b1 = N(nt, 'ShaderNodeBump'); b1.inputs['Strength'].default_value = bump * 0.35; b1.inputs['Distance'].default_value = 0.012; nt.links.new(r1.outputs['Result'], b1.inputs['Height'])
    b2 = N(nt, 'ShaderNodeBump'); b2.inputs['Strength'].default_value = bump * 0.45; b2.inputs['Distance'].default_value = 0.02; nt.links.new(v2.outputs['Color'], b2.inputs['Height']); nt.links.new(b1.outputs['Normal'], b2.inputs['Normal'])
    b3 = N(nt, 'ShaderNodeBump'); b3.inputs['Strength'].default_value = 0.12; b3.inputs['Distance'].default_value = 0.004; nt.links.new(ns.outputs['Fac'] if 'Fac' in ns.outputs else ns.outputs[0], b3.inputs['Height']); nt.links.new(b2.outputs['Normal'], b3.inputs['Normal'])
    b4 = N(nt, 'ShaderNodeBump'); b4.inputs['Strength'].default_value = 0.6; b4.inputs['Distance'].default_value = 0.05; nt.links.new(ns2.outputs[0], b4.inputs['Height']); nt.links.new(b3.outputs['Normal'], b4.inputs['Normal'])
    nt.links.new(b4.outputs['Normal'], b.inputs['Normal'])
    rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['To Min'].default_value = rough[0]; rr.inputs['To Max'].default_value = rough[1]; nt.links.new(ns2.outputs[0], rr.inputs['Value']); nt.links.new(rr.outputs['Result'], b.inputs['Roughness'])
    return m

def paint_mat(name, color=(0.72, 0.72, 0.7), rough=0.5, lines=0.0, dirt=0.55):
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord')
    ns = N(nt, 'ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 5; ns.inputs['Detail'].default_value = 10; ns.inputs['Roughness'].default_value = 0.7; nt.links.new(tc.outputs['Object'], ns.inputs['Vector'])
    # 세로로 흐른 얼룩
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (30, 30, 1.2); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    st = N(nt, 'ShaderNodeTexNoise'); st.inputs['Scale'].default_value = 1.0; st.inputs['Detail'].default_value = 4; nt.links.new(mp.outputs['Vector'], st.inputs['Vector'])
    ao = N(nt, 'ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.12; ao.samples = 4
    aor = N(nt, 'ShaderNodeMapRange'); aor.inputs['From Min'].default_value = 0.45; aor.inputs['From Max'].default_value = 0.95; nt.links.new(ao.outputs['AO'], aor.inputs['Value'])
    m1 = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); m1.inputs['Factor'].default_value = 0.4; m1.inputs['A'].default_value = (*color, 1); nt.links.new(ns.outputs[0], m1.inputs['B'])
    str_ = N(nt, 'ShaderNodeMapRange'); str_.inputs['From Min'].default_value = 0.35; str_.inputs['From Max'].default_value = 0.75; str_.inputs['To Min'].default_value = 0.72; str_.inputs['To Max'].default_value = 1.0; nt.links.new(st.outputs[0], str_.inputs['Value'])
    m2 = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); m2.inputs['Factor'].default_value = dirt; nt.links.new(m1.outputs['Result'], m2.inputs['A']); nt.links.new(str_.outputs['Result'], m2.inputs['B'])
    m3 = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(aor.outputs['Result'], m3.inputs['Factor']); m3.inputs['A'].default_value = (0.12, 0.1, 0.08, 1); nt.links.new(m2.outputs['Result'], m3.inputs['B'])
    nt.links.new(m3.outputs['Result'], b.inputs['Base Color'])
    rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['To Min'].default_value = rough - 0.15; rr.inputs['To Max'].default_value = rough + 0.2; nt.links.new(ns.outputs[0], rr.inputs['Value']); nt.links.new(rr.outputs['Result'], b.inputs['Roughness'])
    nb = N(nt, 'ShaderNodeBump'); nb.inputs['Strength'].default_value = 0.08; nb.inputs['Distance'].default_value = 0.01; nt.links.new(ns.outputs[0], nb.inputs['Height']); last = nb
    if lines > 0:
        br = N(nt, 'ShaderNodeTexBrick'); br.inputs['Scale'].default_value = lines; br.inputs['Mortar Size'].default_value = 0.005; br.inputs['Color1'].default_value = (1, 1, 1, 1); br.inputs['Color2'].default_value = (1, 1, 1, 1); br.inputs['Mortar'].default_value = (0, 0, 0, 1); nt.links.new(tc.outputs['Object'], br.inputs['Vector'])
        bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.7; bp.inputs['Distance'].default_value = 0.004; nt.links.new(br.outputs['Color'], bp.inputs['Height']); nt.links.new(nb.outputs['Normal'], bp.inputs['Normal']); last = bp
    nt.links.new(last.outputs['Normal'], b.inputs['Normal'])
    return m

def mirror_tile_mat():
    # 방열판: 작은 거울 타일을 깐 면
    m, nt, b = new_mat('mirror_tiles'); tc = N(nt, 'ShaderNodeTexCoord')
    sep = N(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs['Vector']); cmb = N(nt, 'ShaderNodeCombineXYZ'); nt.links.new(sep.outputs['X'], cmb.inputs['X']); nt.links.new(sep.outputs['Z'], cmb.inputs['Y'])
    br = N(nt, 'ShaderNodeTexBrick'); br.offset = 0.0; br.inputs['Scale'].default_value = 16; br.inputs['Mortar Size'].default_value = 0.012; br.inputs['Brick Width'].default_value = 0.5; br.inputs['Row Height'].default_value = 0.5
    br.inputs['Color1'].default_value = (0.92, 0.93, 0.95, 1); br.inputs['Color2'].default_value = (0.8, 0.82, 0.86, 1); br.inputs['Mortar'].default_value = (0.12, 0.12, 0.12, 1); nt.links.new(cmb.outputs['Vector'], br.inputs['Vector'])
    nt.links.new(br.outputs['Color'], b.inputs['Base Color']); b.inputs['Metallic'].default_value = 1.0
    vr = N(nt, 'ShaderNodeTexVoronoi'); vr.inputs['Scale'].default_value = 8; nt.links.new(cmb.outputs['Vector'], vr.inputs['Vector'])
    rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.03; rr.inputs['To Max'].default_value = 0.14; nt.links.new(vr.outputs['Color'], rr.inputs['Value']); nt.links.new(rr.outputs['Result'], b.inputs['Roughness'])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.5; bp.inputs['Distance'].default_value = 0.003; nt.links.new(br.outputs['Fac'], bp.inputs['Height']); bp.invert = True
    # 타일마다 아주 조금씩 다른 기울기
    b2 = N(nt, 'ShaderNodeBump'); b2.inputs['Strength'].default_value = 0.04; b2.inputs['Distance'].default_value = 0.02; nt.links.new(br.outputs['Color'], b2.inputs['Height']); nt.links.new(bp.outputs['Normal'], b2.inputs['Normal']); nt.links.new(b2.outputs['Normal'], b.inputs['Normal'])
    return m

def cell_mat():
    m, nt, b = new_mat('cells'); tc = N(nt, 'ShaderNodeTexCoord'); mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 1); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    sep = N(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(mp.outputs['Vector'], sep.inputs['Vector']); cmb = N(nt, 'ShaderNodeCombineXYZ'); nt.links.new(sep.outputs['X'], cmb.inputs['X']); nt.links.new(sep.outputs['Z'], cmb.inputs['Y'])
    br = N(nt, 'ShaderNodeTexBrick'); br.offset = 0.0; br.inputs['Scale'].default_value = 5.0; br.inputs['Mortar Size'].default_value = 0.012; br.inputs['Brick Width'].default_value = 0.42; br.inputs['Row Height'].default_value = 0.84
    br.inputs['Color1'].default_value = (0.004, 0.007, 0.03, 1); br.inputs['Color2'].default_value = (0.006, 0.012, 0.045, 1); br.inputs['Mortar'].default_value = (0.35, 0.36, 0.38, 1); nt.links.new(cmb.outputs['Vector'], br.inputs['Vector'])
    nt.links.new(br.outputs['Color'], b.inputs['Base Color']); b.inputs['Metallic'].default_value = 0.55; b.inputs['Roughness'].default_value = 0.22; b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat Roughness'].default_value = 0.03
    # 셀 안의 가는 전극선
    wv = N(nt, 'ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 60; wv.bands_direction = 'Z'; nt.links.new(tc.outputs['Object'], wv.inputs['Vector'])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.05; nt.links.new(wv.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def shield_mat():
    m, nt, b = new_mat('shield'); tc = N(nt, 'ShaderNodeTexCoord')
    v = N(nt, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); v.inputs['Scale'].default_value = 34; nt.links.new(tc.outputs['Object'], v.inputs['Vector'])
    vc = N(nt, 'ShaderNodeTexVoronoi'); vc.inputs['Scale'].default_value = 34; nt.links.new(tc.outputs['Object'], vc.inputs['Vector'])
    r = N(nt, 'ShaderNodeMapRange'); r.inputs['From Max'].default_value = 0.03; nt.links.new(v.outputs['Distance'], r.inputs['Value'])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.8; bp.inputs['Distance'].default_value = 0.006; nt.links.new(r.outputs['Result'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    cr = N(nt, 'ShaderNodeMapRange'); cr.inputs['To Min'].default_value = 0.006; cr.inputs['To Max'].default_value = 0.022; nt.links.new(vc.outputs['Color'], cr.inputs['Value'])
    cm = N(nt, 'ShaderNodeCombineColor'); nt.links.new(cr.outputs['Result'], cm.inputs[0]); nt.links.new(cr.outputs['Result'], cm.inputs[1]); nt.links.new(cr.outputs['Result'], cm.inputs[2]); nt.links.new(cm.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.8
    return m

def blanket(name, center, tx, ty, nrm, w, h, seed, mat, parent, n=56):
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
    edge = (1 - (2 * u - 1) ** 6) * (1 - (2 * v - 1) ** 6)
    n1 = fbm(u * 3.1 + seed, v * 3.1 * (h / w) + seed * 0.7, 3, seed)
    n2 = np.abs(fbm(u * 9 + seed * 2, v * 9 * (h / w), 3, seed + 9) - 0.5)
    n3 = np.abs(fbm(u * 26 + seed, v * 26 * (h / w), 2, seed + 5) - 0.5)
    hh = edge * (0.02 + n1 * 0.06 - n2 * 0.045 - n3 * 0.012)
    c = np.array(center); tx = np.array(tx); ty = np.array(ty); nr = np.array(nrm)
    P = c + (u[..., None] - 0.5) * w * tx + (v[..., None] - 0.5) * h * ty + hh[..., None] * nr
    return grid_mesh(name, P, mat, parent)

def wedge(name, r0, r1, a0, a1, z, zs, seed, mat, parent, n=44):
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
    a = a0 + (a1 - a0) * u if zs > 0 else a1 - (a1 - a0) * u
    rr = r0 + (r1 / np.cos(a - (a0 + a1) / 2) - r0) * v
    edge = (1 - (2 * u - 1) ** 6) * (1 - (2 * v - 1) ** 6)
    n1 = fbm(u * 3 + seed, v * 3 + seed, 3, seed); n2 = np.abs(fbm(u * 8 + seed, v * 8, 3, seed + 4) - 0.5)
    hh = edge * (0.02 + n1 * 0.05 - n2 * 0.04)
    P = np.stack([np.cos(a) * rr, np.sin(a) * rr, z + zs * hh], -1)
    return grid_mesh(name, P, mat, parent)

def text_plate(text, w, h, parent, loc, rot, mat_fg, mat_bg):
    plate = box('plate', (w, h, 0.02), mat_bg, parent, loc, rot, bevel=0.004)
    cu = bpy.data.curves.new('txt', 'FONT'); cu.body = text; cu.font = bpy.data.fonts.load(FONT, check_existing=True); cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.size = h * 0.62; cu.extrude = 0.002
    t = bpy.data.objects.new('txt', cu); link(t, plate); t.location = (0, -h * 0.03, 0.0115); t.data.materials.append(mat_fg)
    return plate

def build_sat():
    root = empty('sat'); ext = empty('ext', root)
    golds = [foil_mat('gold0'), foil_mat('gold1', (1.0, 0.58, 0.17), (0.14, 0.4), 30, 0.5), foil_mat('gold2', (1.0, 0.66, 0.24), (0.08, 0.28), 16, 0.6), foil_mat('gold3', (0.95, 0.54, 0.16), (0.18, 0.45), 26, 0.45)]
    silver = foil_mat('silver', (0.86, 0.87, 0.9), (0.15, 0.4), 34, 0.5)
    metal = pbr('metal', (0.62, 0.64, 0.66), 1.0, 0.36); dark = pbr('darkmetal', (0.03, 0.032, 0.036), 0.9, 0.45); black = pbr('black', (0.008, 0.008, 0.01), 0.2, 0.6)
    white = paint_mat('white'); whitep = paint_mat('whitepanel', lines=1.6); tape = pbr('tape', (0.5, 0.26, 0.05), 0.9, 0.4)
    glass = pbr('lens', (0.005, 0.006, 0.01), 0.0, 0.02, **{'Coat Weight': 1.0}); cells = cell_mat()
    M = dict(golds=golds, silver=silver, metal=metal, dark=dark, black=black, white=white, whitep=whitep, tape=tape, glass=glass, cells=cells)

    # ── 뼈대와 담요
    hull = cyl('hull', HULL_R - 0.04, HULL_R - 0.04, 5.4, dark, ext, seg=8, axis='Z', caps=False); hull.rotation_euler = (0, 0, math.pi / 8)
    for k in range(8):
        a = k * math.pi / 4; nx, ny = math.cos(a), math.sin(a)
        cuts = [-2.7, -0.9, 0.9, 2.7] if k % 2 else [-2.7, -1.5, 1.5, 2.7]
        for j in range(len(cuts) - 1):
            L = cuts[j + 1] - cuts[j]; zc = (cuts[j] + cuts[j + 1]) / 2
            blanket(f'bl{k}{j}', (nx * (FLAT - 0.02), ny * (FLAT - 0.02), zc), (-ny, nx, 0), (0, 0, 1), (nx, ny, 0), FW - 0.035, L - 0.035, k * 7 + j * 3 + 1, golds[(k * 3 + j) % 4], ext)
            for pu, pv in [(-0.42, -0.45), (0.42, -0.45), (-0.42, 0.45), (0.42, 0.45), (0, 0)]:
                p = cyl('pin', 0.013, 0.013, 0.02, metal, ext, loc=(nx * (FLAT + 0.012) - ny * pu * FW, ny * (FLAT + 0.012) + nx * pu * FW, zc + pv * L), rot=(0, 0, a - math.pi / 2), seg=10)
        for z in cuts[1:-1]:
            box('seam', (FW, 0.008, 0.045), tape, ext, (nx * (FLAT + 0.003), ny * (FLAT + 0.003), z), (0, 0, a + math.pi / 2))
        ae = math.pi / 8 + k * math.pi / 4
        box('rail', (0.07, 0.035, 5.4), metal, ext, (math.cos(ae) * (HULL_R - 0.012), math.sin(ae) * (HULL_R - 0.012), 0), (0, 0, ae + math.pi / 2), bevel=0.006)
        a0 = ae + 0.014; a1 = ae + math.pi / 4 - 0.014
        wedge(f'wf{k}', 0.66, FLAT - 0.02, a0, a1, -2.7, -1, k + 40, golds[k % 4], ext)
        wedge(f'wb{k}', 0.74, FLAT - 0.02, a0, a1, 2.7, 1, k + 60, golds[(k + 2) % 4], ext)
    for z in (-2.7, -0.9, 0.9, 2.7):
        torus('ring', HULL_R * 0.99, 0.03, metal, ext, (0, 0, z), (0, 0, math.pi / 8), seg=8, rseg=8)
    # ── 창
    torus('wframe', 0.58, 0.07, metal, ext, (0, 0.05, -2.72), seg=64, rseg=16)
    for i in range(12):
        a = i * math.pi / 6; cyl('bolt', 0.016, 0.016, 0.03, dark, ext, loc=(math.cos(a) * 0.58, 0.05 + math.sin(a) * 0.58, -2.79), seg=8, axis='Z')
    cyl('tunnel', 0.52, 0.52, 0.42, metal, ext, loc=(0, 0.05, -2.5), seg=64, caps=False, axis='Z')
    gm, nt, b = new_mat('winglass'); b.inputs['Transmission Weight'].default_value = 1.0; b.inputs['Roughness'].default_value = 0.0; b.inputs['IOR'].default_value = 1.45
    cyl('glass', 0.515, 0.515, 0.03, gm, root, loc=(0, 0.05, -2.56), seg=64, axis='Z')
    glow = cyl('winglow', 0.5, 0.5, 0.01, emit('glow', (1.0, 0.93, 0.82), 6.0), root, loc=(0, 0.05, -2.36), seg=48, axis='Z')
    # ── 이름판, 방열판, 잔 부품
    pm = pbr('platefg', (0.02, 0.02, 0.022), 0.0, 0.5); pb = paint_mat('platebg', (0.66, 0.66, 0.63), 0.55, 0, 0.8)
    for s in (-1, 1):
        box('plateback', (0.08, 0.7, 2.0), metal, ext, (s * (FLAT + 0.055), 0.1, 0), bevel=0.01)
        text_plate('꿀벌1호', 1.9, 0.62, ext, (s * (FLAT + 0.105), 0.1, 0), (0, s * math.pi / 2, 0), pm, pb)
    def on_facet(o, k, u, z, lift=0.0):
        a = k * math.pi / 4; nx, ny = math.cos(a), math.sin(a); o.location = (nx * (FLAT + lift) - ny * u, ny * (FLAT + lift) + nx * u, z); o.rotation_euler = (0, 0, a - math.pi / 2); return o
    radm = mirror_tile_mat()
    for k in (1, 3):
        on_facet(box('rad', (1.0, 0.03, 2.6), radm, ext, bevel=0.004), k, 0, 0, 0.13)
        for z in (-1, 1):
            for u in (-0.3, 0.3): on_facet(cyl('st', 0.02, 0.02, 0.14, metal, ext, seg=8), k, u, z, 0.06)
    rng = np.random.RandomState(3)
    for i in range(22):
        k = [0, 4, 5, 7, 6][rng.randint(5)]; z = -2.2 + rng.rand() * 4.4; u = (rng.rand() - 0.5) * 0.9
        if k in (0, 4) and abs(z) < 1.25: continue
        on_facet(box('eq', (0.16 + rng.rand() * 0.3, 0.07 + rng.rand() * 0.12, 0.2 + rng.rand() * 0.45), silver if rng.rand() < 0.8 else golds[1], ext, bevel=0.012), k, u, z, 0.07)
    for k in (0, 2, 4, 5, 6, 7):
        for z in (-1.9, 1.7):
            h = empty('hr', ext); tube('h', (-0.28, 0.08, 0), (0.28, 0.08, 0), 0.012, metal, h); tube('h', (-0.28, 0, 0), (-0.28, 0.08, 0), 0.012, metal, h); tube('h', (0.28, 0, 0), (0.28, 0.08, 0), 0.012, metal, h)
            on_facet(h, k, 0 if k % 2 else 0.42, z, 0.02)
    def nozzle(parent, pos, d):
        o = cyl('nz', 0.022, 0.055, 0.11, dark, parent, loc=pos, seg=20, caps=False); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 1, 0)).rotation_difference(Vector(d).normalized())
        o.modifiers.new('sol', 'SOLIDIFY').thickness = 0.004; return o
    for sx in (-1, 1):
        for z in (1.6, -1.2):
            box('pod', (0.22, 0.3, 0.3), silver, ext, (sx * (FLAT + 0.12), -0.55, z), bevel=0.03)
            nozzle(ext, (sx * (FLAT + 0.28), -0.55, z), (sx, 0, 0)); nozzle(ext, (sx * (FLAT + 0.12), -0.55, z + 0.2), (0, 0, 1)); nozzle(ext, (sx * (FLAT + 0.12), -0.55, z - 0.2), (0, 0, -1)); nozzle(ext, (sx * (FLAT + 0.12), -0.75, z), (0, -1, 0))
    for i in range(6):
        k = [5, 6, 7, 2, 0, 4][i]; a = k * math.pi / 4; nx, ny = math.cos(a), math.sin(a); u0 = (rng.rand() - 0.5) * 0.9
        cu = bpy.data.curves.new('cable', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.012; sp = cu.splines.new('NURBS'); sp.points.add(9); sp.use_endpoint_u = True
        for j in range(10):
            z = -2.6 + j * 5.2 / 9; u = u0 + math.sin(j * 1.3 + i) * 0.09; sp.points[j].co = (nx * (FLAT + 0.075) - ny * u, ny * (FLAT + 0.075) + nx * u, z, 1)
        co = bpy.data.objects.new('cable', cu); link(co, ext); cu.materials.append(black)
    for p in ((0.7, FLAT, -1.6), (-0.7, FLAT, -1.6)):
        cyl('startracker', 0.06, 0.1, 0.24, black, ext, loc=(p[0], p[1] + 0.14, p[2]), rot=(0.3, 0, -0.4 if p[0] > 0 else 0.4), seg=20)
    tube('whip', (0.9, FLAT, 2.2), (1.2, FLAT + 1.3, 2.5), 0.006, metal, ext); tube('whip', (-0.9, -FLAT, 2.2), (-1.25, -FLAT - 1.1, 2.6), 0.006, metal, ext)

    # ── 접시 안테나
    db = empty('dish', ext, (0, FLAT, 0.9))
    cyl('dbase', 0.2, 0.16, 0.16, metal, db, loc=(0, 0.1, 0)); tube('mast', (0, 0.1, 0), (0, 1.05, 0), 0.04, metal, db); sphere('dj', 0.075, dark, db, (0, 0.62, 0))
    dh = empty('dishhead', db, (0, 1.05, 0))
    prof = [((i / 20) * 0.95, ((i / 20) * 0.95) ** 2 * 0.32) for i in range(21)]
    d = lathe('dishbowl', prof, paint_mat('dishw', (0.8, 0.8, 0.78), 0.45), dh); d.modifiers.new('sol', 'SOLIDIFY').thickness = 0.012
    tr = torus('drim', 0.95, 0.018, metal, dh, (0, 0.289, 0), (math.pi / 2, 0, 0))
    for i in range(3):
        a = i * 2 * math.pi / 3; tube('strut', (math.cos(a) * 0.9, 0.27, math.sin(a) * 0.9), (0, 0.8, 0), 0.011, metal, dh)
    cyl('feed', 0.08, 0.05, 0.16, dark, dh, loc=(0, 0.78, 0))

    # ── 도킹구와 귀환선
    cyl('dockport', 0.62, 0.62, 0.5, metal, ext, loc=(0, 0, 2.95), axis='Z', seg=48); torus('dockring', 0.66, 0.05, dark, ext, (0, 0, 3.2))
    cap = empty('capsule', root, (0, 0, 3.22), (math.pi / 2, 0, 0))  # 캡슐의 축(Y)을 +Z로
    pr = [(0.0, 0), (0.5, 0), (0.56, 0.06), (0.6, 0.3), (1.28, 1.75), (1.32, 1.9), (1.32, 2.7), (1.25, 2.82), (1.0, 2.98), (0.5, 3.1), (0.0, 3.13)]
    lathe('capbody', pr[:8], whitep, cap); lathe('heatshield', pr[7:], shield_mat(), cap)
    for y in (1.93, 2.66): cyl('band', 1.326, 1.326, 0.06, black, cap, loc=(0, y, 0), seg=64, caps=False)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        w = cyl('capwin', 0.11, 0.11, 0.02, glass, cap, loc=(math.cos(a) * 0.925, 1.0, math.sin(a) * 0.925), seg=24); w.rotation_mode = 'QUATERNION'; w.rotation_quaternion = Vector((0, 1, 0)).rotation_difference(Vector((math.cos(a), 0.47, math.sin(a))).normalized())
        torus('capwinframe', 0.12, 0.016, metal, w, (0, 0.012, 0), (math.pi / 2, 0, 0), seg=28, rseg=8)
        a2 = i * math.pi / 2; box('rcs', (0.3, 0.5, 0.14), white, cap, (math.cos(a2) * 1.37, 2.3, math.sin(a2) * 1.37), (0, -a2 + math.pi / 2, 0), bevel=0.04)

    for i in range(12):
        a = i * math.pi / 6; box('latch', (0.07, 0.12, 0.05), dark, cap, (math.cos(a) * 0.6, 0.1, math.sin(a) * 0.6), (0, -a, 0), bevel=0.008)
    for i in range(24):
        a = i * math.pi / 12; cyl('capbolt', 0.012, 0.012, 0.02, metal, cap, loc=(math.cos(a) * 1.325, 1.82, math.sin(a) * 1.325), seg=8, axis='X' if abs(math.cos(a)) > 0.7 else 'Z')
    # 끝판 둘레의 뼈대 고리와 버팀대
    for z, r in ((-2.74, 1.2), (2.74, 1.15)):
        torus('capring', r, 0.022, metal, ext, (0, 0, z), seg=48, rseg=8)
        for i in range(8):
            a = math.pi / 8 + i * math.pi / 4; tube('capstrut', (math.cos(a) * 0.62, math.sin(a) * 0.62 + (0.05 if z < 0 else 0), z), (math.cos(a) * (HULL_R - 0.03), math.sin(a) * (HULL_R - 0.03), z), 0.018, metal, ext, seg=8)
    # ── 날개
    wings = {}
    for s in (-1, 1):
        hz = -2.98 if s < 0 else -3.14
        for y in (0.25, -0.25): tube('wst', (s * 1.45, y, -2.7), (s * 1.9, 0, hz), 0.03, metal, ext)
        tube('wst', (s * FLAT, 0, -2.2), (s * 1.9, 0, hz), 0.035, metal, ext)
        hinge = empty('hinge' + ('L' if s < 0 else 'R'), root, (s * 1.9, 0, hz)); cyl('hj', 0.09, 0.09, 0.22, dark, hinge)
        roll = empty('roll', hinge); tube('boom', (0, 0, 0), (s * 0.95, 0, 0), 0.045, metal, roll); cyl('bj', 0.075, 0.075, 0.16, dark, roll, loc=(s * 0.5, 0, 0), axis='X')
        panels = []
        for i in range(5):
            pg = empty('panel', roll, (s * (0.95 + 0.76 + i * 1.56), 0, 0))
            box('pfront', (1.5, 0.008, 2.4), cells, pg, (0, 0.012, 0)); box('pback', (1.5, 0.016, 2.4), golds[2], pg, (0, -0.004, 0))
            for z in (-1.2, 0, 1.2): box('pf', (1.5, 0.04, 0.03), metal, pg, (0, 0, z))
            for x in (-0.75, 0.75): box('pf', (0.03, 0.04, 2.4), metal, pg, (x, 0, 0))
            for z in (-0.8, 0.8): cyl('ph', 0.025, 0.025, 0.1, dark, pg, loc=(-s * 0.78, 0, z), axis='Z', seg=12)
            panels.append(pg)
        wings['L' if s < 0 else 'R'] = dict(hinge=hinge, roll=roll, panels=panels, s=s)

    # ── 렌즈 팔
    arm = empty('arm', root); cyl('armbase', 0.2, 0.16, 0.12, metal, arm, loc=ARM_BASE + Vector((0, 0.04, 0))); sphere('j0', 0.11, dark, arm, ARM_BASE)
    ringm = emit('ring', (1.0, 0.62, 0.08), 12.0)
    A = dict(arm=arm, white=white, gold=golds[0], dark=dark, black=black, metal=metal, glass=glass, ringm=ringm, parts=[])
    return dict(root=root, ext=ext, wings=wings, capsule=cap, glow=glow, dish=db, dishhead=dh, M=M, A=A)

def set_wing(S, w, roll=0.0, fold=0.0, panels=None):
    W = S['wings'][w]; W['hinge'].rotation_euler = (0, W['s'] * fold * math.pi, 0); W['roll'].rotation_euler = (roll, 0, 0)
    for i, p in enumerate(W['panels']): p.rotation_euler = ((panels[i] if panels else 0), 0, 0)

def set_arm(S, h, lookat, ring=1.0, pole=(0.6, -1, -0.4)):
    A = S['A']
    for o in A['parts']: bpy.data.objects.remove(o, do_unlink=True)
    A['parts'] = []; P = A['parts']
    B = ARM_BASE.copy(); W = Vector(h); L1 = L2 = 1.75; d = W - B; dl = d.length
    if dl > L1 + L2 - 0.02: dl = L1 + L2 - 0.02; W = B + d.normalized() * dl
    dn = d.normalized(); a = (L1 * L1 - L2 * L2 + dl * dl) / (2 * dl); hh = math.sqrt(max(L1 * L1 - a * a, 0))
    pv = Vector(pole); pv = (pv - dn * pv.dot(dn)).normalized(); E = B + dn * a + pv * hh
    for (p, q) in ((B, E), (E, W)):
        P.append(tube('seg', p, q, 0.055, A['white'], A['arm'], seg=20))
        for t in (0.25, 0.7): c = p + (q - p) * t; P.append(tube('collar', c - (q - p).normalized() * 0.08, c + (q - p).normalized() * 0.08, 0.064, A['gold'], A['arm'], seg=20))
    P.append(sphere('j1', 0.095, A['dark'], A['arm'], E)); P.append(sphere('j2', 0.085, A['dark'], A['arm'], W))
    head = empty('head', A['arm'], W); P.append(head); f = (Vector(lookat) - W).normalized(); head.rotation_mode = 'QUATERNION'; head.rotation_quaternion = aim_quat(f)
    P.append(box('hbox', (0.26, 0.22, 0.3), A['white'], head, (0, 0, -0.22), bevel=0.035))
    P.append(cyl('hbarrel', 0.125, 0.125, 0.16, A['dark'], head, loc=(0, 0, -0.43), axis='Z', seg=40))
    P.append(cyl('hhood', 0.118, 0.108, 0.05, A['black'], head, loc=(0, 0, -0.52), axis='Z', seg=40, caps=False))
    ln = sphere('lens', 0.15, A['glass'], head, (0, 0, -0.39), (0.7, 0.7, 0.75), 40); P.append(ln)
    P.append(torus('ringlight', 0.155, 0.016, A['ringm'], head, (0, 0, -0.505), seg=64)); P.append(torus('ringhouse', 0.155, 0.03, A['dark'], head, (0, 0, -0.485), seg=64))
    A['ringm'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.2 + ring * 14
    P.append(box('hsensor', (0.06, 0.05, 0.12), A['black'], head, (0.1, 0.14, -0.2), bevel=0.01))
