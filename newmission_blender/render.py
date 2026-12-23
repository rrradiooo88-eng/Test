# 사용: python render.py 화면이름 [가로 세로 샘플]
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from nm.common import *
from nm import space, sat

name = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 1280; H = int(sys.argv[3]) if len(sys.argv) > 3 else 720; SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 96
reset(); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.02
sc.cycles.max_bounces = 6; sc.cycles.glossy_bounces = 5; sc.cycles.transparent_max_bounces = 8; sc.cycles.sample_clamp_indirect = 8; sc.cycles.caustics_reflective = False
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.threads_mode = 'AUTO'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
cd = bpy.data.cameras.new('cam'); cam = link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.05; cd.clip_end = 200000; cd.sensor_width = 36

def fov(v): cd.sensor_width = 36; cd.lens = 18 / (math.tan(math.radians(v) / 2) * W / H)
def shot_ext_hero():
    sd = (0.8, 0.35, 0.5); space.build_space(sd, (-0.42, 0.1, -0.9), spin=4.3)
    S = sat.build_sat(); sat.set_wing(S, 'L', 0.15); sat.set_wing(S, 'R', 0.15); sat.set_arm(S, (0.55, -3.5, -3.3), (0.55, -3.5, -30), 0.6)
    look(cam, (8.5, 2.6, 7.5), (0.6, 0.1, -2.2)); fov(26); sc.view_settings.exposure = -0.6
def shot_ext_peek():
    sd = (-0.8, 0.45, -0.4); space.build_space(sd, (0.5, -0.2, 0.84), spin=2.2)
    S = sat.build_sat(); sat.set_wing(S, 'L', 0.4); sat.set_wing(S, 'R', 0.4); sat.set_arm(S, (0.25, -0.1, -3.75), (0, 0.1, 0), 1.0)
    look(cam, (-2.6, 0.5, -6.2), (0.2, 0, -2.9)); fov(30); sc.view_settings.exposure = -0.6
    cd.dof.use_dof = True; cd.dof.focus_distance = 3.6; cd.dof.aperture_fstop = 4
globals()['shot_' + name]()
sc.render.filepath = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', name + '.png')
if '--save' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', name + '.blend'))
t = time.time(); bpy.ops.render.render(write_still=True); print('RENDER_SEC', round(time.time() - t, 1))
