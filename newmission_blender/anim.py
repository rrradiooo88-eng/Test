# 짧은 영상: 풍차 날개가 박자에 맞춰 까딱이는 외부 컷
# 사용: python anim.py 가로 세로 샘플 시작프레임 끝프레임
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from nm.common import *
from nm import space, sat2

W, H, SPP, F0, F1 = (int(a) for a in sys.argv[1:6]); FPS = 24; NF = 144
reset(); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.03
sc.cycles.max_bounces = 5; sc.cycles.glossy_bounces = 4; sc.cycles.transparent_max_bounces = 8; sc.cycles.sample_clamp_indirect = 8; sc.cycles.caustics_reflective = False
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.use_persistent_data = True; sc.cycles.seed = 0
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = -0.4
cd = bpy.data.cameras.new('cam'); cam = link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.05; cd.clip_end = 400000; cd.sensor_width = 36
cd.lens = 18 / (math.tan(math.radians(38) / 2) * W / H)
sd = (-0.55, 0.5, -0.67); space.build_space(sd, (0.35, -0.15, 0.92), spin=2.35 + 3.14)
S = sat2.build_sat2(); sat2.set_head(S, (0.0, 3.0, -1.9), (-3.0, 3.2, -9.0), 0.5, 1.0)
head = S['head']['root']; q0 = head.rotation_quaternion.copy()
sm = lambda t: max(0.0, min(1.0, t)) ** 2 * (3 - 2 * max(0.0, min(1.0, t)))
BEAT = 15.0   # 프레임(분당 96박)
HITS = [0, 1, 2, 2.5, 3]   # 번쩍. 번쩍. 번쩍번쩍. 번쩍.
def flick(f):
    v = 0.0
    for bar in range(-1, 4):
        for h in HITS:
            t = (f - 12 - (bar * 4 + h) * BEAT)
            if t >= 0: v = max(v, math.exp(-t / 2.6) * min(1.0, t / 1.5 + 0.35))
    return v
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'anim'); os.makedirs(out, exist_ok=True)
for f in range(F0, F1):
    t = f / (NF - 1); k = flick(f)
    # 카메라: 천천히 다가가며 살짝 돈다
    cp = Vector((-7.6, 3.1, -11.6)).lerp(Vector((-5.4, 2.3, -10.6)), sm(t)); look(cam, cp, Vector((0.6, 0.8, 0.4)).lerp(Vector((0.3, 0.9, 0.0)), sm(t)))
    # 날개: 박자마다 까딱
    base = 0.5; sat2.set_blades(S, 0.0, (base + 0.75 * k, base - 0.75 * k, base + 0.75 * k, base - 0.75 * k))
    # 머리: 지구 쪽을 보다가 카메라 쪽으로 돌아본다
    tq = aim_quat(cp - head.location); head.rotation_quaternion = q0.slerp(tq, sm((t - 0.45) / 0.3)) @ Quaternion((0, 0, 1), 0.12 * k)
    sc.cycles.seed = f
    sc.render.filepath = os.path.join(out, 'f_%04d.png' % f)
    t0 = time.time(); bpy.ops.render.render(write_still=True); print('FRAME', f, round(time.time() - t0, 1), flush=True)
