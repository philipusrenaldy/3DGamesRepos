"""
Pixar-Style Modular Cartoon 3D Character Builder (Blender 4.0+ / 5.x Python)
Generates:
  - client/public/models/blender/avatars/pixar_modular_character.glb (Draco compressed, < 2.5 MB)
  - tools/blender/previews/character_front.png
  - tools/blender/previews/character_sit.png

Design specs:
  - Exact height: 1.65 m, origin at soles (Z = 0), facing -Y (Blender) -> +Z (glTF)
  - Head-to-body ratio: 1 : 3.6
  - Zero plain primitives: organic bmesh sculpted shapes + SUBSURF (level 2) + Shade Smooth
  - Hair sculpted from BezierCurve + bevel_depth + taper_object -> Mesh + SUBSURF
  - Target 10,000 - 15,000 triangles per active modular combination
  - 1 Humanoid Armature with 5 native NLA Strip animations: Idle, Walk, Sit, Wave, Celebrate
  - Standard recolorable PBR materials:
      Mat_Skin, Mat_Hair, Mat_EyeIris, Mat_TopMain, Mat_TopInner, Mat_Bottom, Mat_Shoes, Mat_Accessory
"""

import json
import math
import os
import struct

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUTPUT_GLB = os.path.join(
    REPO_ROOT, "client", "public", "models", "blender", "avatars", "pixar_modular_character.glb"
)
PREVIEW_DIR = os.path.join(SCRIPT_DIR, "previews")
PREVIEW_FRONT = os.path.join(PREVIEW_DIR, "character_front.png")
PREVIEW_SIT = os.path.join(PREVIEW_DIR, "character_sit.png")

os.makedirs(os.path.dirname(OUTPUT_GLB), exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)

TARGET_HEIGHT = 1.65


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth_shading(mesh):
    n_polys = len(mesh.polygons)
    if n_polys > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * n_polys)
    mesh.update()


def make_material(name, color, roughness=0.52, metallic=0.0, subsurface=0.0, specular=0.5, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color[:3], 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Subsurface Weight" in bsdf.inputs and subsurface > 0:
            bsdf.inputs["Subsurface Weight"].default_value = subsurface
            if "Subsurface Scale" in bsdf.inputs:
                bsdf.inputs["Subsurface Scale"].default_value = 0.012
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
        if "Alpha" in bsdf.inputs and alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 1.0 and hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    return mat


def create_materials():
    # Rich linear-space Pixar palette (saturated so AgX & sRGB Three.js both look lively!)
    return {
        "skin": make_material("Mat_Skin", (0.86, 0.56, 0.38), roughness=0.45, subsurface=0.12),
        "blush": make_material("Mat_SkinBlush", (0.82, 0.36, 0.28), roughness=0.48, subsurface=0.15),
        "hair": make_material("Mat_Hair", (0.09, 0.045, 0.025), roughness=0.36, specular=0.65),
        "eye_white": make_material("Mat_EyeWhite", (0.98, 0.98, 0.99), roughness=0.05, specular=0.95),
        "eye_iris": make_material("Mat_EyeIris", (0.06, 0.22, 0.48), roughness=0.05, specular=0.95),
        "eye_pupil": make_material("Mat_EyePupil", (0.01, 0.01, 0.015), roughness=0.03, specular=1.0),
        "mouth": make_material("Mat_Mouth", (0.58, 0.16, 0.15), roughness=0.40),
        "teeth": make_material("Mat_Teeth", (0.97, 0.96, 0.93), roughness=0.20),
        "top_main": make_material("Mat_TopMain", (0.06, 0.26, 0.20), roughness=0.55),
        "top_inner": make_material("Mat_TopInner", (0.93, 0.92, 0.88), roughness=0.50),
        "bottom": make_material("Mat_Bottom", (0.09, 0.12, 0.19), roughness=0.62),
        "shoes": make_material("Mat_Shoes", (0.09, 0.18, 0.36), roughness=0.42),
        "shoes_sole": make_material("Mat_ShoesSole", (0.95, 0.95, 0.93), roughness=0.48),
        "accessory": make_material("Mat_Accessory", (0.05, 0.05, 0.06), roughness=0.22, metallic=0.15),
        "glass_lens": make_material("Mat_GlassLens", (0.72, 0.88, 0.98), roughness=0.05, specular=0.95, alpha=0.22),
        "sunglass_lens": make_material("Mat_SunglassLens", (0.02, 0.025, 0.035), roughness=0.04, metallic=0.45, specular=1.0),
        "gold": make_material("Mat_Gold", (0.85, 0.64, 0.16), roughness=0.22, metallic=0.88),
    }


def add_loft_rings(bm, rings, cap_start=True, cap_end=True, mat_idx=0):
    ring_verts = [[bm.verts.new(p) for p in pts] for pts in rings]
    n_seg = len(ring_verts[0])
    for i in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[i], ring_verts[i + 1]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = mat_idx

    if cap_start:
        c = sum((v.co for v in ring_verts[0]), Vector((0, 0, 0))) / n_seg
        vc = bm.verts.new(c)
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            f = bm.faces.new((ring_verts[0][jn], ring_verts[0][j], vc))
            f.material_index = mat_idx

    if cap_end:
        c = sum((v.co for v in ring_verts[-1]), Vector((0, 0, 0))) / n_seg
        vc = bm.verts.new(c)
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            f = bm.faces.new((ring_verts[-1][j], ring_verts[-1][jn], vc))
            f.material_index = mat_idx


def add_sculpted_ellipsoid(bm, center, radii, rot_euler=(0, 0, 0), u_seg=6, v_seg=4, mat_idx=0):
    rot = Euler(rot_euler, "XYZ").to_matrix()
    cx, cy, cz = center
    rx, ry, rz = radii
    rings = []
    for vi in range(1, v_seg):
        phi = -math.pi * 0.5 + (vi / v_seg) * math.pi
        cp, sp = math.cos(phi), math.sin(phi)
        ring = []
        for ui in range(u_seg):
            theta = (ui / u_seg) * math.tau
            p = Vector((math.cos(theta) * cp * rx, math.sin(theta) * cp * ry, sp * rz))
            ring.append(rot @ p + Vector((cx, cy, cz)))
        rings.append(ring)

    ring_verts = [[bm.verts.new(p) for p in r] for r in rings]
    for i in range(len(ring_verts) - 1):
        for j in range(u_seg):
            jn = (j + 1) % u_seg
            f = bm.faces.new((ring_verts[i][j], ring_verts[i][jn], ring_verts[i + 1][jn], ring_verts[i + 1][j]))
            f.material_index = mat_idx

    bot = bm.verts.new(rot @ Vector((0, 0, -rz)) + Vector((cx, cy, cz)))
    top = bm.verts.new(rot @ Vector((0, 0, rz)) + Vector((cx, cy, cz)))
    for j in range(u_seg):
        jn = (j + 1) % u_seg
        f1 = bm.faces.new((ring_verts[0][jn], ring_verts[0][j], bot))
        f1.material_index = mat_idx
        f2 = bm.faces.new((ring_verts[-1][j], ring_verts[-1][jn], top))
        f2.material_index = mat_idx


def add_sculpted_tube_along_points(bm, points, radii, n_seg=6, cap_start=True, cap_end=True, mat_idx=0):
    rings = []
    n = len(points)
    prev_up = Vector((0, 0, 1))
    for i, pt in enumerate(points):
        if i == 0:
            tangent = (points[1] - points[0]).normalized()
        elif i == n - 1:
            tangent = (points[-1] - points[-2]).normalized()
        else:
            tangent = (points[i + 1] - points[i - 1]).normalized()
        if tangent.length < 1e-6:
            tangent = Vector((0, 0, 1))
        up = prev_up
        if abs(tangent.dot(up)) > 0.95:
            up = Vector((0, 1, 0)) if abs(tangent.y) < 0.9 else Vector((1, 0, 0))
        side = tangent.cross(up).normalized()
        up = side.cross(tangent).normalized()
        prev_up = up

        r = radii[i]
        rx, ry = r if isinstance(r, (tuple, list)) else (r, r)
        ring = []
        for j in range(n_seg):
            a = (j / n_seg) * math.tau
            ring.append(pt + side * (math.cos(a) * rx) + up * (math.sin(a) * ry))
        rings.append(ring)

    add_loft_rings(bm, rings, cap_start=cap_start, cap_end=cap_end, mat_idx=mat_idx)


def finalize_bmesh_object(name, bm, materials, subsurf_level=2):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in materials:
        obj.data.materials.append(m)

    if subsurf_level > 0:
        sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        sub.levels = subsurf_level
        sub.render_levels = subsurf_level
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=sub.name)
        obj.select_set(False)

    set_smooth_shading(obj.data)
    return obj


# ---------------------------------------------------------------------------
# Armature (1 unified Humanoid skeleton)
# ---------------------------------------------------------------------------
BONE_SPECS = {
    "Root": (Vector((0.0, 0.0, 0.0)), Vector((0.0, 0.0, 0.14)), None),
    "Hips": (Vector((0.0, 0.0, 0.74)), Vector((0.0, 0.0, 0.86)), "Root"),
    "Spine": (Vector((0.0, 0.0, 0.86)), Vector((0.0, 0.0, 0.99)), "Hips"),
    "Chest": (Vector((0.0, 0.0, 0.99)), Vector((0.0, 0.0, 1.14)), "Spine"),
    "Neck": (Vector((0.0, 0.0, 1.14)), Vector((0.0, 0.0, 1.24)), "Chest"),
    "Head": (Vector((0.0, 0.0, 1.24)), Vector((0.0, 0.0, 1.60)), "Neck"),
    # Arms in natural relaxed A-pose
    "Shoulder.L": (Vector((0.06, 0.0, 1.10)), Vector((0.175, 0.0, 1.090)), "Chest"),
    "UpperArm.L": (Vector((0.175, 0.0, 1.090)), Vector((0.270, 0.01, 0.90)), "Shoulder.L"),
    "LowerArm.L": (Vector((0.270, 0.01, 0.90)), Vector((0.325, -0.02, 0.72)), "UpperArm.L"),
    "Hand.L": (Vector((0.325, -0.02, 0.72)), Vector((0.348, -0.03, 0.62)), "LowerArm.L"),
    "Shoulder.R": (Vector((-0.06, 0.0, 1.10)), Vector((-0.175, 0.0, 1.090)), "Chest"),
    "UpperArm.R": (Vector((-0.175, 0.0, 1.090)), Vector((-0.270, 0.01, 0.90)), "Shoulder.R"),
    "LowerArm.R": (Vector((-0.270, 0.01, 0.90)), Vector((-0.325, -0.02, 0.72)), "UpperArm.R"),
    "Hand.R": (Vector((-0.325, -0.02, 0.72)), Vector((-0.348, -0.03, 0.62)), "LowerArm.R"),
    # Legs
    "UpperLeg.L": (Vector((0.086, 0.0, 0.74)), Vector((0.085, -0.005, 0.42)), "Hips"),
    "LowerLeg.L": (Vector((0.085, -0.005, 0.42)), Vector((0.085, 0.005, 0.10)), "UpperLeg.L"),
    "Foot.L": (Vector((0.085, 0.005, 0.10)), Vector((0.085, -0.13, 0.03)), "LowerLeg.L"),
    "UpperLeg.R": (Vector((-0.086, 0.0, 0.74)), Vector((-0.085, -0.005, 0.42)), "Hips"),
    "LowerLeg.R": (Vector((-0.085, -0.005, 0.42)), Vector((-0.085, 0.005, 0.10)), "UpperLeg.R"),
    "Foot.R": (Vector((-0.085, 0.005, 0.10)), Vector((-0.085, -0.13, 0.03)), "LowerLeg.R"),
}


def build_armature():
    arm_data = bpy.data.armatures.new("CharacterArmature")
    arm_obj = bpy.data.objects.new("CharacterArmature", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")

    edit_bones = {}
    for bname, (head, tail, _parent) in BONE_SPECS.items():
        eb = arm_data.edit_bones.new(bname)
        eb.head = head.copy()
        eb.tail = tail.copy()
        eb.roll = 0.0
        edit_bones[bname] = eb

    for bname, (_head, _tail, parent) in BONE_SPECS.items():
        if parent:
            edit_bones[bname].parent = edit_bones[parent]
            if (edit_bones[bname].head - edit_bones[parent].tail).length < 1e-4:
                edit_bones[bname].use_connect = True

    bpy.ops.object.mode_set(mode="OBJECT")
    arm_obj.select_set(False)
    return arm_obj


def smoothstep(edge0, edge1, x):
    if edge1 == edge0:
        return 1.0 if x >= edge1 else 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def point_seg_t_and_dist(p, a, b):
    ab = b - a
    len_sq = ab.length_squared
    if len_sq < 1e-8:
        return 0.0, (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / len_sq))
    return t, (p - (a + ab * t)).length


def bind_mesh_to_armature(obj, arm_obj, category):
    obj.parent = arm_obj
    mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj

    vgroups = {bname: obj.vertex_groups.new(name=bname) for bname in BONE_SPECS.keys()}

    for v in obj.data.vertices:
        p = v.co
        weights = {}

        if category in ("accessory", "hair"):
            weights["Head"] = 1.0

        elif category == "head":
            if p.z >= 1.245:
                weights["Head"] = 1.0
            elif p.z <= 1.13:
                weights["Chest"] = 1.0
            elif p.z < 1.19:
                w = smoothstep(1.13, 1.19, p.z)
                weights["Chest"] = 1.0 - w
                weights["Neck"] = w
            else:
                w = smoothstep(1.19, 1.245, p.z)
                weights["Neck"] = 1.0 - w
                weights["Head"] = w

        elif category == "top":
            sfx = ".L" if p.x >= 0 else ".R"
            ax = abs(p.x)
            arm_blend = 0.0
            if ax > 0.145 and 0.54 < p.z < 1.17:
                ua_h, ua_t, _ = BONE_SPECS["UpperArm" + sfx]
                la_h, la_t, _ = BONE_SPECS["LowerArm" + sfx]
                ha_h, ha_t, _ = BONE_SPECS["Hand" + sfx]
                _, d_ua = point_seg_t_and_dist(p, ua_h, ua_t)
                _, d_la = point_seg_t_and_dist(p, la_h, la_t)
                _, d_ha = point_seg_t_and_dist(p, ha_h, ha_t)
                if min(d_ua, d_la, d_ha) < 0.12 or ax > 0.195:
                    arm_blend = smoothstep(0.145, 0.195, ax)

            torso_w = {}
            if p.z < 0.85:
                w = smoothstep(0.75, 0.85, p.z)
                torso_w["Hips"] = 1.0 - w
                torso_w["Spine"] = w
            elif p.z < 1.00:
                w = smoothstep(0.85, 1.00, p.z)
                torso_w["Spine"] = 1.0 - w
                torso_w["Chest"] = w
            elif p.z < 1.14:
                torso_w["Chest"] = 1.0
            else:
                w = smoothstep(1.14, 1.21, p.z)
                torso_w["Chest"] = 1.0 - w
                torso_w["Neck"] = w

            arm_w = {}
            if arm_blend > 0.0:
                ua_h, ua_t, _ = BONE_SPECS["UpperArm" + sfx]
                la_h, la_t, _ = BONE_SPECS["LowerArm" + sfx]
                proj_ua = (p - ua_h).dot((ua_t - ua_h).normalized()) / (ua_t - ua_h).length
                proj_la = (p - la_h).dot((la_t - la_h).normalized()) / (la_t - la_h).length
                if proj_ua < 0.15:
                    w = smoothstep(-0.15, 0.15, proj_ua)
                    arm_w["Shoulder" + sfx] = 1.0 - w
                    arm_w["UpperArm" + sfx] = w
                elif proj_ua <= 0.82:
                    arm_w["UpperArm" + sfx] = 1.0
                elif proj_la < 0.18:
                    w = smoothstep(0.82, 1.18, proj_ua)
                    arm_w["UpperArm" + sfx] = 1.0 - w
                    arm_w["LowerArm" + sfx] = w
                elif proj_la <= 0.85:
                    arm_w["LowerArm" + sfx] = 1.0
                else:
                    w = smoothstep(0.85, 1.05, proj_la)
                    arm_w["LowerArm" + sfx] = 1.0 - w
                    arm_w["Hand" + sfx] = w

            for k, val in torso_w.items():
                weights[k] = weights.get(k, 0.0) + val * (1.0 - arm_blend)
            for k, val in arm_w.items():
                weights[k] = weights.get(k, 0.0) + val * arm_blend

        elif category == "bottom":
            sfx = ".L" if p.x >= 0 else ".R"
            if p.z > 0.78:
                w_sp = smoothstep(0.80, 0.88, p.z)
                weights["Hips"] = 1.0 - w_sp
                if w_sp > 0:
                    weights["Spine"] = w_sp
            elif p.z > 0.67:
                w_leg = smoothstep(0.78, 0.67, p.z)
                lateral = smoothstep(0.01, 0.06, abs(p.x))
                leg_part = w_leg * (0.45 + 0.55 * lateral)
                weights["Hips"] = 1.0 - leg_part
                weights["UpperLeg" + sfx] = leg_part
            elif p.z > 0.48:
                weights["UpperLeg" + sfx] = 1.0
            elif p.z > 0.36:
                w_low = smoothstep(0.48, 0.36, p.z)
                weights["UpperLeg" + sfx] = 1.0 - w_low
                weights["LowerLeg" + sfx] = w_low
            elif p.z > 0.12:
                weights["LowerLeg" + sfx] = 1.0
            else:
                w_foot = smoothstep(0.12, 0.07, p.z)
                weights["LowerLeg" + sfx] = 1.0 - w_foot
                weights["Foot" + sfx] = w_foot

        elif category == "shoes":
            sfx = ".L" if p.x >= 0 else ".R"
            if p.z > 0.105:
                w_low = smoothstep(0.105, 0.145, p.z)
                weights["Foot" + sfx] = 1.0 - w_low
                weights["LowerLeg" + sfx] = w_low
            else:
                weights["Foot" + sfx] = 1.0

        total = sum(weights.values())
        if total <= 1e-6:
            weights = {"Hips": 1.0}
            total = 1.0
        for bname, w in weights.items():
            if w > 1e-4:
                vgroups[bname].add([v.index], w / total, "REPLACE")


# ---------------------------------------------------------------------------
# 1. HEADS (Subsurf L2 on clean low-poly cage -> ~4,500 tris, glossy 3D eyes!)
# ---------------------------------------------------------------------------
def build_head(name, gender, mats):
    bm = bmesh.new()
    mat_list = [
        mats["skin"],       # 0
        mats["blush"],      # 1
        mats["eye_white"],  # 2
        mats["eye_iris"],   # 3
        mats["eye_pupil"],  # 4
        mats["hair"],       # 5
        mats["mouth"],      # 6
        mats["teeth"],      # 7
    ]

    is_f = gender == "female"
    jaw_w = 0.086 if is_f else 0.100
    cheek_w = 0.132 if is_f else 0.136
    cranium_w = 0.142 if is_f else 0.146

    # Clean 8-segment organic cage -> 32 smooth segments around after SUBSURF L2!
    profile = [
        (1.115, 0.068, 0.062, 0.064, 0.008),
        (1.185, 0.056, 0.054, 0.054, 0.003),
        (1.258, jaw_w, 0.118, 0.095, -0.008),
        (1.330, cheek_w, 0.135, 0.125, -0.003),
        (1.415, cranium_w, 0.136, 0.142, 0.002),
        (1.525, cranium_w * 0.88, 0.124, 0.134, 0.006),
        (1.588, cranium_w * 0.42, 0.062, 0.068, 0.005),
    ]

    n_seg = 8
    rings = []
    for idx, (z, rx, ry_f, ry_b, y_off) in enumerate(profile):
        ring = []
        for i in range(n_seg):
            ang = (i / n_seg) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            x = ca * rx
            if sa < 0:
                y = y_off + sa * ry_f
                if idx == 4 and 0.20 < abs(ca) < 0.78:
                    y += 0.007
                if idx == 2 and abs(ca) < 0.40:
                    y -= 0.009 if is_f else 0.006
            else:
                y = y_off + sa * ry_b
            ring.append(Vector((x, y, z)))
        rings.append(ring)

    add_loft_rings(bm, rings, cap_start=True, cap_end=True, mat_idx=0)
    head_base = finalize_bmesh_object(name + "_Base", bm, mat_list, subsurf_level=2)

    bm_feat = bmesh.new()
    # Rounded Pixar nose with soft warm blush
    add_sculpted_ellipsoid(
        bm_feat,
        center=(0.0, -0.142, 1.345),
        radii=(0.021 if is_f else 0.024, 0.024, 0.018 if is_f else 0.020),
        rot_euler=(0.15, 0.0, 0.0),
        u_seg=6,
        v_seg=4,
        mat_idx=1,
    )
    # Contoured Pixar ears
    for sx in (-1.0, 1.0):
        add_sculpted_ellipsoid(
            bm_feat,
            center=(sx * 0.138, 0.008, 1.365),
            radii=(0.018, 0.024, 0.036),
            rot_euler=(0.08, sx * -0.18, sx * 0.25),
            u_seg=6,
            v_seg=4,
            mat_idx=0,
        )

    # Expressive Pixar 3D Glossy Eyes (Sclera + Vibrant Iris + Bold Pupil + Eyelids + 3D Eyebrows)
    eye_x = 0.052
    eye_y = -0.114
    eye_z = 1.384
    eye_r = 0.030 if is_f else 0.028
    for sx in (-1.0, 1.0):
        add_sculpted_ellipsoid(
            bm_feat, center=(sx * eye_x, eye_y, eye_z), radii=(eye_r, eye_r * 0.92, eye_r * 1.06), u_seg=8, v_seg=4, mat_idx=2
        )
        add_sculpted_ellipsoid(
            bm_feat,
            center=(sx * eye_x * 0.97, eye_y - eye_r * 0.72, eye_z - 0.001),
            radii=(eye_r * 0.66, eye_r * 0.34, eye_r * 0.70),
            rot_euler=(0.0, 0.0, sx * -0.12),
            u_seg=8,
            v_seg=4,
            mat_idx=3,
        )
        add_sculpted_ellipsoid(
            bm_feat,
            center=(sx * eye_x * 0.96, eye_y - eye_r * 0.94, eye_z - 0.001),
            radii=(eye_r * 0.40, eye_r * 0.20, eye_r * 0.44),
            rot_euler=(0.0, 0.0, sx * -0.12),
            u_seg=6,
            v_seg=3,
            mat_idx=4,
        )
        lid_pts = [
            Vector((sx * (eye_x - 0.028), eye_y - 0.015, eye_z + 0.008)),
            Vector((sx * (eye_x + 0.000), eye_y - 0.027, eye_z + 0.026)),
            Vector((sx * (eye_x + 0.028), eye_y - 0.012, eye_z + 0.009)),
        ]
        add_sculpted_tube_along_points(bm_feat, lid_pts, [0.0045, 0.0075, 0.0045], n_seg=5, mat_idx=5 if is_f else 0)
        brow_z = eye_z + (0.044 if is_f else 0.042)
        brow_r = 0.0068 if is_f else 0.0095
        brow_pts = [
            Vector((sx * (eye_x - 0.026), eye_y - 0.018, brow_z - 0.002)),
            Vector((sx * (eye_x + 0.002), eye_y - 0.025, brow_z + 0.008)),
            Vector((sx * (eye_x + 0.032), eye_y - 0.008, brow_z - 0.003)),
        ]
        add_sculpted_tube_along_points(bm_feat, brow_pts, [brow_r * 0.72, brow_r, brow_r * 0.55], n_seg=5, mat_idx=5)

    smile_pts = [
        Vector((-0.034, -0.118, 1.298)),
        Vector((0.000, -0.134, 1.284)),
        Vector((0.034, -0.118, 1.298)),
    ]
    add_sculpted_tube_along_points(bm_feat, smile_pts, [0.0045, 0.0095, 0.0045], n_seg=5, mat_idx=6)
    teeth_pts = [
        Vector((-0.022, -0.125, 1.293)),
        Vector((0.000, -0.131, 1.289)),
        Vector((0.022, -0.125, 1.293)),
    ]
    add_sculpted_tube_along_points(bm_feat, teeth_pts, [0.0035, 0.006, 0.0035], n_seg=4, mat_idx=7)

    feat_obj = finalize_bmesh_object(name + "_Feat", bm_feat, mat_list, subsurf_level=1)
    bpy.ops.object.select_all(action="DESELECT")
    head_base.select_set(True)
    feat_obj.select_set(True)
    bpy.context.view_layer.objects.active = head_base
    bpy.ops.object.join()
    head_base.name = name
    set_smooth_shading(head_base.data)
    head_base.select_set(False)
    return head_base


# ---------------------------------------------------------------------------
# 2. HAIR (BezierCurve + bevel_depth + taper_object -> Mesh + SUBSURF)
#    Full-coverage sculpted skullcap + lush Pixar chunks (~2,400 tris!)
# ---------------------------------------------------------------------------
def create_taper_curve(name, profile_points):
    cdata = bpy.data.curves.new(name + "_TaperData", type="CURVE")
    cdata.dimensions = "3D"
    spline = cdata.splines.new("BEZIER")
    spline.bezier_points.add(len(profile_points) - 1)
    for i, (x, y) in enumerate(profile_points):
        bp = spline.bezier_points[i]
        bp.co = Vector((x, y, 0.0))
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    tobj = bpy.data.objects.new(name + "_Taper", cdata)
    bpy.context.scene.collection.objects.link(tobj)
    return tobj


def build_hair_from_strands(name, strands, mats, bevel_depth=0.042):
    taper_obj = create_taper_curve(
        name,
        [(-1.0, 0.35), (-0.50, 0.96), (0.0, 1.0), (0.60, 0.72), (1.0, 0.12)],
    )

    curve_data = bpy.data.curves.new(name + "_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = 2
    curve_data.bevel_depth = bevel_depth
    curve_data.bevel_resolution = 0
    curve_data.use_fill_caps = True
    curve_data.taper_object = taper_obj

    for s in strands:
        pts = s["pts"]
        base_r = s.get("radius", 1.0)
        spline = curve_data.splines.new("BEZIER")
        spline.bezier_points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            bp = spline.bezier_points[i]
            bp.co = Vector(p)
            bp.radius = base_r
            bp.handle_left_type = "AUTO"
            bp.handle_right_type = "AUTO"

    hair_obj = bpy.data.objects.new(name, curve_data)
    bpy.context.scene.collection.objects.link(hair_obj)
    hair_obj.data.materials.append(mats["hair"])

    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = hair_obj
    hair_obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    hair_obj = bpy.context.active_object
    hair_obj.name = name
    bpy.data.objects.remove(taper_obj, do_unlink=True)

    # Full-coverage sculpted back/top skullcap so zero skin ever peeks through sides or back!
    bm_cap = bmesh.new()
    cap_profile = [
        (1.305, 0.116, 0.000, 0.136, 0.028),  # nape of neck behind ears
        (1.375, 0.138, 0.015, 0.146, 0.024),  # mid back & behind ears
        (1.445, 0.146, 0.088, 0.152, 0.014),  # temples & upper back
        (1.510, 0.145, 0.125, 0.150, 0.008),  # forehead hairline
        (1.565, 0.122, 0.114, 0.126, 0.006),  # upper crown
        (1.602, 0.056, 0.052, 0.058, 0.005),  # apex
    ]
    cap_rings = []
    for z, rx, ry_f, ry_b, y_off in cap_profile:
        ring = []
        for i in range(8):
            a = (i / 8) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            y = y_off + (sa * ry_f if sa < 0 else sa * ry_b)
            ring.append(Vector((ca * rx, y, z)))
        cap_rings.append(ring)
    add_loft_rings(bm_cap, cap_rings, cap_start=True, cap_end=True, mat_idx=0)
    cap_obj = finalize_bmesh_object(name + "_Cap", bm_cap, [mats["hair"]], subsurf_level=1)

    bpy.ops.object.select_all(action="DESELECT")
    cap_obj.select_set(True)
    hair_obj.select_set(True)
    bpy.context.view_layer.objects.active = hair_obj
    bpy.ops.object.join()

    sub = hair_obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)

    set_smooth_shading(hair_obj.data)
    hair_obj.select_set(False)
    return hair_obj


def build_all_hairstyles(mats):
    hairs = {}

    # 1. Hair_SidePart (Pixar hero swept quiff + full side & back volume)
    sidepart_strands = [
        {"pts": [(-0.080, -0.070, 1.565), (-0.010, -0.145, 1.615), (0.072, -0.138, 1.588), (0.132, -0.075, 1.515)], "radius": 1.45},
        {"pts": [(-0.088, -0.015, 1.595), (0.005, -0.095, 1.640), (0.095, -0.078, 1.595), (0.146, -0.010, 1.495)], "radius": 1.38},
        {"pts": [(-0.105, -0.095, 1.535), (-0.040, -0.146, 1.565), (0.032, -0.142, 1.542)], "radius": 1.05},
        {"pts": [(-0.095, -0.030, 1.565), (-0.146, -0.025, 1.485), (-0.142, 0.025, 1.385)], "radius": 1.18},
        {"pts": [(0.095, -0.030, 1.565), (0.146, -0.025, 1.485), (0.142, 0.025, 1.385)], "radius": 1.18},
        {"pts": [(-0.065, 0.045, 1.600), (-0.095, 0.140, 1.495), (-0.078, 0.125, 1.320)], "radius": 1.38},
        {"pts": [(0.000, 0.050, 1.610), (0.000, 0.155, 1.495), (0.000, 0.130, 1.310)], "radius": 1.42},
        {"pts": [(0.065, 0.045, 1.600), (0.095, 0.140, 1.495), (0.078, 0.125, 1.320)], "radius": 1.38},
    ]
    hairs["Hair_SidePart"] = build_hair_from_strands("Hair_SidePart", sidepart_strands, mats, bevel_depth=0.042)

    # 2. Hair_Spiky
    spiky_strands = [
        {"pts": [(0.000, -0.080, 1.545), (0.000, -0.145, 1.618), (0.010, -0.172, 1.652)], "radius": 1.18},
        {"pts": [(-0.058, -0.072, 1.548), (-0.085, -0.128, 1.612), (-0.110, -0.142, 1.640)], "radius": 1.12},
        {"pts": [(0.058, -0.072, 1.548), (0.085, -0.128, 1.612), (0.110, -0.142, 1.640)], "radius": 1.12},
        {"pts": [(0.000, -0.005, 1.585), (0.000, -0.038, 1.645), (0.000, -0.065, 1.668)], "radius": 1.24},
        {"pts": [(-0.075, 0.005, 1.565), (-0.128, -0.008, 1.612), (-0.158, -0.022, 1.625)], "radius": 1.08},
        {"pts": [(0.075, 0.005, 1.565), (0.128, -0.008, 1.612), (0.158, -0.022, 1.625)], "radius": 1.08},
        {"pts": [(-0.075, 0.065, 1.580), (-0.100, 0.142, 1.485), (-0.080, 0.128, 1.320)], "radius": 1.32},
        {"pts": [(0.000, 0.070, 1.590), (0.000, 0.156, 1.490), (0.000, 0.132, 1.315)], "radius": 1.36},
        {"pts": [(0.075, 0.065, 1.580), (0.100, 0.142, 1.485), (0.080, 0.128, 1.320)], "radius": 1.32},
    ]
    hairs["Hair_Spiky"] = build_hair_from_strands("Hair_Spiky", spiky_strands, mats, bevel_depth=0.039)

    # 3. Hair_Short
    short_strands = [
        {"pts": [(-0.085, -0.088, 1.545), (0.000, -0.135, 1.590), (0.088, -0.102, 1.552)], "radius": 1.28},
        {"pts": [(-0.070, -0.015, 1.595), (0.000, -0.062, 1.620), (0.078, -0.022, 1.590)], "radius": 1.32},
        {"pts": [(-0.118, -0.035, 1.515), (-0.144, 0.005, 1.425), (-0.132, 0.045, 1.345)], "radius": 1.05},
        {"pts": [(0.118, -0.035, 1.515), (0.144, 0.005, 1.425), (0.132, 0.045, 1.345)], "radius": 1.05},
        {"pts": [(-0.062, 0.060, 1.585), (-0.088, 0.142, 1.485), (-0.065, 0.125, 1.325)], "radius": 1.30},
        {"pts": [(0.000, 0.065, 1.595), (0.000, 0.152, 1.485), (0.000, 0.128, 1.320)], "radius": 1.34},
        {"pts": [(0.062, 0.060, 1.585), (0.088, 0.142, 1.485), (0.065, 0.125, 1.325)], "radius": 1.30},
    ]
    hairs["Hair_Short"] = build_hair_from_strands("Hair_Short", short_strands, mats, bevel_depth=0.040)

    # 4. Hair_Bob
    bob_strands = [
        {"pts": [(-0.045, -0.065, 1.585), (-0.115, -0.122, 1.505), (-0.152, -0.068, 1.385), (-0.130, -0.038, 1.258)], "radius": 1.32},
        {"pts": [(0.045, -0.065, 1.585), (0.115, -0.122, 1.505), (0.152, -0.068, 1.385), (0.130, -0.038, 1.258)], "radius": 1.32},
        {"pts": [(-0.065, -0.105, 1.545), (0.015, -0.148, 1.535), (0.095, -0.122, 1.495)], "radius": 1.10},
        {"pts": [(-0.088, 0.005, 1.585), (-0.158, 0.025, 1.450), (-0.158, 0.035, 1.315), (-0.118, 0.025, 1.230)], "radius": 1.36},
        {"pts": [(0.088, 0.005, 1.585), (0.158, 0.025, 1.450), (0.158, 0.035, 1.315), (0.118, 0.025, 1.230)], "radius": 1.36},
        {"pts": [(-0.068, 0.055, 1.595), (-0.105, 0.148, 1.455), (-0.106, 0.150, 1.305), (-0.078, 0.112, 1.222)], "radius": 1.38},
        {"pts": [(0.000, 0.060, 1.605), (0.000, 0.160, 1.455), (0.000, 0.158, 1.300), (0.000, 0.115, 1.218)], "radius": 1.42},
        {"pts": [(0.068, 0.055, 1.595), (0.105, 0.148, 1.455), (0.106, 0.150, 1.305), (0.078, 0.112, 1.222)], "radius": 1.38},
    ]
    hairs["Hair_Bob"] = build_hair_from_strands("Hair_Bob", bob_strands, mats, bevel_depth=0.043)

    # 5. Hair_Ponytail
    ponytail_strands = [
        {"pts": [(-0.065, -0.095, 1.555), (0.010, -0.145, 1.545), (0.095, -0.110, 1.500)], "radius": 1.12},
        {"pts": [(-0.080, -0.070, 1.565), (-0.138, -0.020, 1.500), (-0.100, 0.095, 1.490), (0.000, 0.158, 1.482)], "radius": 1.18},
        {"pts": [(0.080, -0.070, 1.565), (0.138, -0.020, 1.500), (0.100, 0.095, 1.490), (0.000, 0.158, 1.482)], "radius": 1.18},
        {"pts": [(0.000, -0.080, 1.585), (0.000, 0.018, 1.622), (0.000, 0.112, 1.558), (0.000, 0.162, 1.482)], "radius": 1.28},
        {"pts": [(0.000, 0.165, 1.482), (0.000, 0.248, 1.468), (0.000, 0.270, 1.335), (0.000, 0.235, 1.185)], "radius": 1.42},
        {"pts": [(-0.018, 0.168, 1.480), (-0.052, 0.238, 1.442), (-0.052, 0.248, 1.312), (-0.028, 0.218, 1.198)], "radius": 1.08},
        {"pts": [(0.018, 0.168, 1.480), (0.052, 0.238, 1.442), (0.052, 0.248, 1.312), (0.028, 0.218, 1.198)], "radius": 1.08},
    ]
    hairs["Hair_Ponytail"] = build_hair_from_strands("Hair_Ponytail", ponytail_strands, mats, bevel_depth=0.041)

    return hairs


# ---------------------------------------------------------------------------
# 3. TOPS (Seamless shoulders, wider waist hem over bottoms, 5-fingered hands)
# ---------------------------------------------------------------------------
def add_stylized_arms_and_hands(bm, sleeve_short=False, mat_sleeve=0, mat_skin=2):
    for side in (-1.0, 1.0):
        # Tuck deltoid inside upper chest so shoulder silhouette blends seamlessly!
        sh = Vector((side * 0.118, 0.002, 1.085))
        deltoid = Vector((side * 0.178, 0.004, 1.068))
        mid_ua = Vector((side * 0.228, 0.008, 0.975))
        elbow = Vector((side * 0.270, 0.010, 0.895))
        mid_la = Vector((side * 0.302, -0.005, 0.805))
        wrist = Vector((side * 0.325, -0.020, 0.720))

        if sleeve_short:
            add_sculpted_tube_along_points(
                bm, [sh, deltoid, mid_ua], [(0.072, 0.068), (0.060, 0.056), (0.052, 0.049)], n_seg=6, mat_idx=mat_sleeve
            )
            add_sculpted_tube_along_points(
                bm, [mid_ua + Vector((-side * 0.01, 0, 0.02)), elbow, mid_la, wrist],
                [0.041, 0.037, 0.034, 0.027], n_seg=6, mat_idx=mat_skin
            )
        else:
            cuff = wrist + Vector((-side * 0.008, 0.005, 0.024))
            add_sculpted_tube_along_points(
                bm, [sh, deltoid, mid_ua, elbow, mid_la, cuff],
                [(0.074, 0.068), (0.060, 0.056), (0.050, 0.048), (0.045, 0.044), (0.040, 0.039), (0.036, 0.035)],
                n_seg=6, mat_idx=mat_sleeve
            )
            add_sculpted_tube_along_points(bm, [cuff, wrist], [0.028, 0.026], n_seg=6, mat_idx=mat_skin)

        # Stylized 5-fingered Pixar Hand
        hand_dir = Vector((side * 0.22, -0.10, -0.96)).normalized()
        palm = wrist + hand_dir * 0.036
        add_sculpted_ellipsoid(bm, center=palm, radii=(0.021, 0.032, 0.038), rot_euler=(0.12, side * 0.24, 0.0), u_seg=5, v_seg=3, mat_idx=mat_skin)
        for y_off, flen, frad in [(-0.019, 0.042, 0.0068), (-0.006, 0.047, 0.0070), (0.007, 0.043, 0.0066), (0.018, 0.035, 0.0058)]:
            f0 = palm + Vector((side * 0.005, y_off, -0.024))
            f1 = f0 + Vector((-side * 0.004, y_off * 0.1, -flen))
            add_sculpted_tube_along_points(bm, [f0, f1], [frad, frad * 0.72], n_seg=4, mat_idx=mat_skin)
        t0 = palm + Vector((-side * 0.006, -0.022, -0.004))
        t1 = t0 + Vector((-side * 0.018, -0.024, -0.028))
        add_sculpted_tube_along_points(bm, [t0, t1], [0.0080, 0.0062], n_seg=4, mat_idx=mat_skin)


def build_top(name, style, mats):
    bm = bmesh.new()
    mat_list = [mats["top_main"], mats["top_inner"], mats["skin"], mats["gold"]]

    # Bottom pelvis is rx<=0.140, ry<=0.095 -> Top hem is rx=0.162, ry=0.114 so ZERO waist Z-fighting!
    if style == "hoodie":
        torso_profile = [
            (0.725, 0.164, 0.118, 0.116),
            (0.785, 0.164, 0.120, 0.116),
            (0.880, 0.158, 0.114, 0.112),
            (0.990, 0.168, 0.116, 0.112),
            (1.090, 0.174, 0.106, 0.104),
            (1.138, 0.114, 0.084, 0.084),
            (1.160, 0.072, 0.066, 0.068),
        ]
    elif style in ("blazer", "tuxedo"):
        torso_profile = [
            (0.705, 0.166, 0.116, 0.116),
            (0.790, 0.152, 0.108, 0.108),
            (0.885, 0.144, 0.102, 0.102),
            (0.995, 0.164, 0.112, 0.108),
            (1.095, 0.172, 0.104, 0.102),
            (1.138, 0.106, 0.078, 0.078),
            (1.158, 0.070, 0.064, 0.066),
        ]
    else:  # vest, polo
        torso_profile = [
            (0.745, 0.158, 0.112, 0.112),
            (0.840, 0.146, 0.104, 0.104),
            (0.965, 0.158, 0.110, 0.106),
            (1.088, 0.168, 0.102, 0.100),
            (1.138, 0.104, 0.076, 0.076),
            (1.158, 0.068, 0.063, 0.064),
        ]

    n_seg = 10
    rings = []
    for z, rx, ry_f, ry_b in torso_profile:
        ring = []
        for i in range(n_seg):
            a = (i / n_seg) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            ring.append(Vector((ca * rx, sa * ry_f if sa < 0 else sa * ry_b, z)))
        rings.append(ring)
    add_loft_rings(bm, rings, cap_start=True, cap_end=True, mat_idx=0)

    if style in ("blazer", "tuxedo", "vest"):
        add_sculpted_ellipsoid(bm, center=(0.0, -0.102, 1.035), radii=(0.044, 0.020, 0.096), rot_euler=(0.06, 0.0, 0.0), u_seg=5, v_seg=3, mat_idx=1)
        collar_pts = [
            Vector((-0.052, -0.060, 1.136)),
            Vector((-0.066, 0.000, 1.152)),
            Vector((0.000, 0.068, 1.158)),
            Vector((0.066, 0.000, 1.152)),
            Vector((0.052, -0.060, 1.136)),
        ]
        add_sculpted_tube_along_points(bm, collar_pts, [0.015] * 5, n_seg=5, mat_idx=1)
        if style in ("blazer", "tuxedo"):
            for sx in (-1.0, 1.0):
                lapel_pts = [
                    Vector((sx * 0.052, -0.056, 1.134)),
                    Vector((sx * 0.072, -0.104, 1.055)),
                    Vector((sx * 0.048, -0.112, 0.975)),
                    Vector((sx * 0.014, -0.108, 0.905)),
                ]
                add_sculpted_tube_along_points(bm, lapel_pts, [0.014, 0.020, 0.016, 0.010], n_seg=5, mat_idx=0)
            for bz in (0.90, 0.82):
                add_sculpted_ellipsoid(bm, center=(0.012, -0.110, bz), radii=(0.008, 0.005, 0.008), u_seg=5, v_seg=3, mat_idx=3)
        if style == "tuxedo":
            for sx in (-1.0, 1.0):
                add_sculpted_ellipsoid(bm, center=(sx * 0.024, -0.100, 1.116), radii=(0.022, 0.010, 0.014), rot_euler=(0.0, sx * 0.15, 0.0), u_seg=5, v_seg=3, mat_idx=3)
        elif style == "vest":
            tie_pts = [Vector((0.0, -0.100, 1.116)), Vector((0.0, -0.115, 1.020)), Vector((0.0, -0.110, 0.895))]
            add_sculpted_tube_along_points(bm, tie_pts, [0.014, 0.018, 0.008], n_seg=5, mat_idx=3)
    elif style == "hoodie":
        hood_pts = [
            Vector((-0.072, -0.058, 1.125)), Vector((-0.112, 0.020, 1.142)),
            Vector((0.000, 0.122, 1.125)), Vector((0.112, 0.020, 1.142)), Vector((0.072, -0.058, 1.125)),
        ]
        add_sculpted_tube_along_points(bm, hood_pts, [0.026, 0.036, 0.044, 0.036, 0.026], n_seg=5, mat_idx=0)
        add_sculpted_ellipsoid(bm, center=(0.0, -0.114, 0.820), radii=(0.084, 0.020, 0.046), u_seg=6, v_seg=3, mat_idx=0)
        for sx in (-1.0, 1.0):
            add_sculpted_tube_along_points(bm, [Vector((sx * 0.030, -0.086, 1.115)), Vector((sx * 0.032, -0.118, 0.985))], [0.0055, 0.006], n_seg=4, mat_idx=1)
    elif style == "polo":
        collar_pts = [
            Vector((-0.048, -0.064, 1.136)), Vector((-0.072, 0.002, 1.152)),
            Vector((0.000, 0.074, 1.160)), Vector((0.072, 0.002, 1.152)), Vector((0.048, -0.064, 1.136)),
        ]
        add_sculpted_tube_along_points(bm, collar_pts, [0.017] * 5, n_seg=5, mat_idx=1)
        add_sculpted_ellipsoid(bm, center=(0.0, -0.106, 1.055), radii=(0.016, 0.012, 0.068), u_seg=5, v_seg=3, mat_idx=1)

    add_stylized_arms_and_hands(bm, sleeve_short=(style == "polo"), mat_sleeve=1 if style == "vest" else 0, mat_skin=2)
    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)


# ---------------------------------------------------------------------------
# 4. BOTTOMS (Clean slim pelvis tucked inside Top hem + sculpted legs, ~1,800 tris)
# ---------------------------------------------------------------------------
def build_bottom(name, style, mats):
    bm = bmesh.new()
    mat_list = [mats["bottom"], mats["skin"], mats["gold"]]

    # Tucked neatly inside Top hem (rx<=0.138, ry<=0.094 -> ZERO overlap/z-fighting!)
    pelvis_profile = [
        (0.675, 0.138, 0.090, 0.096),
        (0.740, 0.140, 0.094, 0.098),
        (0.825, 0.128, 0.088, 0.090),
    ]
    rings = []
    for z, rx, ry_f, ry_b in pelvis_profile:
        ring = []
        for i in range(8):
            a = (i / 8) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            ring.append(Vector((ca * rx, sa * ry_f if sa < 0 else sa * ry_b, z)))
        rings.append(ring)
    add_loft_rings(bm, rings, cap_start=True, cap_end=True, mat_idx=0)

    if style == "skirt":
        skirt_profile = [
            (0.455, 0.215, 0.165, 0.175),
            (0.585, 0.184, 0.138, 0.144),
            (0.720, 0.156, 0.112, 0.118),
            (0.815, 0.132, 0.092, 0.094),
        ]
        s_rings = []
        for z, rx, ry_f, ry_b in skirt_profile:
            ring = []
            for i in range(12):
                a = (i / 12) * math.tau
                pleat = 1.0 + 0.04 * math.sin(i * math.pi) * (0.815 - z) * 2.4
                ca, sa = math.cos(a), math.sin(a)
                ring.append(Vector((ca * rx * pleat, (sa * ry_f if sa < 0 else sa * ry_b) * pleat, z)))
            s_rings.append(ring)
        add_loft_rings(bm, s_rings, cap_start=False, cap_end=True, mat_idx=0)

    for sx in (-1.0, 1.0):
        hip_x = sx * 0.084
        if style in ("slim_pants", "jeans"):
            rs = 1.08 if style == "jeans" else 1.0
            leg_pts = [
                Vector((hip_x, 0.002, 0.745)),
                Vector((hip_x, -0.005, 0.420)),
                Vector((hip_x, 0.005, 0.100)),
            ]
            leg_r = [0.068 * rs, 0.052 * rs, 0.043 * rs]
            add_sculpted_tube_along_points(bm, leg_pts, leg_r, n_seg=5, mat_idx=0)
        elif style == "shorts":
            add_sculpted_tube_along_points(
                bm, [Vector((hip_x, 0.002, 0.745)), Vector((hip_x, -0.002, 0.495))], [0.072, 0.062], n_seg=6, mat_idx=0
            )
            add_sculpted_tube_along_points(
                bm, [Vector((hip_x, -0.002, 0.520)), Vector((hip_x, -0.005, 0.420)), Vector((hip_x, 0.004, 0.260)), Vector((hip_x, 0.005, 0.095))],
                [0.050, 0.045, 0.041, 0.033], n_seg=6, mat_idx=1
            )
        else:
            add_sculpted_tube_along_points(
                bm, [Vector((hip_x, 0.002, 0.735)), Vector((hip_x, -0.005, 0.420)), Vector((hip_x, 0.004, 0.260)), Vector((hip_x, 0.005, 0.095))],
                [0.060, 0.045, 0.041, 0.033], n_seg=6, mat_idx=1
            )

    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=2)


# ---------------------------------------------------------------------------
# 5. SHOES (Detailed 3D Sneakers with white sole, toe cap, laces / Loafers)
# ---------------------------------------------------------------------------
def build_shoes(name, style, mats):
    bm = bmesh.new()
    mat_list = [mats["shoes"], mats["shoes_sole"], mats["gold"]]

    for sx in (-1.0, 1.0):
        cx = sx * 0.085
        sole_rings = []
        for z, rx, ry_f, ry_b in [(0.000, 0.049, 0.145, 0.068), (0.015, 0.054, 0.155, 0.072), (0.032, 0.053, 0.150, 0.070)]:
            ring = []
            for i in range(8):
                a = (i / 8) * math.tau
                ca, sa = math.cos(a), math.sin(a)
                ring.append(Vector((cx + ca * rx, sa * ry_f if sa < 0 else sa * ry_b, z)))
            sole_rings.append(ring)
        add_loft_rings(bm, sole_rings, cap_start=True, cap_end=True, mat_idx=1 if style == "sneakers" else 0)

        u_rings = []
        for z, rx, ry_f, ry_b, y_off in [
            (0.028, 0.049, 0.142, 0.066, 0.0),
            (0.060, 0.047, 0.128, 0.062, -0.006),
            (0.092, 0.043, 0.068, 0.056, 0.008),
            (0.116, 0.039, 0.044, 0.046, 0.008),
        ]:
            ring = []
            for i in range(8):
                a = (i / 8) * math.tau
                ca, sa = math.cos(a), math.sin(a)
                ring.append(Vector((cx + ca * rx, y_off + (sa * ry_f if sa < 0 else sa * ry_b), z)))
            u_rings.append(ring)
        add_loft_rings(bm, u_rings, cap_start=True, cap_end=True, mat_idx=0)

        if style == "sneakers":
            add_sculpted_ellipsoid(bm, center=(cx, -0.116, 0.044), radii=(0.044, 0.035, 0.023), u_seg=6, v_seg=3, mat_idx=1)
            add_sculpted_ellipsoid(bm, center=(cx, -0.042, 0.095), radii=(0.024, 0.015, 0.030), rot_euler=(0.45, 0, 0), u_seg=5, v_seg=3, mat_idx=1)
            for ly, lz in [(-0.086, 0.070), (-0.066, 0.082), (-0.048, 0.094)]:
                add_sculpted_tube_along_points(bm, [Vector((cx - 0.030, ly, lz - 0.004)), Vector((cx, ly - 0.006, lz + 0.004)), Vector((cx + 0.030, ly, lz - 0.004))], [0.005, 0.0055, 0.005], n_seg=4, mat_idx=1)
        else:
            add_sculpted_tube_along_points(bm, [Vector((cx - 0.044, -0.055, 0.064)), Vector((cx, -0.068, 0.082)), Vector((cx + 0.044, -0.055, 0.064))], [0.008, 0.010, 0.008], n_seg=4, mat_idx=0)
            add_sculpted_ellipsoid(bm, center=(cx, -0.072, 0.084), radii=(0.016, 0.008, 0.008), u_seg=5, v_seg=3, mat_idx=2)

    obj = finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)
    min_z = min(v.co.z for v in obj.data.vertices)
    if abs(min_z) > 1e-5:
        for v in obj.data.vertices:
            v.co.z -= min_z
        obj.data.update()
    return obj


# ---------------------------------------------------------------------------
# 6. ACCESSORIES (Bound 100% to Head bone)
# ---------------------------------------------------------------------------
def build_glasses(name, sunglasses, mats):
    bm = bmesh.new()
    mat_list = [mats["accessory"], mats["sunglass_lens"] if sunglasses else mats["glass_lens"]]
    eye_x, lens_y, lens_z = 0.054, -0.154, 1.384
    r_x = 0.040 if not sunglasses else 0.044
    r_z = 0.032 if not sunglasses else 0.030
    ft = 0.0072 if not sunglasses else 0.0058

    for sx in (-1.0, 1.0):
        cx = sx * eye_x
        rim_pts = []
        for i in range(11):
            a = (i / 10) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            sq_x = math.copysign(abs(ca) ** 0.78, ca) * r_x
            sq_z = math.copysign(abs(sa) ** 0.78, sa) * r_z
            rim_pts.append(Vector((cx + sq_x, lens_y + abs(sq_x) * 0.14, lens_z + sq_z)))
        add_sculpted_tube_along_points(bm, rim_pts, [ft] * len(rim_pts), n_seg=4, cap_start=False, cap_end=False, mat_idx=0)
        add_sculpted_ellipsoid(bm, center=(cx, lens_y + 0.003, lens_z), radii=(r_x * 0.88, 0.003, r_z * 0.86), u_seg=6, v_seg=3, mat_idx=1)
        arm_pts = [
            Vector((sx * (eye_x + r_x * 0.92), lens_y + 0.008, lens_z + 0.010)),
            Vector((sx * 0.138, -0.075, lens_z + 0.008)),
            Vector((sx * 0.144, 0.002, lens_z + 0.006)),
            Vector((sx * 0.140, 0.035, lens_z - 0.022)),
        ]
        add_sculpted_tube_along_points(bm, arm_pts, [0.0052, 0.0048, 0.0048, 0.0042], n_seg=4, mat_idx=0)

    add_sculpted_tube_along_points(
        bm,
        [Vector((-0.018, lens_y + 0.004, lens_z + 0.006)), Vector((0.0, lens_y - 0.002, lens_z + 0.010)), Vector((0.018, lens_y + 0.004, lens_z + 0.006))],
        [0.006, 0.0065, 0.006], n_seg=4, mat_idx=0
    )
    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)


def build_fedora(name, mats):
    bm = bmesh.new()
    mat_list = [mats["accessory"], mats["gold"]]
    brim_levels = [
        (1.548, 0.228, 0.245, 0.238), (1.560, 0.232, 0.248, 0.242),
        (1.566, 0.155, 0.165, 0.165), (1.600, 0.150, 0.158, 0.160),
        (1.655, 0.130, 0.140, 0.142), (1.682, 0.095, 0.105, 0.108),
    ]
    rings = []
    for idx, (z, rx, ry_f, ry_b) in enumerate(brim_levels):
        ring = []
        for i in range(12):
            a = (i / 12) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            y = sa * ry_f if sa < 0 else sa * ry_b
            dz = (-0.012 * (-sa) if sa < 0 else 0.016 * sa) if idx <= 1 else (-0.014 * (1.0 - abs(ca)) if idx == 5 else 0.0)
            ring.append(Vector((ca * rx, y + 0.006, z + dz)))
        rings.append(ring)
    add_loft_rings(bm, rings, cap_start=True, cap_end=True, mat_idx=0)
    band_rings = [
        [Vector((math.cos((i / 12) * math.tau) * 0.156, math.sin((i / 12) * math.tau) * 0.165 + 0.006, z)) for i in range(12)]
        for z in (1.568, 1.596)
    ]
    add_loft_rings(bm, band_rings, cap_start=False, cap_end=False, mat_idx=1)
    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)


def build_crown(name, mats):
    bm = bmesh.new()
    mat_list = [mats["gold"], mats["accessory"]]
    n_seg = 12
    base_rings = []
    for z, r, wamp in [(1.594, 0.118, 0.0), (1.628, 0.125, 0.0), (1.674, 0.138, 0.032)]:
        ring = []
        for i in range(n_seg):
            a = (i / n_seg) * math.tau
            spike = wamp * (1.0 if i % 2 == 0 else -0.55)
            ring.append(Vector((math.cos(a) * r, math.sin(a) * r + 0.005, z + spike)))
        base_rings.append(ring)
    add_loft_rings(bm, base_rings, cap_start=True, cap_end=False, mat_idx=0)
    for i in range(0, n_seg, 2):
        a = (i / n_seg) * math.tau
        add_sculpted_ellipsoid(bm, center=(math.cos(a) * 0.138, math.sin(a) * 0.138 + 0.005, 1.706), radii=(0.011, 0.011, 0.011), u_seg=5, v_seg=3, mat_idx=0)
        add_sculpted_ellipsoid(bm, center=(math.cos(a) * 0.128, math.sin(a) * 0.128 + 0.005, 1.632), radii=(0.009, 0.009, 0.011), u_seg=5, v_seg=3, mat_idx=1)
    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)


# ---------------------------------------------------------------------------
# 7. FIVE NATIVE NLA ANIMATIONS (Verified exact Blender Pose-Bone Local Axes!)
#
# CRITICAL BLENDER POSE-BONE AXIS REFERENCE:
#   - Hips points +Z (up):
#       local +X = world +X (left), local +Y = world +Z (UP), local +Z = world -Y (FORWARD)!
#       => Drop hips DOWN by 0.21 m => loc = (0, -0.21, -0.02)!
#   - UpperLeg / LowerLeg point -Z (down):
#       local +X = world +X, local +Y = world -Z (down), local +Z = world +Y (BACK)!
#       => Right-hand rule around +X: NEGATIVE X rotation (-88°) swings leg FORWARD (-Y)!
#       => Bending knee backward (shins down from horizontal thigh) => POSITIVE X (+88°)!
#   - UpperArm.L points (+X, -Z) down-left:
#       Forward swing (-Y) = NEGATIVE X; Raise arm up = POSITIVE Z; Lower = NEGATIVE Z.
# ---------------------------------------------------------------------------
def build_animations(arm_obj):
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")

    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"

    arm_obj.animation_data_create()

    def reset_pose():
        for pb in arm_obj.pose.bones:
            pb.location = (0.0, 0.0, 0.0)
            pb.rotation_euler = (0.0, 0.0, 0.0)
            pb.scale = (1.0, 1.0, 1.0)

    def key_bones(frame, bone_transforms):
        for bname, tf in bone_transforms.items():
            pb = arm_obj.pose.bones[bname]
            if "loc" in tf:
                pb.location = tf["loc"]
                pb.keyframe_insert("location", frame=frame)
            if "rot" in tf:
                pb.rotation_euler = tuple(math.radians(a) for a in tf["rot"])
                pb.keyframe_insert("rotation_euler", frame=frame)

    def push_nla(clip_name, frame_start, frame_end, keyframes_fn):
        reset_pose()
        act = bpy.data.actions.new(name=clip_name)
        arm_obj.animation_data.action = act
        keyframes_fn()
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = clip_name
        strip = track.strips.new(clip_name, frame_start, act)
        strip.frame_end = frame_end
        if hasattr(strip, "action_slot") and getattr(act, "slots", None):
            strip.action_slot = act.slots[0]
        arm_obj.animation_data.action = None

    # 1. Idle (60 frames loop: relaxed breathing & subtle sway)
    def anim_idle():
        for f, breath, sway, head_tilt in [
            (1, 0.0, 0.0, 0.0),
            (16, 0.008, 1.2, 1.8),
            (31, 0.012, 0.0, 0.0),
            (46, 0.005, -1.2, -1.8),
            (61, 0.0, 0.0, 0.0),
        ]:
            key_bones(
                f,
                {
                    "Hips": {"loc": (0.0, -breath * 0.4, 0.0), "rot": (0.0, sway, 0.0)},
                    "Spine": {"rot": (breath * 80.0, -sway * 0.5, 0.0)},
                    "Chest": {"rot": (breath * 100.0, 0.0, 0.0)},
                    "Head": {"rot": (-breath * 60.0, sway * 0.6, head_tilt)},
                    "UpperArm.L": {"rot": (-4.0, 0.0, -8.0 - breath * 100)},
                    "UpperArm.R": {"rot": (-4.0, 0.0, 8.0 + breath * 100)},
                    "LowerArm.L": {"rot": (-10.0, 0.0, 0.0)},
                    "LowerArm.R": {"rot": (-10.0, 0.0, 0.0)},
                },
            )

    # 2. Walk (32 frames smooth cycle: legs swing forward with -X, knees bend back with +X!)
    def anim_walk():
        frames = [
            # f, bobY, ul_L(-fwd/+back), ul_R, knee_L(+bend), knee_R, ua_L(-fwd), ua_R, la_L, la_R, yaw
            (1, 0.000, -30, 26, 8, 42, 22, -22, -14, -24, 5.0),
            (9, 0.026, -6, 6, 36, 12, 4, -6, -12, -14, 0.0),
            (17, 0.000, 26, -30, 42, 8, -22, 22, -24, -14, -5.0),
            (25, 0.026, 6, -6, 12, 36, -6, 4, -14, -12, 0.0),
            (33, 0.000, -30, 26, 8, 42, 22, -22, -14, -24, 5.0),
        ]
        for f, bob, ul_l, ul_r, kn_l, kn_r, ua_l, ua_r, la_l, la_r, hip_yaw in frames:
            key_bones(
                f,
                {
                    "Hips": {"loc": (0.0, bob, 0.0), "rot": (4.0, hip_yaw, 0.0)},
                    "Spine": {"rot": (4.0, -hip_yaw * 0.6, 0.0)},
                    "Chest": {"rot": (3.0, -hip_yaw * 0.6, 0.0)},
                    "Head": {"rot": (-4.0, hip_yaw * 0.3, 0.0)},
                    "UpperLeg.L": {"rot": (ul_l, 0.0, 0.0)},
                    "LowerLeg.L": {"rot": (kn_l, 0.0, 0.0)},
                    "Foot.L": {"rot": (-kn_l * 0.3 - ul_l * 0.2, 0.0, 0.0)},
                    "UpperLeg.R": {"rot": (ul_r, 0.0, 0.0)},
                    "LowerLeg.R": {"rot": (kn_r, 0.0, 0.0)},
                    "Foot.R": {"rot": (-kn_r * 0.3 - ul_r * 0.2, 0.0, 0.0)},
                    "UpperArm.L": {"rot": (ua_l, 0.0, -8.0)},
                    "LowerArm.L": {"rot": (la_l, 0.0, 0.0)},
                    "UpperArm.R": {"rot": (ua_r, 0.0, 8.0)},
                    "LowerArm.R": {"rot": (la_r, 0.0, 0.0)},
                },
            )

    # 3. Sit (60 frames loop: natural seated pose on 0.48 m chair, knees bent 90° forward!)
    def anim_sit():
        # Hips head at world Z=0.73: local loc (0, -0.205, 0.0) moves hips DOWN to world Z=0.525
        # => seated thigh underside rests cleanly right on chair cushion Z=0.48 m!
        # UpperLeg -88° X swings thighs FORWARD (-Y); LowerLeg +88° X hangs shins straight DOWN to floor Z=0.04!
        # UpperArm -28° X brings elbows comfortably forward; LowerArm -36° X rests hands naturally over lap/table!
        for f, breath, head_yaw in [(1, 0.0, 0.0), (31, 0.006, 2.5), (61, 0.0, 0.0)]:
            key_bones(
                f,
                {
                    "Hips": {"loc": (0.0, -0.205, 0.01), "rot": (-3.0, 0.0, 0.0)},
                    "Spine": {"rot": (3.0 + breath * 80, 0.0, 0.0)},
                    "Chest": {"rot": (2.0 + breath * 100, 0.0, 0.0)},
                    "Head": {"rot": (-2.0, head_yaw, 0.0)},
                    "UpperLeg.L": {"rot": (-88.0, 0.0, 5.0)},
                    "LowerLeg.L": {"rot": (88.0, 0.0, 0.0)},
                    "Foot.L": {"rot": (-4.0, 0.0, 0.0)},
                    "UpperLeg.R": {"rot": (-88.0, 0.0, -5.0)},
                    "LowerLeg.R": {"rot": (88.0, 0.0, 0.0)},
                    "Foot.R": {"rot": (-4.0, 0.0, 0.0)},
                    "UpperArm.L": {"rot": (-28.0, 0.0, -14.0)},
                    "LowerArm.L": {"rot": (-38.0, 0.0, 12.0)},
                    "UpperArm.R": {"rot": (-28.0, 0.0, 14.0)},
                    "LowerArm.R": {"rot": (-38.0, 0.0, -12.0)},
                },
            )

    # 4. Wave (48 frames upbeat Pixar wave with right arm raised cleanly!)
    def anim_wave():
        for f, body_tilt, ua_r_z, la_r_z, hand_z in [
            (1, 0.0, 8.0, -10.0, 0.0),
            (12, 3.5, -125.0, -28.0, -14.0),
            (20, 4.5, -118.0, -54.0, 18.0),
            (28, 3.0, -126.0, -22.0, -16.0),
            (36, 4.0, -118.0, -50.0, 16.0),
            (49, 0.0, 8.0, -10.0, 0.0),
        ]:
            key_bones(
                f,
                {
                    "Hips": {"loc": (0.0, 0.0, 0.0), "rot": (0.0, 0.0, body_tilt * 0.4)},
                    "Spine": {"rot": (0.0, 0.0, body_tilt)},
                    "Chest": {"rot": (0.0, -body_tilt, body_tilt * 0.8)},
                    "Head": {"rot": (-4.0, 4.0, -body_tilt * 1.1)},
                    "UpperArm.R": {"rot": (-18.0, 0.0, ua_r_z)},
                    "LowerArm.R": {"rot": (-14.0, 0.0, la_r_z)},
                    "Hand.R": {"rot": (0.0, 0.0, hand_z)},
                    "UpperArm.L": {"rot": (-6.0, 0.0, -10.0)},
                    "LowerArm.L": {"rot": (-12.0, 0.0, 0.0)},
                },
            )

    # 5. Celebrate (48 frames joyful hop + both arms raised in victory!)
    def anim_celebrate():
        for f, hop, arm_lift, elbow_bend, knee_bend in [
            (1, 0.0, 8.0, -12.0, 0.0),
            (8, -0.05, 18.0, -32.0, 22.0),
            (18, 0.14, 132.0, -24.0, 6.0),
            (28, 0.0, 118.0, -44.0, 14.0),
            (38, 0.10, 136.0, -20.0, 4.0),
            (49, 0.0, 8.0, -12.0, 0.0),
        ]:
            key_bones(
                f,
                {
                    "Hips": {"loc": (0.0, hop, 0.0), "rot": (knee_bend * 0.25, 0.0, 0.0)},
                    "Spine": {"rot": (-6.0 if hop > 0.05 else 4.0, 0.0, 0.0)},
                    "Chest": {"rot": (-8.0 if hop > 0.05 else 4.0, 0.0, 0.0)},
                    "Head": {"rot": (-8.0 if hop > 0.05 else 4.0, 0.0, 0.0)},
                    "UpperLeg.L": {"rot": (-knee_bend, 0.0, 3.0)},
                    "LowerLeg.L": {"rot": (knee_bend * 1.9, 0.0, 0.0)},
                    "UpperLeg.R": {"rot": (-knee_bend, 0.0, -3.0)},
                    "LowerLeg.R": {"rot": (knee_bend * 1.9, 0.0, 0.0)},
                    "UpperArm.L": {"rot": (-18.0, 0.0, arm_lift)},
                    "LowerArm.L": {"rot": (elbow_bend, 0.0, 0.0)},
                    "UpperArm.R": {"rot": (-18.0, 0.0, -arm_lift)},
                    "LowerArm.R": {"rot": (elbow_bend, 0.0, 0.0)},
                },
            )

    push_nla("Idle", 1, 61, anim_idle)
    push_nla("Walk", 1, 33, anim_walk)
    push_nla("Sit", 1, 61, anim_sit)
    push_nla("Wave", 1, 49, anim_wave)
    push_nla("Celebrate", 1, 49, anim_celebrate)

    reset_pose()
    bpy.ops.object.mode_set(mode="OBJECT")
    arm_obj.select_set(False)


# ---------------------------------------------------------------------------
# Height normalization (exact 1.65 m) & Previews
# ---------------------------------------------------------------------------
def verify_and_normalize_height(arm_obj, all_meshes):
    hero_names = {"Head_Male", "Hair_SidePart", "Shoes_Sneakers"}
    min_z = float("inf")
    max_z = float("-inf")
    for obj in all_meshes:
        if obj.name in hero_names:
            for v in obj.data.vertices:
                min_z = min(min_z, v.co.z)
                max_z = max(max_z, v.co.z)

    raw_h = max_z - min_z
    scale_factor = TARGET_HEIGHT / raw_h if raw_h > 0.5 else 1.0
    print(f"[HEIGHT] Raw hero height: {raw_h:.4f} m -> normalized to exact {TARGET_HEIGHT:.2f} m (scale={scale_factor:.4f})")

    for obj in all_meshes:
        for v in obj.data.vertices:
            v.co.z = (v.co.z - min_z) * scale_factor
            v.co.x *= scale_factor
            v.co.y *= scale_factor
        obj.data.update()

    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for eb in arm_obj.data.edit_bones:
        eb.head = Vector((eb.head.x * scale_factor, eb.head.y * scale_factor, (eb.head.z - min_z) * scale_factor))
        eb.tail = Vector((eb.tail.x * scale_factor, eb.tail.y * scale_factor, (eb.tail.z - min_z) * scale_factor))
    bpy.ops.object.mode_set(mode="OBJECT")
    arm_obj.select_set(False)


def count_tris(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def render_character_previews(arm_obj, all_meshes):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 960
    scene.view_settings.view_transform = "Standard"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background") if world.node_tree else None
    if bg:
        bg.inputs["Color"].default_value = (0.93, 0.90, 0.85, 1.0)
        bg.inputs["Strength"].default_value = 0.55

    def add_light(name, ltype, loc, rot_deg, energy, color=(1.0, 1.0, 1.0), size=2.0):
        ldata = bpy.data.lights.new(name, type=ltype)
        ldata.energy = energy
        ldata.color = color
        if ltype == "AREA":
            ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = loc
        lobj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        return lobj

    studio_objs = [
        add_light("KeyLight", "AREA", (2.2, -2.8, 2.8), (58, 0, 36), 190, (1.0, 0.96, 0.90), 2.0),
        add_light("FillLight", "AREA", (-2.6, -2.2, 1.9), (68, 0, -45), 75, (0.88, 0.94, 1.0), 2.4),
        add_light("RimLight", "AREA", (0.2, 2.6, 2.5), (120, 0, 180), 130, (1.0, 0.95, 0.85), 1.8),
    ]

    bm_fl = bmesh.new()
    bmesh.ops.create_cone(bm_fl, cap_ends=True, segments=36, radius1=1.2, radius2=1.15, depth=0.06)
    fl_obj = finalize_bmesh_object("_PreviewPedestal", bm_fl, [make_material("_PedMat", (0.86, 0.81, 0.74), 0.55)], 0)
    fl_obj.location = (0, 0, -0.03)
    studio_objs.append(fl_obj)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 55
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    studio_objs.append(cam_obj)

    def aim_camera(pos, target):
        cam_obj.location = Vector(pos)
        cam_obj.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()

    hero_visible = {"Head_Male", "Hair_SidePart", "Top_Blazer", "Bottom_SlimPants", "Shoes_Sneakers", "Acc_GlassesThick"}
    for obj in all_meshes:
        vis = obj.name in hero_visible
        obj.hide_render = not vis
        obj.hide_viewport = not vis

    def activate_only_track(track_name, frame):
        for tr in arm_obj.animation_data.nla_tracks:
            tr.mute = tr.name != track_name
        scene.frame_set(frame)
        bpy.context.view_layer.update()

    # 1. Standing Front 3/4 Preview
    activate_only_track("Idle", 1)
    aim_camera((0.35, -3.15, 1.02), (0.0, 0.0, 0.86))
    scene.render.filepath = PREVIEW_FRONT
    bpy.ops.render.render(write_still=True)

    # 2. Seated Side 3/4 Preview on 0.48 m luxury reference chair
    bm_ch = bmesh.new()
    bmesh.ops.create_cube(bm_ch, size=1.0, matrix=Matrix.Translation((0, 0.0, 0.45)) @ Matrix.Diagonal((0.54, 0.48, 0.06, 1.0)))
    bmesh.ops.create_cube(bm_ch, size=1.0, matrix=Matrix.Translation((0, 0.22, 0.78)) @ Matrix.Diagonal((0.52, 0.06, 0.64, 1.0)))
    for lx in (-0.22, 0.22):
        for ly in (-0.20, 0.20):
            bmesh.ops.create_cube(bm_ch, size=1.0, matrix=Matrix.Translation((lx, ly, 0.21)) @ Matrix.Diagonal((0.05, 0.05, 0.42, 1.0)))
    chair_obj = finalize_bmesh_object("_PreviewChair", bm_ch, [make_material("_ChairMat", (0.14, 0.42, 0.32), 0.5)], 0)
    studio_objs.append(chair_obj)

    activate_only_track("Sit", 15)
    aim_camera((2.35, -2.15, 1.10), (0.0, -0.05, 0.68))
    scene.render.filepath = PREVIEW_SIT
    bpy.ops.render.render(write_still=True)

    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False
    for obj in all_meshes:
        obj.hide_render = False
        obj.hide_viewport = False
    for obj in studio_objs:
        bpy.data.objects.remove(obj, do_unlink=True)


def main():
    clear_scene()
    mats = create_materials()
    arm_obj = build_armature()

    created = []
    created.append((build_head("Head_Male", "male", mats), "head"))
    created.append((build_head("Head_Female", "female", mats), "head"))
    for _hname, hobj in build_all_hairstyles(mats).items():
        created.append((hobj, "hair"))
    created.append((build_top("Top_Blazer", "blazer", mats), "top"))
    created.append((build_top("Top_Hoodie", "hoodie", mats), "top"))
    created.append((build_top("Top_CasinoVest", "vest", mats), "top"))
    created.append((build_top("Top_Polo", "polo", mats), "top"))
    created.append((build_top("Top_Tuxedo", "tuxedo", mats), "top"))
    created.append((build_bottom("Bottom_SlimPants", "slim_pants", mats), "bottom"))
    created.append((build_bottom("Bottom_Jeans", "jeans", mats), "bottom"))
    created.append((build_bottom("Bottom_Shorts", "shorts", mats), "bottom"))
    created.append((build_bottom("Bottom_Skirt", "skirt", mats), "bottom"))
    created.append((build_shoes("Shoes_Sneakers", "sneakers", mats), "shoes"))
    created.append((build_shoes("Shoes_Loafers", "loafers", mats), "shoes"))
    created.append((build_glasses("Acc_GlassesThick", False, mats), "accessory"))
    created.append((build_glasses("Acc_Sunglasses", True, mats), "accessory"))
    created.append((build_fedora("Acc_Fedora", mats), "accessory"))
    created.append((build_crown("Acc_Crown", mats), "accessory"))

    all_meshes = [obj for obj, _cat in created]
    verify_and_normalize_height(arm_obj, all_meshes)

    for obj, cat in created:
        bind_mesh_to_armature(obj, arm_obj, cat)

    build_animations(arm_obj)
    render_character_previews(arm_obj, all_meshes)

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    for obj in all_meshes:
        obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_nla_strips=True,
        export_skins=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=10,
    )

    size_mb = os.path.getsize(OUTPUT_GLB) / (1024 * 1024)
    tri_map = {obj.name: count_tris(obj) for obj in all_meshes}
    combo_tris = (
        tri_map["Head_Male"]
        + tri_map["Hair_SidePart"]
        + tri_map["Top_Blazer"]
        + tri_map["Bottom_SlimPants"]
        + tri_map["Shoes_Sneakers"]
        + tri_map["Acc_GlassesThick"]
    )
    with open(OUTPUT_GLB, "rb") as f:
        f.read(12)
        clen, _ = struct.unpack("<II", f.read(8))
        gltf = json.loads(f.read(clen))

    print("\n================ CHARACTER AUDIT REPORT ================")
    print(f"GLB Path      : {OUTPUT_GLB}")
    print(f"GLB Size      : {size_mb:.3f} MB (target < 2.5 MB)")
    print(f"Draco Enabled : {'KHR_draco_mesh_compression' in gltf.get('extensionsUsed', [])}")
    print(f"Animations    : {[a.get('name') for a in gltf.get('animations', [])]}")
    print(f"Total Meshes  : {len(all_meshes)}")
    for mname, tcount in tri_map.items():
        print(f"  - {mname:20s}: {tcount:6d} tris")
    print(f"Active Combo (Hero + Glasses): {combo_tris} tris (target 10,000 - 15,000)")
    print("========================================================\n")


if __name__ == "__main__":
    main()
