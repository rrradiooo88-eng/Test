# 단계 점검 도구: 여섯 방향 시트, 원본 그림과의 윤곽 비교
# 사용: python vfl.py head <단계 1|2|3> <clay|shaded> [fit]
import sys, os, math, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw
from scipy import ndimage
from nm.common import *
from nm import head2, drone2, sat3, mats

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out', 'vfl'); os.makedirs(OUT, exist_ok=True)
what, stage, mode = sys.argv[1], int(sys.argv[2]), sys.argv[3]; FIT = 'fit' in sys.argv
reset(); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'None'
cd = bpy.data.cameras.new('cam'); cam = link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.01; cd.clip_end = 100

if what == 'head':
    M = mats.head_materials(); A = head2.build_head2(M, None, 0.0, stage)
elif what == 'drone':
    M = mats.drone_materials(); A = drone2.build_drone2(M, stage)
else:
    A = sat3.build_sat3(stage); sat3.set_head(A, (-0.75, 4.35, -2.2), (-4.5, 3.2, -9.0)); sat3.set_blades(A, -0.28, (0.25, -0.2, 0.3, -0.15))
meshes = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE')]
bpy.context.view_layer.update()
mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c); mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
ctr = (mn + mx) / 2; rad = (mx - mn).length / 2
if what == 'body': ctr = Vector((-0.2, 1.75, -0.3)); rad = 4.7
print('BOUNDS', [round(v, 3) for v in mn], [round(v, 3) for v in mx])

# ── 찰흙 재질
def clay_mat():
    m, nt, b = new_mat('clay'); b.inputs['Roughness'].default_value = 0.58; b.inputs['Specular IOR Level'].default_value = 0.35
    ao = N(nt, 'ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = max(0.03, rad * 0.25)
    mr = N(nt, 'ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.38; nt.links.new(ao.outputs['AO'], mr.inputs['Value'])
    vm = N(nt, 'ShaderNodeVectorMath', operation='SCALE'); vm.inputs[0].default_value = (0.58, 0.56, 0.53); nt.links.new(mr.outputs['Result'], vm.inputs['Scale']); nt.links.new(vm.outputs['Vector'], b.inputs['Base Color'])
    return m
if mode == 'clay':
    cm = clay_mat()
    for o in meshes:
        o.data.materials.clear(); o.data.materials.append(cm)

# ── 무대
def studio(world=(0.17, 0.19, 0.22), strength=0.85):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (*world, 1); bg.inputs['Strength'].default_value = strength
    def area(az, el, dist, size, energy, col):
        d = Vector((math.sin(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el))))
        l = bpy.data.lights.new('a', 'AREA'); l.energy = max(5.0, energy * rad * rad); l.size = size * rad; l.color = col
        o = link(bpy.data.objects.new('a', l)); o.location = ctr + d * dist * rad; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim_quat(ctr - o.location)
    area(-42, 40, 2.6, 1.4, 42 * 9, (1.0, 0.97, 0.92)); area(55, 22, 2.8, 2.2, 18 * 9, (0.86, 0.92, 1.0)); area(-155, 38, 2.6, 1.6, 28 * 9, (0.98, 0.99, 1.0))
if mode == 'clay': studio()
BACK = None
if mode != 'clay': BACK = mats.product_studio(sc, ctr, rad, 0.0, mn.y - (0.0 if what == 'head' else rad * 0.25))
if mode != 'clay' and what == 'body':
    # 우주 배경: 화면에는 어두운 남색, 금박에 비치는 것은 촬영실 조명 사진
    bpy.data.objects.remove(BACK, do_unlink=True); BACK = None
    nt = sc.world.node_tree; out = nt.nodes['World Output']; bg = nt.nodes['Background']
    env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = image(os.path.join(HERE, 'assets', 'brown_photostudio_02', 'brown_photostudio_02.hdr'), 'Linear Rec.709')
    b2 = nt.nodes.new('ShaderNodeBackground'); b2.inputs['Strength'].default_value = 0.32; nt.links.new(env.outputs['Color'], b2.inputs['Color'])
    bg.inputs['Color'].default_value = (0.006, 0.007, 0.012, 1); bg.inputs['Strength'].default_value = 1.0
    lp = nt.nodes.new('ShaderNodeLightPath'); mx_ = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(lp.outputs['Is Camera Ray'], mx_.inputs['Fac']); nt.links.new(b2.outputs['Background'], mx_.inputs[1]); nt.links.new(bg.outputs['Background'], mx_.inputs[2]); nt.links.new(mx_.outputs['Shader'], out.inputs['Surface'])

def set_cam(d, lens=85.0, margin=1.25, ortho=False, look_at=None, r=None):
    d = Vector(d).normalized(); r = r or rad; c = look_at or ctr
    cd.type = 'ORTHO' if ortho else 'PERSP'; cd.lens = lens; cd.sensor_width = 36
    if ortho: cd.ortho_scale = 2 * r * margin; dist = 10 * r
    else: dist = r * margin / math.tan(math.atan(18 / lens) * min(1.0, sc.render.resolution_y / sc.render.resolution_x))
    up = (0, 1, 0) if abs(d.y) < 0.95 else (0, 0, 1)
    cam.location = c + d * dist; cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = aim_quat(c - cam.location, up)

def render(path, w, h, spp, transparent=False):
    sc.render.resolution_x = w; sc.render.resolution_y = h; sc.cycles.samples = spp; sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = path
    bpy.ops.render.render(write_still=True)

VIEWS = [('앞 비스듬히', (-0.55, 0.3, -0.75)), ('뒤 비스듬히', (0.6, 0.3, 0.75)), ('위', (0, 1, 0.001)), ('앞', (0, 0, -1)), ('옆', (-1, 0, 0)), ('뒤', (0, 0, 1))]
def sheet(tag, tw=640, th=480, spp=24):
    tiles = []
    for i, (label, d) in enumerate(VIEWS):
        sc.render.resolution_x = tw; sc.render.resolution_y = th
        set_cam(d, 85.0, 1.18, ortho=(i >= 2)); p = os.path.join(OUT, f'_t{i}.png'); render(p, tw, th, spp); tiles.append(Image.open(p).convert('RGB'))
    S = Image.new('RGB', (tw * 3, th * 2))
    for i, t in enumerate(tiles): S.paste(t, ((i % 3) * tw, (i // 3) * th))
    S.save(os.path.join(OUT, f'{what}_s{stage}_{tag}_6view.jpg'), quality=90)
    for i in range(6): os.remove(os.path.join(OUT, f'_t{i}.png'))

# ── 원본 그림과 윤곽 비교
REF = os.path.join(HERE, 'ref', what + '_L.png')
def ref_mask():
    im = Image.open(REF).convert('RGB'); a = np.asarray(im).astype(np.float32); Hh, Ww = a.shape[:2]
    # 배경: 위에서 아래로 변하는 어두운 회청색. 가장자리 띠에서 행마다 추정
    edge = (np.concatenate([a[:, :12], a[:, -12:]], 1).mean(1) if what == 'head' else a[:, -14:].mean(1))          # (H,3)
    lum = a.mean(2); bl = edge.mean(1)[:, None]
    diff = np.abs(a - edge[:, None, :]).sum(2)
    # 물체: 배경과 색이 다른 곳. 다만 맨 아래 띠에서는 배경보다 밝은 곳만(바닥 그림자 제외)
    m = diff > 34; cut = int(Hh * 0.9)
    if what == 'head': m[cut:] = (lum[cut:] - bl[cut:]) > 14
    else: m = diff > 46; m[:, :int(Ww * 0.03)] = False; m[int(Hh * 0.86):, :int(Ww * 0.33)] = False
    m = ndimage.binary_opening(m, iterations=1); m = ndimage.binary_closing(m, iterations=4); m = ndimage.binary_fill_holes(m)
    lab, n = ndimage.label(m); sizes = ndimage.sum(m, lab, range(1, n + 1)); m = lab == (1 + int(np.argmax(sizes)))
    return im, ndimage.binary_fill_holes(m)
def core(m, r):
    # 반지름 r보다 가는 것(날개, 글자, 선)을 걷어 낸다
    er = ndimage.distance_transform_edt(m) > r; return ndimage.distance_transform_edt(~er) <= r
def body_ref_mask():
    im = Image.open(REF).convert('RGB'); a = np.asarray(im).astype(np.float32); lum = a.mean(2); sat = a.max(2) - a.min(2)
    m = (sat > 55) & (lum > 55) & (a[..., 0] > a[..., 2] + 40); m = ndimage.binary_opening(m, iterations=1); m = ndimage.binary_closing(m, iterations=14)
    m = core(m, 38); lab, n = ndimage.label(m); sizes = ndimage.sum(m, lab, range(1, n + 1)); keep = [i + 1 for i in range(n) if sizes[i] > 0.05 * sizes.max()]
    return im, ndimage.binary_fill_holes(np.isin(lab, keep))
def bbox(m):
    ys, xs = np.where(m); return xs.min(), ys.min(), xs.max(), ys.max()
def align(rm, target_shape, tb):
    # 렌더 윤곽을 원본 윤곽의 테두리 상자에 맞춰 옮기고 키운다
    x0, y0, x1, y1 = bbox(rm); crop = Image.fromarray((rm[y0:y1 + 1, x0:x1 + 1] * 255).astype(np.uint8))
    tw, th = tb[2] - tb[0] + 1, tb[3] - tb[1] + 1; s = min(tw / crop.width, th / crop.height)
    nw, nh = max(1, round(crop.width * s)), max(1, round(crop.height * s)); crop = crop.resize((nw, nh), Image.BILINEAR)
    out = Image.new('L', (target_shape[1], target_shape[0]), 0); out.paste(crop, (tb[0] + (tw - nw) // 2, tb[1] + (th - nh) // 2))
    return np.asarray(out) > 127, (x0, y0, x1, y1, s)
def silhouette(az, el, w=320, h=390):
    d = (math.sin(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el)))
    sc.render.resolution_x = w; sc.render.resolution_y = h; set_cam(d, 45.0, 1.15); p = os.path.join(OUT, '_sil.png'); render(p, w, h, 2, True)
    return np.asarray(Image.open(p))[..., 3] > 60
def fit():
    im, rm = ref_mask(); small = np.asarray(Image.fromarray((rm * 255).astype(np.uint8)).resize((320, 390))) > 127; tb = bbox(small)
    best = None
    grid = [(az, el) for az in ((-40, -34, -28, -22, -16) if what == 'head' else (26, 33, 40, 47)) for el in ((8, 13, 18) if what == 'head' else (2, 8, 14))]
    for az, el in grid:
        s, _ = align(silhouette(az, el), small.shape, tb); iou = (s & small).sum() / (s | small).sum()
        if best is None or iou > best[0]: best = (iou, az, el)
    _, az0, el0 = best
    for az, el in [(az0 + da, el0 + de) for da in (-3, 0, 3) for de in (-2.5, 0, 2.5)]:
        s, _ = align(silhouette(az, el), small.shape, tb); iou = (s & small).sum() / (s | small).sum()
        if iou > best[0]: best = (iou, az, el)
    json.dump({'az': best[1], 'el': best[2]}, open(os.path.join(OUT, f'{what}_cam.json'), 'w')); print('FIT', best); return best[1], best[2]
def overlay(tag, az, el):
    im, rm = (body_ref_mask() if what == 'body' else ref_mask()); Hh, Ww = rm.shape; tb = bbox(rm)
    d = (math.sin(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el)))
    if BACK: BACK.hide_render = True
    sc.render.resolution_x = Ww; sc.render.resolution_y = Hh; set_cam(d, 45.0, 1.15); p = os.path.join(OUT, '_ov.png'); render(p, Ww, Hh, 32 if mode == 'clay' else 64, True)
    if BACK: BACK.hide_render = False
    r = Image.open(p); ra = np.asarray(r); raw = ra[..., 3] > 60
    if what == 'body':
        _, (_, _, _, _, s0) = align(core(raw, 38), rm.shape, tb); raw = ndimage.binary_fill_holes(core(raw, 38 / s0))
    sm, (x0, y0, x1, y1, s) = align(raw, rm.shape, tb)
    # 같은 변환으로 렌더 그림도 옮긴다
    crop = r.crop((x0, y0, x1 + 1, y1 + 1)).resize((max(1, round((x1 - x0 + 1) * s)), max(1, round((y1 - y0 + 1) * s))), Image.LANCZOS)
    canvas = Image.new('RGBA', (Ww, Hh), (30, 33, 40, 255)); tw, th = tb[2] - tb[0] + 1, tb[3] - tb[1] + 1
    canvas.alpha_composite(crop, (tb[0] + (tw - crop.width) // 2, tb[1] + (th - crop.height) // 2)); rend = canvas.convert('RGB')
    inter = (sm & rm).sum(); iou = inter / (sm | rm).sum(); dice = 2 * inter / (sm.sum() + rm.sum())
    diff = np.zeros((Hh, Ww, 3), np.uint8); diff[sm & rm] = (60, 170, 80); diff[rm & ~sm] = (230, 50, 50); diff[sm & ~rm] = (40, 200, 220)
    half = Image.blend(im, rend, 0.5)
    S = Image.new('RGB', (Ww * 4, Hh)); S.paste(im, (0, 0)); S.paste(rend, (Ww, 0)); S.paste(Image.fromarray(diff), (Ww * 2, 0)); S.paste(half, (Ww * 3, 0))
    S = S.resize((S.width // 2, S.height // 2), Image.LANCZOS); S.save(os.path.join(OUT, f'{what}_s{stage}_{tag}_ref.jpg'), quality=90)
    print('OVERLAP', 'iou', round(float(iou), 4), 'dice', round(float(dice), 4)); os.remove(p)

t0 = time.time()
cj = os.path.join(OUT, f'{what}_cam.json')
if what == 'body' and not os.path.exists(cj): az, el = -38, 14
elif FIT or not os.path.exists(cj): az, el = fit()
else:
    c = json.load(open(cj)); az, el = c['az'], c['el']
overlay(mode, az, el)
if mode == 'clay': sheet(mode)
else:
    # 원본과 같은 각도의 완성 화면
    e2 = el + dict(head=7, drone=3, body=0)[what]; d = (math.sin(math.radians(az)) * math.cos(math.radians(e2)), math.sin(math.radians(e2)), -math.cos(math.radians(az)) * math.cos(math.radians(e2)))
    BW, BH = (1500, 1186) if what == 'body' else (1100, 1340)
    sc.render.resolution_x = BW; sc.render.resolution_y = BH; set_cam(d, dict(head=42.0, drone=55.0, body=50.0)[what], dict(head=1.14, drone=0.7, body=0.86)[what], look_at=ctr + (Vector((0, -0.03, 0.0)) if what != 'drone' else Vector((0.06, 0.04, 0.0))))
    cd.dof.use_dof = True; cd.dof.focus_distance = (cam.location - (Vector((0.0, 0.0, -0.04)) if what == 'head' else Vector((0, 0, -0.45)))).length; cd.dof.aperture_fstop = 5.6
    if what == 'body': cd.dof.use_dof = False
    render(os.path.join(OUT, f'{what}_s{stage}_beauty.png'), BW, BH, int(os.environ.get('SPP', '96')))
    if 'sheet' in sys.argv: sheet(mode, 640, 480, 32)
print('DONE', round(time.time() - t0, 1))
