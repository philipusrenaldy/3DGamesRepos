"""
Grand Open-Plan Resort / Theater Hall, Furniture, and 8 Game Tables Builder (Blender 4.0+ / 5.x)
Generates Draco-compressed GLBs + collision JSON + studio previews:
  Resort & Furniture (client/public/models/blender/resort/):
    - grand_hall.glb          (< 5 MB Draco, daylight grand resort/theater, open-plan)
    - cashier_desk.glb        (height 0.90 m so Cashier NPC is clearly visible)
    - chair_luxury.glb        (seat cushion height 0.48 m matching Sit animation)
    - potted_plant.glb
    - lounge_sofa.glb
    - hall_colliders.json     (walk bounds, camera bounds, AABB & circle colliders, zone spawns)
  8 Game Tables + Chess Pieces (client/public/models/blender/tables/):
    - table_mahjong.glb
    - table_chess.glb
    - chess_pieces.glb
    - table_blackjack.glb     (padded leather rail)
    - table_poker.glb         (oval padded leather rail)
    - table_capsa.glb
    - table_ludo.glb
    - table_snakes.glb
    - table_othello.glb
  Previews (tools/blender/previews/):
    - grand_hall_overview.png
    - tables_overview.png

Coordinate mapping (Blender Z-up -> glTF Y-up):
  glTF (gx, gy, gz)  <==>  Blender (bx = gx, by = -gz, bz = gy)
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
RESORT_DIR = os.path.join(REPO_ROOT, "client", "public", "models", "blender", "resort")
TABLES_DIR = os.path.join(REPO_ROOT, "client", "public", "models", "blender", "tables")
PREVIEW_DIR = os.path.join(SCRIPT_DIR, "previews")

os.makedirs(RESORT_DIR, exist_ok=True)
os.makedirs(TABLES_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)

# Hall dimensions in glTF coordinates: X in [-28, 28], Z in [-20, 20], Height 13.0m (+ skylight dome to 16.5m)
HALL_HALF_W = 28.0
HALL_HALF_D = 20.0
HALL_WALL_H = 12.6
BALCONY_Y = 5.8


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def g2b(gx, gy, gz):
    """Convert glTF (X, Y-up, Z) to Blender (X, -Z, Y-up)."""
    return Vector((gx, -gz, gy))


def set_smooth(mesh, smooth=True):
    n = len(mesh.polygons)
    if n > 0:
        mesh.polygons.foreach_set("use_smooth", [smooth] * n)
    mesh.update()


def make_mat(name, color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0, double_sided=False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color[:3], 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission[:3], 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        if alpha < 1.0 and "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 1.0 and hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    mat.use_backface_culling = not double_sided
    return mat


def create_palette():
    return {
        "marble_cream": make_mat("Mat_MarbleCream", (0.93, 0.89, 0.82), roughness=0.22),
        "marble_gold_vein": make_mat("Mat_MarbleGold", (0.87, 0.80, 0.67), roughness=0.24),
        "parquet_light": make_mat("Mat_ParquetLight", (0.76, 0.62, 0.45), roughness=0.38),
        "wall_cream": make_mat("Mat_WallCream", (0.96, 0.93, 0.87), roughness=0.68),
        "wainscot": make_mat("Mat_Wainscot", (0.84, 0.75, 0.62), roughness=0.52),
        "wood_mahogany": make_mat("Mat_Mahogany", (0.32, 0.16, 0.10), roughness=0.34),
        "wood_walnut": make_mat("Mat_Walnut", (0.42, 0.25, 0.14), roughness=0.36),
        "wood_oak": make_mat("Mat_Oak", (0.68, 0.50, 0.31), roughness=0.40),
        "brass": make_mat("Mat_Brass", (0.84, 0.66, 0.24), roughness=0.22, metallic=0.88),
        "brass_dark": make_mat("Mat_BrassDark", (0.58, 0.44, 0.18), roughness=0.32, metallic=0.82),
        "carpet_gold": make_mat("Mat_CarpetGold", (0.76, 0.60, 0.28), roughness=0.82),
        "carpet_emerald": make_mat("Mat_CarpetEmerald", (0.11, 0.36, 0.27), roughness=0.82),
        "carpet_teal": make_mat("Mat_CarpetTeal", (0.09, 0.42, 0.40), roughness=0.82),
        "carpet_crimson": make_mat("Mat_CarpetCrimson", (0.54, 0.12, 0.16), roughness=0.82),
        "carpet_vip": make_mat("Mat_CarpetVIP", (0.12, 0.19, 0.34), roughness=0.80),
        "velvet_red": make_mat("Mat_VelvetRed", (0.62, 0.08, 0.12), roughness=0.72),
        "velvet_emerald": make_mat("Mat_VelvetEmerald", (0.10, 0.38, 0.28), roughness=0.68),
        "leather_dark": make_mat("Mat_LeatherDark", (0.12, 0.09, 0.08), roughness=0.35),
        "leather_brown": make_mat("Mat_LeatherBrown", (0.28, 0.15, 0.10), roughness=0.36),
        "leather_cream": make_mat("Mat_LeatherCream", (0.91, 0.86, 0.77), roughness=0.42),
        "felt_green": make_mat("Mat_FeltGreen", (0.08, 0.42, 0.26), roughness=0.86),
        "felt_navy": make_mat("Mat_FeltNavy", (0.10, 0.24, 0.44), roughness=0.86),
        "felt_crimson": make_mat("Mat_FeltCrimson", (0.48, 0.11, 0.15), roughness=0.86),
        "glass_sky": make_mat(
            "Mat_GlassSkylight", (0.86, 0.94, 1.0), roughness=0.06,
            emission=(0.95, 0.98, 1.0), emission_strength=0.65, alpha=0.52, double_sided=True
        ),
        "crystal_glow": make_mat(
            "Mat_CrystalGlow", (1.0, 0.95, 0.82), roughness=0.08,
            emission=(1.0, 0.92, 0.72), emission_strength=2.2
        ),
        "screen_frame": make_mat("Mat_ScreenFrame", (0.14, 0.12, 0.11), roughness=0.35, metallic=0.35),
        "ceramic_pot": make_mat("Mat_CeramicPot", (0.92, 0.88, 0.81), roughness=0.38),
        "soil": make_mat("Mat_Soil", (0.20, 0.14, 0.10), roughness=0.92),
        "leaf_dark": make_mat("Mat_LeafDark", (0.13, 0.42, 0.22), roughness=0.45, double_sided=True),
        "leaf_light": make_mat("Mat_LeafLight", (0.20, 0.56, 0.28), roughness=0.42, double_sided=True),
        "chess_white": make_mat("Mat_ChessWhite", (0.94, 0.90, 0.82), roughness=0.22),
        "chess_black": make_mat("Mat_ChessBlack", (0.14, 0.13, 0.15), roughness=0.22),
    }


def add_box(bm, center_b, size_b, mat_idx=0, bevel=0.0, rot_euler=(0, 0, 0)):
    """Add a box in Blender coordinates with optional bevel."""
    mat = Matrix.Translation(Vector(center_b)) @ Euler(rot_euler, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((*size_b, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = ret["verts"]
    vset = set(verts)
    faces = [f for f in bm.faces if all(v in vset for v in f.verts)]
    for f in faces:
        f.material_index = mat_idx
    if bevel > 0.0:
        edges = list({e for f in faces for e in f.edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)


def add_cyl(bm, center_b, radius1, radius2, depth, segs=20, mat_idx=0, rot_euler=(0, 0, 0), cap=True):
    mat = Matrix.Translation(Vector(center_b)) @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    ret = bmesh.ops.create_cone(
        bm, cap_ends=cap, cap_tris=False, segments=segs, radius1=radius1, radius2=radius2, depth=depth, matrix=mat
    )
    vset = set(ret["verts"])
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx


def add_lathe(bm, profile_rz, segs=24, center_b=(0, 0, 0), mat_idx=0, cap_bottom=True, cap_top=True, scale_xy=(1.0, 1.0)):
    """Revolve a list of (radius, z) profile points around Z axis at center_b."""
    cx, cy, cz = center_b
    sx, sy = scale_xy
    rings = []
    for r, z in profile_rz:
        ring = []
        for i in range(segs):
            a = (i / segs) * math.tau
            ring.append(bm.verts.new((cx + math.cos(a) * r * sx, cy + math.sin(a) * r * sy, cz + z)))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = mat_idx

    if cap_bottom and profile_rz[0][0] > 1e-4:
        vc = bm.verts.new((cx, cy, cz + profile_rz[0][1]))
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((rings[0][jn], rings[0][j], vc))
            f.material_index = mat_idx
    if cap_top and profile_rz[-1][0] > 1e-4:
        vc = bm.verts.new((cx, cy, cz + profile_rz[-1][1]))
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((rings[-1][j], rings[-1][jn], vc))
            f.material_index = mat_idx


def add_tube(bm, points, radius, segs=10, mat_idx=0, closed=False):
    """Sweep a circular/elliptical tube along a 3D polyline."""
    rings = []
    n = len(points)
    prev_up = Vector((0, 0, 1))
    for i, pt in enumerate(points):
        if closed:
            tangent = (points[(i + 1) % n] - points[(i - 1) % n]).normalized()
        elif i == 0:
            tangent = (points[1] - points[0]).normalized()
        elif i == n - 1:
            tangent = (points[-1] - points[-2]).normalized()
        else:
            tangent = (points[i + 1] - points[i - 1]).normalized()
        if tangent.length < 1e-6:
            tangent = Vector((1, 0, 0))
        up = prev_up
        if abs(tangent.dot(up)) > 0.94:
            up = Vector((0, 1, 0)) if abs(tangent.y) < 0.9 else Vector((1, 0, 0))
        side = tangent.cross(up).normalized()
        up = side.cross(tangent).normalized()
        prev_up = up

        rx, ry = radius if isinstance(radius, (tuple, list)) else (radius, radius)
        ring = []
        for j in range(segs):
            a = (j / segs) * math.tau
            ring.append(bm.verts.new(pt + side * (math.cos(a) * rx) + up * (math.sin(a) * ry)))
        rings.append(ring)

    limit = n if closed else n - 1
    for i in range(limit):
        r0 = rings[i]
        r1 = rings[(i + 1) % n]
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = mat_idx

    if not closed:
        c0 = bm.verts.new(points[0])
        c1 = bm.verts.new(points[-1])
        for j in range(segs):
            jn = (j + 1) % segs
            f0 = bm.faces.new((rings[0][jn], rings[0][j], c0))
            f0.material_index = mat_idx
            f1 = bm.faces.new((rings[-1][j], rings[-1][jn], c1))
            f1.material_index = mat_idx


def add_inward_plane(bm, p0, p1, p2, p3, mat_idx=0):
    """Single-sided quad facing inward (CCW order viewed from front)."""
    v0 = bm.verts.new(p0)
    v1 = bm.verts.new(p1)
    v2 = bm.verts.new(p2)
    v3 = bm.verts.new(p3)
    f = bm.faces.new((v0, v1, v2, v3))
    f.material_index = mat_idx
    return f


def finalize_obj(name, bm, mats, smooth=True, subsurf=0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    if subsurf > 0:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.select_set(False)
    set_smooth(obj.data, smooth)
    return obj


def export_glb(objs, filepath, draco_level=6):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=draco_level,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
    )
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == "MESH")
    size_kb = os.path.getsize(filepath) / 1024.0
    return tris, size_kb


# ---------------------------------------------------------------------------
# 1. FURNITURE ASSETS (chair_luxury, cashier_desk, potted_plant, lounge_sofa)
# ---------------------------------------------------------------------------
def build_chair_luxury(pal):
    """Luxury casino/resort dining chair with exact seat cushion top at Z = 0.48 m."""
    bm = bmesh.new()
    mats = [pal["wood_mahogany"], pal["velvet_emerald"], pal["brass"]]

    # 4 tapered sculpted legs (Z = 0.00 to 0.43)
    for lx in (-0.23, 0.23):
        for ly in (-0.21, 0.21):
            add_lathe(
                bm,
                [(0.018, 0.0), (0.021, 0.08), (0.025, 0.24), (0.030, 0.43)],
                segs=10,
                center_b=(lx, ly, 0.0),
                mat_idx=0,
            )
            # Brass foot ferrule
            add_cyl(bm, (lx, ly, 0.035), 0.021, 0.022, 0.07, segs=10, mat_idx=2)

    # Seat wooden apron frame (Z = 0.39 to 0.44)
    add_box(bm, (0, 0, 0.415), (0.54, 0.50, 0.055), mat_idx=0, bevel=0.012)

    # Plush rounded seat cushion: top surface EXACTLY at Z = 0.480 m!
    add_box(bm, (0, -0.01, 0.456), (0.52, 0.48, 0.048), mat_idx=1, bevel=0.020)

    # Curved backrest uprights (+Y in Blender = behind seated character who faces -Y)
    for lx in (-0.23, 0.23):
        pts = [
            Vector((lx, 0.21, 0.42)),
            Vector((lx, 0.24, 0.66)),
            Vector((lx, 0.27, 0.94)),
        ]
        add_tube(bm, pts, 0.024, segs=8, mat_idx=0)

    # Top arched crown rail
    arch_pts = [
        Vector((-0.24, 0.27, 0.93)),
        Vector((-0.12, 0.28, 0.98)),
        Vector((0.0, 0.285, 0.995)),
        Vector((0.12, 0.28, 0.98)),
        Vector((0.24, 0.27, 0.93)),
    ]
    add_tube(bm, arch_pts, 0.025, segs=8, mat_idx=0)

    # Upholstered backrest cushion
    add_box(bm, (0, 0.245, 0.72), (0.44, 0.065, 0.38), mat_idx=1, bevel=0.024, rot_euler=(math.radians(-6), 0, 0))

    # Subtle brass medallion accent on back
    add_cyl(bm, (0, 0.285, 0.95), 0.032, 0.032, 0.014, segs=12, mat_idx=2, rot_euler=(math.pi / 2, 0, 0))

    return [finalize_obj("Chair_Luxury", bm, mats, smooth=True)]


def build_cashier_desk(pal):
    """Grand Atrium Cashier / Top-Up Desk, exact counter top height = 0.90 m so NPC Cashier is fully visible."""
    bm = bmesh.new()
    mats = [pal["marble_cream"], pal["wood_mahogany"], pal["brass"], pal["velvet_emerald"], pal["screen_frame"]]

    # Recessed toe-kick plinth (Z = 0.00 to 0.08)
    add_box(bm, (0, 0, 0.04), (3.10, 1.02, 0.08), mat_idx=2, bevel=0.008)

    # Main sculpted curved-front mahogany & emerald cabinet body (Z = 0.08 to 0.83)
    add_box(bm, (0, 0, 0.455), (3.20, 1.12, 0.75), mat_idx=3, bevel=0.025)

    # Front decorative paneling & brass trim strips (facing -Y Blender -> +Z glTF toward Atrium spawn)
    for px in (-1.05, 0.0, 1.05):
        add_box(bm, (px, -0.565, 0.46), (0.86, 0.04, 0.56), mat_idx=1, bevel=0.012)
        add_box(bm, (px, -0.585, 0.46), (0.76, 0.02, 0.46), mat_idx=2, bevel=0.005)
        add_box(bm, (px, -0.592, 0.46), (0.70, 0.02, 0.40), mat_idx=3, bevel=0.006)

    # Brass corner pilasters
    for px in (-1.58, 1.58):
        add_cyl(bm, (px, -0.54, 0.46), 0.055, 0.055, 0.76, segs=12, mat_idx=2)

    # Cream marble countertop slab — top surface EXACTLY at Z = 0.900 m!
    add_box(bm, (0, -0.02, 0.865), (3.44, 1.32, 0.070), mat_idx=0, bevel=0.018)

    # Small brass service bell & chip tray on left/right edges (leaves center completely open for NPC Cashier!)
    add_lathe(bm, [(0.065, 0.0), (0.060, 0.015), (0.045, 0.045), (0.012, 0.062)], segs=14, center_b=(1.22, -0.25, 0.90), mat_idx=2)
    add_box(bm, (-1.18, -0.22, 0.92), (0.34, 0.24, 0.04), mat_idx=1, bevel=0.008)
    # Mini POS monitor angled off to side
    add_box(bm, (-1.18, 0.14, 1.04), (0.32, 0.04, 0.22), mat_idx=4, bevel=0.008, rot_euler=(math.radians(-18), 0, math.radians(-22)))
    add_cyl(bm, (-1.18, 0.16, 0.94), 0.03, 0.04, 0.08, segs=10, mat_idx=2)

    return [finalize_obj("Cashier_Desk", bm, mats, smooth=True)]


def build_potted_plant(pal):
    """Sculpted luxury resort palm in ceramic gold-rimmed planter."""
    bm = bmesh.new()
    mats = [pal["ceramic_pot"], pal["brass"], pal["soil"], pal["wood_walnut"], pal["leaf_dark"], pal["leaf_light"]]

    # Sculpted curved ceramic planter (Z = 0.00 to 0.68)
    add_lathe(
        bm,
        [(0.24, 0.0), (0.28, 0.12), (0.34, 0.36), (0.38, 0.62), (0.36, 0.68), (0.32, 0.68), (0.31, 0.56)],
        segs=18,
        center_b=(0, 0, 0),
        mat_idx=0,
    )
    # Gold band & rim
    add_lathe(bm, [(0.382, 0.61), (0.392, 0.64), (0.382, 0.67)], segs=18, center_b=(0, 0, 0), mat_idx=1, cap_bottom=False, cap_top=False)
    # Soil mound
    add_cyl(bm, (0, 0, 0.60), 0.31, 0.30, 0.04, segs=14, mat_idx=2)

    # 3 curved organic stems + graceful arching palm fronds
    for s_idx in range(3):
        ang = s_idx * (math.tau / 3.0) + 0.3
        dx, dy = math.cos(ang), math.sin(ang)
        pts = [
            Vector((dx * 0.04, dy * 0.04, 0.58)),
            Vector((dx * 0.08, dy * 0.08, 0.92)),
            Vector((dx * 0.12, dy * 0.12, 1.24 + s_idx * 0.08)),
        ]
        add_tube(bm, pts, 0.036, segs=8, mat_idx=3)

    # 9 arching sculpted palm leaves (2 tiers)
    for tier, (n_leaf, z_base, reach, lift, m_idx) in enumerate([(5, 1.16, 0.72, 0.42, 4), (4, 1.32, 0.56, 0.54, 5)]):
        for i in range(n_leaf):
            a = (i / n_leaf) * math.tau + tier * 0.45
            ca, sa = math.cos(a), math.sin(a)
            side = Vector((-sa, ca, 0.0))
            fwd = Vector((ca, sa, 0.0))
            # Build tapered curved leaf blade with 5 cross-sections
            spine = [
                Vector((ca * 0.05, sa * 0.05, z_base)),
                fwd * (reach * 0.28) + Vector((0, 0, z_base + lift * 0.55)),
                fwd * (reach * 0.58) + Vector((0, 0, z_base + lift * 0.78)),
                fwd * (reach * 0.84) + Vector((0, 0, z_base + lift * 0.56)),
                fwd * reach + Vector((0, 0, z_base + lift * 0.18)),
            ]
            widths = [0.025, 0.105, 0.135, 0.085, 0.008]
            rows = []
            for sp, w in zip(spine, widths):
                v_l = bm.verts.new(sp - side * w + Vector((0, 0, -0.015 * w * 4)))
                v_c = bm.verts.new(sp + Vector((0, 0, 0.012)))
                v_r = bm.verts.new(sp + side * w + Vector((0, 0, -0.015 * w * 4)))
                rows.append((v_l, v_c, v_r))
            for k in range(len(rows) - 1):
                f1 = bm.faces.new((rows[k][0], rows[k][1], rows[k + 1][1], rows[k + 1][0]))
                f2 = bm.faces.new((rows[k][1], rows[k][2], rows[k + 1][2], rows[k + 1][1]))
                f1.material_index = m_idx
                f2.material_index = m_idx

    return [finalize_obj("Potted_Plant", bm, mats, smooth=True)]


def build_lounge_sofa(pal):
    """Plush 3-seat resort lounge sofa with cream leather cushions & brass legs."""
    bm = bmesh.new()
    mats = [pal["leather_cream"], pal["wood_walnut"], pal["brass"], pal["velvet_emerald"]]

    # 4 tapered brass legs
    for lx in (-1.12, 1.12):
        for ly in (-0.36, 0.36):
            add_cyl(bm, (lx, ly, 0.08), 0.022, 0.032, 0.16, segs=10, mat_idx=2)

    # Walnut lower plinth base
    add_box(bm, (0, 0, 0.22), (2.46, 0.92, 0.14), mat_idx=1, bevel=0.02)

    # 3 plush seat cushions (top at Z = 0.46 m)
    for cx in (-0.74, 0.0, 0.74):
        add_box(bm, (cx, -0.05, 0.37), (0.72, 0.76, 0.18), mat_idx=0, bevel=0.045)

    # Sculpted backrest & rolled armrests
    add_box(bm, (0, 0.36, 0.62), (2.46, 0.22, 0.66), mat_idx=0, bevel=0.055)
    for ax in (-1.15, 1.15):
        add_box(bm, (ax, 0.0, 0.46), (0.20, 0.90, 0.42), mat_idx=0, bevel=0.055)

    # 2 emerald accent throw pillows
    for px, rz in [(-0.88, 0.25), (0.88, -0.25)]:
        add_box(bm, (px, 0.18, 0.60), (0.34, 0.14, 0.34), mat_idx=3, bevel=0.045, rot_euler=(math.radians(-14), 0, rz))

    return [finalize_obj("Lounge_Sofa", bm, mats, smooth=True)]


# ---------------------------------------------------------------------------
# 2. EIGHT BLENDER GAME TABLES + STAUNTON CHESS PIECES
# ---------------------------------------------------------------------------
def add_carved_table_legs(bm, positions_xy, height, mat_wood=0, mat_brass=1):
    for lx, ly in positions_xy:
        add_lathe(
            bm,
            [
                (0.042, 0.0),
                (0.055, 0.06),
                (0.048, 0.16),
                (0.068, height * 0.45),
                (0.056, height * 0.75),
                (0.078, height),
            ],
            segs=12,
            center_b=(lx, ly, 0.0),
            mat_idx=mat_wood,
        )
        add_cyl(bm, (lx, ly, 0.045), 0.046, 0.052, 0.09, segs=12, mat_idx=mat_brass)


def build_table_mahjong(pal):
    """Mahjong luxury table: 2.95 x 2.95 m, recessed felt at Z = 0.83 m (0.02 m below interactive layer at 0.85)."""
    bm = bmesh.new()
    mats = [pal["wood_mahogany"], pal["brass"], pal["felt_green"], pal["leather_dark"]]

    # Central carved pedestal + 4 corner support legs
    add_lathe(
        bm,
        [(0.62, 0.0), (0.58, 0.08), (0.34, 0.18), (0.28, 0.46), (0.42, 0.74)],
        segs=16,
        center_b=(0, 0, 0.0),
        mat_idx=0,
    )
    add_cyl(bm, (0, 0, 0.06), 0.60, 0.58, 0.04, segs=16, mat_idx=1)
    add_carved_table_legs(bm, [(-1.12, -1.12), (1.12, -1.12), (-1.12, 1.12), (1.12, 1.12)], 0.75, 0, 1)

    # Under-apron with tile drawer fronts
    add_box(bm, (0, 0, 0.74), (2.78, 2.78, 0.14), mat_idx=0, bevel=0.018)
    for ang_deg in (0, 90, 180, 270):
        a = math.radians(ang_deg)
        cx, cy = math.sin(a) * 1.40, math.cos(a) * 1.40
        add_box(bm, (cx, cy, 0.74), (0.55 if ang_deg % 180 == 0 else 0.04, 0.04 if ang_deg % 180 == 0 else 0.55, 0.08), mat_idx=1, bevel=0.006)

    # Recessed table deck (top at Z = 0.830 m -> 0.02 m below interactive felt/tiles at 0.85)
    add_box(bm, (0, 0, 0.810), (2.70, 2.70, 0.040), mat_idx=2, bevel=0.006)

    # Raised beveled mahogany perimeter rim (outer 2.95 m, inner opening 2.66 m, top Z = 0.865 m)
    rim_w = 0.145
    span = 2.95
    offset = (span - rim_w) / 2.0
    for sx, sy, w, d in [
        (0, offset, span, rim_w),
        (0, -offset, span, rim_w),
        (offset, 0, rim_w, span - rim_w * 2),
        (-offset, 0, rim_w, span - rim_w * 2),
    ]:
        add_box(bm, (sx, sy, 0.835), (w, d, 0.065), mat_idx=0, bevel=0.014)

    # Brass corner inlay plates
    for cx in (-1.40, 1.40):
        for cy in (-1.40, 1.40):
            add_box(bm, (cx, cy, 0.868), (0.14, 0.14, 0.012), mat_idx=1, bevel=0.004)

    return [finalize_obj("Table_Mahjong", bm, mats, smooth=True)]


def build_table_chess(pal):
    """Classic Lounge Chess Table: 2.72 x 2.72 m walnut table with top deck at Z = 0.830 m (0.02 m below Chess board at 0.85)."""
    bm = bmesh.new()
    mats = [pal["wood_walnut"], pal["brass"], pal["wood_mahogany"]]

    add_carved_table_legs(bm, [(-1.05, -1.05), (1.05, -1.05), (-1.05, 1.05), (1.05, 1.05)], 0.75, 0, 1)
    # Ornate lower stretcher cross
    add_box(bm, (0, 0, 0.22), (2.06, 0.08, 0.06), mat_idx=2, bevel=0.012)
    add_box(bm, (0, 0, 0.22), (0.08, 2.06, 0.06), mat_idx=2, bevel=0.012)
    add_cyl(bm, (0, 0, 0.24), 0.16, 0.14, 0.08, segs=16, mat_idx=1)

    # Apron & side brass drawers
    add_box(bm, (0, 0, 0.74), (2.52, 2.52, 0.12), mat_idx=2, bevel=0.016)
    # Tabletop slab: exact top at Z = 0.830 m
    add_box(bm, (0, 0, 0.805), (2.72, 2.72, 0.050), mat_idx=0, bevel=0.016)
    # Subtle brass edge molding around perimeter
    for sx, sy, w, d in [(0, 1.35, 2.72, 0.03), (0, -1.35, 2.72, 0.03), (1.35, 0, 0.03, 2.72), (-1.35, 0, 0.03, 2.72)]:
        add_box(bm, (sx, sy, 0.805), (w, d, 0.018), mat_idx=1, bevel=0.004)

    return [finalize_obj("Table_Chess", bm, mats, smooth=True)]


def build_chess_pieces(pal):
    """Sculpted Staunton Chess Piece set (6 named meshes: Piece_Pawn..Piece_King)."""
    mats = [pal["chess_white"], pal["brass"]]
    objs = []

    profiles = {
        "Piece_Pawn": [
            (0.064, 0.0), (0.066, 0.014), (0.054, 0.028), (0.042, 0.042),
            (0.026, 0.095), (0.034, 0.106), (0.022, 0.114),
            (0.036, 0.132), (0.038, 0.148), (0.028, 0.162), (0.004, 0.170),
        ],
        "Piece_Rook": [
            (0.072, 0.0), (0.074, 0.016), (0.058, 0.034), (0.046, 0.055),
            (0.038, 0.135), (0.054, 0.155), (0.058, 0.188), (0.044, 0.188), (0.042, 0.172),
        ],
        "Piece_Bishop": [
            (0.070, 0.0), (0.072, 0.016), (0.056, 0.034), (0.038, 0.065),
            (0.028, 0.132), (0.044, 0.145), (0.026, 0.156),
            (0.042, 0.186), (0.034, 0.214), (0.014, 0.228), (0.016, 0.242), (0.004, 0.248),
        ],
        "Piece_Queen": [
            (0.078, 0.0), (0.080, 0.018), (0.062, 0.038), (0.042, 0.075),
            (0.032, 0.165), (0.052, 0.182), (0.036, 0.194),
            (0.054, 0.236), (0.042, 0.252), (0.016, 0.268), (0.004, 0.278),
        ],
        "Piece_King": [
            (0.082, 0.0), (0.084, 0.018), (0.066, 0.040), (0.045, 0.080),
            (0.034, 0.182), (0.056, 0.200), (0.038, 0.214),
            (0.056, 0.258), (0.044, 0.274), (0.012, 0.284),
        ],
    }

    for idx, (pname, prof) in enumerate(profiles.items()):
        bm = bmesh.new()
        add_lathe(bm, prof, segs=18, center_b=(0, 0, 0), mat_idx=0)
        # Gold collar ring
        add_cyl(bm, (0, 0, 0.016), prof[0][0] * 1.01, prof[0][0] * 1.01, 0.006, segs=18, mat_idx=1)
        if pname == "Piece_King":
            # Cross finial on King
            add_box(bm, (0, 0, 0.304), (0.014, 0.014, 0.044), mat_idx=1, bevel=0.003)
            add_box(bm, (0, 0, 0.312), (0.038, 0.014, 0.014), mat_idx=1, bevel=0.003)
        objs.append(finalize_obj(pname, bm, mats, smooth=True))

    # Piece_Knight (sculpted curved neck + horse head)
    bm_kn = bmesh.new()
    add_lathe(bm_kn, [(0.072, 0.0), (0.074, 0.016), (0.058, 0.036), (0.046, 0.062)], segs=16, center_b=(0, 0, 0), mat_idx=0)
    horse_pts = [
        Vector((0.0, 0.005, 0.058)),
        Vector((0.0, 0.018, 0.115)),
        Vector((0.0, 0.012, 0.172)),
        Vector((0.0, -0.022, 0.205)),
        Vector((0.0, -0.058, 0.184)),
    ]
    add_tube(bm_kn, horse_pts, (0.030, 0.038), segs=10, mat_idx=0)
    # Sculpted ears
    for ex in (-0.018, 0.018):
        add_cyl(bm_kn, (ex, 0.004, 0.222), 0.010, 0.002, 0.030, segs=8, mat_idx=0)
    objs.append(finalize_obj("Piece_Knight", bm_kn, mats, smooth=True))

    return objs


def build_table_blackjack(pal):
    """
    VIP Blackjack Half-Moon Table with Sculpted Padded Leather Rail!
    Matches blackjackLayout.ts:
      glTF arc center Z = -0.55 => Blender arc center Y = +0.55
      glTF straight dealer back Z = -0.82 => Blender back Y = +0.82
      glTF felt radius = 1.66, outer rail radius = 1.84, BJ_TABLE_Y = 0.86
      We place Blender felt bed top at Z = 0.840 m (0.02 m under interactive felt at 0.86)
      and padded leather rail curving smoothly at Z = 0.865..0.935 m!
    """
    bm = bmesh.new()
    mats = [pal["leather_dark"], pal["wood_mahogany"], pal["brass"], pal["felt_green"]]

    arc_cy = 0.55
    back_y = 0.82
    r_felt = 1.66
    r_rail = 1.80
    n_arc = 28

    # Build half-moon top slab & apron (Z = 0.72 to 0.840)
    # Points in Blender XY: straight line at Y = back_y from +r to -r, then semi-circle toward -Y
    def half_moon_pts(rad, z_val):
        pts = [Vector((rad, back_y, z_val))]
        for i in range(n_arc + 1):
            a = -(i / n_arc) * math.pi  # 0 to -pi -> +X through -Y (front players) to -X
            pts.append(Vector((math.cos(a) * rad, arc_cy + math.sin(a) * rad, z_val)))
        pts.append(Vector((-rad, back_y, z_val)))
        return pts

    top_pts = half_moon_pts(r_felt + 0.08, 0.840)
    bot_pts = half_moon_pts(r_felt + 0.05, 0.720)
    v_top = [bm.verts.new(p) for p in top_pts]
    v_bot = [bm.verts.new(p) for p in bot_pts]
    m_len = len(v_top)
    for i in range(m_len):
        inext = (i + 1) % m_len
        f = bm.faces.new((v_bot[i], v_bot[inext], v_top[inext], v_top[i]))
        f.material_index = 1
    # Cap top felt bed & bottom
    ct = bm.verts.new((0, -0.25, 0.840))
    cb = bm.verts.new((0, -0.25, 0.720))
    for i in range(m_len):
        inext = (i + 1) % m_len
        ft = bm.faces.new((v_top[i], v_top[inext], ct))
        ft.material_index = 3
        fb = bm.faces.new((v_bot[inext], v_bot[i], cb))
        fb.material_index = 1

    # Sculpted Padded Leather Armrest Rail around the curved player arc (Z = 0.885, plump oval cross-section)
    rail_pts = []
    for i in range(n_arc + 1):
        a = -(i / n_arc) * math.pi
        rail_pts.append(Vector((math.cos(a) * r_rail, arc_cy + math.sin(a) * r_rail, 0.882)))
    add_tube(bm, rail_pts, (0.115, 0.058), segs=12, mat_idx=0, closed=False)

    # Straight back dealer mahogany trim bar
    add_box(bm, (0, back_y + 0.03, 0.845), (r_rail * 2.02, 0.12, 0.095), mat_idx=1, bevel=0.018)

    # Brass decorative cup holders embedded along outer curve
    for ang_deg in (-145, -110, -70, -35):
        a = math.radians(ang_deg)
        cx = math.cos(a) * (r_rail - 0.01)
        cy = arc_cy + math.sin(a) * (r_rail - 0.01)
        add_cyl(bm, (cx, cy, 0.935), 0.052, 0.052, 0.016, segs=14, mat_idx=2)

    # Dual fluted casino pedestals + brass footrail
    for px in (-0.82, 0.82):
        add_lathe(
            bm,
            [(0.34, 0.0), (0.32, 0.06), (0.20, 0.16), (0.17, 0.56), (0.26, 0.72)],
            segs=16,
            center_b=(px, -0.08, 0.0),
            mat_idx=1,
        )
        add_cyl(bm, (px, -0.08, 0.06), 0.33, 0.31, 0.03, segs=16, mat_idx=2)
    # Curved brass footrest pipe
    foot_pts = [
        Vector((math.cos(a) * 1.48, arc_cy + math.sin(a) * 1.48, 0.18))
        for a in [-(i / 18) * math.pi for i in range(19)]
    ]
    add_tube(bm, foot_pts, 0.024, segs=10, mat_idx=2, closed=False)

    return [finalize_obj("Table_Blackjack", bm, mats, smooth=True)]


def build_table_poker(pal):
    """
    VIP Oval Texas Hold'em Poker Table with Sculpted Padded Leather Rail!
    Matches pokerLayout.ts:
      POKER_OUTER_RX = 2.02, POKER_OUTER_RZ = 1.28, POKER_FELT_RX = 1.72, POKER_FELT_RZ = 0.98
      POKER_FELT_Y = 0.885 => Blender recessed felt bed at Z = 0.860 m (0.025 m clearance!)
      Padded leather rail at Z = 0.895..0.955 m!
    """
    bm = bmesh.new()
    mats = [pal["leather_dark"], pal["wood_mahogany"], pal["brass"], pal["felt_navy"]]

    n_seg = 40
    rx_rail = 1.94
    ry_rail = 1.20
    rx_bed = 1.84
    ry_bed = 1.10

    # Oval wooden body & recessed felt deck (top at Z = 0.860 m)
    v_top, v_bot = [], []
    for i in range(n_seg):
        a = (i / n_seg) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        v_top.append(bm.verts.new((ca * rx_bed, sa * ry_bed, 0.860)))
        v_bot.append(bm.verts.new((ca * (rx_bed - 0.04), sa * (ry_bed - 0.04), 0.720)))

    ct = bm.verts.new((0, 0, 0.860))
    cb = bm.verts.new((0, 0, 0.720))
    for i in range(n_seg):
        inext = (i + 1) % n_seg
        f_side = bm.faces.new((v_bot[i], v_bot[inext], v_top[inext], v_top[i]))
        f_side.material_index = 1
        f_top = bm.faces.new((v_top[i], v_top[inext], ct))
        f_top.material_index = 3
        f_bot = bm.faces.new((v_bot[inext], v_bot[i], cb))
        f_bot.material_index = 1

    # Continuous Sculpted Padded Leather Oval Rail
    rail_pts = [Vector((math.cos((i / n_seg) * math.tau) * rx_rail, math.sin((i / n_seg) * math.tau) * ry_rail, 0.895)) for i in range(n_seg)]
    add_tube(bm, rail_pts, (0.125, 0.062), segs=12, mat_idx=0, closed=True)

    # Inner polished walnut racetrack ring with brass inlay
    track_pts = [Vector((math.cos((i / n_seg) * math.tau) * 1.78, math.sin((i / n_seg) * math.tau) * 1.04, 0.864)) for i in range(n_seg)]
    add_tube(bm, track_pts, (0.045, 0.012), segs=8, mat_idx=1, closed=True)
    brass_pts = [Vector((math.cos((i / n_seg) * math.tau) * 1.735, math.sin((i / n_seg) * math.tau) * 0.995, 0.868)) for i in range(n_seg)]
    add_tube(bm, brass_pts, (0.012, 0.008), segs=6, mat_idx=2, closed=True)

    # 4 Brass cup holders at player diagonal zones
    for ang_deg in (40, 140, 220, 320):
        a = math.radians(ang_deg)
        add_cyl(bm, (math.cos(a) * rx_rail, math.sin(a) * ry_rail, 0.950), 0.048, 0.048, 0.016, segs=12, mat_idx=2)

    # Dual luxury casino pedestals + brass oval footrest
    for px in (-0.92, 0.92):
        add_lathe(
            bm,
            [(0.38, 0.0), (0.36, 0.07), (0.22, 0.18), (0.19, 0.56), (0.28, 0.72)],
            segs=16,
            center_b=(px, 0.0, 0.0),
            mat_idx=1,
        )
        add_cyl(bm, (px, 0.0, 0.06), 0.37, 0.35, 0.032, segs=16, mat_idx=2)
    add_box(bm, (0, 0, 0.18), (1.84, 0.14, 0.07), mat_idx=1, bevel=0.014)

    return [finalize_obj("Table_Poker", bm, mats, smooth=True)]


def build_table_capsa(pal):
    """Card Club Capsa Banting Table: 2.84 x 2.84 m crimson-accented mahogany table, deck at Z = 0.830 m."""
    bm = bmesh.new()
    mats = [pal["wood_mahogany"], pal["brass"], pal["felt_crimson"], pal["leather_brown"]]

    add_carved_table_legs(bm, [(-1.08, -1.08), (1.08, -1.08), (-1.08, 1.08), (1.08, 1.08)], 0.74, 0, 1)
    add_box(bm, (0, 0, 0.74), (2.68, 2.68, 0.12), mat_idx=0, bevel=0.018)
    add_box(bm, (0, 0, 0.810), (2.64, 2.64, 0.040), mat_idx=2, bevel=0.008)

    # Padded brown leather perimeter rail around square card table
    pts = [
        Vector((-1.36, -1.36, 0.850)),
        Vector((1.36, -1.36, 0.850)),
        Vector((1.36, 1.36, 0.850)),
        Vector((-1.36, 1.36, 0.850)),
    ]
    add_tube(bm, pts, (0.085, 0.042), segs=10, mat_idx=3, closed=True)
    for cx in (-1.36, 1.36):
        for cy in (-1.36, 1.36):
            add_cyl(bm, (cx, cy, 0.862), 0.085, 0.085, 0.055, segs=12, mat_idx=1)

    return [finalize_obj("Table_Capsa", bm, mats, smooth=True)]


def build_table_ludo(pal):
    """Family Board Cafe Ludo Table: 2.86 x 2.86 m warm oak table, top deck at Z = 0.820 m (under LUDO_TABLE_Y = 0.84)."""
    bm = bmesh.new()
    mats = [pal["wood_oak"], pal["brass"], pal["wood_walnut"]]

    add_carved_table_legs(bm, [(-1.12, -1.12), (1.12, -1.12), (-1.12, 1.12), (1.12, 1.12)], 0.74, 2, 1)
    add_box(bm, (0, 0, 0.73), (2.66, 2.66, 0.11), mat_idx=2, bevel=0.016)
    add_box(bm, (0, 0, 0.795), (2.86, 2.86, 0.050), mat_idx=0, bevel=0.018)
    for cx in (-1.38, 1.38):
        for cy in (-1.38, 1.38):
            add_box(bm, (cx, cy, 0.805), (0.14, 0.14, 0.042), mat_idx=1, bevel=0.008)

    return [finalize_obj("Table_Ludo", bm, mats, smooth=True)]


def build_table_snakes(pal):
    """Family Board Cafe Snakes & Ladders Table: 3.12 x 3.12 m warm oak table, top at Z = 0.820 m (under SNAKES_TABLE_Y = 0.84)."""
    bm = bmesh.new()
    mats = [pal["wood_oak"], pal["brass"], pal["wood_walnut"]]

    add_carved_table_legs(bm, [(-1.24, -1.24), (1.24, -1.24), (-1.24, 1.24), (1.24, 1.24)], 0.74, 2, 1)
    add_box(bm, (0, 0, 0.24), (2.42, 0.09, 0.07), mat_idx=2, bevel=0.012)
    add_box(bm, (0, 0, 0.24), (0.09, 2.42, 0.07), mat_idx=2, bevel=0.012)
    add_box(bm, (0, 0, 0.73), (2.92, 2.92, 0.11), mat_idx=2, bevel=0.016)
    add_box(bm, (0, 0, 0.795), (3.12, 3.12, 0.050), mat_idx=0, bevel=0.020)
    for cx in (-1.50, 1.50):
        for cy in (-1.50, 1.50):
            add_box(bm, (cx, cy, 0.805), (0.14, 0.14, 0.042), mat_idx=1, bevel=0.008)

    return [finalize_obj("Table_Snakes", bm, mats, smooth=True)]


def build_table_othello(pal):
    """Board Games Othello (Reversi) Table: 2.86 x 2.86 m dark walnut & brass table, top at Z = 0.830 m (under OTHELLO_TABLE_Y = 0.85)."""
    bm = bmesh.new()
    mats = [pal["wood_walnut"], pal["brass"], pal["felt_green"], pal["wood_mahogany"]]

    add_carved_table_legs(bm, [(-1.10, -1.10), (1.10, -1.10), (-1.10, 1.10), (1.10, 1.10)], 0.75, 3, 1)
    add_box(bm, (0, 0, 0.74), (2.66, 2.66, 0.12), mat_idx=3, bevel=0.016)
    add_box(bm, (0, 0, 0.805), (2.86, 2.86, 0.050), mat_idx=0, bevel=0.018)
    # Brass inlay border frame around 8x8 board footprint
    for sx, sy, w, d in [(0, 1.18, 2.40, 0.03), (0, -1.18, 2.40, 0.03), (1.18, 0, 0.03, 2.40), (-1.18, 0, 0.03, 2.40)]:
        add_box(bm, (sx, sy, 0.831), (w, d, 0.008), mat_idx=1, bevel=0.002)

    return [finalize_obj("Table_Othello", bm, mats, smooth=True)]


# ---------------------------------------------------------------------------
# 3. GRAND OPEN-PLAN RESORT / THEATER HALL (grand_hall.glb) + COLLIDERS JSON
# ---------------------------------------------------------------------------
def build_grand_hall(pal):
    """
    Build the single unified Daylight Grand Luxury Resort / Theater Hall:
      - X in [-28, 28], glTF Z in [-20, 20] (Blender Y in [-20, 20])
      - Cream marble & warm parquet floor (Y=0.00), carpets/inlays at Y=0.024 (>= 0.02 m anti Z-fighting)
      - Cream wainscoting walls (FrontSide facing inward)
      - Decorative 2nd-floor balcony gallery wrapping perimeter at Y = 5.8 m
      - Vaulted glass skylight dome (Y = 12.6 to 16.2 m)
      - Grand central crystal chandelier above Atrium (0, 8.8, 0)
      - Open-plan layout with low wood/marble wing dividers & brass velvet-rope VIP Casino Wing gate!
    """
    bm = bmesh.new()
    mats = [
        pal["marble_cream"],      # 0
        pal["marble_gold_vein"],  # 1
        pal["parquet_light"],     # 2
        pal["wall_cream"],        # 3
        pal["wainscot"],          # 4
        pal["brass"],             # 5
        pal["carpet_gold"],       # 6
        pal["carpet_emerald"],    # 7
        pal["carpet_teal"],       # 8
        pal["carpet_crimson"],    # 9
        pal["carpet_vip"],        # 10
        pal["velvet_red"],        # 11
        pal["glass_sky"],         # 12
        pal["crystal_glow"],      # 13
        pal["wood_walnut"],       # 14
        pal["screen_frame"],      # 15
    ]

    hw, hd, wh = HALL_HALF_W, HALL_HALF_D, HALL_WALL_H

    # --- A. FLOOR (Y = 0.00) + ZONE PARQUET & WALKWAY CARPETS (Y = 0.024 -> 0 Z-fighting!) ---
    # Base cream marble floor slab (top exactly at Blender Z = 0.000)
    add_box(bm, (0, 0, -0.15), (hw * 2 + 1.0, hd * 2 + 1.0, 0.30), mat_idx=0)

    # Central Atrium golden marble circular medallion (top at Z = 0.024 m)
    add_cyl(bm, g2b(0, 0.012, 0), 5.6, 5.8, 0.024, segs=36, mat_idx=1)
    add_cyl(bm, g2b(0, 0.025, 0), 4.2, 4.2, 0.006, segs=36, mat_idx=5)
    add_cyl(bm, g2b(0, 0.027, 0), 3.9, 3.9, 0.006, segs=36, mat_idx=0)

    # Zone floor zones (warm parquet in Classic Lounge, Board Games, Card Club; deep royal navy carpet in VIP Casino)
    # All raised cleanly by +0.022 m with beveled edge trim
    zone_floors = [
        # Classic Lounge (Front-Left: glTF X in [-26.5, -8.5], Z in [2.0, 18.5])
        ((-17.5, 0.011, 10.25), (17.8, 0.022, 16.4), 2),
        # Board Games Area (Back-Left: glTF X in [-26.5, -7.2], Z in [-18.5, -2.0])
        ((-16.85, 0.011, -10.25), (19.2, 0.022, 16.4), 2),
        # Card Club Area (Front-Right: glTF X in [8.8, 26.5], Z in [2.0, 18.5])
        ((17.65, 0.011, 10.25), (17.6, 0.022, 16.4), 2),
        # VIP Casino Wing (Back-Right: glTF X in [8.6, 26.8], Z in [-18.6, 0.0])
        ((17.7, 0.012, -9.3), (18.2, 0.024, 18.6), 10),
    ]
    for (gx, gy, gz), (sx, sy, sz), midx in zone_floors:
        add_box(bm, g2b(gx, gy, gz), (sx, sz, sy), mat_idx=midx, bevel=0.008)

    # Luxury Walkway Runner Carpets connecting Central Atrium to all 4 wings (top at Z = 0.026 m)
    runners = [
        # North-South grand boulevard
        ((0, 0.013, 0), (3.2, 0.026, 32.0), 6),
        # West branch toward Classic Lounge & Board Games
        ((-7.6, 0.013, 8.8), (6.4, 0.026, 2.4), 7),
        ((-6.8, 0.013, -9.0), (5.8, 0.026, 2.4), 8),
        # East branch toward Card Club & VIP Casino Velvet-Rope Gate
        ((7.8, 0.013, 9.2), (6.4, 0.026, 2.4), 9),
        ((6.6, 0.013, -9.0), (7.6, 0.026, 3.2), 11),
    ]
    for (gx, gy, gz), (sx, sy, sz), midx in runners:
        add_box(bm, g2b(gx, gy, gz), (sx, sz, sy), mat_idx=midx, bevel=0.006)

    # --- B. PERIMETER WALLS (FrontSide facing INWARD!) + WAINSCOTING + PILASTERS ---
    # Blender coords: North wall at by = +hd (glTF Z = -hd), South wall at by = -hd (glTF Z = +hd)
    # West wall at bx = -hw, East wall at bx = +hw
    # Inward-facing single-sided upper walls (Z = 2.2 to wh)
    # North wall (by = +hd, normal facing -Y)
    add_inward_plane(bm, (-hw, hd, 0.0), (-hw, hd, wh), (hw, hd, wh), (hw, hd, 0.0), mat_idx=3)
    # South wall (by = -hd, normal facing +Y)
    add_inward_plane(bm, (hw, -hd, 0.0), (hw, -hd, wh), (-hw, -hd, wh), (-hw, -hd, 0.0), mat_idx=3)
    # West wall (bx = -hw, normal facing +X)
    add_inward_plane(bm, (-hw, -hd, 0.0), (-hw, -hd, wh), (-hw, hd, wh), (-hw, hd, 0.0), mat_idx=3)
    # East wall (bx = +hw, normal facing -X)
    add_inward_plane(bm, (hw, hd, 0.0), (hw, hd, wh), (hw, -hd, wh), (hw, -hd, 0.0), mat_idx=3)

    # Sculpted wainscoting lower paneling + brass chair rail + baseboards along all 4 walls
    add_box(bm, (0, hd - 0.12, 1.05), (hw * 2, 0.24, 2.10), mat_idx=4)
    add_box(bm, (0, -hd + 0.12, 1.05), (hw * 2, 0.24, 2.10), mat_idx=4)
    add_box(bm, (-hw + 0.12, 0, 1.05), (0.24, hd * 2, 2.10), mat_idx=4)
    add_box(bm, (hw - 0.12, 0, 1.05), (0.24, hd * 2, 2.10), mat_idx=4)

    # Brass trim rail at wainscoting top (Z = 2.12 m) & cornice molding (Z = wh - 0.15 m)
    for tz, th in [(2.12, 0.10), (wh - 0.18, 0.36)]:
        add_box(bm, (0, hd - 0.20, tz), (hw * 2, 0.18, th), mat_idx=5)
        add_box(bm, (0, -hd + 0.20, tz), (hw * 2, 0.18, th), mat_idx=5)
        add_box(bm, (-hw + 0.20, 0, tz), (0.18, hd * 2, th), mat_idx=5)
        add_box(bm, (hw - 0.20, 0, tz), (0.18, hd * 2, th), mat_idx=5)

    # --- C. DECORATIVE 2ND-FLOOR THEATER BALCONY GALLERY (Y = 5.8 m) ---
    bal_depth = 2.4
    bal_z = BALCONY_Y
    # Balcony floor deck slabs wrapping all 4 walls
    add_box(bm, (0, hd - bal_depth / 2, bal_z), (hw * 2, bal_depth, 0.36), mat_idx=1, bevel=0.04)
    add_box(bm, (0, -hd + bal_depth / 2, bal_z), (hw * 2, bal_depth, 0.36), mat_idx=1, bevel=0.04)
    add_box(bm, (-hw + bal_depth / 2, 0, bal_z), (bal_depth, (hd - bal_depth) * 2, 0.36), mat_idx=1, bevel=0.04)
    add_box(bm, (hw - bal_depth / 2, 0, bal_z), (bal_depth, (hd - bal_depth) * 2, 0.36), mat_idx=1, bevel=0.04)

    # Balcony brass top handrail + cream fascia + decorative vertical balusters
    iw = hw - bal_depth
    id_ = hd - bal_depth
    # Fascia gold bands along balcony front edge
    add_box(bm, (0, id_ + 0.08, bal_z), (iw * 2 + 0.3, 0.18, 0.42), mat_idx=5)
    add_box(bm, (0, -id_ - 0.08, bal_z), (iw * 2 + 0.3, 0.18, 0.42), mat_idx=5)
    add_box(bm, (-iw - 0.08, 0, bal_z), (0.18, id_ * 2 + 0.3, 0.42), mat_idx=5)
    add_box(bm, (iw + 0.08, 0, bal_z), (0.18, id_ * 2 + 0.3, 0.42), mat_idx=5)

    # Handrails at Z = bal_z + 1.05 m
    rail_z = bal_z + 1.05
    add_box(bm, (0, id_ + 0.12, rail_z), (iw * 2 + 0.3, 0.12, 0.09), mat_idx=5, bevel=0.02)
    add_box(bm, (0, -id_ - 0.12, rail_z), (iw * 2 + 0.3, 0.12, 0.09), mat_idx=5, bevel=0.02)
    add_box(bm, (-iw - 0.12, 0, rail_z), (0.12, id_ * 2 + 0.3, 0.09), mat_idx=5, bevel=0.02)
    add_box(bm, (iw + 0.12, 0, rail_z), (0.12, id_ * 2 + 0.3, 0.09), mat_idx=5, bevel=0.02)

    # Balcony balusters & glowing warm theater wall sconces
    for bx in range(-24, 25, 3):
        for sy_sign in (-1, 1):
            by = sy_sign * (id_ + 0.12)
            add_cyl(bm, (bx, by, bal_z + 0.56), 0.045, 0.045, 0.92, segs=8, mat_idx=4)
        if bx % 6 == 0:
            for sy_sign in (-1, 1):
                add_cyl(bm, (bx, sy_sign * (hd - 0.35), bal_z + 2.4), 0.18, 0.14, 0.42, segs=10, mat_idx=13)
    for by in range(-16, 17, 3):
        for sx_sign in (-1, 1):
            bx = sx_sign * (iw + 0.12)
            add_cyl(bm, (bx, by, bal_z + 0.56), 0.045, 0.045, 0.92, segs=8, mat_idx=4)
        if by % 6 == 0:
            for sx_sign in (-1, 1):
                add_cyl(bm, (sx_sign * (hw - 0.35), by, bal_z + 2.4), 0.18, 0.14, 0.42, segs=10, mat_idx=13)

    # --- D. GRAND MARBLE COLUMNS (Supporting balcony & open wings) ---
    # Stored in glTF (X, Z) so colliders match 100%!
    column_gltf_positions = [
        # Atrium Grand Columns framing the central hall
        (-7.4, -1.6), (7.4, -1.6),
        (-7.4, 2.2),  (7.4, 2.2),
        (-7.4, 15.8), (7.4, 15.8),
        # Outer balcony support columns near perimeter
        (-25.2, -17.2), (25.2, -17.2),
        (-25.2, 17.2),  (25.2, 17.2),
        (-25.2, 0.0),   (25.2, 0.0),
    ]
    for gx, gz in column_gltf_positions:
        bpos = g2b(gx, 0.0, gz)
        # Marble plinth + brass ring
        add_box(bm, (bpos.x, bpos.y, 0.25), (1.06, 1.06, 0.50), mat_idx=1, bevel=0.04)
        add_cyl(bm, (bpos.x, bpos.y, 0.56), 0.46, 0.44, 0.14, segs=16, mat_idx=5)
        # Tall marble shaft rising up to ceiling cornice (Z = 0.62 to 12.0)
        add_cyl(bm, (bpos.x, bpos.y, 6.30), 0.40, 0.37, 11.4, segs=16, mat_idx=0)
        # Mid brass band at balcony level & ornate brass capital
        add_cyl(bm, (bpos.x, bpos.y, bal_z), 0.44, 0.44, 0.24, segs=16, mat_idx=5)
        add_cyl(bm, (bpos.x, bpos.y, 12.05), 0.38, 0.56, 0.36, segs=16, mat_idx=5)
        add_box(bm, (bpos.x, bpos.y, 12.35), (1.12, 1.12, 0.28), mat_idx=1, bevel=0.03)

    # --- E. LOW OPEN-PLAN WOOD DIVIDERS (Classic Lounge vs Board Games) ---
    # Low carved walnut half-wall along glTF Z = 0.2, X in [-24.0, -9.2] (leaves wide open walkway at X=-8)
    add_box(bm, g2b(-16.6, 0.48, 0.2), (14.4, 0.28, 0.96), mat_idx=14, bevel=0.025)
    add_box(bm, g2b(-16.6, 0.98, 0.2), (14.5, 0.34, 0.08), mat_idx=5, bevel=0.012)

    # --- F. VIP CASINO WING VELVET ROPE BARRIER & OPEN GOLDEN ARCHWAY ---
    # VIP Wing occupies glTF X in [8.4, 27.5], Z in [-19.5, 0.2]
    # Open Gate along X = 8.4 at Z in [-11.3, -6.7] (4.6 m wide, guarded by 2 Security Bodyguards!)
    stanchion_runs = [
        # West rope north of gate: (8.4, -18.5) -> (8.4, -11.5)
        [(8.4, -18.2), (8.4, -15.8), (8.4, -13.6), (8.4, -11.5)],
        # West rope south of gate: (8.4, -6.5) -> (8.4, 0.2)
        [(8.4, -6.5), (8.4, -4.2), (8.4, -2.0), (8.4, 0.2)],
        # South rope separating VIP Casino from Card Club: (8.4, 0.2) -> (26.6, 0.2)
        [(8.4, 0.2), (11.4, 0.2), (14.4, 0.2), (17.4, 0.2), (20.4, 0.2), (23.4, 0.2), (26.4, 0.2)],
    ]
    for run in stanchion_runs:
        for sx, sz in run:
            bp = g2b(sx, 0.0, sz)
            # Brass base disc + slim post + finial orb
            add_cyl(bm, (bp.x, bp.y, 0.025), 0.16, 0.14, 0.05, segs=12, mat_idx=5)
            add_cyl(bm, (bp.x, bp.y, 0.50), 0.028, 0.028, 0.92, segs=10, mat_idx=5)
            add_lathe(bm, [(0.02, 0.94), (0.055, 0.98), (0.055, 1.02), (0.01, 1.05)], segs=10, center_b=(bp.x, bp.y, 0.0), mat_idx=5)
        # Draped catenary red velvet ropes between consecutive posts
        for i in range(len(run) - 1):
            p0 = g2b(run[i][0], 0.88, run[i][1])
            p1 = g2b(run[i + 1][0], 0.88, run[i + 1][1])
            rope_pts = []
            for k in range(7):
                t = k / 6.0
                sag = math.sin(t * math.pi) * 0.22
                pt = p0.lerp(p1, t) - Vector((0, 0, sag))
                rope_pts.append(pt)
            add_tube(bm, rope_pts, 0.032, segs=8, mat_idx=11)

    # Golden VIP Archway Header spanning the open velvet-rope gate (glTF X = 8.4, Z = -11.5 to -6.5, Y = 4.2 m)
    for gz in (-11.5, -6.5):
        bp = g2b(8.4, 0.0, gz)
        add_box(bm, (bp.x, bp.y, 2.05), (0.44, 0.44, 4.10), mat_idx=5, bevel=0.03)
    add_box(bm, g2b(8.4, 4.25, -9.0), (0.52, 5.60, 0.44), mat_idx=5, bevel=0.04)

    # --- G. MAIN NORTH WALL LIVE BIG WIN SCREEN ARCHITECTURAL FRAME (glTF (0, 3.8, -19.5)) ---
    add_box(bm, g2b(0, 3.7, -19.55), (8.4, 0.32, 3.2), mat_idx=5, bevel=0.05)
    add_box(bm, g2b(0, 3.7, -19.44), (8.0, 0.22, 2.8), mat_idx=15, bevel=0.03)

    # --- H. COFFERED CEILING PERIMETER + VAULTED GLASS SKYLIGHT DOME ---
    # Perimeter ceiling soffit framing the central skylight opening (X in [-18, 18], Y in [-11, 11])
    add_box(bm, (0, 15.5, wh), (hw * 2, 9.0, 0.40), mat_idx=3)
    add_box(bm, (0, -15.5, wh), (hw * 2, 9.0, 0.40), mat_idx=3)
    add_box(bm, (-23.0, 0, wh), (10.0, 22.0, 0.40), mat_idx=3)
    add_box(bm, (23.0, 0, wh), (10.0, 22.0, 0.40), mat_idx=3)

    # Vaulted glass skylight dome rising from Z = wh (12.6 m) to Z = 16.2 m
    dome_rx, dome_ry, dome_h = 18.2, 11.2, 3.6
    u_seg, v_seg = 24, 5
    dome_rings = []
    for vi in range(v_seg):
        phi = (vi / v_seg) * (math.pi * 0.48)
        cp = math.cos(phi)
        sp = math.sin(phi)
        ring = []
        for ui in range(u_seg):
            th = (ui / u_seg) * math.tau
            ring.append(bm.verts.new((math.cos(th) * cp * dome_rx, math.sin(th) * cp * dome_ry, wh + sp * dome_h)))
        dome_rings.append(ring)
    dome_apex = bm.verts.new((0, 0, wh + dome_h))
    for i in range(len(dome_rings) - 1):
        for j in range(u_seg):
            jn = (j + 1) % u_seg
            f = bm.faces.new((dome_rings[i][jn], dome_rings[i][j], dome_rings[i + 1][j], dome_rings[i + 1][jn]))
            f.material_index = 12
    for j in range(u_seg):
        jn = (j + 1) % u_seg
        f = bm.faces.new((dome_rings[-1][jn], dome_rings[-1][j], dome_apex))
        f.material_index = 12

    # Brass skylight ribs arching gracefully to apex
    for rib_i in range(8):
        th = (rib_i / 8.0) * math.tau
        rib_pts = []
        for k in range(7):
            phi = (k / 6.0) * (math.pi * 0.5)
            rib_pts.append(Vector((math.cos(th) * math.cos(phi) * dome_rx, math.sin(th) * math.cos(phi) * dome_ry, wh + math.sin(phi) * dome_h - 0.08)))
        add_tube(bm, rib_pts, 0.14, segs=6, mat_idx=5)

    # --- I. GRAND CENTRAL CRYSTAL CHANDELIER (0, 8.6..16.1, 0) ---
    # Suspension brass chain/rod from dome apex
    add_cyl(bm, (0, 0, 13.0), 0.08, 0.08, 6.2, segs=10, mat_idx=5)
    # 3 tiered golden crystal rings with glowing lamps
    for tier_z, tier_r, n_lamps in [(10.4, 1.4, 8), (9.4, 2.4, 12), (8.5, 3.2, 16)]:
        ring_pts = [Vector((math.cos((i / 24) * math.tau) * tier_r, math.sin((i / 24) * math.tau) * tier_r, tier_z)) for i in range(24)]
        add_tube(bm, ring_pts, 0.08, segs=8, mat_idx=5, closed=True)
        for li in range(n_lamps):
            a = (li / n_lamps) * math.tau
            lx, ly = math.cos(a) * tier_r, math.sin(a) * tier_r
            add_cyl(bm, (lx, ly, tier_z - 0.18), 0.09, 0.05, 0.34, segs=8, mat_idx=13)
    # Central lower crystal finial orb
    add_lathe(bm, [(0.02, 7.65), (0.36, 8.05), (0.42, 8.40), (0.12, 8.80)], segs=14, center_b=(0, 0, 0), mat_idx=13)

    hall_obj = finalize_obj("Grand_Open_Plan_Hall", bm, mats, smooth=True)

    # --- J. EXPORT COLLISION BOUNDS JSON (hall_colliders.json) ---
    colliders_data = {
        "hall": {
            "halfWidth": HALL_HALF_W,
            "halfDepth": HALL_HALF_D,
            "height": HALL_WALL_H,
            "walkBounds": {
                "minX": -HALL_HALF_W + 1.4,
                "maxX": HALL_HALF_W - 1.4,
                "minZ": -HALL_HALF_D + 1.4,
                "maxZ": HALL_HALF_D - 1.4,
            },
            "cameraBounds": {
                "minX": -HALL_HALF_W + 1.0,
                "maxX": HALL_HALF_W - 1.0,
                "minY": 0.75,
                "maxY": HALL_WALL_H - 1.2,
                "minZ": -HALL_HALF_D + 1.0,
                "maxZ": HALL_HALF_D - 1.0,
            },
        },
        "vipWing": {
            "gateX": 8.4,
            "gateZMin": -11.4,
            "gateZMax": -6.6,
            "zoneBounds": {"minX": 8.4, "maxX": 27.6, "minZ": -19.6, "maxZ": 0.2},
            "guardPositions": [[8.1, 0.0, -11.4], [8.1, 0.0, -6.6]],
        },
        "cashierDesk": {
            "position": [0.0, 0.0, -10.6],
            "height": 0.90,
            "collisionRadius": 1.95,
            "interactRadius": 3.8,
        },
        "liveWinBoard": {
            "position": [0.0, 3.7, -19.15],
        },
        "circles": [
            *[{"id": f"column_{i}", "x": gx, "z": gz, "radius": 0.65} for i, (gx, gz) in enumerate(column_gltf_positions)],
            {"id": "cashier_desk", "x": 0.0, "z": -10.6, "radius": 1.95},
            {"id": "sofa_west", "x": -3.8, "z": 15.6, "radius": 1.45},
            {"id": "sofa_east", "x": 3.8, "z": 15.6, "radius": 1.45},
        ],
        "boxes": [
            # Low wooden divider between Classic Lounge & Board Games
            {"id": "divider_west_wings", "minX": -24.0, "maxX": -9.2, "minZ": -0.15, "maxZ": 0.55},
            # VIP Casino Velvet Rope Barriers (leaving gate Z in [-11.3, -6.7] open!)
            {"id": "vip_rope_west_north", "minX": 8.1, "maxX": 8.7, "minZ": -19.0, "maxZ": -11.4},
            {"id": "vip_rope_west_south", "minX": 8.1, "maxX": 8.7, "minZ": -6.6, "maxZ": 0.45},
            {"id": "vip_rope_south", "minX": 8.1, "maxX": 27.2, "minZ": -0.15, "maxZ": 0.55},
        ],
        "zones": {
            "grand_atrium": {"spawn": {"x": 0.0, "z": 5.5, "rotationY": math.pi}},
            "classic_board_lounge": {"spawn": {"x": -11.2, "z": 9.6, "rotationY": -math.pi / 2}},
            "board_games_room": {"spawn": {"x": -11.2, "z": -9.6, "rotationY": -math.pi / 2}},
            "card_club_room": {"spawn": {"x": 11.2, "z": 9.6, "rotationY": math.pi / 2}},
            "vip_casino_room": {"spawn": {"x": 10.6, "z": -9.0, "rotationY": math.pi / 2}},
        },
        "tableSlots": {
            "chess": [[-13.5, 0.0, 6.2], [-13.5, 0.0, 13.6]],
            "mahjong": [[-21.4, 0.0, 6.2], [-21.4, 0.0, 13.6]],
            "ludo": [[-22.4, 0.0, -13.8], [-22.4, 0.0, -6.2]],
            "snakes_ladders": [[-15.4, 0.0, -13.8], [-15.4, 0.0, -6.2]],
            "othello": [[-8.8, 0.0, -13.8], [-8.8, 0.0, -6.2]],
            "capsa_banting": [[13.8, 0.0, 9.6], [21.6, 0.0, 9.6]],
            "blackjack": [[14.2, 0.0, -13.6], [21.8, 0.0, -13.6]],
            "poker": [[14.2, 0.0, -5.6], [21.8, 0.0, -5.6]],
        },
    }

    colliders_path = os.path.join(RESORT_DIR, "hall_colliders.json")
    with open(colliders_path, "w", encoding="utf-8") as f:
        json.dump(colliders_data, f, indent=2)

    return [hall_obj], colliders_data


# ---------------------------------------------------------------------------
# 4. PREVIEW RENDERERS (grand_hall_overview.png & tables_overview.png)
# ---------------------------------------------------------------------------
def setup_eevee_render(res_x=1280, res_y=720):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.95, 0.92, 0.86, 1.0)
        bg.inputs["Strength"].default_value = 1.0


def add_preview_camera(pos, target, lens=28):
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = lens
    cam_data.clip_end = 250.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    cam_obj.location = Vector(pos)
    cam_obj.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam_obj
    return cam_obj


def add_preview_light(name, ltype, loc, energy, color=(1.0, 0.97, 0.92), rot_deg=(0, 0, 0), size=8.0):
    ld = bpy.data.lights.new(name, type=ltype)
    ld.energy = energy
    ld.color = color
    if ltype == "AREA":
        ld.size = size
    lo = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    return lo


def render_grand_hall_preview(colliders_data):
    """Assemble Grand Hall + sample tables + cashier desk in one scene and render grand_hall_overview.png."""
    clear_scene()
    pal = create_palette()
    build_grand_hall(pal)

    # Import Cashier Desk at Atrium North
    cd_objs = build_cashier_desk(pal)
    for o in cd_objs:
        o.location = g2b(0.0, 0.0, -10.6)

    # Place sample tables in each wing so the overview shows the open-plan resort clearly!
    samples = [
        (build_table_blackjack, (14.2, 0.0, -13.6)),
        (build_table_poker, (14.2, 0.0, -5.6)),
        (build_table_capsa, (13.8, 0.0, 9.6)),
        (build_table_chess, (-13.5, 0.0, 6.2)),
        (build_table_mahjong, (-21.4, 0.0, 6.2)),
        (build_table_ludo, (-22.4, 0.0, -6.2)),
        (build_table_snakes, (-15.4, 0.0, -6.2)),
        (build_table_othello, (-8.8, 0.0, -6.2)),
        (build_lounge_sofa, (-3.8, 0.0, 15.6)),
        (build_lounge_sofa, (3.8, 0.0, 15.6)),
        (build_potted_plant, (-6.2, 0.0, -10.6)),
        (build_potted_plant, (6.2, 0.0, -10.6)),
    ]
    for fn, gpos in samples:
        objs = fn(pal)
        bpos = g2b(*gpos)
        for o in objs:
            o.location = bpos

    setup_eevee_render(1280, 720)
    # Daylight skylight area lights flooding the Grand Hall
    add_preview_light("SkyMain", "AREA", (0, 0, 11.8), 18000, (1.0, 0.97, 0.90), (0, 0, 0), 22.0)
    add_preview_light("SkyLeft", "AREA", (-16, 0, 10.8), 9000, (1.0, 0.96, 0.88), (0, 0, 0), 14.0)
    add_preview_light("SkyRight", "AREA", (16, 0, 10.8), 9000, (1.0, 0.95, 0.85), (0, 0, 0), 14.0)

    # Elevated wide angle from South Balcony looking across Atrium, Cashier, Velvet-Rope VIP Wing & Left Wings
    add_preview_camera(g2b(-2.0, 8.2, 18.0), g2b(2.0, 1.4, -7.5), lens=22)
    bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, "grand_hall_overview.png")
    bpy.ops.render.render(write_still=True)


def render_tables_overview():
    """Place all 8 tables + chair + cashier desk + sofa + plant in a clean 4x3 grid and render tables_overview.png."""
    clear_scene()
    pal = create_palette()

    # Bright studio floor
    bm_fl = bmesh.new()
    add_box(bm_fl, (0, 0, -0.05), (32.0, 24.0, 0.10), mat_idx=0)
    finalize_obj("_StudioFloor", bm_fl, [pal["marble_cream"]], smooth=False)

    grid_items = [
        (build_table_mahjong, (-7.5, 4.5, 0)),
        (build_table_chess, (-2.5, 4.5, 0)),
        (build_table_blackjack, (2.5, 4.5, 0)),
        (build_table_poker, (7.8, 4.5, 0)),
        (build_table_capsa, (-7.5, -0.5, 0)),
        (build_table_ludo, (-2.5, -0.5, 0)),
        (build_table_snakes, (2.5, -0.5, 0)),
        (build_table_othello, (7.8, -0.5, 0)),
        (build_cashier_desk, (-6.0, -5.2, 0)),
        (build_lounge_sofa, (-1.0, -5.2, 0)),
        (build_chair_luxury, (3.2, -5.2, 0)),
        (build_potted_plant, (6.0, -5.2, 0)),
    ]
    for fn, loc in grid_items:
        for o in fn(pal):
            o.location = Vector(loc)

    setup_eevee_render(1400, 900)
    add_preview_light("Key", "AREA", (6, -12, 14), 14000, (1.0, 0.96, 0.90), (35, 0, 25), 14.0)
    add_preview_light("Fill", "AREA", (-10, -8, 10), 6000, (0.90, 0.95, 1.0), (40, 0, -35), 14.0)
    add_preview_camera((0.0, -17.5, 12.2), (0.0, 0.0, 0.6), lens=32)
    bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, "tables_overview.png")
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
# Main Pipeline
# ---------------------------------------------------------------------------
def main():
    audit = []

    def build_and_export(label, builder_fn, out_path):
        clear_scene()
        pal = create_palette()
        res = builder_fn(pal)
        if isinstance(res, tuple):
            objs, extra = res
        else:
            objs, extra = res, None
        tris, size_kb = export_glb(objs, out_path)
        audit.append((label, out_path, tris, size_kb))
        return extra

    # 1. Grand Open-Plan Hall + Colliders JSON
    colliders_data = build_and_export(
        "grand_hall.glb", build_grand_hall, os.path.join(RESORT_DIR, "grand_hall.glb")
    )

    # 2. Resort Furniture
    build_and_export("cashier_desk.glb", build_cashier_desk, os.path.join(RESORT_DIR, "cashier_desk.glb"))
    build_and_export("chair_luxury.glb", build_chair_luxury, os.path.join(RESORT_DIR, "chair_luxury.glb"))
    build_and_export("potted_plant.glb", build_potted_plant, os.path.join(RESORT_DIR, "potted_plant.glb"))
    build_and_export("lounge_sofa.glb", build_lounge_sofa, os.path.join(RESORT_DIR, "lounge_sofa.glb"))

    # 3. 8 Game Tables + Staunton Chess Pieces
    build_and_export("table_mahjong.glb", build_table_mahjong, os.path.join(TABLES_DIR, "table_mahjong.glb"))
    build_and_export("table_chess.glb", build_table_chess, os.path.join(TABLES_DIR, "table_chess.glb"))
    build_and_export("chess_pieces.glb", build_chess_pieces, os.path.join(TABLES_DIR, "chess_pieces.glb"))
    build_and_export("table_blackjack.glb", build_table_blackjack, os.path.join(TABLES_DIR, "table_blackjack.glb"))
    build_and_export("table_poker.glb", build_table_poker, os.path.join(TABLES_DIR, "table_poker.glb"))
    build_and_export("table_capsa.glb", build_table_capsa, os.path.join(TABLES_DIR, "table_capsa.glb"))
    build_and_export("table_ludo.glb", build_table_ludo, os.path.join(TABLES_DIR, "table_ludo.glb"))
    build_and_export("table_snakes.glb", build_table_snakes, os.path.join(TABLES_DIR, "table_snakes.glb"))
    build_and_export("table_othello.glb", build_table_othello, os.path.join(TABLES_DIR, "table_othello.glb"))

    # 4. Render Previews
    render_grand_hall_preview(colliders_data)
    render_tables_overview()

    # 5. Print Audit Table
    total_kb = sum(row[3] for row in audit)
    print("\n================ GRAND HALL & TABLES AUDIT REPORT ================")
    for label, path, tris, size_kb in audit:
        print(f"  - {label:22s}: {tris:7d} tris | {size_kb:7.1f} KB")
    print(f"TOTAL GLB SIZE (Hall + Furniture + 8 Tables): {total_kb / 1024.0:.3f} MB")
    print(f"Colliders JSON : {os.path.join(RESORT_DIR, 'hall_colliders.json')}")
    print("==================================================================\n")


if __name__ == "__main__":
    main()
