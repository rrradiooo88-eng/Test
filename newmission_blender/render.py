# 사용: python render.py 화면이름 [가로 세로 샘플]
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from nm.common import *
from nm import space, sat, sat2, drone

name = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 1280; H = int(sys.argv[3]) if len(sys.argv) > 3 else 720; SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 96
reset(); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.02
sc.cycles.max_bounces = 6; sc.cycles.glossy_bounces = 5; sc.cycles.transparent_max_bounces = 8; sc.cycles.sample_clamp_indirect = 8; sc.cycles.caustics_reflective = False
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.threads_mode = 'AUTO'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
cd = bpy.data.cameras.new('cam'); cam = link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.05; cd.clip_end = 400000; cd.sensor_width = 36

def fov(v): cd.sensor_width = 36; cd.lens = 18 / (math.tan(math.radians(v) / 2) * W / H)
def post():
    return
def _post_unused():
    # 밝은 곳의 빛 번짐
    try:
        ng = bpy.data.node_groups.new('comp', 'CompositorNodeTree'); sc.compositing_node_group = ng
        ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        rl = ng.nodes.new('CompositorNodeRLayers'); gl = ng.nodes.new('CompositorNodeGlare'); out = ng.nodes.new('NodeGroupOutput')
        for k, v in (('Type', 'Bloom'), ('Threshold', 1.2), ('Strength', 0.35), ('Size', 0.6), ('Saturation', 1.0)):
            try: gl.inputs[k].default_value = v
            except Exception as e: print('glare', k, e)
        ng.links.new(rl.outputs['Image'], gl.inputs['Image']); ng.links.new(gl.outputs['Image'], out.inputs[0])
    except Exception as e: print('POST_FAIL', e)
def shot_ext_hero():
    sd = (0.55, 0.5, 0.67); space.build_space(sd, (-0.3, -0.12, -0.95), spin=SPIN)
    S = sat.build_sat(); sat.set_wing(S, 'L', 0.6); sat.set_wing(S, 'R', 0.6); sat.set_arm(S, (0.9, -3.3, -3.4), (0.9, -3.6, -30), 0.7)
    look(cam, (8.2, 3.4, 12.0), (1.0, -0.2, -2.0)); fov(36); sc.view_settings.exposure = -0.4; post()
def shot_ext_peek():
    sd = (-0.75, 0.5, -0.45); space.build_space(sd, (0.5, -0.2, 0.84), spin=SPIN)
    S = sat.build_sat(); sat.set_wing(S, 'L', -0.5); sat.set_wing(S, 'R', -0.5); sat.set_arm(S, (0.3, -0.05, -3.85), (0, 0.1, 0), 1.0)
    look(cam, (-3.6, 0.9, -7.6), (0.1, 0, -2.9)); fov(30); sc.view_settings.exposure = -0.4; post()
    cd.dof.use_dof = True; cd.dof.focus_distance = 5.2; cd.dof.aperture_fstop = 5.6
def shot_earthtest():
    space.build_space((0.3, 0.3, 0.9), (0, 0, -1), spin=SPIN); look(cam, (0, 0, 0), (0, 0, -1)); fov(22); sc.view_settings.exposure = -0.4
def shot_eclipse():
    sd = (0.17, 0.04, -1); space.build_space(sd, (0.02, 0.01, -1), spin=SPIN, dist=33000, stars=0.6)
    S = sat.build_sat(); sat.set_wing(S, 'L', -1.25); sat.set_wing(S, 'R', -1.25); sat.set_arm(S, (0.9, -3.3, -3.4), (0.9, -3.6, -30), 1.0)
    look(cam, (3.5, 1.2, 15), (1.2, 0.2, -3)); fov(24); sc.view_settings.exposure = 1.6
def studio(key=600, tgt=(0, 0, 0), size=14):
    # 디자인 확인용 무대: 사진 스튜디오 조명 배경 + 큰 부드러운 조명
    A = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets', 'brown_photostudio_02', 'brown_photostudio_02.hdr')
    w = bpy.data.worlds.new('studio'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']
    if os.path.exists(A):
        env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(A); tcn = nt.nodes.new('ShaderNodeTexCoord'); mpn = nt.nodes.new('ShaderNodeMapping'); mpn.inputs['Rotation'].default_value = (math.pi / 2, 0, 0.6)
        nt.links.new(tcn.outputs['Generated'], mpn.inputs['Vector']); nt.links.new(mpn.outputs['Vector'], env.inputs['Vector'])
        # 카메라에는 어두운 배경, 물체에는 스튜디오 빛
        lp = nt.nodes.new('ShaderNodeLightPath'); mixn = nt.nodes.new('ShaderNodeMix'); mixn.data_type = 'RGBA'; mixn.inputs['B'].default_value = (0.012, 0.013, 0.016, 1)
        nt.links.new(lp.outputs['Is Camera Ray'], mixn.inputs['Factor']); nt.links.new(env.outputs['Color'], mixn.inputs['A']); nt.links.new(mixn.outputs['Result'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.55
    else: bg.inputs['Color'].default_value = (0.012, 0.013, 0.016, 1)
    bm = bmesh_floor(size)
    def area(loc, energy, sz, col=(1, 1, 1)):
        l = bpy.data.lights.new('a', 'AREA'); l.energy = energy; l.size = sz; l.color = col; o = link(bpy.data.objects.new('a', l)); o.location = loc; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim_quat(Vector(tgt) - Vector(loc)); return o
    s = size / 14
    area((-5 * s, 6 * s, -6 * s), key, 6 * s); area((7 * s, 3 * s, -3 * s), key * 0.25, 5 * s); area((2 * s, 5 * s, 7 * s), key * 0.6, 4 * s)
def bmesh_floor(size):
    import bmesh as _b
    m, nt, b = new_mat('floor'); b.inputs['Base Color'].default_value = (0.02, 0.022, 0.026, 1); b.inputs['Roughness'].default_value = 0.6
    g = _b.new(); _b.ops.create_grid(g, x_segments=1, y_segments=1, size=size * 3); o = obj_from_bm(g, 'floor', m, None, (0, FLOOR_Y, 0), (math.pi / 2, 0, 0), smooth=False); return o
FLOOR_Y = -1.0
def shot_d_drone():
    global FLOOR_Y; FLOOR_Y = -1.25; studio(260, size=5)
    D = drone.build_drone(1.0, 'hover'); look(cam, (-1.7, 0.45, -2.6), (0.0, -0.02, 0)); fov(32); sc.view_settings.exposure = 0.0
    cd.dof.use_dof = True; cd.dof.focus_distance = 2.5; cd.dof.aperture_fstop = 8
def shot_d_head():
    global FLOOR_Y; FLOOR_Y = -0.56; studio(90, size=4)
    S2 = sat2.build_sat2(); S2['root'].location = (0, 200, 0)   # 몸체는 화면 밖으로
    for i, (x, v, ry) in enumerate(((-1.0, 0.25, 0.45), (0.0, 0.5, 0.12), (1.0, 0.0, -0.5))):
        r = empty('h%d' % i, None, (x, 0, 0), (0, ry, 0)); sat2.build_head(r, S2['M'], v)
    look(cam, (0.0, 0.5, -3.6), (0, -0.05, 0)); fov(28); sc.view_settings.exposure = 0.0
def shot_d_body():
    sd = (-0.55, 0.5, -0.67); space.build_space(sd, (0.35, -0.15, 0.92), spin=SPIN + 3.14)
    S = sat2.build_sat2(); sat2.set_blades(S, 0.0, (0.5, 0.5, 0.5, 0.5)); sat2.set_head(S, (0.0, 3.0, -1.9), (-3.0, 3.2, -9.0), 0.5, 1.0)
    look(cam, (-7.5, 3.0, -11.5), (0.6, 0.6, 0.6)); fov(40); sc.view_settings.exposure = -0.4
def shot_d_body_close():
    sd = (-0.55, 0.5, -0.67); space.build_space(sd, (0.35, -0.15, 0.92), spin=SPIN + 3.14)
    S = sat2.build_sat2(); sat2.set_blades(S, 0.0, (0.5, 0.5, 0.5, 0.5)); sat2.set_head(S, (0.0, 3.0, -1.9), (-3.0, 3.2, -9.0), 0.5, 1.0)
    look(cam, (-3.6, 2.4, -6.4), (0.0, 1.1, -1.2)); fov(34); sc.view_settings.exposure = -0.4
def shot_proof_tree():
    # 스캔 에셋 시험: 실제 나무 모델 + 과일 + 창으로 드는 금빛
    A = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
    bpy.ops.import_scene.gltf(filepath=os.path.join(A, 'tree_small_02', 'tree_small_02.gltf'))
    objs = [o for o in bpy.context.selected_objects]; import mathutils
    mn = mathutils.Vector((1e9,) * 3); mx = mathutils.Vector((-1e9,) * 3)
    for o in objs:
        if o.type == 'MESH':
            for c in o.bound_box:
                w = o.matrix_world @ mathutils.Vector(c); mn = mathutils.Vector(map(min, mn, w)); mx = mathutils.Vector(map(max, mx, w))
    print('TREE_BOUNDS', mn, mx)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']
    env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(os.path.join(A, 'brown_photostudio_02', 'brown_photostudio_02.hdr')); nt.links.new(env.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.12
    sl = bpy.data.lights.new('gold', 'SPOT'); sl.energy = 9000; sl.color = (1.0, 0.72, 0.38); sl.spot_size = 0.7; sl.spot_blend = 0.5; sl.shadow_soft_size = 0.05
    so = link(bpy.data.objects.new('gold', sl)); ctr = (mn + mx) / 2; top = mathutils.Vector((ctr.x, ctr.y, mx.z))
    so.location = ctr + mathutils.Vector((-3.0, -4.0, 2.0)); so.rotation_mode = 'QUATERNION'; so.rotation_quaternion = (top - mathutils.Vector((0, 0, (mx.z - mn.z) * 0.3)) - so.location).to_track_quat('-Z', 'Y')
    tgt = mathutils.Vector((ctr.x, ctr.y, mn.z + (mx.z - mn.z) * 0.72)); cp = tgt + mathutils.Vector((0.9, -1.6, 0.15)) * ((mx.z - mn.z) / 3.0)
    cam.location = cp; cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = (tgt - cp).to_track_quat('-Z', 'Z'); fov(26); sc.view_settings.exposure = 0.3
    cd.dof.use_dof = True; cd.dof.focus_distance = (tgt - cp).length; cd.dof.aperture_fstop = 2.8
SPIN = float(os.environ.get('SPIN', '2.35'))
globals()['shot_' + name]()
sc.render.filepath = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', name + '.png')
if '--save' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', name + '.blend'))
t = time.time(); bpy.ops.render.render(write_still=True); print('RENDER_SEC', round(time.time() - t, 1))
