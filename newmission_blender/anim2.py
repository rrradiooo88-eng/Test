# 10초 장면: 금빛이 창 안의 나무에 닿고, 머리가 창을 들여다본다
# 사용: python anim2.py 가로 세로 샘플 시작 끝 [건너뛰기]
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector, Quaternion
from nm.common import *
from nm import space, sat2

W, H, SPP, F0, F1 = (int(a) for a in sys.argv[1:6]); STEP = int(sys.argv[6]) if len(sys.argv) > 6 else 1; NF = 240
reset(); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.03
sc.cycles.max_bounces = 6; sc.cycles.glossy_bounces = 4; sc.cycles.transmission_bounces = 6; sc.cycles.transparent_max_bounces = 12; sc.cycles.sample_clamp_indirect = 8; sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.use_persistent_data = True
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = -0.2
cd = bpy.data.cameras.new('cam'); cam = link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.05; cd.clip_end = 400000; cd.sensor_width = 36
def fov(v): cd.lens = 18 / (math.tan(math.radians(v) / 2) * W / H)
sd = (-0.5, 0.55, -0.67); space.build_space(sd, (0.3, -0.2, 0.93), spin=2.35 + 3.14)
S = sat2.build_sat2(); ZF = sat2.RINGS[0][0]
# 창 유리는 얇은 판처럼(안이 일그러지지 않게)
S['dome'].data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Thin Wall'].default_value = True
# ── 창 안의 나무(스캔 모델)
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(A, 'tree_small_02', 'tree_small_02.gltf'))
new = [o for o in bpy.data.objects if o not in before]; holder = empty('tree', S['root'])
for o in new:
    if o.parent is None: o.parent = holder
k = 0.32; holder.scale = (k, k, k); holder.rotation_euler = (-math.pi / 2, 2.2, 0); holder.location = (-0.12, -0.72, ZF + 0.85)
for o in bpy.data.objects:
    if o.name.startswith(('roomshell', 'roomback')): o.data.materials.clear(); o.data.materials.append(S['M']['fabric'])
# 방 안의 등은 약하게, 금빛은 창밖에서
for o in bpy.data.objects:
    if o.type == 'LIGHT' and o.name.startswith('roomlight'): o.data.energy = 9; room_light = o; o.visible_camera = False; o.visible_transmission = False; o.visible_glossy = False
gl = bpy.data.lights.new('gold', 'SPOT'); gl.color = (1.0, 0.66, 0.26); gl.spot_size = 0.5; gl.spot_blend = 0.6; gl.shadow_soft_size = 0.08; gl.energy = 0
go = link(bpy.data.objects.new('gold', gl), S['root']); go.location = (-2.2, 2.6, ZF - 4.2); go.rotation_mode = 'QUATERNION'; go.rotation_quaternion = aim_quat(Vector((0.05, 0.05, ZF + 0.9)) - go.location)
sm = lambda t: max(0.0, min(1.0, t)) ** 2 * (3 - 2 * max(0.0, min(1.0, t)))
seg = lambda f, a, b: sm((f - a) / (b - a))
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'anim2'); os.makedirs(out, exist_ok=True)
last_head = None
for f in range(F0, F1, STEP):
    t = f / (NF - 1)
    # 카메라: 멀리서 창으로 다가간다
    a = seg(f, 0, 150); b = seg(f, 130, 239)
    cp = Vector((-6.2, 2.6, -10.5)).lerp(Vector((-2.3, 0.9, -6.3)), a).lerp(Vector((-1.55, 0.55, -5.6)), b)
    tg = Vector((0.4, 0.5, -1.2)).lerp(Vector((0.1, 0.25, ZF)), a).lerp(Vector((0.05, 0.12, ZF + 0.3)), b)
    look(cam, cp, tg); fov(38 - 8 * a - 1 * b)
    cd.dof.use_dof = True; cd.dof.focus_distance = (Vector((0, 0, ZF + 0.6)) - cp).length; cd.dof.aperture_fstop = 8 - 4.5 * b
    # 날개: 금박 면을 창 쪽으로 기울인다 → 금빛이 든다
    g = seg(f, 70, 150); fe = 0.55 - 0.75 * g; sat2.set_blades(S, 0.0, (fe, fe, fe, fe)); gl.energy = 26000 * g; room_light.data.energy = 9 - 6 * g
    # 머리: 위에서 지구 쪽을 보다가 내려와 창 안을 들여다본다
    hk = seg(f, 120, 205); hp = Vector((0.0, 3.3, -1.9)).lerp(Vector((-0.15, 0.88, -3.6)), hk); hl = Vector((-3.0, 3.2, -9.0)).lerp(Vector((0.05, -0.1, ZF + 0.4)), sm(hk * 1.3))
    key = (round(hk, 4))
    if key != last_head: sat2.set_head(S, tuple(hp), tuple(hl), 0.5 - 0.3 * hk, 0.6 + 0.9 * seg(f, 190, 230), pole=(0, 1, 0.6)); last_head = key
    sc.cycles.seed = f; sc.render.filepath = os.path.join(out, 'f_%04d.png' % f)
    t0 = time.time(); bpy.ops.render.render(write_still=True); print('FRAME', f, round(time.time() - t0, 1), flush=True)
