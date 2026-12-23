# 공용 도구: 도형, 재질, 카메라
# 좌표는 영화 설계와 같게 쓴다: 창 -Z(지구 쪽), 귀환선 +Z, 날개 ±X, 등 +Y
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def link(o, parent=None, coll=None):
    (coll or bpy.context.scene.collection).objects.link(o)
    if parent: o.parent = parent
    return o

def empty(name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, None); o.location = loc; o.rotation_euler = rot
    return link(o, parent)

def obj_from_bm(bm, name, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot
    if mat: me.materials.append(mat)
    return link(o, parent)

def box(name, size, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    o = obj_from_bm(bm, name, mat, parent, loc, rot, smooth=False)
    if bevel > 0:
        m = o.modifiers.new('bv', 'BEVEL'); m.width = bevel; m.segments = 3; m.limit_method = 'ANGLE'
        for p in o.data.polygons: p.use_smooth = True
    return o

def cyl(name, r1, r2, h, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), seg=32, caps=True, axis='Y'):
    # 기본 축은 Y
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h)
    if axis == 'Y': bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'))
    elif axis == 'X': bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'))
    o = obj_from_bm(bm, name, mat, parent, loc, rot)
    m = o.modifiers.new('es', 'EDGE_SPLIT'); m.split_angle = math.radians(50)
    return o

def sphere(name, r, mat=None, parent=None, loc=(0, 0, 0), scale=(1, 1, 1), seg=32):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r)
    o = obj_from_bm(bm, name, mat, parent, loc); o.scale = scale
    return o

def torus(name, R, r, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), seg=48, rseg=12):
    # XY 평면에 놓인 고리(축 Z)
    bm = bmesh.new()
    vs = [[bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))) for b in [j * 2 * math.pi / rseg for j in range(rseg)]] for a in [i * 2 * math.pi / seg for i in range(seg)]]
    for i in range(seg):
        for j in range(rseg):
            bm.faces.new((vs[i][j], vs[(i + 1) % seg][j], vs[(i + 1) % seg][(j + 1) % rseg], vs[i][(j + 1) % rseg]))
    return obj_from_bm(bm, name, mat, parent, loc, rot)

def tube(name, a, b, r, mat=None, parent=None, seg=12):
    a = Vector(a); b = Vector(b); d = b - a; L = d.length
    o = cyl(name, r, r, L, mat, parent, loc=(a + b) / 2, seg=seg)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 1, 0)).rotation_difference(d.normalized())
    return o

def lathe(name, prof, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), seg=64):
    # prof: (반지름, 높이y) 목록. Y축 둘레로 돌린다
    bm = bmesh.new(); rings = []
    for (r, y) in prof:
        rings.append([bm.verts.new((r * math.cos(i * 2 * math.pi / seg), y, r * math.sin(i * 2 * math.pi / seg))) for i in range(seg)])
    for k in range(len(rings) - 1):
        for i in range(seg):
            bm.faces.new((rings[k][i], rings[k + 1][i], rings[k + 1][(i + 1) % seg], rings[k][(i + 1) % seg]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    o = obj_from_bm(bm, name, mat, parent, loc, rot)
    m = o.modifiers.new('es', 'EDGE_SPLIT'); m.split_angle = math.radians(40)
    return o

def grid_mesh(name, P, mat=None, parent=None, uv=True):
    # P: (ny, nx, 3) 꼭짓점 배열
    ny, nx, _ = P.shape; me = bpy.data.meshes.new(name)
    verts = P.reshape(-1, 3); idx = np.arange(ny * nx).reshape(ny, nx)
    faces = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    me.from_pydata(verts.tolist(), [], faces.tolist())
    if uv:
        uvl = me.uv_layers.new(name='UVMap'); U, V = np.meshgrid(np.linspace(0, 1, nx), np.linspace(0, 1, ny))
        uvs = np.stack([U, V], -1).reshape(-1, 2); li = np.array([l.vertex_index for l in me.loops]); uvl.data.foreach_set('uv', uvs[li].reshape(-1))
    for p in me.polygons: p.use_smooth = True
    me.update(); o = bpy.data.objects.new(name, me)
    if mat: me.materials.append(mat)
    return link(o, parent)

# ── 잡음(numpy)
def _hash(ix, iy, s):
    h = (ix * 374761393 + iy * 668265263 + s * 982451653) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffffff) / 4294967296.0
def vnoise(x, y, s=0):
    xi = np.floor(x).astype(np.int64); yi = np.floor(y).astype(np.int64); xf = x - xi; yf = y - yi
    u = xf * xf * (3 - 2 * xf); v = yf * yf * (3 - 2 * yf)
    a = _hash(xi, yi, s); b = _hash(xi + 1, yi, s); c = _hash(xi, yi + 1, s); d = _hash(xi + 1, yi + 1, s)
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
def fbm(x, y, o=4, s=0):
    t = 0; a = 0.5; f = 1
    for i in range(o): t = t + a * vnoise(x * f, y * f, s + i * 17); a *= 0.5; f *= 2
    return t

# ── 재질
def new_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
    return m, nt, b

def pbr(name, color, metal=0.0, rough=0.5, **kw):
    m, nt, b = new_mat(name)
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    for k, v in kw.items(): b.inputs[k].default_value = v
    return m

def emit(name, color, strength):
    m, nt, b = new_mat(name); b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = strength
    return m

def N(nt, typ, loc=(0, 0), **props):
    n = nt.nodes.new(typ); n.location = loc
    for k, v in props.items(): setattr(n, k, v)
    return n

def aim_quat(d, up=(0, 1, 0)):
    # 로컬 -Z가 d를 보고 로컬 Y가 up에 가깝게
    z = (-Vector(d)).normalized(); x = Vector(up).cross(z)
    if x.length < 1e-6: x = Vector((1, 0, 0))
    x.normalize(); y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_quaternion()

def look(cam, pos, target, roll=0.0):
    cam.location = pos; cam.rotation_mode = 'QUATERNION'
    cam.rotation_quaternion = aim_quat(Vector(target) - Vector(pos)) @ Quaternion((0, 0, 1), roll)

def image(path, colorspace='sRGB'):
    im = bpy.data.images.load(path, check_existing=True); im.colorspace_settings.name = colorspace
    return im
