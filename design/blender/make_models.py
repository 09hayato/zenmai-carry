"""
ゼンマイ・キャリー モデル生成スクリプト（Blender 4.2 以降 / 5.x 想定）
design/models.js（ブラウザのコード版）と同じ寸法・配色で、ローポリのモデルを作って GLB / FBX に書き出す。

■ 使い方（GUI）
  Scripting タブでこのファイルを開き、下の TARGET を選んで「Run Script」。
■ 使い方（コマンドライン）
  blender -b -P make_models.py -- all ./out
  blender -b -P make_models.py -- merge ./mixamo_downloads ./out

TARGET
  "nejimaru" … ロボ「ネジまる」を Tポーズで作り、Mixamo アップロード用 nejimaru_for_mixamo.fbx を書き出す
  "koro"     … 台車「コロ車」（荷台・手すり・ランプ・車輪2つ）を koro.glb に書き出す（車輪は wheelL / wheelR の別オブジェクト）
  "parts"    … 足場のフェルトのレーン・ボルト・黄金の歯車・ハンマーの頭・トゲ歯車・ゼンマイ巻き台・旗を parts.glb に書き出す
  "merge"    … Mixamo からダウンロードした FBX（idle / lean_left / lean_right / cheer / panic）をまとめて nejimaru.glb にする
  "all"      … nejimaru / koro / parts を順に作る

座標：Blender は Z 上・正面 -Y。glTF 書き出しで「Y 上・正面 +Z」になり、models.js と一致する。
このファイル内の座標は models.js と同じ（x 右・y 上・z 手前）で書き、to_bl() で Blender の座標に直す。
Blender が無い環境では実行できない（このコンテナでは構文チェックのみ）。手順は README.md を見る。
"""
import math
import os
import random
import sys
import zlib

import bpy

# ===== 設定 =====
TARGET = "all"
OUT_DIR = "//tiltcarry_out"          # "//" は .blend と同じ場所（未保存ならホーム直下に作る）
MIXAMO_DIR = "//mixamo_downloads"

if "--" in sys.argv:
    _a = sys.argv[sys.argv.index("--") + 1:]
    if _a:
        TARGET = _a[0]
    if TARGET == "merge" and len(_a) > 1:
        MIXAMO_DIR = _a[1]
        if len(_a) > 2:
            OUT_DIR = _a[2]
    elif len(_a) > 1:
        OUT_DIR = _a[1]


def abspath(p):
    if p.startswith("//") and not bpy.data.filepath:
        p = os.path.join(os.path.expanduser("~"), p[2:])
    p = bpy.path.abspath(p)
    os.makedirs(p, exist_ok=True)
    return p


# ===== パレット（models.js の PALETTE / ui/felt.js の FELT と同じ色） =====
PALETTE = {
    "brass": "#c9a04a", "brassLight": "#e8c877", "brassDark": "#8a6a2a",
    "copper": "#b0643a", "copperDark": "#7a4024",
    "iron": "#3d434a", "ironDark": "#25292e",
    "wood": "#b07a42", "woodDark": "#6e4826",
    "cream": "#f3e7c8", "enamel": "#ece6d4",
    "paint": "#2f9a96", "paintDark": "#1f6a6a",
    "face": "#14232a", "lcd": "#5ff5da", "lamp": "#ffc56b",
    "danger": "#e2502f", "gold": "#ffcf3a", "goldDark": "#c08a12", "rubber": "#2b2725",
}
FELT = {  # ui/felt.js の FELT（地の色, 縫い糸の色）
    "mustard": ("#d8b45c", "#6b4428"), "rust": ("#b86a40", "#f7eed9"),
    "cream": ("#efe0bf", "#8a5a36"), "brown": ("#6b4428", "#f3d98e"),
}


def hex_rgba(h, a=1.0):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [(c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (lin[0], lin[1], lin[2], a)


_mat_cache = {}


def mat(name, emit=False):
    """色つきの共有マテリアル（Principled BSDF。emit=True は光る部品）"""
    key = (name, emit)
    if key in _mat_cache and _mat_cache[key].name in bpy.data.materials:
        return _mat_cache[key]
    m = bpy.data.materials.new(("M_" if not emit else "E_") + name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    col = hex_rgba(PALETTE[name])
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Roughness"].default_value = 0.55
    if name in ("brass", "brassLight", "brassDark", "copper", "gold", "goldDark", "iron"):
        bsdf.inputs["Metallic"].default_value = 0.35
    if emit:
        for k in ("Emission Color", "Emission"):
            if k in bsdf.inputs:
                bsdf.inputs[k].default_value = col
                break
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 1.0
    m.diffuse_color = col
    _mat_cache[key] = m
    return m


# ===== 座標の変換と箱・円柱の部品 =====
def to_bl(x, y, z):
    return (x, -z, y)


def _finish(o, name, material):
    o.name = name
    if material is not None:
        o.data.materials.clear()
        o.data.materials.append(material)
    return o


def box(name, w, h, d, x, y, z, material, rot=(0, 0, 0)):
    """中心 (x,y,z) の w×h×d の箱（rot はゲーム座標の x,y,z まわりの回転 rad）"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=to_bl(x, y, z))
    o = bpy.context.active_object
    o.scale = (w, d, h)
    o.rotation_euler = (rot[0], -rot[2], rot[1]) if any(rot) else (0, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _finish(o, name, material)


def cyl(name, r, length, x, y, z, material, axis="y", seg=12, r2=None):
    """軸が axis（ゲーム座標の x / y / z）の円柱。length は軸方向の長さ"""
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=length, location=to_bl(x, y, z))
    o = bpy.context.active_object
    if axis == "x":
        o.rotation_euler = (0, math.pi / 2, 0)
    elif axis == "z":
        o.rotation_euler = (math.pi / 2, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _finish(o, name, material)


def sphere(name, rx, ry, rz, x, y, z, material, seg=16, rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=to_bl(x, y, z))
    o = bpy.context.active_object
    o.scale = (rx, rz, ry)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, material)


def torus(name, major, minor, x, y, z, material, axis="z", seg=24):
    bpy.ops.mesh.primitive_torus_add(major_segments=seg, minor_segments=6, major_radius=major, minor_radius=minor, location=to_bl(x, y, z))
    o = bpy.context.active_object
    if axis == "y":
        pass                      # Blender の既定は Z 軸まわり＝ゲームの y 軸まわり
    elif axis == "z":
        o.rotation_euler = (math.pi / 2, 0, 0)
    elif axis == "x":
        o.rotation_euler = (0, math.pi / 2, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _finish(o, name, material)


def gear(name, r_out, r_root, teeth, depth, x, y, z, material, hole=0.0):
    """歯車（z 向きに厚み depth）。円柱の頂点を交互に出し入れして歯にする"""
    bpy.ops.mesh.primitive_cylinder_add(vertices=teeth * 2, radius=r_root, depth=depth, location=to_bl(x, y, z))
    o = bpy.context.active_object
    o.rotation_euler = (math.pi / 2, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    me = o.data
    for v in me.vertices:
        ang = math.atan2(v.co.z, v.co.x)
        k = round(ang / (math.pi / teeth))
        if k % 2 == 0:
            f = r_out / r_root
            v.co.x *= f
            v.co.z *= f
    return _finish(o, name, material)


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    bpy.ops.object.shade_smooth()
    return o


def clear_scene():
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions, bpy.data.materials):
        for b in list(coll):
            if b.users == 0 or coll is bpy.data.actions:
                coll.remove(b)
    _mat_cache.clear()


def export_glb(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
        for c in o.children_recursive:
            c.select_set(True)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    kw = dict(filepath=path, export_format="GLB", use_selection=True, export_animations=True)
    for k, v in (("export_animation_mode", "ACTIONS"), ("export_force_sampling", True),
                 ("export_yup", True), ("export_apply", False), ("export_skins", True)):
        if k in props:
            kw[k] = v
    bpy.ops.export_scene.gltf(**kw)
    print("wrote", path)


# =====================================================================
# フェルトのテクスチャ（画像を作ってファイルに保存。glTF に埋め込まれる）
# =====================================================================
def felt_image(out_dir, kind_color, w=256, h=104, border=True, seam=False, name="felt"):
    base, stitch = FELT[kind_color]
    rnd = random.Random(zlib.crc32(name.encode()))
    b = hex_rgba(base)[:3]
    s = hex_rgba(stitch)[:3]
    px = [0.0] * (w * h * 4)

    def put(x, y, col, a=1.0):
        if 0 <= x < w and 0 <= y < h:
            i = (y * w + x) * 4
            px[i:i + 4] = [col[0], col[1], col[2], a]

    for y in range(h):
        for x in range(w):
            k = 1.0 + (rnd.random() - 0.5) * 0.14           # 繊維のむら
            put(x, y, (b[0] * k, b[1] * k, b[2] * k))
    dash, gap = 7, 5

    def hline(y, x0, x1):
        for x in range(x0, x1):
            if (x - x0) % (dash + gap) < dash:
                put(x, y + 1, (0.02, 0.01, 0.0), 1.0)       # 糸の影
                put(x, y, s)
                put(x, y - 1, s)

    def vline(x, y0, y1):
        for y in range(y0, y1):
            if (y - y0) % (dash + gap) < dash:
                put(x + 1, y, (0.02, 0.01, 0.0))
                put(x, y, s)
                put(x - 1, y, s)

    if border:
        ins = 9
        hline(ins, ins, w - ins)
        hline(h - ins, ins, w - ins)
        vline(ins, ins, h - ins)
        vline(w - ins, ins, h - ins)
    if seam:
        hline(h // 2, 0, w)
    img = bpy.data.images.new("T_" + name, w, h, alpha=False)
    img.pixels = px
    img.filepath_raw = os.path.join(out_dir, name + ".png")
    img.file_format = "PNG"
    img.save()
    return img


def textured_material(name, img):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 1.0
    return m


# =====================================================================
# 足場のフェルトのレーン（1.6m の1タイル。ゲームでは x 方向に繰り返す）
# 断面は角を丸めた詰め物。上面 = 走る面、側面 = 正面。models.js の laneProfiles() と同じ形
# =====================================================================
def build_lane(out_dir, kind_top="rust", kind_side="mustard", name="lane", length=1.6):
    H, ZF, ZB, R, N = 0.42, 0.3, -0.3, 0.1, 4
    top = [(ZB, 0.0), (ZF - R, 0.0)]
    for i in range(1, N + 1):
        a = (math.pi / 2) * (1 - i / N)
        top.append((ZF - R + math.cos(a) * R, -R + math.sin(a) * R))
    side = [(ZF, -R), (ZF, -(H - R))]
    for i in range(1, N + 1):
        a = -(math.pi / 2) * (i / N)
        side.append((ZF - R + math.cos(a) * R, -(H - R) + math.sin(a) * R))
    verts, faces, face_mat, uvs = [], [], [], []

    def strip(pts, mi):
        s = [0.0]
        for i in range(1, len(pts)):
            s.append(s[-1] + math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
        tot = s[-1]
        base = len(verts)
        for (z, y) in pts:
            verts.append(to_bl(0.0, y, z))
            verts.append(to_bl(length, y, z))
        for i in range(len(pts) - 1):
            a = base + i * 2
            faces.append((a, a + 1, a + 3, a + 2))
            face_mat.append(mi)
            v0, v1 = s[i] / tot, s[i + 1] / tot
            uvs.append([(0, v0), (1, v0), (1, v1), (0, v1)])

    strip(top, 0)
    strip(side, 1)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    uv = me.uv_layers.new(name="UVMap")
    for fi, f in enumerate(me.polygons):
        for li, loop_i in enumerate(f.loop_indices):
            uv.data[loop_i].uv = uvs[fi][li]
        f.material_index = face_mat[fi]
    me.materials.append(textured_material("Felt_top_" + kind_top, felt_image(out_dir, kind_top, 256, 104, True, True, "felt_%s_top" % kind_top)))
    me.materials.append(textured_material("Felt_side_" + kind_side, felt_image(out_dir, kind_side, 256, 80, True, False, "felt_%s_side" % kind_side)))
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth()
    return o


# =====================================================================
# ネジまる（Mixamo 用 Tポーズ）。足元 y=0、正面 +Z、身長 約1.05。Mixamo は人型の骨を自動で付ける
# =====================================================================
def nejimaru_parts():
    P = mat
    parts = []
    A = parts.append
    # 脚（Tポーズ：まっすぐ立つ）
    for sx in (-1, 1):
        A(cyl("leg", 0.045, 0.2, sx * 0.085, 0.11, 0, P("iron")))
        A(sphere("knee", 0.055, 0.055, 0.055, sx * 0.085, 0.2, 0, P("brass")))
        A(box("foot", 0.11, 0.06, 0.18, sx * 0.085, 0.03, 0.03, P("brass")))
        A(box("sole", 0.12, 0.015, 0.19, sx * 0.085, 0.005, 0.03, P("copper")))
    # 胴
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.175, radius2=0.15, depth=0.32, location=to_bl(0, 0.36, 0))
    t = bpy.context.active_object
    A(_finish(t, "torso", P("paint")))
    A(sphere("belly", 0.175, 0.075, 0.175, 0, 0.2, 0, P("paintDark")))
    A(torus("belt", 0.172, 0.022, 0, 0.23, 0, P("brass"), axis="y"))
    A(torus("collar", 0.152, 0.018, 0, 0.51, 0, P("brass"), axis="y"))
    A(cyl("meter", 0.075, 0.03, 0, 0.37, 0.155, P("cream"), axis="z", seg=16))
    A(box("needle", 0.012, 0.06, 0.008, 0.015, 0.39, 0.175, P("danger"), rot=(0, 0, -0.7)))
    for sx in (-1, 1):
        A(sphere("shoulder", 0.055, 0.055, 0.055, sx * 0.19, 0.47, 0, P("brass")))
    A(cyl("neck", 0.05, 0.07, 0, 0.55, 0, P("iron"), seg=8))
    # 腕（T ポーズ：真横に伸ばす）
    for sx in (-1, 1):
        A(cyl("arm", 0.032, 0.34, sx * 0.4, 0.47, 0, P("brassDark"), axis="x", seg=8))
        A(sphere("hand", 0.058, 0.058, 0.058, sx * 0.58, 0.47, 0, P("copper")))
    # 頭
    A(sphere("head", 0.22, 0.21, 0.21, 0, 0.77, 0, P("enamel"), seg=24, rings=14))
    A(sphere("face", 0.17, 0.13, 0.04, 0, 0.78, 0.19, P("face")))
    A(torus("headband", 0.218, 0.016, 0, 0.77, 0, P("brass"), axis="y"))
    for sx in (-1, 1):
        A(cyl("ear", 0.06, 0.05, sx * 0.225, 0.77, 0, P("copper"), axis="x"))
        A(box("eye", 0.05, 0.075, 0.02, sx * 0.07, 0.785, 0.215, P("lcd", True)))
    A(box("mouth", 0.06, 0.012, 0.01, 0, 0.7, 0.215, P("lcd", True)))
    # アンテナと電球
    A(cyl("antenna", 0.012, 0.2, 0.04, 1.07, 0, P("ironDark"), seg=6))
    A(sphere("bulb", 0.045, 0.045, 0.045, 0.04, 1.19, 0, P("lamp", True)))
    # 背中のゼンマイ
    A(cyl("key_stem", 0.025, 0.14, 0, 0.54, -0.22, P("brassDark"), axis="z", seg=8))
    for sx in (-1, 1):
        A(cyl("key_wing", 0.085, 0.035, sx * 0.1, 0.54, -0.31, P("brass"), axis="z", seg=16))
    A(box("key_bar", 0.14, 0.05, 0.035, 0, 0.54, -0.31, P("brass")))
    return parts


def build_nejimaru(out_dir):
    body = join(nejimaru_parts(), "Nejimaru")
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.export_scene.fbx(filepath=os.path.join(out_dir, "nejimaru_for_mixamo.fbx"),
                             use_selection=True, path_mode="COPY", embed_textures=True,
                             apply_scale_options="FBX_SCALE_ALL", add_leaf_bones=False)
    print("wrote nejimaru_for_mixamo.fbx")
    return body


def merge_nejimaru(mixamo_dir, out_dir):
    """Mixamo の FBX（idle は With Skin、残りは Without Skin）を1つの GLB にまとめる"""
    def imp(path):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath=path, automatic_bone_orientation=False)
        return [o for o in bpy.data.objects if o not in before]

    base_path = os.path.join(mixamo_dir, "nejimaru_idle.fbx")
    if not os.path.exists(base_path):
        raise FileNotFoundError("nejimaru_idle.fbx（With Skin）が見つからない: " + base_path)
    new = imp(base_path)
    rig = next(o for o in new if o.type == "ARMATURE")
    rig.name = "Nejimaru_rig"
    for o in new:
        if o.type == "MESH":
            o.name = "Nejimaru"
    ad = rig.animation_data or rig.animation_data_create()
    first = ad.action

    def add_track(name, action):
        action.name = name
        action.use_fake_user = True
        tr = ad.nla_tracks.new()
        tr.name = name
        tr.strips.new(name, int(action.frame_range[0]), action)

    if first:
        add_track("idle", first)
    ad.action = None
    for state in ("lean_left", "lean_right", "cheer", "panic"):
        path = os.path.join(mixamo_dir, "nejimaru_%s.fbx" % state)
        if not os.path.exists(path):
            print("skip (not found):", path)
            continue
        objs = imp(path)
        src = next((o for o in objs if o.type == "ARMATURE"), None)
        if src and src.animation_data and src.animation_data.action:
            add_track(state, src.animation_data.action)
        for o in objs:
            bpy.data.objects.remove(o, do_unlink=True)
    export_glb(os.path.join(out_dir, "nejimaru.glb"), [rig])


# =====================================================================
# 台車「コロ車」。原点＝車体中心。車輪は wheelL / wheelR を別オブジェクトにして中心に原点を置く
# =====================================================================
def build_koro(out_dir):
    P = mat
    body = []
    A = body.append
    A(box("bed", 1.3, 0.11, 0.6, 0, 0.015, 0, P("wood")))
    for z in (-0.315, 0.315):
        A(box("rail", 1.36, 0.08, 0.05, 0, 0.0, z, P("brass")))
    for x in (-0.68, 0.68):
        A(box("end", 0.07, 0.13, 0.7, x, 0.0, 0, P("copper")))
    for x in (-0.55, 0.55):
        A(box("bracket", 0.12, 0.1, 0.62, x, -0.08, 0, P("iron")))
    A(box("under", 0.9, 0.05, 0.08, 0, -0.07, 0, P("ironDark")))
    for x in (-0.34, 0.34):
        A(cyl("post", 0.028, 0.42, x, 0.27, 0.22, P("brass"), seg=8))
    A(cyl("handle", 0.03, 0.74, 0, 0.48, 0.22, P("brass"), axis="x", seg=8))
    for x in (-0.24, 0.24):
        A(cyl("grip", 0.042, 0.14, x, 0.48, 0.22, P("copper"), axis="x", seg=8))
    A(cyl("lamp_base", 0.075, 0.1, 0.74, 0.1, 0.2, P("brass")))
    A(cyl("lamp", 0.055, 0.02, 0.79, 0.1, 0.2, P("lamp", True), axis="x"))
    koro = join(body, "KoroCart")

    wheels = []
    for name, x in (("wheelL", -0.55), ("wheelR", 0.55)):
        w = []
        w.append(cyl("axle", 0.04, 0.8, x, -0.15, 0, P("ironDark"), axis="z", seg=8))
        for z in (-0.37, 0.37):
            w.append(torus("tire", 0.27, 0.05, x, -0.15, z, P("rubber"), axis="z"))
            w.append(torus("rim", 0.215, 0.025, x, -0.15, z, P("brass"), axis="z"))
            for k in range(3):
                w.append(box("spoke", 0.43, 0.035, 0.03, x, -0.15, z, P("brass"), rot=(0, 0, k * math.pi / 3)))
            w.append(cyl("hub", 0.065, 0.08, x, -0.15, z, P("brassLight"), axis="z"))
        wo = join(w, name)
        # 原点を車輪の中心へ（game が wheelL/R の rotation.z を書く）
        bpy.context.scene.cursor.location = to_bl(x, -0.15, 0)
        bpy.ops.object.select_all(action="DESELECT")
        wo.select_set(True)
        bpy.context.view_layer.objects.active = wo
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        wheels.append(wo)
    bpy.context.scene.cursor.location = (0, 0, 0)
    for wo in wheels:
        wo.parent = koro
        wo.matrix_parent_inverse = koro.matrix_world.inverted()
    export_glb(os.path.join(out_dir, "koro.glb"), [koro])
    return koro


# =====================================================================
# 仕掛けの部品（1つずつ別オブジェクト。名前で GLTFLoader から取り出す）
# =====================================================================
def build_parts(out_dir):
    P = mat
    objs = []
    objs.append(build_lane(out_dir, "rust", "mustard", "lane_girder"))
    objs.append(build_lane(out_dir, "mustard", "cream", "lane_lift"))
    objs.append(build_lane(out_dir, "cream", "rust", "lane_seesaw"))
    objs.append(build_lane(out_dir, "brown", "rust", "lane_crumble"))
    # ボルト
    bolt = [cyl("head", 0.1, 0.1, 0, 0, 0, P("gold"), axis="z", seg=6),
            cyl("washer", 0.12, 0.025, 0, 0, -0.07, P("goldDark"), axis="z"),
            cyl("shaft", 0.0375, 0.2, 0, 0, -0.17, P("gold"), axis="z", seg=8)]
    objs.append(join(bolt, "bolt"))
    # 黄金の歯車
    g = [gear("g", 0.42, 0.37, 16, 0.12, 0, 0, 0, P("gold")), cyl("hub", 0.12, 0.16, 0, 0, 0, P("goldDark"), axis="z"),
         sphere("gem", 0.08, 0.08, 0.05, 0, 0, 0.08, P("lcd", True))]
    objs.append(join(g, "goldgear"))
    # トゲ歯車（危険）
    s = [gear("s", 1.0, 0.72, 10, 0.5, 0, 0, 0, P("iron")), gear("s2", 0.82, 0.6, 10, 0.56, 0, 0, 0, P("danger")),
         cyl("core", 0.3, 0.62, 0, 0, 0, P("ironDark"), axis="z")]
    objs.append(join(s, "spikes"))
    # ハンマーの頭（危険）
    h = [cyl("head", 0.45, 0.7, 0, 0, 0, P("danger"), axis="z", seg=20)]
    for z in (-0.25, 0.25):
        h.append(cyl("band", 0.47, 0.08, 0, 0, z, P("ironDark"), axis="z", seg=20))
    objs.append(join(h, "hammer_head"))
    # ゼンマイ巻き台（チェックポイント）
    c = [box("base", 0.7, 0.12, 0.4, 0, 0.06, 0, P("ironDark")), cyl("pole", 0.07, 1.4, 0, 0.8, 0, P("brass"), seg=12),
         cyl("dial", 0.32, 0.12, 0, 1.6, 0, P("brassDark"), axis="z", seg=20), cyl("face", 0.24, 0.02, 0, 1.6, 0.06, P("face"), axis="z", seg=20)]
    objs.append(join(c, "checkpoint"))
    # 旗ざお（ゴール）。旗の布はコード版（頂点でなびかせる）を使う
    f = [box("base", 0.8, 0.16, 0.5, 0, 0.08, 0, P("ironDark")), cyl("pole", 0.06, 3.4, 0, 1.75, 0, P("brass"), seg=12),
         sphere("top", 0.1, 0.1, 0.1, 0, 3.5, 0, P("brassLight"))]
    objs.append(join(f, "goal_pole"))
    # 横に並べて見やすくする
    for i, o in enumerate(objs):
        o.location.x = i * 3.0
    export_glb(os.path.join(out_dir, "parts.glb"), objs)
    return objs


def main():
    out = abspath(OUT_DIR)
    if TARGET in ("nejimaru", "all"):
        clear_scene()
        build_nejimaru(out)
    if TARGET in ("koro", "all"):
        clear_scene()
        build_koro(out)
    if TARGET in ("parts", "all"):
        clear_scene()
        build_parts(out)
    if TARGET == "merge":
        clear_scene()
        merge_nejimaru(abspath(MIXAMO_DIR), out)
    print("done:", TARGET, "->", out)


main()
