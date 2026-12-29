"""
Pixar-Style Modular Cartoon 3D Character Builder (Blender 4.0+ / 5.x Python)
Upgraded Chibi-Pixar Reference Proportions (~1 : 2.65 head-to-body ratio):
  - Generates:
      - client/public/models/blender/avatars/pixar_modular_character.glb (Draco compressed, < 2.5 MB)
      - tools/blender/previews/character_front.png
      - tools/blender/previews/character_sit.png

Design specs:
  - Exact height: 1.65 m, origin at soles (Z = 0), facing -Y (Blender) -> +Z (glTF)
  - Stylized Pixar chibi proportions: expressive large head, rounded cheeks, big ears,
    thick eyebrows, large glossy eyes with catchlights, warm bulbous nose, subtle smile,
    chunky rectangular glasses, swept chunky hair tufts, tailored open-front blazer with
    inner shirt + chest stripe + leather belt + white cuffs, sturdy pants, canvas sneakers
  - Zero plain primitives: organic bmesh sculpted cages + SUBSURF + Shade Smooth
  - Hair sculpted from BezierCurve + bevel_depth + taper_object -> Mesh + SUBSURF
  - 1 Humanoid Armature with 5 native NLA Strip animations: Idle, Walk, Sit, Wave, Celebrate
  - Standard recolorable PBR materials:
      Mat_Skin, Mat_SkinBlush, Mat_Hair, Mat_EyeIris, Mat_TopMain, Mat_TopInner,
      Mat_Bottom, Mat_Shoes, Mat_Accessory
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


def make_material(
    name,
    color,
    roughness=0.55,
    metallic=0.0,
    subsurface=0.0,
    specular=0.45,
    alpha=1.0,
    emission=0.0,
):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color[:3], 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Subsurface Weight" in bsdf.inputs and subsurface > 0:
            bsdf.inputs["Subsurface Weight"].default_value = subsurface
            if "Subsurface Scale" in bsdf.inputs:
                bsdf.inputs["Subsurface Scale"].default_value = 0.015
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
        if "Alpha" in bsdf.inputs and alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
        if emission > 0 and "Emission Color" in bsdf.inputs and "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*color[:3], 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission
    if alpha < 1.0 and hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    return mat


def create_materials():
    # Soft matte-clay Pixar linear-space palette matching the stylized reference
    return {
        "skin": make_material("Mat_Skin", (0.86, 0.58, 0.43), roughness=0.58, subsurface=0.14, specular=0.35),
        "blush": make_material("Mat_SkinBlush", (0.80, 0.36, 0.28), roughness=0.60, subsurface=0.18, specular=0.30),
        "ear_inner": make_material("Mat_EarInner", (0.72, 0.36, 0.28), roughness=0.65, specular=0.22),
        "hair": make_material("Mat_Hair", (0.14, 0.075, 0.042), roughness=0.44, specular=0.52),
        "eye_white": make_material("Mat_EyeWhite", (0.97, 0.97, 0.98), roughness=0.06, specular=0.95),
        "eye_iris": make_material("Mat_EyeIris", (0.14, 0.065, 0.020), roughness=0.04, specular=0.95),
        "eye_pupil": make_material("Mat_EyePupil", (0.008, 0.008, 0.012), roughness=0.03, specular=1.0),
        "eye_shine": make_material("Mat_EyeShine", (1.0, 1.0, 1.0), roughness=0.02, specular=1.0, emission=0.90),
        "mouth": make_material("Mat_Mouth", (0.42, 0.19, 0.15), roughness=0.52, specular=0.20),
        "lash": make_material("Mat_Lash", (0.10, 0.06, 0.04), roughness=0.48, specular=0.20),
        "top_main": make_material("Mat_TopMain", (0.08, 0.16, 0.28), roughness=0.66, specular=0.25),
        "top_inner": make_material("Mat_TopInner", (0.92, 0.91, 0.89), roughness=0.62, specular=0.22),
        "stripe_red": make_material("Mat_StripeAccent", (0.56, 0.12, 0.11), roughness=0.60, specular=0.22),
        "stripe_dark": make_material("Mat_StripeDark", (0.07, 0.09, 0.13), roughness=0.60, specular=0.22),
        "belt_leather": make_material("Mat_BeltLeather", (0.14, 0.065, 0.035), roughness=0.45, specular=0.40),
        "silver": make_material("Mat_Silver", (0.78, 0.80, 0.84), roughness=0.24, metallic=0.85),
        "bottom": make_material("Mat_Bottom", (0.08, 0.15, 0.25), roughness=0.68, specular=0.22),
        "shoes": make_material("Mat_Shoes", (0.09, 0.10, 0.12), roughness=0.56, specular=0.28),
        "shoes_sole": make_material("Mat_ShoesSole", (0.94, 0.94, 0.93), roughness=0.52, specular=0.30),
        "accessory": make_material("Mat_Accessory", (0.055, 0.060, 0.072), roughness=0.28, metallic=0.10, specular=0.55),
        "glass_lens": make_material("Mat_GlassLens", (0.92, 0.96, 1.0), roughness=0.04, specular=0.90, alpha=0.04),
        "sunglass_lens": make_material("Mat_SunglassLens", (0.02, 0.025, 0.035), roughness=0.04, metallic=0.45, specular=1.0),
        "gold": make_material("Mat_Gold", (0.85, 0.64, 0.16), roughness=0.24, metallic=0.86),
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


def add_sculpted_ellipsoid(bm, center, radii, rot_euler=(0, 0, 0), u_seg=8, v_seg=5, mat_idx=0):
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


def add_rounded_box(bm, center, half_extents, rot_euler=(0, 0, 0), mat_idx=0):
    rot = Euler(rot_euler, "XYZ").to_matrix()
    hx, hy, hz = half_extents
    cx, cy, cz = center
    res = bmesh.ops.create_cube(bm, size=2.0)
    verts = res["verts"]
    for v in verts:
        p = Vector((v.co.x * hx, v.co.y * hy, v.co.z * hz))
        v.co = rot @ p + Vector((cx, cy, cz))
    vset = set(verts)
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx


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
# Armature (1 unified Humanoid skeleton — Chibi-Pixar ~1:2.65 Proportions)
# Total height ~1.65 m:
#   - Feet/Shoes : Z = 0.00 -> 0.13
#   - Legs       : Z = 0.11 -> 0.63 (Knee at 0.36)
#   - Torso      : Z = 0.63 -> 0.99 (Belt at 0.66, Shoulders at 0.955)
#   - Neck       : Z = 0.99 -> 1.05
#   - Head + Hair: Z = 1.03 -> 1.65 (Chin 1.03, Eyes 1.255, Crown 1.46, Hair 1.65)
# ---------------------------------------------------------------------------
BONE_SPECS = {
    "Root": (Vector((0.0, 0.0, 0.0)), Vector((0.0, 0.0, 0.12)), None),
    "Hips": (Vector((0.0, 0.0, 0.635)), Vector((0.0, 0.0, 0.745)), "Root"),
    "Spine": (Vector((0.0, 0.0, 0.745)), Vector((0.0, 0.0, 0.865)), "Hips"),
    "Chest": (Vector((0.0, 0.0, 0.865)), Vector((0.0, 0.0, 0.990)), "Spine"),
    "Neck": (Vector((0.0, 0.0, 0.990)), Vector((0.0, 0.0, 1.055)), "Chest"),
    "Head": (Vector((0.0, 0.0, 1.055)), Vector((0.0, 0.0, 1.480)), "Neck"),
    # Arms in relaxed A-pose (matching reference proportions cleanly while deforming well in Idle/Walk/Sit)
    "Shoulder.L": (Vector((0.060, 0.0, 0.955)), Vector((0.180, 0.0, 0.945)), "Chest"),
    "UpperArm.L": (Vector((0.180, 0.0, 0.945)), Vector((0.305, 0.008, 0.825)), "Shoulder.L"),
    "LowerArm.L": (Vector((0.305, 0.008, 0.825)), Vector((0.415, -0.015, 0.715)), "UpperArm.L"),
    "Hand.L": (Vector((0.415, -0.015, 0.715)), Vector((0.495, -0.025, 0.650)), "LowerArm.L"),
    "Shoulder.R": (Vector((-0.060, 0.0, 0.955)), Vector((-0.180, 0.0, 0.945)), "Chest"),
    "UpperArm.R": (Vector((-0.180, 0.0, 0.945)), Vector((-0.305, 0.008, 0.825)), "Shoulder.R"),
    "LowerArm.R": (Vector((-0.305, 0.008, 0.825)), Vector((-0.415, -0.015, 0.715)), "UpperArm.R"),
    "Hand.R": (Vector((-0.415, -0.015, 0.715)), Vector((-0.495, -0.025, 0.650)), "LowerArm.R"),
    # Legs (sturdy stylized proportions)
    "UpperLeg.L": (Vector((0.088, 0.0, 0.635)), Vector((0.090, -0.005, 0.365)), "Hips"),
    "LowerLeg.L": (Vector((0.090, -0.005, 0.365)), Vector((0.092, 0.005, 0.105)), "UpperLeg.L"),
    "Foot.L": (Vector((0.092, 0.005, 0.105)), Vector((0.096, -0.145, 0.032)), "LowerLeg.L"),
    "UpperLeg.R": (Vector((-0.088, 0.0, 0.635)), Vector((-0.090, -0.005, 0.365)), "Hips"),
    "LowerLeg.R": (Vector((-0.090, -0.005, 0.365)), Vector((-0.092, 0.005, 0.105)), "UpperLeg.R"),
    "Foot.R": (Vector((-0.092, 0.005, 0.105)), Vector((-0.096, -0.145, 0.032)), "LowerLeg.R"),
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


def bind_mesh_to_armature(obj, arm_obj, category, scale_factor=1.0, z_shift=0.0):
    obj.parent = arm_obj
    mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj

    vgroups = {bname: obj.vertex_groups.new(name=bname) for bname in BONE_SPECS.keys()}

    # Read actual normalized bone endpoints from armature data
    bones_pos = {
        b.name: (b.head_local.copy(), b.tail_local.copy())
        for b in arm_obj.data.bones
    }
    s = scale_factor
    z_hips = bones_pos["Hips"][0].z
    z_spine = bones_pos["Spine"][0].z
    z_chest = bones_pos["Chest"][0].z
    z_neck = bones_pos["Neck"][0].z
    z_head = bones_pos["Head"][0].z
    z_knee = bones_pos["LowerLeg.L"][0].z
    z_ankle = bones_pos["Foot.L"][0].z

    for v in obj.data.vertices:
        p = v.co
        weights = {}

        if category in ("accessory", "hair"):
            weights["Head"] = 1.0

        elif category == "head":
            if p.z >= z_head - 0.015 * s:
                weights["Head"] = 1.0
            elif p.z <= z_neck - 0.025 * s:
                weights["Chest"] = 1.0
            elif p.z < z_neck + 0.015 * s:
                w = smoothstep(z_neck - 0.025 * s, z_neck + 0.015 * s, p.z)
                weights["Chest"] = 1.0 - w
                weights["Neck"] = w
            else:
                w = smoothstep(z_neck + 0.015 * s, z_head - 0.015 * s, p.z)
                weights["Neck"] = 1.0 - w
                weights["Head"] = w

        elif category == "top":
            sfx = ".L" if p.x >= 0 else ".R"
            ax = abs(p.x)
            arm_blend = 0.0
            ua_h, ua_t = bones_pos["UpperArm" + sfx]
            la_h, la_t = bones_pos["LowerArm" + sfx]
            ha_h, ha_t = bones_pos["Hand" + sfx]
            if ax > 0.140 * s and p.z > z_hips - 0.06 * s and p.z < z_neck + 0.05 * s:
                _, d_ua = point_seg_t_and_dist(p, ua_h, ua_t)
                _, d_la = point_seg_t_and_dist(p, la_h, la_t)
                _, d_ha = point_seg_t_and_dist(p, ha_h, ha_t)
                if min(d_ua, d_la, d_ha) < 0.13 * s or ax > 0.185 * s:
                    arm_blend = smoothstep(0.140 * s, 0.195 * s, ax)

            torso_w = {}
            if p.z < z_spine:
                w = smoothstep(z_hips - 0.02 * s, z_spine, p.z)
                torso_w["Hips"] = 1.0 - w
                torso_w["Spine"] = w
            elif p.z < z_chest:
                w = smoothstep(z_spine, z_chest, p.z)
                torso_w["Spine"] = 1.0 - w
                torso_w["Chest"] = w
            elif p.z < z_neck:
                torso_w["Chest"] = 1.0
            else:
                w = smoothstep(z_neck, z_head, p.z)
                torso_w["Chest"] = 1.0 - w
                torso_w["Neck"] = w

            arm_w = {}
            if arm_blend > 0.0:
                ua_vec = ua_t - ua_h
                la_vec = la_t - la_h
                proj_ua = (p - ua_h).dot(ua_vec.normalized()) / max(1e-5, ua_vec.length)
                proj_la = (p - la_h).dot(la_vec.normalized()) / max(1e-5, la_vec.length)
                if proj_ua < 0.15:
                    w = smoothstep(-0.15, 0.15, proj_ua)
                    arm_w["Shoulder" + sfx] = 1.0 - w
                    arm_w["UpperArm" + sfx] = w
                elif proj_ua <= 0.84:
                    arm_w["UpperArm" + sfx] = 1.0
                elif proj_la < 0.16:
                    w = smoothstep(0.84, 1.16, proj_ua)
                    arm_w["UpperArm" + sfx] = 1.0 - w
                    arm_w["LowerArm" + sfx] = w
                elif proj_la <= 0.88:
                    arm_w["LowerArm" + sfx] = 1.0
                else:
                    w = smoothstep(0.88, 1.04, proj_la)
                    arm_w["LowerArm" + sfx] = 1.0 - w
                    arm_w["Hand" + sfx] = w

            for k, val in torso_w.items():
                weights[k] = weights.get(k, 0.0) + val * (1.0 - arm_blend)
            for k, val in arm_w.items():
                weights[k] = weights.get(k, 0.0) + val * arm_blend

        elif category == "bottom":
            sfx = ".L" if p.x >= 0 else ".R"
            if p.z > z_hips + 0.03 * s:
                w_sp = smoothstep(z_hips + 0.04 * s, z_spine + 0.02 * s, p.z)
                weights["Hips"] = 1.0 - w_sp
                if w_sp > 0:
                    weights["Spine"] = w_sp
            elif p.z > z_hips - 0.065 * s:
                w_leg = smoothstep(z_hips + 0.03 * s, z_hips - 0.065 * s, p.z)
                lateral = smoothstep(0.01 * s, 0.055 * s, abs(p.x))
                leg_part = w_leg * (0.45 + 0.55 * lateral)
                weights["Hips"] = 1.0 - leg_part
                weights["UpperLeg" + sfx] = leg_part
            elif p.z > z_knee + 0.045 * s:
                weights["UpperLeg" + sfx] = 1.0
            elif p.z > z_knee - 0.045 * s:
                w_low = smoothstep(z_knee + 0.045 * s, z_knee - 0.045 * s, p.z)
                weights["UpperLeg" + sfx] = 1.0 - w_low
                weights["LowerLeg" + sfx] = w_low
            elif p.z > z_ankle + 0.015 * s:
                weights["LowerLeg" + sfx] = 1.0
            else:
                w_foot = smoothstep(z_ankle + 0.015 * s, z_ankle - 0.03 * s, p.z)
                weights["LowerLeg" + sfx] = 1.0 - w_foot
                weights["Foot" + sfx] = w_foot

        elif category == "shoes":
            sfx = ".L" if p.x >= 0 else ".R"
            if p.z > z_ankle + 0.005 * s:
                w_low = smoothstep(z_ankle + 0.005 * s, z_ankle + 0.045 * s, p.z)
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
# 1. HEADS (Chibi-Pixar Reference: wide warm cheeks, big ears, huge sparkling
#    eyes with sculpted eyelids, chunky 3D eyebrows, bulbous rosy nose, soft smile)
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
        mats["eye_shine"],  # 7
        mats["ear_inner"],  # 8
        mats["lash"],       # 9
    ]

    is_f = gender == "female"
    jaw_w = 0.148 if is_f else 0.162
    cheek_w = 0.196 if is_f else 0.202
    cranium_w = 0.194 if is_f else 0.200

    # Rounder, friendlier Pixar head with shorter cozy neck & fuller lower cheeks (Z = 0.965 -> 1.455)
    profile = [
        (0.960, 0.066, 0.060, 0.062, 0.004),  # tucked cleanly into shirt collar
        (1.005, 0.062, 0.058, 0.060, 0.002),  # short sturdy neck
        (1.050, jaw_w * 0.72, 0.132, 0.108, -0.010),  # fuller rounded chin
        (1.110, jaw_w, 0.176, 0.148, -0.006),  # soft wide jawline
        (1.188, cheek_w, 0.192, 0.176, -0.003),  # round rosy Pixar cheeks
        (1.275, cranium_w, 0.186, 0.186, 0.002),  # eye / brow band
        (1.368, cranium_w * 0.94, 0.176, 0.184, 0.006),  # forehead
        (1.430, cranium_w * 0.64, 0.128, 0.138, 0.008),  # upper crown
        (1.455, cranium_w * 0.26, 0.056, 0.062, 0.008),  # apex
    ]

    n_seg = 10
    rings = []
    for idx, (z, rx, ry_f, ry_b, y_off) in enumerate(profile):
        ring = []
        for i in range(n_seg):
            ang = (i / n_seg) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            x = ca * rx
            if sa < 0:
                y = y_off + sa * ry_f
                if idx == 5 and 0.18 < abs(ca) < 0.72:
                    y += 0.012
                if idx == 2 and abs(ca) < 0.35:
                    y -= 0.008 if is_f else 0.006
                if idx == 4 and 0.32 < abs(ca) < 0.85:
                    y -= 0.009
            else:
                y = y_off + sa * ry_b
            ring.append(Vector((x, y, z)))
        rings.append(ring)

    add_loft_rings(bm, rings, cap_start=True, cap_end=True, mat_idx=0)
    head_base = finalize_bmesh_object(name + "_Base", bm, mat_list, subsurf_level=2)

    bm_feat = bmesh.new()

    # 1. Bulbous warm Pixar Nose (prominent rounded tip with rosy warmth like reference!)
    add_sculpted_ellipsoid(
        bm_feat,
        center=(0.0, -0.198, 1.196),
        radii=(0.032 if is_f else 0.038, 0.042 if is_f else 0.048, 0.032 if is_f else 0.037),
        rot_euler=(0.18, 0.0, 0.0),
        u_seg=8,
        v_seg=4,
        mat_idx=1,
    )
    add_sculpted_ellipsoid(
        bm_feat,
        center=(0.0, -0.180, 1.232),
        radii=(0.019 if is_f else 0.023, 0.024, 0.028),
        rot_euler=(-0.14, 0.0, 0.0),
        u_seg=6,
        v_seg=4,
        mat_idx=0,
    )

    # 2. Big Expressive Rounded Pixar Ears framing both sides of the glasses (like reference!)
    for sx in (-1.0, 1.0):
        add_sculpted_ellipsoid(
            bm_feat,
            center=(sx * 0.214, -0.006, 1.232),
            radii=(0.040, 0.034, 0.062),
            rot_euler=(0.05, sx * -0.12, sx * 0.34),
            u_seg=8,
            v_seg=5,
            mat_idx=0,
        )
        # Inner ear concha hollow shadow
        add_sculpted_ellipsoid(
            bm_feat,
            center=(sx * 0.218, -0.028, 1.230),
            radii=(0.024, 0.014, 0.038),
            rot_euler=(0.05, sx * -0.12, sx * 0.34),
            u_seg=6,
            v_seg=4,
            mat_idx=8,
        )

    # 3. Large Expressive Pixar Eyes (Crystal-clear warm iris + catchlights + lids + chunky brows)
    eye_x = 0.074
    eye_y = -0.155
    eye_z = 1.255
    eye_r = 0.049 if is_f else 0.047
    for sx in (-1.0, 1.0):
        add_sculpted_ellipsoid(
            bm_feat,
            center=(sx * eye_x, eye_y, eye_z),
            radii=(eye_r, eye_r * 0.90, eye_r * 1.02),
            u_seg=8,
            v_seg=5,
            mat_idx=2,
        )
        add_sculpted_ellipsoid(
            bm_feat,
            center=(sx * eye_x * 0.96, eye_y - eye_r * 0.68, eye_z - 0.002),
            radii=(eye_r * 0.62, eye_r * 0.34, eye_r * 0.64),
            rot_euler=(0.0, 0.0, sx * -0.14),
            u_seg=8,
            v_seg=4,
            mat_idx=3,
        )
        add_sculpted_ellipsoid(
            bm_feat,
            center=(sx * eye_x * 0.95, eye_y - eye_r * 0.91, eye_z - 0.002),
            radii=(eye_r * 0.36, eye_r * 0.18, eye_r * 0.38),
            rot_euler=(0.0, 0.0, sx * -0.14),
            u_seg=6,
            v_seg=4,
            mat_idx=4,
        )
        # Bright Pixar catchlight dot
        add_sculpted_ellipsoid(
            bm_feat,
            center=(sx * eye_x * 0.95 - 0.011, eye_y - eye_r * 0.97, eye_z + 0.011),
            radii=(0.0068, 0.0042, 0.0068),
            u_seg=5,
            v_seg=3,
            mat_idx=7,
        )

        # Sculpted upper skin eyelid hood
        lid_top = [
            Vector((sx * (eye_x - 0.044), eye_y - 0.014, eye_z + 0.010)),
            Vector((sx * (eye_x - 0.014), eye_y - 0.039, eye_z + 0.034)),
            Vector((sx * (eye_x + 0.018), eye_y - 0.036, eye_z + 0.034)),
            Vector((sx * (eye_x + 0.045), eye_y - 0.010, eye_z + 0.012)),
        ]
        add_sculpted_tube_along_points(bm_feat, lid_top, [0.007, 0.013, 0.013, 0.007], n_seg=5, mat_idx=0)
        lash_pts = [
            Vector((sx * (eye_x - 0.040), eye_y - 0.020, eye_z + 0.008)),
            Vector((sx * (eye_x + 0.000), eye_y - 0.042, eye_z + 0.028)),
            Vector((sx * (eye_x + 0.042), eye_y - 0.016, eye_z + 0.010)),
        ]
        add_sculpted_tube_along_points(
            bm_feat, lash_pts, [0.0035, 0.0055 if is_f else 0.0042, 0.0045 if is_f else 0.0035], n_seg=4, mat_idx=9
        )
        lid_bot = [
            Vector((sx * (eye_x - 0.038), eye_y - 0.016, eye_z - 0.018)),
            Vector((sx * (eye_x + 0.000), eye_y - 0.035, eye_z - 0.035)),
            Vector((sx * (eye_x + 0.038), eye_y - 0.014, eye_z - 0.018)),
        ]
        add_sculpted_tube_along_points(bm_feat, lid_bot, [0.006, 0.009, 0.006], n_seg=5, mat_idx=0)

        # Thick Chunky Sculpted 3D Eyebrows sitting right above glasses top bar
        brow_z = eye_z + (0.068 if is_f else 0.070)
        brow_rx = 0.011 if is_f else 0.0165
        brow_ry = 0.013 if is_f else 0.0195
        brow_pts = [
            Vector((sx * (eye_x - 0.044), eye_y - 0.026, brow_z - 0.004)),
            Vector((sx * (eye_x - 0.004), eye_y - 0.036, brow_z + 0.008)),
            Vector((sx * (eye_x + 0.040), eye_y - 0.020, brow_z + 0.003)),
            Vector((sx * (eye_x + 0.060), eye_y + 0.004, brow_z - 0.008)),
        ]
        add_sculpted_tube_along_points(
            bm_feat,
            brow_pts,
            [(brow_rx * 0.92, brow_ry * 0.95), (brow_rx, brow_ry), (brow_rx * 0.88, brow_ry * 0.86), (brow_rx * 0.55, brow_ry * 0.55)],
            n_seg=5,
            mat_idx=5,
        )

    # 4. Subtle Charming Pixar Smile Curve
    smile_pts = [
        Vector((-0.050, -0.162, 1.124)),
        Vector((-0.022, -0.178, 1.112)),
        Vector((0.000, -0.182, 1.109)),
        Vector((0.022, -0.178, 1.112)),
        Vector((0.050, -0.162, 1.124)),
    ]
    add_sculpted_tube_along_points(
        bm_feat,
        smile_pts,
        [0.0028, 0.0042, 0.0046, 0.0042, 0.0028],
        n_seg=4,
        mat_idx=6,
    )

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
# 2. HAIR (Sculpted Chunky Stylized Pixar Tufts + Tapered Sides/Back)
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


def build_hair_from_strands(name, strands, mats, bevel_depth=0.056, taper_profile=None):
    if taper_profile is None:
        taper_profile = [(-1.0, 0.70), (-0.50, 1.00), (0.0, 0.96), (0.58, 0.62), (1.0, 0.14)]
    taper_obj = create_taper_curve(name, taper_profile)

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
        radii_list = s.get("radii")
        spline = curve_data.splines.new("BEZIER")
        spline.bezier_points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            bp = spline.bezier_points[i]
            bp.co = Vector(p)
            bp.radius = radii_list[i] if radii_list else base_r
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

    # Full-coverage tapered undercut skullcap & sideburns so zero skin peeks through sides/back
    bm_cap = bmesh.new()
    cap_profile = [
        (1.135, 0.150, 0.000, 0.180, 0.036),  # nape behind ears
        (1.235, 0.194, 0.012, 0.196, 0.028),  # behind ears / lower sides
        (1.330, 0.208, 0.088, 0.204, 0.016),  # temples & upper sides
        (1.400, 0.202, 0.160, 0.198, 0.008),  # hairline
        (1.455, 0.165, 0.145, 0.165, 0.008),  # crown
        (1.488, 0.080, 0.072, 0.080, 0.008),  # top apex
    ]
    cap_rings = []
    for z, rx, ry_f, ry_b, y_off in cap_profile:
        ring = []
        for i in range(10):
            a = (i / 10) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            y = y_off + (sa * ry_f if sa < 0 else sa * ry_b)
            ring.append(Vector((ca * rx, y, z)))
        cap_rings.append(ring)
    add_loft_rings(bm_cap, cap_rings, cap_start=True, cap_end=True, mat_idx=0)

    # Neat tapered sideburns right in front of ears (like reference!)
    for sx in (-1.0, 1.0):
        sb_pts = [
            Vector((sx * 0.196, -0.042, 1.365)),
            Vector((sx * 0.198, -0.036, 1.305)),
            Vector((sx * 0.192, -0.024, 1.258)),
        ]
        add_sculpted_tube_along_points(bm_cap, sb_pts, [0.024, 0.020, 0.012], n_seg=5, mat_idx=0)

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
    tuft_taper = [(-1.0, 0.92), (-0.45, 1.00), (0.15, 0.86), (0.72, 0.45), (1.0, 0.08)]

    # 1. Hair_SidePart — Cohesive Swept Pixar Quiff (tight, overlapping curved waves matching reference!)
    # Smooth thick sweeping pompadour/tufts flowing back seamlessly into crown & tapered undercut sides
    sidepart_strands = [
        # Base full forehead cushion connecting all upper waves seamlessly
        {"pts": [(-0.165, -0.115, 1.385), (-0.060, -0.160, 1.435), (0.065, -0.158, 1.432), (0.165, -0.105, 1.382)], "radius": 1.25},
        # Left sweeping front tuft (curves smoothly up and back-right!)
        {"pts": [(-0.145, -0.125, 1.400), (-0.125, -0.145, 1.495), (-0.095, -0.085, 1.565)], "radius": 1.22},
        # Center-left hero main wave (highest rounded tuft curving cleanly backward!)
        {"pts": [(-0.055, -0.145, 1.410), (-0.035, -0.135, 1.525), (-0.005, -0.045, 1.602)], "radius": 1.45},
        # Center-right overlapping wave curving back
        {"pts": [(0.038, -0.142, 1.410), (0.055, -0.122, 1.518), (0.075, -0.035, 1.588)], "radius": 1.42},
        # Outer-right swept wave
        {"pts": [(0.120, -0.115, 1.400), (0.142, -0.085, 1.488), (0.132, -0.010, 1.540)], "radius": 1.18},
        # Mid-crown bridging waves (connects front quiff seamlessly to back of head with ZERO gap!)
        {"pts": [(-0.075, -0.055, 1.465), (-0.050, 0.045, 1.535), (-0.075, 0.165, 1.435)], "radius": 1.40},
        {"pts": [(0.005, -0.050, 1.480), (0.010, 0.055, 1.548), (0.005, 0.180, 1.440)], "radius": 1.48},
        {"pts": [(0.080, -0.050, 1.465), (0.065, 0.045, 1.530), (0.080, 0.165, 1.435)], "radius": 1.38},
        # Clean tapered back & side sweeps
        {"pts": [(-0.140, -0.015, 1.420), (-0.188, 0.012, 1.395), (-0.195, 0.040, 1.290)], "radius": 1.00},
        {"pts": [(0.140, -0.015, 1.420), (0.188, 0.012, 1.395), (0.195, 0.040, 1.290)], "radius": 1.00},
        {"pts": [(-0.085, 0.095, 1.455), (-0.115, 0.195, 1.355), (-0.092, 0.175, 1.170)], "radius": 1.25},
        {"pts": [(0.000, 0.100, 1.465), (0.000, 0.208, 1.355), (0.000, 0.182, 1.165)], "radius": 1.30},
        {"pts": [(0.085, 0.095, 1.455), (0.115, 0.195, 1.355), (0.092, 0.175, 1.170)], "radius": 1.25},
    ]
    hairs["Hair_SidePart"] = build_hair_from_strands(
        "Hair_SidePart", sidepart_strands, mats, bevel_depth=0.058, taper_profile=tuft_taper
    )

    # 2. Hair_Spiky — Extra Dynamic Radial Spikes
    spiky_strands = [
        {"pts": [(0.000, -0.105, 1.425), (0.000, -0.160, 1.545), (0.015, -0.190, 1.648)], "radius": 1.22},
        {"pts": [(-0.085, -0.095, 1.425), (-0.125, -0.145, 1.535), (-0.155, -0.165, 1.620)], "radius": 1.15},
        {"pts": [(0.085, -0.095, 1.425), (0.125, -0.145, 1.535), (0.155, -0.165, 1.620)], "radius": 1.15},
        {"pts": [(0.000, -0.010, 1.465), (0.000, -0.045, 1.575), (0.000, -0.075, 1.658)], "radius": 1.30},
        {"pts": [(-0.105, 0.005, 1.445), (-0.175, -0.010, 1.525), (-0.215, -0.025, 1.585)], "radius": 1.08},
        {"pts": [(0.105, 0.005, 1.445), (0.175, -0.010, 1.525), (0.215, -0.025, 1.585)], "radius": 1.08},
        {"pts": [(-0.090, 0.085, 1.465), (-0.125, 0.198, 1.375), (-0.100, 0.178, 1.185)], "radius": 1.26},
        {"pts": [(0.000, 0.090, 1.475), (0.000, 0.212, 1.380), (0.000, 0.185, 1.178)], "radius": 1.32},
        {"pts": [(0.090, 0.085, 1.465), (0.125, 0.198, 1.375), (0.100, 0.178, 1.185)], "radius": 1.26},
    ]
    hairs["Hair_Spiky"] = build_hair_from_strands(
        "Hair_Spiky", spiky_strands, mats, bevel_depth=0.052, taper_profile=tuft_taper
    )

    # 3. Hair_Short — Clean Rounded Classic Crop
    short_strands = [
        {"pts": [(-0.125, -0.115, 1.415), (0.000, -0.178, 1.485), (0.128, -0.125, 1.425)], "radius": 1.28},
        {"pts": [(-0.095, -0.025, 1.470), (0.000, -0.082, 1.528), (0.105, -0.032, 1.468)], "radius": 1.36},
        {"pts": [(-0.155, -0.035, 1.400), (-0.200, 0.010, 1.310), (-0.185, 0.060, 1.215)], "radius": 1.02},
        {"pts": [(0.155, -0.035, 1.400), (0.200, 0.010, 1.310), (0.185, 0.060, 1.215)], "radius": 1.02},
        {"pts": [(-0.085, 0.075, 1.470), (-0.115, 0.195, 1.375), (-0.090, 0.175, 1.190)], "radius": 1.26},
        {"pts": [(0.000, 0.080, 1.480), (0.000, 0.208, 1.375), (0.000, 0.180, 1.185)], "radius": 1.30},
        {"pts": [(0.085, 0.075, 1.470), (0.115, 0.195, 1.375), (0.090, 0.175, 1.190)], "radius": 1.26},
    ]
    hairs["Hair_Short"] = build_hair_from_strands("Hair_Short", short_strands, mats, bevel_depth=0.052)

    # 4. Hair_Bob — Lush Framing Pixar Bob
    bob_strands = [
        {"pts": [(-0.065, -0.085, 1.470), (-0.160, -0.155, 1.385), (-0.215, -0.085, 1.240), (-0.180, -0.050, 1.080)], "radius": 1.32},
        {"pts": [(0.065, -0.085, 1.470), (0.160, -0.155, 1.385), (0.215, -0.085, 1.240), (0.180, -0.050, 1.080)], "radius": 1.32},
        {"pts": [(-0.095, -0.135, 1.425), (0.020, -0.195, 1.418), (0.130, -0.155, 1.375)], "radius": 1.12},
        {"pts": [(-0.120, 0.008, 1.475), (-0.220, 0.032, 1.320), (-0.218, 0.045, 1.165), (-0.168, 0.030, 1.055)], "radius": 1.36},
        {"pts": [(0.120, 0.008, 1.475), (0.220, 0.032, 1.320), (0.218, 0.045, 1.165), (0.168, 0.030, 1.055)], "radius": 1.36},
        {"pts": [(-0.095, 0.075, 1.485), (-0.145, 0.205, 1.335), (-0.145, 0.205, 1.165), (-0.105, 0.155, 1.055)], "radius": 1.38},
        {"pts": [(0.000, 0.080, 1.495), (0.000, 0.218, 1.335), (0.000, 0.215, 1.160), (0.000, 0.160, 1.050)], "radius": 1.42},
        {"pts": [(0.095, 0.075, 1.485), (0.145, 0.205, 1.335), (0.145, 0.205, 1.165), (0.105, 0.155, 1.055)], "radius": 1.38},
    ]
    hairs["Hair_Bob"] = build_hair_from_strands("Hair_Bob", bob_strands, mats, bevel_depth=0.056)

    # 5. Hair_Ponytail — Swept Back + Bouncy High Ponytail
    ponytail_strands = [
        {"pts": [(-0.095, -0.125, 1.435), (0.015, -0.192, 1.425), (0.130, -0.142, 1.380)], "radius": 1.14},
        {"pts": [(-0.115, -0.090, 1.448), (-0.192, -0.025, 1.385), (-0.138, 0.130, 1.375), (0.000, 0.218, 1.368)], "radius": 1.18},
        {"pts": [(0.115, -0.090, 1.448), (0.192, -0.025, 1.385), (0.138, 0.130, 1.375), (0.000, 0.218, 1.368)], "radius": 1.18},
        {"pts": [(0.000, -0.105, 1.472), (0.000, 0.025, 1.522), (0.000, 0.152, 1.455), (0.000, 0.222, 1.368)], "radius": 1.28},
        {"pts": [(0.000, 0.225, 1.368), (0.000, 0.335, 1.350), (0.000, 0.365, 1.190), (0.000, 0.315, 1.020)], "radius": 1.45},
        {"pts": [(-0.025, 0.228, 1.365), (-0.070, 0.320, 1.320), (-0.070, 0.332, 1.165), (-0.038, 0.292, 1.038)], "radius": 1.10},
        {"pts": [(0.025, 0.228, 1.365), (0.070, 0.320, 1.320), (0.070, 0.332, 1.165), (0.038, 0.292, 1.038)], "radius": 1.10},
    ]
    hairs["Hair_Ponytail"] = build_hair_from_strands("Hair_Ponytail", ponytail_strands, mats, bevel_depth=0.054)

    return hairs


# ---------------------------------------------------------------------------
# 3. TOPS (Seamless Tailored Arms + White Shirt Cuffs + Open-Front Blazer with
#    Inner Shirt, Chest Stripe, Leather Belt, Silver Buckle & Pockets!)
# ---------------------------------------------------------------------------
def add_stylized_arms_and_hands(
    bm,
    sleeve_short=False,
    show_white_cuff=False,
    mat_sleeve=0,
    mat_cuff=1,
    mat_skin=2,
):
    for side in (-1.0, 1.0):
        # Smooth continuous shoulder -> elbow -> wrist -> hand (ZERO floating wrist ball!)
        sh = Vector((side * 0.125, 0.002, 0.948))
        deltoid = Vector((side * 0.190, 0.004, 0.935))
        mid_ua = Vector((side * 0.252, 0.006, 0.878))
        elbow = Vector((side * 0.305, 0.008, 0.825))
        mid_la = Vector((side * 0.360, -0.004, 0.770))
        cuff_end = Vector((side * 0.408, -0.014, 0.722))
        wrist = Vector((side * 0.422, -0.016, 0.708))

        if sleeve_short:
            add_sculpted_tube_along_points(
                bm,
                [sh, deltoid, mid_ua],
                [(0.076, 0.070), (0.064, 0.060), (0.056, 0.053)],
                n_seg=8,
                mat_idx=mat_sleeve,
            )
            add_sculpted_tube_along_points(
                bm,
                [mid_ua + Vector((-side * 0.015, 0, 0.015)), elbow, mid_la, wrist],
                [0.044, 0.040, 0.036, 0.030],
                n_seg=8,
                mat_idx=mat_skin,
            )
        else:
            sleeve_end = cuff_end + Vector((-side * 0.014, 0.002, 0.014)) if show_white_cuff else cuff_end
            add_sculpted_tube_along_points(
                bm,
                [sh, deltoid, mid_ua, elbow, mid_la, sleeve_end],
                [
                    (0.078, 0.070),
                    (0.064, 0.058),
                    (0.056, 0.052),
                    (0.052, 0.049),
                    (0.048, 0.046),
                    (0.045, 0.043),
                ],
                n_seg=8,
                mat_idx=mat_sleeve,
            )
            if show_white_cuff:
                # Crisp white shirt cuff peeking cleanly out of blazer sleeve (like reference!)
                add_sculpted_tube_along_points(
                    bm,
                    [sleeve_end + Vector((-side * 0.008, 0, 0.008)), cuff_end],
                    [(0.040, 0.038), (0.038, 0.036)],
                    n_seg=8,
                    mat_idx=mat_cuff,
                )
            # Seamless skin wrist tucked slightly inside cuff
            add_sculpted_tube_along_points(
                bm,
                [cuff_end + Vector((-side * 0.016, 0, 0.016)), wrist],
                [0.031, 0.029],
                n_seg=8,
                mat_idx=mat_skin,
            )

        # Chubby Stylized Pixar Hand oriented smoothly along forearm axis!
        arm_dir = (wrist - elbow).normalized()
        palm_center = wrist + arm_dir * 0.038
        # Build palm aligned with arm direction
        palm_end = wrist + arm_dir * 0.074
        add_sculpted_tube_along_points(
            bm,
            [wrist - arm_dir * 0.006, palm_center, palm_end],
            [(0.028, 0.025), (0.036, 0.024), (0.030, 0.018)],
            n_seg=8,
            mat_idx=mat_skin,
        )
        # 4 Soft Rounded Pixar Fingers
        side_y = Vector((0.0, 1.0, 0.0))
        for y_off, flen, frad in [
            (-0.021, 0.042, 0.0088),
            (-0.007, 0.048, 0.0090),
            (0.008, 0.044, 0.0086),
            (0.021, 0.036, 0.0076),
        ]:
            f0 = palm_end - arm_dir * 0.010 + side_y * y_off
            f1 = f0 + arm_dir * flen + Vector((0, y_off * 0.08, -0.004))
            add_sculpted_tube_along_points(bm, [f0, f1], [frad, frad * 0.78], n_seg=5, mat_idx=mat_skin)
        # Thumb pointing forward-inward
        t0 = palm_center + side_y * (-0.024) + Vector((0, 0, -0.008))
        t1 = t0 + arm_dir * 0.024 + Vector((0, -0.032, -0.018))
        add_sculpted_tube_along_points(bm, [t0, t1], [0.0105, 0.0082], n_seg=5, mat_idx=mat_skin)


def build_top(name, style, mats):
    bm = bmesh.new()
    mat_list = [
        mats["top_main"],      # 0
        mats["top_inner"],     # 1
        mats["skin"],          # 2
        mats["gold"],          # 3
        mats["stripe_red"],    # 4
        mats["stripe_dark"],   # 5
        mats["belt_leather"],  # 6
        mats["silver"],        # 7
    ]

    if style == "blazer":
        # === REFERENCE OPEN-FRONT TAILORED BLAZER ===
        # 1. Inner white shirt torso (visible down the front opening!)
        inner_profile = [
            (0.620, 0.146, 0.104, 0.104),
            (0.680, 0.148, 0.106, 0.106),
            (0.790, 0.152, 0.110, 0.108),
            (0.900, 0.158, 0.112, 0.108),
            (0.968, 0.125, 0.088, 0.088),
            (1.000, 0.072, 0.066, 0.068),
        ]
        rings = []
        for z, rx, ry_f, ry_b in inner_profile:
            ring = []
            for i in range(10):
                a = (i / 10) * math.tau
                ca, sa = math.cos(a), math.sin(a)
                ring.append(Vector((ca * rx, sa * ry_f if sa < 0 else sa * ry_b, z)))
            rings.append(ring)
        add_loft_rings(bm, rings, cap_start=True, cap_end=True, mat_idx=1)

        # 2. Horizontal sweater/shirt chest stripes (iconic red + dark navy band from reference!)
        for z_band, hz, m_idx in [
            (0.858, 0.0055, 5),  # thin top navy line
            (0.842, 0.0095, 4),  # bold crimson center stripe
            (0.826, 0.0055, 5),  # thin bottom navy line
        ]:
            s_rings = []
            for dz in (-hz, hz):
                ring = []
                for i in range(10):
                    a = (i / 10) * math.tau
                    ca, sa = math.cos(a), math.sin(a)
                    ring.append(Vector((ca * 0.156, sa * 0.115 if sa < 0 else sa * 0.110, z_band + dz)))
                s_rings.append(ring)
            add_loft_rings(bm, s_rings, cap_start=False, cap_end=False, mat_idx=m_idx)

        # 3. Crisp Folded White Dress-Shirt Collar (clean V-collar like reference!)
        for sx in (-1.0, 1.0):
            col_pts = [
                Vector((sx * 0.008, -0.090, 0.972)),
                Vector((sx * 0.050, -0.078, 0.992)),
                Vector((sx * 0.068, 0.000, 1.004)),
                Vector((0.000, 0.070, 1.008)),
            ]
            add_sculpted_tube_along_points(bm, col_pts, [0.011, 0.016, 0.015, 0.014], n_seg=5, mat_idx=1)

        # 4. Brown Leather Belt + Metallic Silver Buckle visible right at the waist gap!
        belt_rings = []
        for z_b in (0.638, 0.666):
            ring = []
            for i in range(10):
                a = (i / 10) * math.tau
                ca, sa = math.cos(a), math.sin(a)
                ring.append(Vector((ca * 0.154, sa * 0.113 if sa < 0 else sa * 0.110, z_b)))
            belt_rings.append(ring)
        add_loft_rings(bm, belt_rings, cap_start=False, cap_end=False, mat_idx=6)
        add_rounded_box(bm, center=(0.0, -0.114, 0.652), half_extents=(0.022, 0.008, 0.018), mat_idx=7)
        add_rounded_box(bm, center=(0.0, -0.117, 0.652), half_extents=(0.011, 0.006, 0.010), mat_idx=6)

        # 5. Open-Front Blazer Jacket Shell (tight tailored opening matching reference!)
        blazer_profile = [
            (0.585, 0.172, 0.124, 0.124),  # bottom tailored blazer hem
            (0.665, 0.168, 0.122, 0.120),  # waist
            (0.785, 0.166, 0.122, 0.118),  # mid torso
            (0.900, 0.178, 0.126, 0.120),  # chest
            (0.968, 0.176, 0.112, 0.110),  # shoulders
            (0.996, 0.105, 0.082, 0.084),  # jacket collar
        ]
        # Narrower sleek front opening (42 deg open at -Y!) so blazer panels frame the shirt neatly
        n_arc = 11
        ang_start = math.radians(-68.0)
        ang_end = math.radians(248.0)
        outer_rings = []
        inner_rings = []
        for idx_p, (z, rx, ry_f, ry_b) in enumerate(blazer_profile):
            open_extra = 6.0 if idx_p >= 4 else 0.0
            a0 = ang_start + math.radians(open_extra)
            a1 = ang_end - math.radians(open_extra)
            o_row = []
            i_row = []
            for k in range(n_arc):
                t = k / (n_arc - 1)
                a = a0 + (a1 - a0) * t
                ca, sa = math.cos(a), math.sin(a)
                ry = ry_f if sa < 0 else ry_b
                o_row.append(Vector((ca * rx, sa * ry, z)))
                i_row.append(Vector((ca * (rx - 0.014), sa * (ry - 0.012), z)))
            outer_rings.append(o_row)
            inner_rings.append(i_row)

        o_verts = [[bm.verts.new(p) for p in r] for r in outer_rings]
        i_verts = [[bm.verts.new(p) for p in r] for r in inner_rings]
        n_lvl = len(o_verts)
        for lv in range(n_lvl - 1):
            for k in range(n_arc - 1):
                f_out = bm.faces.new((o_verts[lv][k], o_verts[lv][k + 1], o_verts[lv + 1][k + 1], o_verts[lv + 1][k]))
                f_out.material_index = 0
                f_in = bm.faces.new((i_verts[lv][k + 1], i_verts[lv][k], i_verts[lv + 1][k], i_verts[lv + 1][k + 1]))
                f_in.material_index = 0
            f_e0 = bm.faces.new((i_verts[lv][0], o_verts[lv][0], o_verts[lv + 1][0], i_verts[lv + 1][0]))
            f_e0.material_index = 0
            f_e1 = bm.faces.new((o_verts[lv][-1], i_verts[lv][-1], i_verts[lv + 1][-1], o_verts[lv + 1][-1]))
            f_e1.material_index = 0
        for k in range(n_arc - 1):
            fb = bm.faces.new((i_verts[0][k], i_verts[0][k + 1], o_verts[0][k + 1], o_verts[0][k]))
            fb.material_index = 0
            ft = bm.faces.new((o_verts[-1][k], o_verts[-1][k + 1], i_verts[-1][k + 1], i_verts[-1][k]))
            ft.material_index = 0

        # 6. Flush Tailored Blazer Lapels + Side Pockets + Discreet Buttons
        for sx in (-1.0, 1.0):
            lapel_pts = [
                Vector((sx * 0.056, -0.080, 0.986)),
                Vector((sx * 0.078, -0.114, 0.910)),
                Vector((sx * 0.072, -0.118, 0.835)),
                Vector((sx * 0.064, -0.114, 0.765)),
            ]
            add_sculpted_tube_along_points(bm, lapel_pts, [0.013, 0.018, 0.014, 0.008], n_seg=5, mat_idx=0)
            add_rounded_box(
                bm,
                center=(sx * 0.122, -0.095, 0.688),
                half_extents=(0.036, 0.008, 0.011),
                rot_euler=(0.0, 0.0, sx * -0.40),
                mat_idx=0,
            )
            for bz in (0.76, 0.70):
                add_sculpted_ellipsoid(
                    bm, center=(sx * 0.078, -0.118, bz), radii=(0.007, 0.005, 0.007), u_seg=5, v_seg=3, mat_idx=5
                )

        add_stylized_arms_and_hands(bm, sleeve_short=False, show_white_cuff=True, mat_sleeve=0, mat_cuff=1, mat_skin=2)
        return finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)

    # Other 4 modular tops scaled to the new Chibi-Pixar proportions!
    if style == "hoodie":
        torso_profile = [
            (0.605, 0.174, 0.128, 0.126),
            (0.680, 0.172, 0.126, 0.124),
            (0.795, 0.168, 0.122, 0.120),
            (0.905, 0.176, 0.124, 0.120),
            (0.968, 0.174, 0.112, 0.110),
            (0.996, 0.115, 0.088, 0.088),
            (1.015, 0.074, 0.068, 0.070),
        ]
    elif style == "tuxedo":
        torso_profile = [
            (0.585, 0.170, 0.122, 0.122),
            (0.680, 0.160, 0.116, 0.116),
            (0.795, 0.156, 0.112, 0.112),
            (0.905, 0.174, 0.120, 0.116),
            (0.968, 0.178, 0.110, 0.108),
            (0.998, 0.108, 0.080, 0.080),
            (1.012, 0.072, 0.066, 0.068),
        ]
    else:  # vest, polo
        torso_profile = [
            (0.620, 0.164, 0.118, 0.118),
            (0.720, 0.156, 0.112, 0.112),
            (0.855, 0.166, 0.118, 0.114),
            (0.960, 0.174, 0.110, 0.108),
            (0.996, 0.106, 0.078, 0.078),
            (1.012, 0.070, 0.065, 0.066),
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

    if style in ("tuxedo", "vest"):
        add_sculpted_ellipsoid(
            bm, center=(0.0, -0.110, 0.905), radii=(0.048, 0.022, 0.095), rot_euler=(0.06, 0.0, 0.0), u_seg=6, v_seg=3, mat_idx=1
        )
        collar_pts = [
            Vector((-0.056, -0.066, 0.992)),
            Vector((-0.072, 0.000, 1.006)),
            Vector((0.000, 0.072, 1.012)),
            Vector((0.072, 0.000, 1.006)),
            Vector((0.056, -0.066, 0.992)),
        ]
        add_sculpted_tube_along_points(bm, collar_pts, [0.016] * 5, n_seg=5, mat_idx=1)
        if style == "tuxedo":
            for sx in (-1.0, 1.0):
                lapel_pts = [
                    Vector((sx * 0.056, -0.064, 0.990)),
                    Vector((sx * 0.082, -0.112, 0.915)),
                    Vector((sx * 0.056, -0.120, 0.840)),
                    Vector((sx * 0.018, -0.116, 0.775)),
                ]
                add_sculpted_tube_along_points(bm, lapel_pts, [0.015, 0.022, 0.017, 0.011], n_seg=5, mat_idx=0)
                add_sculpted_ellipsoid(
                    bm, center=(sx * 0.026, -0.112, 0.972), radii=(0.024, 0.011, 0.015), rot_euler=(0.0, sx * 0.15, 0.0), u_seg=5, v_seg=3, mat_idx=3
                )
            for bz in (0.77, 0.69):
                add_sculpted_ellipsoid(bm, center=(0.014, -0.118, bz), radii=(0.009, 0.005, 0.009), u_seg=5, v_seg=3, mat_idx=3)
        else:
            tie_pts = [Vector((0.0, -0.110, 0.972)), Vector((0.0, -0.125, 0.885)), Vector((0.0, -0.120, 0.765))]
            add_sculpted_tube_along_points(bm, tie_pts, [0.015, 0.019, 0.009], n_seg=5, mat_idx=3)
    elif style == "hoodie":
        hood_pts = [
            Vector((-0.078, -0.064, 0.985)),
            Vector((-0.124, 0.020, 1.000)),
            Vector((0.000, 0.138, 0.985)),
            Vector((0.124, 0.020, 1.000)),
            Vector((0.078, -0.064, 0.985)),
        ]
        add_sculpted_tube_along_points(bm, hood_pts, [0.028, 0.040, 0.048, 0.040, 0.028], n_seg=5, mat_idx=0)
        add_sculpted_ellipsoid(bm, center=(0.0, -0.124, 0.705), radii=(0.092, 0.022, 0.048), u_seg=6, v_seg=3, mat_idx=0)
        for sx in (-1.0, 1.0):
            add_sculpted_tube_along_points(
                bm, [Vector((sx * 0.034, -0.095, 0.975)), Vector((sx * 0.036, -0.128, 0.845))], [0.006, 0.0065], n_seg=4, mat_idx=1
            )
    elif style == "polo":
        collar_pts = [
            Vector((-0.054, -0.070, 0.992)),
            Vector((-0.078, 0.002, 1.008)),
            Vector((0.000, 0.080, 1.015)),
            Vector((0.078, 0.002, 1.008)),
            Vector((0.054, -0.070, 0.992)),
        ]
        add_sculpted_tube_along_points(bm, collar_pts, [0.018] * 5, n_seg=5, mat_idx=1)
        add_sculpted_ellipsoid(bm, center=(0.0, -0.116, 0.918), radii=(0.018, 0.012, 0.068), u_seg=5, v_seg=3, mat_idx=1)

    add_stylized_arms_and_hands(
        bm,
        sleeve_short=(style == "polo"),
        show_white_cuff=(style == "tuxedo"),
        mat_sleeve=1 if style == "vest" else 0,
        mat_cuff=1,
        mat_skin=2,
    )
    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)


# ---------------------------------------------------------------------------
# 4. BOTTOMS (Sturdy Chibi-Pixar Legs tucked cleanly under Top hem)
# ---------------------------------------------------------------------------
def build_bottom(name, style, mats):
    bm = bmesh.new()
    mat_list = [mats["bottom"], mats["skin"], mats["gold"]]

    pelvis_profile = [
        (0.575, 0.144, 0.096, 0.102),
        (0.635, 0.146, 0.100, 0.104),
        (0.700, 0.134, 0.094, 0.096),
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
            (0.390, 0.228, 0.175, 0.185),
            (0.505, 0.194, 0.145, 0.152),
            (0.615, 0.162, 0.118, 0.124),
            (0.690, 0.138, 0.096, 0.098),
        ]
        s_rings = []
        for z, rx, ry_f, ry_b in skirt_profile:
            ring = []
            for i in range(12):
                a = (i / 12) * math.tau
                pleat = 1.0 + 0.04 * math.sin(i * math.pi) * (0.690 - z) * 2.5
                ca, sa = math.cos(a), math.sin(a)
                ring.append(Vector((ca * rx * pleat, (sa * ry_f if sa < 0 else sa * ry_b) * pleat, z)))
            s_rings.append(ring)
        add_loft_rings(bm, s_rings, cap_start=False, cap_end=True, mat_idx=0)

    for sx in (-1.0, 1.0):
        hip_x = sx * 0.088
        if style in ("slim_pants", "jeans"):
            rs = 1.08 if style == "jeans" else 1.0
            leg_pts = [
                Vector((hip_x, 0.002, 0.640)),
                Vector((sx * 0.090, -0.005, 0.365)),
                Vector((sx * 0.092, 0.005, 0.105)),
            ]
            leg_r = [0.074 * rs, 0.060 * rs, 0.050 * rs]
            add_sculpted_tube_along_points(bm, leg_pts, leg_r, n_seg=6, mat_idx=0)
        elif style == "shorts":
            add_sculpted_tube_along_points(
                bm, [Vector((hip_x, 0.002, 0.640)), Vector((sx * 0.090, -0.002, 0.430))], [0.078, 0.068], n_seg=6, mat_idx=0
            )
            add_sculpted_tube_along_points(
                bm,
                [
                    Vector((sx * 0.090, -0.002, 0.455)),
                    Vector((sx * 0.090, -0.005, 0.365)),
                    Vector((sx * 0.091, 0.004, 0.230)),
                    Vector((sx * 0.092, 0.005, 0.102)),
                ],
                [0.054, 0.049, 0.045, 0.038],
                n_seg=6,
                mat_idx=1,
            )
        else:
            add_sculpted_tube_along_points(
                bm,
                [
                    Vector((hip_x, 0.002, 0.630)),
                    Vector((sx * 0.090, -0.005, 0.365)),
                    Vector((sx * 0.091, 0.004, 0.230)),
                    Vector((sx * 0.092, 0.005, 0.102)),
                ],
                [0.064, 0.049, 0.045, 0.038],
                n_seg=6,
                mat_idx=1,
            )

    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=2)


# ---------------------------------------------------------------------------
# 5. SHOES (Chunky Canvas Sneakers with Bold White Sole, White Toe Cap & Laces)
# ---------------------------------------------------------------------------
def build_shoes(name, style, mats):
    bm = bmesh.new()
    mat_list = [mats["shoes"], mats["shoes_sole"], mats["gold"]]

    for sx in (-1.0, 1.0):
        cx = sx * 0.093
        # Slight natural outward toe-out angle like reference!
        sole_rings = []
        for z, rx, ry_f, ry_b in [
            (0.000, 0.058, 0.162, 0.076),
            (0.018, 0.063, 0.172, 0.080),
            (0.036, 0.062, 0.166, 0.078),
        ]:
            ring = []
            for i in range(8):
                a = (i / 8) * math.tau
                ca, sa = math.cos(a), math.sin(a)
                ring.append(Vector((cx + ca * rx, sa * ry_f if sa < 0 else sa * ry_b, z)))
            sole_rings.append(ring)
        add_loft_rings(bm, sole_rings, cap_start=True, cap_end=True, mat_idx=1 if style == "sneakers" else 0)

        u_rings = []
        for z, rx, ry_f, ry_b, y_off in [
            (0.032, 0.057, 0.156, 0.074, 0.0),
            (0.068, 0.055, 0.138, 0.068, -0.006),
            (0.102, 0.050, 0.076, 0.062, 0.008),
            (0.126, 0.046, 0.052, 0.052, 0.008),
        ]:
            ring = []
            for i in range(8):
                a = (i / 8) * math.tau
                ca, sa = math.cos(a), math.sin(a)
                ring.append(Vector((cx + ca * rx, y_off + (sa * ry_f if sa < 0 else sa * ry_b), z)))
            u_rings.append(ring)
        add_loft_rings(bm, u_rings, cap_start=True, cap_end=True, mat_idx=0)

        if style == "sneakers":
            # Bold rounded white rubber toe cap (iconic detail in reference!)
            add_sculpted_ellipsoid(
                bm, center=(cx, -0.124, 0.048), radii=(0.053, 0.044, 0.029), u_seg=8, v_seg=4, mat_idx=1
            )
            # Crisp white sneaker tongue
            add_sculpted_ellipsoid(
                bm, center=(cx, -0.048, 0.104), radii=(0.028, 0.018, 0.034), rot_euler=(0.45, 0, 0), u_seg=6, v_seg=3, mat_idx=1
            )
            # 3 Crisp white laces
            for ly, lz in [(-0.094, 0.076), (-0.072, 0.090), (-0.052, 0.103)]:
                add_sculpted_tube_along_points(
                    bm,
                    [
                        Vector((cx - 0.035, ly, lz - 0.004)),
                        Vector((cx, ly - 0.007, lz + 0.005)),
                        Vector((cx + 0.035, ly, lz - 0.004)),
                    ],
                    [0.006, 0.0068, 0.006],
                    n_seg=4,
                    mat_idx=1,
                )
        else:
            add_sculpted_tube_along_points(
                bm,
                [
                    Vector((cx - 0.052, -0.060, 0.072)),
                    Vector((cx, -0.076, 0.092)),
                    Vector((cx + 0.052, -0.060, 0.072)),
                ],
                [0.009, 0.011, 0.009],
                n_seg=4,
                mat_idx=0,
            )
            add_sculpted_ellipsoid(bm, center=(cx, -0.080, 0.094), radii=(0.019, 0.009, 0.009), u_seg=5, v_seg=3, mat_idx=2)

    obj = finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)
    min_z = min(v.co.z for v in obj.data.vertices)
    if abs(min_z) > 1e-5:
        for v in obj.data.vertices:
            v.co.z -= min_z
        obj.data.update()
    return obj


# ---------------------------------------------------------------------------
# 6. ACCESSORIES (Chunky Wayfarer Glasses matching reference + Sunglasses/Fedora/Crown)
# ---------------------------------------------------------------------------
def build_glasses(name, sunglasses, mats):
    bm = bmesh.new()
    mat_list = [mats["accessory"], mats["sunglass_lens"] if sunglasses else mats["glass_lens"]]
    eye_x, lens_y, lens_z = 0.078, -0.208, 1.253
    r_x = 0.068 if not sunglasses else 0.072
    r_z = 0.054 if not sunglasses else 0.050
    ft = 0.0118 if not sunglasses else 0.0095

    for sx in (-1.0, 1.0):
        cx = sx * eye_x
        rim_pts = []
        for i in range(13):
            a = (i / 12) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            p_exp = 0.56 if sa > 0 else 0.76
            sq_x = math.copysign(abs(ca) ** p_exp, ca) * r_x
            sq_z = math.copysign(abs(sa) ** p_exp, sa) * r_z
            if sa > 0.3 and sx * ca > 0.3:
                sq_x *= 1.09
                sq_z *= 1.05
            rim_pts.append(Vector((cx + sq_x, lens_y + abs(sq_x) * 0.16, lens_z + sq_z)))
        add_sculpted_tube_along_points(bm, rim_pts, [ft] * len(rim_pts), n_seg=6, cap_start=False, cap_end=False, mat_idx=0)
        # Only add solid lens mesh on sunglasses (clear eyeglasses stay crystal clear so warm eyes pop 100%!)
        if sunglasses:
            add_sculpted_ellipsoid(
                bm, center=(cx, lens_y + 0.004, lens_z), radii=(r_x * 0.88, 0.003, r_z * 0.86), u_seg=8, v_seg=3, mat_idx=1
            )
        arm_pts = [
            Vector((sx * (eye_x + r_x * 0.98), lens_y + 0.012, lens_z + 0.022)),
            Vector((sx * 0.206, -0.095, lens_z + 0.018)),
            Vector((sx * 0.214, -0.002, lens_z + 0.016)),
            Vector((sx * 0.208, 0.044, lens_z - 0.026)),
        ]
        add_sculpted_tube_along_points(bm, arm_pts, [0.0090, 0.0078, 0.0075, 0.0062], n_seg=5, mat_idx=0)

    add_sculpted_tube_along_points(
        bm,
        [
            Vector((-0.022, lens_y + 0.006, lens_z + 0.018)),
            Vector((0.0, lens_y - 0.002, lens_z + 0.022)),
            Vector((0.022, lens_y + 0.006, lens_z + 0.018)),
        ],
        [0.0110, 0.0120, 0.0110],
        n_seg=5,
        mat_idx=0,
    )
    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)


def build_fedora(name, mats):
    bm = bmesh.new()
    mat_list = [mats["accessory"], mats["gold"]]
    brim_levels = [
        (1.425, 0.305, 0.325, 0.315),
        (1.442, 0.310, 0.330, 0.320),
        (1.452, 0.212, 0.222, 0.222),
        (1.500, 0.204, 0.214, 0.216),
        (1.575, 0.178, 0.190, 0.192),
        (1.612, 0.130, 0.142, 0.146),
    ]
    rings = []
    for idx, (z, rx, ry_f, ry_b) in enumerate(brim_levels):
        ring = []
        for i in range(12):
            a = (i / 12) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            y = sa * ry_f if sa < 0 else sa * ry_b
            dz = (-0.016 * (-sa) if sa < 0 else 0.020 * sa) if idx <= 1 else (-0.018 * (1.0 - abs(ca)) if idx == 5 else 0.0)
            ring.append(Vector((ca * rx, y + 0.008, z + dz)))
        rings.append(ring)
    add_loft_rings(bm, rings, cap_start=True, cap_end=True, mat_idx=0)
    band_rings = [
        [Vector((math.cos((i / 12) * math.tau) * 0.214, math.sin((i / 12) * math.tau) * 0.224 + 0.008, z)) for i in range(12)]
        for z in (1.455, 1.495)
    ]
    add_loft_rings(bm, band_rings, cap_start=False, cap_end=False, mat_idx=1)
    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)


def build_crown(name, mats):
    bm = bmesh.new()
    mat_list = [mats["gold"], mats["accessory"]]
    n_seg = 12
    base_rings = []
    for z, r, wamp in [(1.500, 0.155, 0.0), (1.545, 0.165, 0.0), (1.608, 0.182, 0.042)]:
        ring = []
        for i in range(n_seg):
            a = (i / n_seg) * math.tau
            spike = wamp * (1.0 if i % 2 == 0 else -0.55)
            ring.append(Vector((math.cos(a) * r, math.sin(a) * r + 0.008, z + spike)))
        base_rings.append(ring)
    add_loft_rings(bm, base_rings, cap_start=True, cap_end=False, mat_idx=0)
    for i in range(0, n_seg, 2):
        a = (i / n_seg) * math.tau
        add_sculpted_ellipsoid(
            bm, center=(math.cos(a) * 0.182, math.sin(a) * 0.182 + 0.008, 1.652), radii=(0.015, 0.015, 0.015), u_seg=5, v_seg=3, mat_idx=0
        )
        add_sculpted_ellipsoid(
            bm, center=(math.cos(a) * 0.168, math.sin(a) * 0.168 + 0.008, 1.552), radii=(0.012, 0.012, 0.015), u_seg=5, v_seg=3, mat_idx=1
        )
    return finalize_bmesh_object(name, bm, mat_list, subsurf_level=1)


# ---------------------------------------------------------------------------
# 7. FIVE NATIVE NLA ANIMATIONS (Calibrated for Chibi-Pixar Armature & 0.48 m Chair)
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

    # 1. Idle (60 frames loop: arms relaxed naturally down by sides + gentle breathing)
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
                    "Head": {"rot": (-breath * 55.0, sway * 0.6, head_tilt)},
                    "UpperArm.L": {"rot": (-4.0, 0.0, 28.0 + breath * 80)},
                    "UpperArm.R": {"rot": (-4.0, 0.0, -28.0 - breath * 80)},
                    "LowerArm.L": {"rot": (-12.0, 0.0, 6.0)},
                    "LowerArm.R": {"rot": (-12.0, 0.0, -6.0)},
                },
            )

    # 2. Walk (32 frames smooth bouncy Pixar walk with arms relaxed at sides)
    def anim_walk():
        frames = [
            (1, 0.000, -30, 26, 8, 42, 22, -22, -14, -24, 5.0),
            (9, 0.024, -6, 6, 36, 12, 4, -6, -12, -14, 0.0),
            (17, 0.000, 26, -30, 42, 8, -22, 22, -24, -14, -5.0),
            (25, 0.024, 6, -6, 12, 36, -6, 4, -14, -12, 0.0),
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
                    "UpperArm.L": {"rot": (ua_l, 0.0, 28.0)},
                    "LowerArm.L": {"rot": (la_l, 0.0, 6.0)},
                    "UpperArm.R": {"rot": (ua_r, 0.0, -28.0)},
                    "LowerArm.R": {"rot": (la_r, 0.0, -6.0)},
                },
            )

    # 3. Sit (60 frames loop: rests cleanly on 0.48 m chair cushion, knees bent 90° forward!)
    # Hips head sits at world Z ≈ 0.635 -> drop by -0.095 m => Hips at Z ≈ 0.540 m
    # => thigh underside (r=0.070) rests flush right on chair cushion Z = 0.47-0.48 m!
    def anim_sit():
        for f, breath, head_yaw in [(1, 0.0, 0.0), (31, 0.006, 2.5), (61, 0.0, 0.0)]:
            key_bones(
                f,
                {
                    "Hips": {"loc": (0.0, -0.095, 0.015), "rot": (-3.0, 0.0, 0.0)},
                    "Spine": {"rot": (3.0 + breath * 80, 0.0, 0.0)},
                    "Chest": {"rot": (2.0 + breath * 100, 0.0, 0.0)},
                    "Head": {"rot": (-2.0, head_yaw, 0.0)},
                    "UpperLeg.L": {"rot": (-88.0, 0.0, 6.0)},
                    "LowerLeg.L": {"rot": (88.0, 0.0, 0.0)},
                    "Foot.L": {"rot": (-4.0, 0.0, 0.0)},
                    "UpperLeg.R": {"rot": (-88.0, 0.0, -6.0)},
                    "LowerLeg.R": {"rot": (88.0, 0.0, 0.0)},
                    "Foot.R": {"rot": (-4.0, 0.0, 0.0)},
                    "UpperArm.L": {"rot": (-34.0, 0.0, 6.0)},
                    "LowerArm.L": {"rot": (-34.0, 0.0, 4.0)},
                    "UpperArm.R": {"rot": (-34.0, 0.0, -6.0)},
                    "LowerArm.R": {"rot": (-34.0, 0.0, -4.0)},
                },
            )

    # 4. Wave (48 frames friendly Pixar wave: +Z raises UpperArm.R UP!)
    def anim_wave():
        for f, body_tilt, ua_r_z, la_r_z, hand_z in [
            (1, 0.0, -28.0, -10.0, 0.0),
            (12, 3.5, 102.0, 28.0, 14.0),
            (20, 4.5, 94.0, 52.0, -18.0),
            (28, 3.0, 102.0, 22.0, 16.0),
            (36, 4.0, 94.0, 48.0, -16.0),
            (49, 0.0, -28.0, -10.0, 0.0),
        ]:
            key_bones(
                f,
                {
                    "Hips": {"loc": (0.0, 0.0, 0.0), "rot": (0.0, 0.0, body_tilt * 0.4)},
                    "Spine": {"rot": (0.0, 0.0, body_tilt)},
                    "Chest": {"rot": (0.0, -body_tilt, body_tilt * 0.8)},
                    "Head": {"rot": (-4.0, 4.0, -body_tilt * 1.1)},
                    "UpperArm.R": {"rot": (-14.0, 0.0, ua_r_z)},
                    "LowerArm.R": {"rot": (-12.0, 0.0, la_r_z)},
                    "Hand.R": {"rot": (0.0, 0.0, hand_z)},
                    "UpperArm.L": {"rot": (-5.0, 0.0, 28.0)},
                    "LowerArm.L": {"rot": (-12.0, 0.0, 6.0)},
                },
            )

    # 5. Celebrate (48 frames joyful hop + both arms raised UP: -Z raises .L, +Z raises .R!)
    def anim_celebrate():
        for f, hop, arm_z_l, elbow_bend, knee_bend in [
            (1, 0.0, 28.0, -12.0, 0.0),
            (8, -0.05, 14.0, -30.0, 22.0),
            (18, 0.14, -102.0, -22.0, 6.0),
            (28, 0.0, -88.0, -40.0, 14.0),
            (38, 0.10, -106.0, -18.0, 4.0),
            (49, 0.0, 28.0, -12.0, 0.0),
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
                    "UpperArm.L": {"rot": (-14.0, 0.0, arm_z_l)},
                    "LowerArm.L": {"rot": (elbow_bend, 0.0, 0.0)},
                    "UpperArm.R": {"rot": (-14.0, 0.0, -arm_z_l)},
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
    return scale_factor, min_z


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
        bg.inputs["Color"].default_value = (0.24, 0.24, 0.26, 1.0)
        bg.inputs["Strength"].default_value = 0.65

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
        add_light("KeyLight", "AREA", (2.0, -2.8, 2.6), (58, 0, 34), 210, (1.0, 0.96, 0.92), 2.2),
        add_light("FillLight", "AREA", (-2.4, -2.2, 1.8), (68, 0, -42), 85, (0.90, 0.94, 1.0), 2.4),
        add_light("RimLight", "AREA", (0.2, 2.5, 2.4), (120, 0, 180), 140, (1.0, 0.96, 0.88), 1.8),
    ]

    bm_fl = bmesh.new()
    bmesh.ops.create_cone(bm_fl, cap_ends=True, segments=36, radius1=1.2, radius2=1.15, depth=0.06)
    fl_obj = finalize_bmesh_object("_PreviewPedestal", bm_fl, [make_material("_PedMat", (0.32, 0.32, 0.35), 0.65)], 0)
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

    # 1. Standing Front Preview (matching user reference angle!)
    activate_only_track("Idle", 1)
    aim_camera((0.0, -3.15, 0.95), (0.0, 0.0, 0.84))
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
    aim_camera((2.35, -2.15, 1.08), (0.0, -0.05, 0.68))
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
    scale_factor, min_z = verify_and_normalize_height(arm_obj, all_meshes)

    for obj, cat in created:
        bind_mesh_to_armature(obj, arm_obj, cat, scale_factor=scale_factor, z_shift=min_z)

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
