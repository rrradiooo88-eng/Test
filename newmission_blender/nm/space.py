# 지구, 해, 별
import bpy, bmesh, math, os
from mathutils import Vector, Matrix
from .common import *

TEX = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'newmission3d', 'tex')
ER = 6371.0

def build_space(sun_dir=(0.6, 0.6, 0.3), earth_dir=(0, 0, -1), dist=42164.0, spin=0.0, sun_strength=7.0, stars=1.0):
    sd = Vector(sun_dir).normalized(); ed = Vector(earth_dir).normalized()
    # ── 해
    sl = bpy.data.lights.new('sun', 'SUN'); sl.energy = sun_strength; sl.angle = math.radians(0.6); sl.color = (1.0, 0.96, 0.9)
    so = link(bpy.data.objects.new('sun', sl)); so.rotation_mode = 'QUATERNION'; so.rotation_quaternion = aim_quat(-sd)
    # 눈에 보이는 해(금속에 비치는 반짝임도 여기서 나온다)
    sm = emit('sundisc', (1.0, 0.95, 0.88), 6000.0); so2 = sphere('sundisc', 700.0, sm, None, sd * 150000.0, seg=24)
    so2.visible_diffuse = False; so2.visible_shadow = False
    # ── 지구
    bm = bmesh.new(); bm.loops.layers.uv.new('UVMap'); bmesh.ops.create_uvsphere(bm, u_segments=192, v_segments=96, radius=ER, calc_uvs=True)
    m, nt, b = new_mat('earth'); tc = N(nt, 'ShaderNodeTexCoord')
    def tex(f, cs='sRGB'):
        n = N(nt, 'ShaderNodeTexImage'); n.image = image(os.path.join(TEX, f), cs); nt.links.new(tc.outputs['UV'], n.inputs['Vector']); return n
    day = tex('earth_atmos_2048.jpg'); cl = tex('earth_clouds.jpg', 'Non-Color'); ni = tex('earth_lights.jpg'); sp = tex('earth_specular_2048.jpg', 'Non-Color')
    clr = N(nt, 'ShaderNodeValToRGB'); clr.color_ramp.elements[0].position = 0.06; clr.color_ramp.elements[1].position = 0.8; nt.links.new(cl.outputs['Color'], clr.inputs['Fac'])
    mix = N(nt, 'ShaderNodeMix', data_type='RGBA'); nt.links.new(clr.outputs['Color'], mix.inputs['Factor']); nt.links.new(day.outputs['Color'], mix.inputs['A']); mix.inputs['B'].default_value = (0.95, 0.95, 0.95, 1)
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    # 바다는 매끈하게
    rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.85; rr.inputs['To Max'].default_value = 0.32; nt.links.new(sp.outputs['Color'], rr.inputs['Value'])
    rmix = N(nt, 'ShaderNodeMix'); nt.links.new(clr.outputs['Color'], rmix.inputs['Factor']); nt.links.new(rr.outputs['Result'], rmix.inputs['A']); rmix.inputs['B'].default_value = 0.9; nt.links.new(rmix.outputs['Result'], b.inputs['Roughness'])
    # 밤쪽 도시 불빛
    geo = N(nt, 'ShaderNodeNewGeometry'); dot = N(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); dot.inputs[1].default_value = sd; nt.links.new(geo.outputs['Normal'], dot.inputs[0])
    nr = N(nt, 'ShaderNodeMapRange'); nr.inputs['From Min'].default_value = -0.12; nr.inputs['From Max'].default_value = 0.05; nr.inputs['To Min'].default_value = 1; nr.inputs['To Max'].default_value = 0; nt.links.new(dot.outputs['Value'], nr.inputs['Value'])
    nm_ = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(nr.outputs['Result'], nm_.inputs[0]); nm_.inputs[1].default_value = 0.18
    ncol = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); ncol.inputs['Factor'].default_value = 1; nt.links.new(ni.outputs['Color'], ncol.inputs['A']); ncol.inputs['B'].default_value = (1, 0.75, 0.42, 1)
    nt.links.new(ncol.outputs['Result'], b.inputs['Emission Color']); nt.links.new(nm_.outputs['Value'], b.inputs['Emission Strength'])
    earth = obj_from_bm(bm, 'earth', m); earth.location = ed * dist
    # 극축을 Y로 세우고 경도 돌리기
    earth.matrix_world = Matrix.Translation(ed * dist) @ Matrix.Rotation(0.18, 4, 'Z') @ Matrix.Rotation(0.25, 4, 'X') @ Matrix.Rotation(spin, 4, 'Y') @ Matrix.Rotation(-math.pi / 2, 4, 'X')
    # ── 대기(가장자리의 푸른 띠, 해를 등지면 붉은 실)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=128, v_segments=64, radius=ER * 1.011)
    am, nt, b = new_mat('atmo'); nt.nodes.remove(b); out = nt.nodes['Material Output']
    lw = N(nt, 'ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.12
    ramp = N(nt, 'ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = 0.35; ramp.color_ramp.elements[1].position = 1.0; nt.links.new(lw.outputs['Facing'], ramp.inputs['Fac'])
    geo = N(nt, 'ShaderNodeNewGeometry'); dot = N(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); dot.inputs[1].default_value = sd; nt.links.new(geo.outputs['Normal'], dot.inputs[0])
    lit = N(nt, 'ShaderNodeMapRange'); lit.inputs['From Min'].default_value = -0.3; lit.inputs['From Max'].default_value = 0.15; nt.links.new(dot.outputs['Value'], lit.inputs['Value'])
    cr = N(nt, 'ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.38; cr.color_ramp.elements[0].color = (1, 0.16, 0.03, 1); cr.color_ramp.elements[1].position = 0.62; cr.color_ramp.elements[1].color = (0.25, 0.5, 1, 1)
    cmap = N(nt, 'ShaderNodeMapRange'); cmap.inputs['From Min'].default_value = -0.5; cmap.inputs['From Max'].default_value = 0.5; nt.links.new(dot.outputs['Value'], cmap.inputs['Value']); nt.links.new(cmap.outputs['Result'], cr.inputs['Fac'])
    fac = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(ramp.outputs['Color'], fac.inputs[0]); nt.links.new(lit.outputs['Result'], fac.inputs[1])
    em = N(nt, 'ShaderNodeEmission'); em.inputs['Strength'].default_value = 4.0; nt.links.new(cr.outputs['Color'], em.inputs['Color'])
    tr = N(nt, 'ShaderNodeBsdfTransparent'); ms = N(nt, 'ShaderNodeMixShader'); nt.links.new(fac.outputs['Value'], ms.inputs['Fac']); nt.links.new(tr.outputs['BSDF'], ms.inputs[1]); nt.links.new(em.outputs['Emission'], ms.inputs[2]); nt.links.new(ms.outputs['Shader'], out.inputs['Surface'])
    atmo = obj_from_bm(bm, 'atmo', am); atmo.location = earth.location; atmo.visible_shadow = False
    # ── 별
    w = bpy.data.worlds.new('space'); bpy.context.scene.world = w; w.use_nodes = True; nt = w.node_tree
    bg = nt.nodes['Background']; tc = N(nt, 'ShaderNodeTexCoord'); vor = N(nt, 'ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = 190
    nt.links.new(tc.outputs['Generated'], vor.inputs['Vector'])
    r1 = N(nt, 'ShaderNodeMapRange'); r1.inputs['From Min'].default_value = 0.0; r1.inputs['From Max'].default_value = 0.045; r1.inputs['To Min'].default_value = 1; r1.inputs['To Max'].default_value = 0; nt.links.new(vor.outputs['Distance'], r1.inputs['Value'])
    pw = N(nt, 'ShaderNodeMath', operation='POWER'); nt.links.new(r1.outputs['Result'], pw.inputs[0]); pw.inputs[1].default_value = 3
    br = N(nt, 'ShaderNodeMath', operation='POWER'); nt.links.new(vor.outputs['Color'], br.inputs[0]); br.inputs[1].default_value = 9
    mu = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(pw.outputs['Value'], mu.inputs[0]); nt.links.new(br.outputs['Value'], mu.inputs[1])
    mu2 = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(mu.outputs['Value'], mu2.inputs[0]); mu2.inputs[1].default_value = 260.0 * stars
    nt.links.new(mu2.outputs['Value'], bg.inputs['Strength']); bg.inputs['Color'].default_value = (1, 0.96, 0.9, 1)
    return dict(sun=so, earth=earth, atmo=atmo)
