# 10초 장면(새 모델): 보조 유닛이 날아와 창 곁에 뜨고, 머리가 내려와 창 안의 꽃나무를 들여다본다
# 사용: python anim3.py 가로 세로 샘플 시작 끝 [건너뛰기]
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from nm.common import *
from nm import space, sat3, drone2, mats

W, H, SPP, F0, F1 = (int(a) for a in sys.argv[1:6]); STEP = int(sys.argv[6]) if len(sys.argv) > 6 else 1; NF = 240
reset(); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.03
sc.cycles.max_bounces = 6; sc.cycles.glossy_bounces = 4; sc.cycles.transmission_bounces = 6; sc.cycles.transparent_max_bounces = 12; sc.cycles.sample_clamp_indirect = 8; sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.use_persistent_data = True
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = -0.35
cd = bpy.data.cameras.new('cam'); cam = link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.05; cd.clip_end = 400000; cd.sensor_width = 36
def fov(v): cd.lens = 18 / (math.tan(math.radians(v) / 2) * W / H)
sd = (-0.5, 0.55, -0.67); space.build_space(sd, (0.3, -0.2, 0.93), spin=2.35 + 3.14)
S = sat3.build_sat3(3); ZF = sat3.RINGS[0][0]
for o in bpy.data.objects:
    if o.type == 'LIGHT' and o.name.startswith('roomlight'): o.data.energy = 14; room_light = o; o.visible_camera = False; o.visible_transmission = False; o.visible_glossy = False
# 금박에 비칠 넓은 빛(지구 쪽과 해 쪽): 우주의 검은 배경만 비치면 금박이 죽는다
def panel(pos, size, energy, col):
    l = bpy.data.lights.new('fill', 'AREA'); l.size = size; l.energy = energy; l.color = col; o = link(bpy.data.objects.new('fill', l)); o.location = pos; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim_quat(Vector((0, 0, -0.5)) - Vector(pos)); o.visible_camera = False; return o
panel((-14, 9, -16), 18, 6000, (1.0, 0.95, 0.88)); panel((9, -7, 16), 22, 4000, (0.55, 0.7, 1.0)); panel((14, 6, -8), 14, 2500, (1.0, 0.9, 0.8)); panel((-16, -5, -2), 16, 3000, (1.0, 0.93, 0.85))
# 창으로 드는 금빛
gl = bpy.data.lights.new('gold', 'SPOT'); gl.color = (1.0, 0.7, 0.32); gl.spot_size = 0.5; gl.spot_blend = 0.6; gl.shadow_soft_size = 0.08; gl.energy = 0
go = link(bpy.data.objects.new('gold', gl), S['root']); go.location = (-2.2, 2.6, ZF - 4.2); go.rotation_mode = 'QUATERNION'; go.rotation_quaternion = aim_quat(Vector((0.05, 0.05, ZF + 0.9)) - go.location)
# 보조 유닛
D = drone2.build_drone2(mats.drone_materials(), 3); dr = D['root']; dr.scale = (0.62, 0.62, 0.62); dr.rotation_mode = 'QUATERNION'
sm = lambda t: max(0.0, min(1.0, t)) ** 2 * (3 - 2 * max(0.0, min(1.0, t)))
seg = lambda f, a, b: sm((f - a) / (b - a))
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'anim3'); os.makedirs(out, exist_ok=True)
last_head = None
for f in range(F0, F1, STEP):
    a = seg(f, 0, 150); b = seg(f, 130, 239)
    cp = Vector((-7.6, 3.4, -12.5)).lerp(Vector((-5.6, 1.8, -8.2)), a).lerp(Vector((-5.0, 1.0, -6.7)), b)
    tg = Vector((0.2, 1.2, -1.2)).lerp(Vector((0.0, 0.5, ZF)), a).lerp(Vector((0.0, 0.35, ZF - 1.0)), b)
    look(cam, cp, tg); fov(40 - 6 * a + 2 * b)
    cd.dof.use_dof = True; cd.dof.focus_distance = (Vector((0, 0.3, ZF - 0.8)) - cp).length; cd.dof.aperture_fstop = 8 - 3.5 * b
    g = seg(f, 70, 150); fe = 0.55 - 0.75 * g; sat3.set_blades(S, 0.2, (fe, fe, fe, fe)); gl.energy = 30000 * g; room_light.data.energy = 14 - 6 * g
    # 머리: 위에서 먼 곳을 보다가 내려와 창 안을 들여다본다
    hk = seg(f, 110, 205); hp = Vector((-0.3, 4.6, -2.4)).lerp(Vector((0.0, 0.62, -5.0)), hk); hl = Vector((-3.0, 4.4, -9.0)).lerp(Vector((0.0, -0.15, ZF + 0.5)), sm(hk * 1.3))
    key = round(hk, 4)
    if key != last_head: sat3.set_head(S, tuple(hp), tuple(hl), 0.0, pole=(0, 1, 0.5), head_scale=1.9, link_len=2.85); last_head = key
    # 보조 유닛: 오른쪽 뒤에서 날아와 창 아래 오른쪽에 뜬다(살짝 흔들린다)
    dk = seg(f, 10, 150); dp = Vector((6.5, -2.2, 0.5)).lerp(Vector((1.7, -0.75, -3.75)), dk) + Vector((0, 0.06 * math.sin(f * 0.11), 0.03 * math.sin(f * 0.07)))
    dl = Vector((0.0, 0.0, ZF - 2.0)).lerp(Vector((0.0, 0.1, ZF)), dk); dr.location = dp; dr.rotation_quaternion = aim_quat(dl - dp)
    sc.cycles.seed = f; sc.render.filepath = os.path.join(out, 'f_%04d.png' % f)
    t0 = time.time(); bpy.ops.render.render(write_still=True); print('FRAME', f, round(time.time() - t0, 1), flush=True)
