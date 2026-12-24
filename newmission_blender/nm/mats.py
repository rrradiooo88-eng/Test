# 머리(2판) 재질과 제품 촬영식 무대
# 원칙: 색은 어둡게 눌러 잡고(흰 칠도 0.6 안쪽), 거칠기는 반드시 얼룩지게, 틈새엔 때·모서리엔 닳음
import bpy, math, os
from mathutils import Vector
from .common import *
from .sat import foil_mat

ASSETS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets')

def _noise(nt, tc, scale, detail=6, rough=0.6, coord='Object'):
    n = N(nt, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    nt.links.new(tc.outputs[coord], n.inputs['Vector']); return n
def _range(nt, src, lo, hi, a=0.0, b=1.0):
    # 블렌더 잡음은 0.35~0.65에 몰려 있으므로 그 안에서 범위를 잡아 편다
    m = N(nt, 'ShaderNodeMapRange'); m.inputs['From Min'].default_value = lo; m.inputs['From Max'].default_value = hi; m.inputs['To Min'].default_value = a; m.inputs['To Max'].default_value = b
    nt.links.new(src, m.inputs['Value']); return m
def _img(nt, vec, asset, kind, cs, scale):
    d = os.path.join(ASSETS, asset); f = [x for x in os.listdir(d) if x.startswith(kind + '.')] if os.path.isdir(d) else []
    if not f: return None
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3; nt.links.new(vec, mp.inputs['Vector'])
    n = N(nt, 'ShaderNodeTexImage'); n.image = image(os.path.join(d, f[0]), cs); n.projection = 'BOX'; n.projection_blend = 0.3; nt.links.new(mp.outputs['Vector'], n.inputs['Vector']); return n

def metal(name, base=(0.36, 0.362, 0.366), rough=(0.32, 0.55), grime=0.75, wear=0.5, scan='metal_plate_02', scan_scale=3.0, bump=0.35, ao_dist=0.03):
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord'); b.inputs['Metallic'].default_value = 1.0
    broad = _range(nt, _noise(nt, tc, 9, 8).outputs[0], 0.42, 0.62); fine = _range(nt, _noise(nt, tc, 70, 5).outputs[0], 0.5, 0.66)
    # 틈새 때(주변 차폐)와 모서리 닳음(뾰족함)
    ao = N(nt, 'ShaderNodeAmbientOcclusion'); ao.samples = 6; ao.inputs['Distance'].default_value = ao_dist; cav = _range(nt, ao.outputs['AO'], 0.35, 0.92)
    geo = N(nt, 'ShaderNodeNewGeometry'); edge = _range(nt, geo.outputs['Pointiness'], 0.52, 0.62)
    col = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); col.inputs['Factor'].default_value = 0.35; col.inputs['A'].default_value = (*base, 1)
    v = N(nt, 'ShaderNodeCombineColor'); nt.links.new(broad.outputs['Result'], v.inputs[0]); nt.links.new(broad.outputs['Result'], v.inputs[1]); nt.links.new(broad.outputs['Result'], v.inputs[2]); nt.links.new(v.outputs[0], col.inputs['B'])
    g = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(cav.outputs['Result'], g.inputs['Factor']); g.inputs['A'].default_value = (base[0] * (1 - grime) * 0.5, base[1] * (1 - grime) * 0.48, base[2] * (1 - grime) * 0.44, 1); nt.links.new(col.outputs['Result'], g.inputs['B'])
    e = N(nt, 'ShaderNodeMix', data_type='RGBA'); ef = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); ef.inputs[1].default_value = wear; nt.links.new(edge.outputs['Result'], ef.inputs[0]); nt.links.new(ef.outputs[0], e.inputs['Factor']); nt.links.new(g.outputs['Result'], e.inputs['A']); e.inputs['B'].default_value = (min(1, base[0] * 1.5), min(1, base[1] * 1.5), min(1, base[2] * 1.5), 1)
    nt.links.new(e.outputs['Result'], b.inputs['Base Color'])
    # 거칠기: 넓은 얼룩 + 스캔한 긁힘
    r0 = _range(nt, broad.outputs['Result'], 0, 1, rough[0], rough[1]); last_r = r0.outputs['Result']
    si = _img(nt, tc.outputs['Object'], scan, 'Rough', 'Non-Color', scan_scale)
    if si:
        mixr = N(nt, 'ShaderNodeMix'); mixr.inputs['Factor'].default_value = 0.45; nt.links.new(last_r, mixr.inputs['A']); sr = _range(nt, si.outputs['Color'], 0.1, 0.9, rough[0] * 0.8, rough[1] * 1.15); nt.links.new(sr.outputs['Result'], mixr.inputs['B']); last_r = mixr.outputs['Result']
    # 때 낀 곳은 더 거칠게
    rg = N(nt, 'ShaderNodeMix'); nt.links.new(cav.outputs['Result'], rg.inputs['Factor']); rg.inputs['A'].default_value = min(0.9, rough[1] + 0.2); nt.links.new(last_r, rg.inputs['B']); nt.links.new(rg.outputs['Result'], b.inputs['Roughness'])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.06; bp.inputs['Distance'].default_value = 0.002; nt.links.new(fine.outputs['Result'], bp.inputs['Height']); last = bp.outputs['Normal']
    ni = _img(nt, tc.outputs['Object'], scan, 'nor_gl', 'Non-Color', scan_scale)
    if ni:
        nm_ = N(nt, 'ShaderNodeNormalMap'); nm_.inputs['Strength'].default_value = bump; nt.links.new(ni.outputs['Color'], nm_.inputs['Color'])
        b2 = N(nt, 'ShaderNodeBump'); b2.inputs['Strength'].default_value = 0.05; b2.inputs['Distance'].default_value = 0.002; nt.links.new(fine.outputs['Result'], b2.inputs['Height']); nt.links.new(nm_.outputs['Normal'], b2.inputs['Normal']); last = b2.outputs['Normal']
    nt.links.new(last, b.inputs['Normal'])
    return m

def fabric(name='cover'):
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord')
    broad = _range(nt, _noise(nt, tc, 7, 6).outputs[0], 0.4, 0.64); base = (0.40, 0.40, 0.385)
    ao = N(nt, 'ShaderNodeAmbientOcclusion'); ao.samples = 6; ao.inputs['Distance'].default_value = 0.035; cav = _range(nt, ao.outputs['AO'], 0.4, 0.95)
    c1 = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(broad.outputs['Result'], c1.inputs['Factor']); c1.inputs['A'].default_value = (base[0] * 0.86, base[1] * 0.86, base[2] * 0.84, 1); c1.inputs['B'].default_value = (*base, 1)
    c2 = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(cav.outputs['Result'], c2.inputs['Factor']); c2.inputs['A'].default_value = (0.2, 0.19, 0.175, 1); nt.links.new(c1.outputs['Result'], c2.inputs['B'])
    nt.links.new(c2.outputs['Result'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.82; b.inputs['Sheen Weight'].default_value = 0.35; b.inputs['Sheen Roughness'].default_value = 0.45
    # 직조 결(스캔) + 립스톱 격자
    ni = _img(nt, tc.outputs['Object'], 'terlenka', 'nor_gl', 'Non-Color', 14.0); last = None
    if ni:
        nm_ = N(nt, 'ShaderNodeNormalMap'); nm_.inputs['Strength'].default_value = 1.1; nt.links.new(ni.outputs['Color'], nm_.inputs['Color']); last = nm_.outputs['Normal']
    br = N(nt, 'ShaderNodeTexBrick'); br.offset = 0.0; br.inputs['Scale'].default_value = 70; br.inputs['Mortar Size'].default_value = 0.03; br.inputs['Brick Width'].default_value = 0.5; br.inputs['Row Height'].default_value = 0.5; nt.links.new(tc.outputs['Object'], br.inputs['Vector'])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.18; bp.inputs['Distance'].default_value = 0.0008; nt.links.new(br.outputs['Fac'], bp.inputs['Height'])
    if last: nt.links.new(last, bp.inputs['Normal'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def cells(name='cells'):
    # 태양전지: 판의 로컬 XY에 칸 무늬
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord')
    br = N(nt, 'ShaderNodeTexBrick'); br.offset = 0.0; br.inputs['Scale'].default_value = 1.0; br.inputs['Mortar Size'].default_value = 0.0012; br.inputs['Brick Width'].default_value = 0.0705; br.inputs['Row Height'].default_value = 0.0765
    br.inputs['Color1'].default_value = (0.004, 0.007, 0.028, 1); br.inputs['Color2'].default_value = (0.006, 0.011, 0.04, 1); br.inputs['Mortar'].default_value = (0.16, 0.17, 0.2, 1)
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Location'].default_value = (0.2825, 0.153, 0); nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], br.inputs['Vector'])
    fine = N(nt, 'ShaderNodeTexBrick'); fine.offset = 0.0; fine.inputs['Scale'].default_value = 1.0; fine.inputs['Mortar Size'].default_value = 0.00025; fine.inputs['Brick Width'].default_value = 0.0705 / 3; fine.inputs['Row Height'].default_value = 0.0765 / 2
    fine.inputs['Color1'].default_value = (1, 1, 1, 1); fine.inputs['Color2'].default_value = (1, 1, 1, 1); fine.inputs['Mortar'].default_value = (2.2, 2.2, 2.4, 1); nt.links.new(mp.outputs['Vector'], fine.inputs['Vector'])
    mx = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mx.inputs['Factor'].default_value = 1.0; nt.links.new(br.outputs['Color'], mx.inputs['A']); nt.links.new(fine.outputs['Color'], mx.inputs['B']); nt.links.new(mx.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = 0.15; b.inputs['Coat Weight'].default_value = 0.5; b.inputs['Coat Roughness'].default_value = 0.12; b.inputs['Specular IOR Level'].default_value = 0.35
    rn = _range(nt, _noise(nt, tc, 12, 5).outputs[0], 0.42, 0.62, 0.3, 0.45); nt.links.new(rn.outputs['Result'], b.inputs['Roughness'])
    return m

def glass(name='lensglass'):
    m, nt, b = new_mat(name)
    b.inputs['Base Color'].default_value = (1, 1, 1, 1); b.inputs['Transmission Weight'].default_value = 1.0; b.inputs['Roughness'].default_value = 0.0; b.inputs['IOR'].default_value = 1.52
    # 반사 방지 코팅의 보랏빛
    b.inputs['Thin Film Thickness'].default_value = 0.0
    b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat Roughness'].default_value = 0.0; b.inputs['Coat Tint'].default_value = (0.6, 0.42, 1.0, 1); b.inputs['Coat IOR'].default_value = 1.9
    return m

def barrel(name='barrel'):
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord'); b.inputs['Base Color'].default_value = (0.012, 0.012, 0.014, 1); b.inputs['Metallic'].default_value = 0.5
    sep = N(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs['Vector']); s = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); s.inputs[1].default_value = 2600; nt.links.new(sep.outputs['Y'], s.inputs[0])
    sn = N(nt, 'ShaderNodeMath', operation='SINE'); nt.links.new(s.outputs[0], sn.inputs[0]); bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.5; bp.inputs['Distance'].default_value = 0.0006; nt.links.new(sn.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    rn = _range(nt, _noise(nt, tc, 40, 4).outputs[0], 0.42, 0.62, 0.32, 0.5); nt.links.new(rn.outputs['Result'], b.inputs['Roughness'])
    return m

def paint_white(name='paint', base=(0.52, 0.52, 0.5), chip=0.5):
    # 흰 칠: 색은 눌러 잡고, 얼룩·흘러내린 때·칠 벗겨진 자리(밑의 금속)를 넣는다
    m, nt, b = new_mat(name); tc = N(nt, 'ShaderNodeTexCoord')
    broad = _range(nt, _noise(nt, tc, 4.5, 8, 0.65).outputs[0], 0.42, 0.62); mid = _range(nt, _noise(nt, tc, 16, 6).outputs[0], 0.44, 0.6); fine = _range(nt, _noise(nt, tc, 110, 4).outputs[0], 0.5, 0.66)
    # 세로로 흐른 때
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (26, 1.6, 26); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    st = N(nt, 'ShaderNodeTexNoise'); st.inputs['Scale'].default_value = 1.0; st.inputs['Detail'].default_value = 5; nt.links.new(mp.outputs['Vector'], st.inputs['Vector']); streak = _range(nt, st.outputs[0], 0.5, 0.64)
    ao = N(nt, 'ShaderNodeAmbientOcclusion'); ao.samples = 6; ao.inputs['Distance'].default_value = 0.05; cav = _range(nt, ao.outputs['AO'], 0.45, 0.93)
    c1 = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(broad.outputs['Result'], c1.inputs['Factor']); c1.inputs['A'].default_value = (base[0] * 0.8, base[1] * 0.79, base[2] * 0.75, 1); c1.inputs['B'].default_value = (*base, 1)
    c2 = N(nt, 'ShaderNodeMix', data_type='RGBA'); sf = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); sf.inputs[1].default_value = 0.4; nt.links.new(streak.outputs['Result'], sf.inputs[0]); nt.links.new(sf.outputs[0], c2.inputs['Factor']); nt.links.new(c1.outputs['Result'], c2.inputs['A']); c2.inputs['B'].default_value = (0.2, 0.15, 0.1, 1)
    c3 = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(cav.outputs['Result'], c3.inputs['Factor']); c3.inputs['A'].default_value = (0.1, 0.085, 0.07, 1); nt.links.new(c2.outputs['Result'], c3.inputs['B'])
    # 칠 벗겨짐: 좁은 범위의 잡음 문턱
    cn = _noise(nt, tc, 7.5, 9, 0.72); chipm = _range(nt, cn.outputs[0], 0.635 - 0.02 * chip, 0.65 - 0.02 * chip)
    c4 = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(chipm.outputs['Result'], c4.inputs['Factor']); nt.links.new(c3.outputs['Result'], c4.inputs['A']); c4.inputs['B'].default_value = (0.3, 0.3, 0.31, 1)
    nt.links.new(c4.outputs['Result'], b.inputs['Base Color']); nt.links.new(chipm.outputs['Result'], b.inputs['Metallic'])
    r0 = _range(nt, mid.outputs['Result'], 0, 1, 0.38, 0.6); rm = N(nt, 'ShaderNodeMix'); nt.links.new(chipm.outputs['Result'], rm.inputs['Factor']); nt.links.new(r0.outputs['Result'], rm.inputs['A']); rm.inputs['B'].default_value = 0.3; nt.links.new(rm.outputs['Result'], b.inputs['Roughness'])
    b.inputs['Coat Weight'].default_value = 0.15; b.inputs['Coat Roughness'].default_value = 0.3
    # 칠 두께만큼의 턱 + 잔 요철
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.35; bp.inputs['Distance'].default_value = 0.004; bp.invert = True; nt.links.new(chipm.outputs['Result'], bp.inputs['Height'])
    b2 = N(nt, 'ShaderNodeBump'); b2.inputs['Strength'].default_value = 0.04; b2.inputs['Distance'].default_value = 0.003; nt.links.new(fine.outputs['Result'], b2.inputs['Height']); nt.links.new(bp.outputs['Normal'], b2.inputs['Normal']); nt.links.new(b2.outputs['Normal'], b.inputs['Normal'])
    return m

def drone_materials():
    return dict(paint=paint_white(), metal=metal('dmetal', (0.3, 0.302, 0.306), (0.3, 0.52), 0.7, 0.5, scan_scale=2.0, ao_dist=0.05), polished=metal('dpolished', (0.45, 0.452, 0.458), (0.14, 0.3), 0.6, 0.3, scan_scale=2.0, bump=0.15, ao_dist=0.03),
        dark=metal('ddark', (0.05, 0.052, 0.056), (0.35, 0.55), 0.5, 0.6, scan_scale=2.0, bump=0.2, ao_dist=0.05), black=pbr('dblack', (0.01, 0.01, 0.012), 0.3, 0.5), groove=pbr('groove', (0.03, 0.028, 0.026), 0.4, 0.6),
        barrel=barrel('dbarrel'), glass=glass('dglass'), iris=pbr('diris', (0.003, 0.003, 0.004), 0.6, 0.25), led=emit('dled', (1.0, 0.45, 0.06), 22.0), glow=emit('dglow', (1.0, 0.4, 0.08), 6.0),
        cells=cells('dcells'), text=pbr('dtext', (0.08, 0.08, 0.085), 0.0, 0.6), orange=pbr('dorange', (0.5, 0.26, 0.04), 0.0, 0.55))

def head_materials():
    return dict(
        housing=metal('housing'), face=metal('face', (0.5, 0.502, 0.506), (0.34, 0.55), 0.2, 0.3, ao_dist=0.006), polished=metal('polished', (0.42, 0.423, 0.428), (0.16, 0.32), 0.6, 0.3, bump=0.15),
        dark=metal('dark', (0.06, 0.062, 0.066), (0.35, 0.55), 0.5, 0.6, bump=0.2), black=pbr('black', (0.012, 0.012, 0.014), 0.3, 0.5),
        barrel=barrel(), glass=glass(), iris=pbr('iris', (0.003, 0.003, 0.004), 0.6, 0.25), ring=emit('ring', (1.0, 0.6, 0.12), 2.2), led=emit('led', (1.0, 0.5, 0.08), 18.0),
        cells=cells(), gold=foil_mat('visorgold', (1.0, 0.62, 0.2), (0.1, 0.3), 46, 0.5), fabric=fabric(),
        cord=pbr('cord', (0.16, 0.16, 0.165), 0.0, 0.8), buckle=pbr('buckle', (0.6, 0.6, 0.58), 0.0, 0.45), stitch=pbr('stitch', (0.42, 0.42, 0.4), 0.0, 0.85),
        cable=pbr('cable', (0.035, 0.035, 0.038), 0.0, 0.55), kapton=pbr('kapton', (0.32, 0.17, 0.03), 0.8, 0.35))

def product_studio(sc, ctr, rad, exposure=0.0, floor_y=None):
    # 어두운 배경 + 큰 주광 판 + 좁은 테두리광 둘 + 약한 채움. 금속에 비칠 판을 일부러 둔다
    w = bpy.data.worlds.new('studio'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.02, 0.022, 0.027, 1); bg.inputs['Strength'].default_value = 0.6
    sc.view_settings.exposure = exposure
    def area(az, el, dist, sx, sy, energy, col=(1, 1, 1)):
        d = Vector((math.sin(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el))))
        l = bpy.data.lights.new('soft', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx * rad; l.size_y = sy * rad; l.energy = energy * rad * rad; l.color = col
        o = link(bpy.data.objects.new('soft', l)); o.location = ctr + d * dist * rad; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim_quat(ctr - o.location); return o
    area(-55, 48, 3.0, 3.2, 2.4, 150)          # 주광: 왼쪽 위 앞의 큰 판
    area(70, 12, 3.2, 0.7, 3.6, 60)           # 오른쪽 세로 띠(금속 모서리의 밝은 줄)
    area(-150, 30, 3.0, 0.8, 3.2, 120)         # 뒤 왼쪽 테두리광
    area(150, 42, 3.2, 1.6, 1.6, 70)          # 뒤 오른쪽 위 테두리광
    area(10, -25, 3.4, 4.0, 1.4, 8)           # 아래 앞의 약한 채움
    area(-20, 6, 3.4, 2.4, 1.6, 85)           # 앞 낮은 판: 차양 그늘 속 앞판을 밝히고 렌즈 유리에 비친다
    area(30, 34, 3.0, 0.5, 0.5, 30)           # 렌즈에 맺히는 작은 반짝임
    # 배경 천(바닥에서 뒤로 휘어 올라가는 어두운 면)
    import bmesh
    bm = bmesh.new(); n = 24; R = rad * 9; pts = []
    for i in range(n + 1):
        t = i / n
        if t < 0.5: y = 0.0; z = -R * 0.4 + t * 2 * R * 0.9
        else:
            a = (t - 0.5) * 2 * math.pi / 2; y = R * 0.5 * (1 - math.cos(a)); z = R * 0.5 + R * 0.5 * math.sin(a)
        pts.append((y, z))
    rows = [[bm.verts.new((x, p[0], p[1])) for x in (-R, R)] for p in pts]
    for i in range(n): bm.faces.new((rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]))
    m, nt, b = new_mat('backdrop'); b.inputs['Base Color'].default_value = (0.022, 0.025, 0.031, 1); b.inputs['Roughness'].default_value = 0.6
    o = obj_from_bm(bm, 'backdrop', m, None, (ctr.x, (ctr.y - rad * 0.86) if floor_y is None else floor_y, ctr.z))
    return o
