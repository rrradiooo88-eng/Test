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
SPIN = float(os.environ.get('SPIN', '2.35'))
globals()['shot_' + name]()
sc.render.filepath = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', name + '.png')
if '--save' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', name + '.blend'))
t = time.time(); bpy.ops.render.render(write_still=True); print('RENDER_SEC', round(time.time() - t, 1))
