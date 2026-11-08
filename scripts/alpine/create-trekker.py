"""Build the original Alpine trekker without touching an interactive Blender scene.

Run with Blender --background --factory-startup --python scripts/alpine/create-trekker.py
The GLB and metadata go into public/alpine; authoring and QA files stay outside the repo.
"""

import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector


REPO = Path(__file__).resolve().parents[2]
DEFAULT_REVIEW = Path(
    "/Users/mruthunjay/.codex/visualizations/2026/11/06/"
    "01a1afea-80e9-7551-bd29-bc4ead53e0ab/alpine-build/trekker"
)
parser = argparse.ArgumentParser()
parser.add_argument("--review-dir", type=Path, default=DEFAULT_REVIEW)
parser.add_argument("--skip-renders", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
args.review_dir.mkdir(parents=True, exist_ok=True)
OUTPUT = REPO / "public/alpine"
OUTPUT.mkdir(parents=True, exist_ok=True)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for block in bpy.data.materials:
    bpy.data.materials.remove(block)

asset_objects = []


def material(name, color, roughness=0.55, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


shell = material("Vermilion technical shell", (0.57, 0.036, 0.012), 0.67)
shell_dark = material("Deep red seam binding", (0.28, 0.018, 0.009), 0.55)
shell_light = material("Warm red shell stitch", (0.75, 0.065, 0.022), 0.52)
pants = material("Graphite woven snow pants", (0.047, 0.056, 0.063), 0.7)
reinforced = material("Charcoal reinforced panels", (0.025, 0.031, 0.036), 0.68)
rubber = material("Black rubber and webbing", (0.009, 0.014, 0.018), 0.6)
pack_fabric = material("Slate technical backpack", (0.068, 0.083, 0.093), 0.65)
pack_trim = material("Graphite pack binding", (0.029, 0.038, 0.044), 0.6)
lens = material("Blue black reflective snow lens", (0.013, 0.064, 0.094), 0.16, 0.65)
lens_edge = material("Cool lens edge reflection", (0.11, 0.28, 0.33), 0.25, 0.65)
metal = material("Anodized graphite hardware", (0.13, 0.16, 0.17), 0.35, 0.5)


def empty(name, location=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    if parent:
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
    asset_objects.append(obj)
    bpy.context.view_layer.update()
    return obj


root = empty("Trekker")
body = empty("Body", parent=root)
head = empty("Head", (0, 0, 1.49), root)
backpack = empty("Backpack", (0, 0.12, 1.24), root)
arms = {s: empty("Arm_" + s, (sign * 0.227, 0, 1.435), root)
        for s, sign in (("L", 1), ("R", -1))}
legs = {s: empty("Leg_" + s, (sign * 0.108, 0, 0.93), root)
        for s, sign in (("L", 1), ("R", -1))}


def register(obj, mat, parent, subdivision=0):
    if mat:
        obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    if subdivision:
        modifier = obj.modifiers.new("Cloth surface", "SUBSURF")
        modifier.levels = subdivision
        modifier.render_levels = subdivision
    asset_objects.append(obj)
    bpy.context.view_layer.update()
    world = obj.matrix_world.copy()
    obj.parent = parent
    obj.matrix_world = world
    return obj


def mesh(name, verts, faces, mat, parent, subdivision=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return register(obj, mat, parent, subdivision)


def rings(name, sections, mat, parent, count=20, subdivision=1, fold=0.0,
          square=2.0, phase=0.0):
    """Cross sections are (z, center_x, center_y, x_radius, y_radius).

    Sparse, deliberately placed asymmetric folds become part of the surface.
    Rounded squircle sections supply cloth volume without cylindrical limbs.
    """
    verts = []
    for row, (z, cx, cy, rx, ry) in enumerate(sections):
        for col in range(count):
            theta = 2 * math.pi * col / count
            ca, sa = math.cos(theta), math.sin(theta)
            px = math.copysign(abs(ca) ** (2 / square), ca)
            py = math.copysign(abs(sa) ** (2 / square), sa)
            envelope = max(0, math.sin(math.pi * row / (len(sections) - 1))) ** 0.6
            wrinkle = fold * envelope * (
                0.54 * math.sin(theta * 5 + row * 1.9 + phase)
                + 0.3 * math.sin(theta * 3 - row * 1.2 + phase)
                + 0.16 * math.cos(theta * 7 + row * 2.5)
            )
            verts.append((cx + (rx + wrinkle) * px,
                          cy + (ry + wrinkle * 0.75) * py,
                          z + wrinkle * 0.36 * math.sin(theta * 2 + row)))
    faces = []
    for row in range(len(sections) - 1):
        for col in range(count):
            nxt = (col + 1) % count
            faces.append((row * count + col, row * count + nxt,
                          (row + 1) * count + nxt, (row + 1) * count + col))
    faces.append(tuple(reversed(range(count))))
    faces.append(tuple((len(sections) - 1) * count + i for i in range(count)))
    return mesh(name, verts, faces, mat, parent, subdivision)


def fit_surface(obj, target, offset):
    modifier = obj.modifiers.new("Fitted to garment", "SHRINKWRAP")
    modifier.target = target
    modifier.wrap_method = "NEAREST_SURFACEPOINT"
    modifier.offset = offset


def line(name, points, radius, mat, parent, resolution=2, surface=None):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = resolution
    curve.bevel_depth = radius
    curve.bevel_resolution = 1
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for point, co in zip(spline.bezier_points, points):
        point.co = co
        point.handle_left_type = "AUTO"
        point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj.select_set(False)
    register(obj, mat, parent)
    if surface:
        fit_surface(obj, surface, radius * 0.7)
    return obj


def ellipsoid(name, location, scale, mat, parent, segments=20, rings_count=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings_count,
                                       location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.select_set(False)
    return register(obj, mat, parent)


def ribbon(name, points, width, mat, parent, thickness=0.003, surface=None):
    verts = []
    for point in points:
        verts.extend(((point[0] - width / 2, point[1], point[2]),
                      (point[0] + width / 2, point[1], point[2])))
    faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
             for i in range(len(points) - 1)]
    obj = mesh(name, verts, faces, mat, parent, 1)
    if surface:
        fit_surface(obj, surface, thickness)
    solid = obj.modifiers.new("Woven strap thickness", "SOLIDIFY")
    solid.thickness = thickness
    return obj


# A fitted, insulated technical shell, with shoulder shape and a clean hem.
torso = rings("Shell sculpted torso", [
    (0.865, 0, 0.006, 0.158, 0.095),
    (0.878, 0, 0.006, 0.181, 0.11),
    (0.905, 0, 0.005, 0.187, 0.116),
    (0.938, 0, 0.003, 0.19, 0.12),
    (0.961, 0, 0.003, 0.181, 0.112),
    (0.985, 0, 0.002, 0.184, 0.12),
    (1.035, 0, 0, 0.172, 0.119),
    (1.11, 0, 0, 0.172, 0.116),
    (1.19, 0, 0.003, 0.191, 0.121),
    (1.28, 0, 0.006, 0.212, 0.125),
    (1.365, 0, 0.012, 0.228, 0.118),
    (1.42, 0, 0.013, 0.235, 0.104),
    (1.456, 0, 0.014, 0.206, 0.096),
    (1.48, 0, 0.009, 0.128, 0.088),
    (1.489, 0, 0.002, 0.088, 0.077),
], shell, body, count=24, fold=0.01, square=2.25)

rings("Elasticated shell hem", [
    (0.877, 0, 0.006, 0.178, 0.106),
    (0.882, 0, 0.006, 0.186, 0.113),
    (0.899, 0, 0.006, 0.188, 0.116),
    (0.904, 0, 0.006, 0.181, 0.109),
], shell, body, count=24, subdivision=1)
line("Shell hem stitch", [(0.186 * math.cos(t * math.pi / 12),
     0.006 + 0.114 * math.sin(t * math.pi / 12), 0.893)
     for t in range(25)], 0.0013, shell_dark, body, surface=torso)

line("Weatherproof front zipper", [(0, -0.112, 0.9), (0, -0.124, 1.03),
     (0, -0.123, 1.18), (0, -0.118, 1.34), (0, -0.085, 1.48),
     (0, -0.103, 1.482)], 0.0025, shell_dark, body, resolution=8, surface=torso)
line("Zipper pale seam", [(0.004, -0.115, 0.91), (0.004, -0.127, 1.08),
     (0.004, -0.121, 1.32), (0.004, -0.089, 1.48)], 0.0008, shell_light, body, resolution=8, surface=torso)
line("Zipper pull", [(0, -0.109, 1.546), (0.002, -0.119, 1.531),
     (0.002, -0.118, 1.517)], 0.003, rubber, body)

for s, sign in (("L", 1), ("R", -1)):
    # Sleeve volumes narrow below a relaxed, slightly bent elbow.
    parent = arms[s]
    sleeve = rings("Shell sleeve " + s, [
        (0.967, sign * 0.321, -0.071, 0.041, 0.043),
        (0.981, sign * 0.326, -0.07, 0.049, 0.05),
        (1.02, sign * 0.33, -0.067, 0.056, 0.057),
        (1.07, sign * 0.332, -0.052, 0.056, 0.062),
        (1.101, sign * 0.327, -0.039, 0.064, 0.068),
        (1.12, sign * 0.322, -0.032, 0.059, 0.06),
        (1.138, sign * 0.319, -0.026, 0.069, 0.074),
        (1.163, sign * 0.313, -0.018, 0.068, 0.073),
        (1.207, sign * 0.297, -0.002, 0.069, 0.074),
        (1.265, sign * 0.281, 0.009, 0.072, 0.078),
        (1.327, sign * 0.263, 0.012, 0.078, 0.086),
        (1.39, sign * 0.24, 0.014, 0.083, 0.089),
        (1.433, sign * 0.22, 0.012, 0.078, 0.075),
        (1.454, sign * 0.208, 0.01, 0.056, 0.057),
    ], shell, parent, count=16, fold=0.009, phase=sign * 0.4)
    rings("Adjustable cuff " + s, [
        (0.956, sign * 0.321, -0.071, 0.042, 0.042),
        (0.96, sign * 0.321, -0.071, 0.047, 0.047),
        (0.982, sign * 0.324, -0.071, 0.048, 0.048),
        (0.986, sign * 0.324, -0.071, 0.043, 0.043),
    ], shell_dark, parent, count=16)
    line("Raglan shoulder seam " + s,
         [(sign * 0.093, -0.069, 1.477), (sign * 0.175, -0.09, 1.427),
          (sign * 0.208, -0.115, 1.367), (sign * 0.218, -0.105, 1.286)],
         0.0016, shell_dark, body, surface=torso)
    line("Forearm dart " + s,
         [(sign * 0.357, -0.092, 1.012), (sign * 0.373, -0.089, 1.083),
          (sign * 0.366, -0.068, 1.142)], 0.0015, shell_dark, parent, surface=sleeve)
    line("Slanted hand pocket zip " + s,
         [(sign * 0.087, -0.117, 1.073), (sign * 0.125, -0.113, 1.008),
          (sign * 0.15, -0.098, 0.957)], 0.0025, shell_dark, body, surface=torso)
    line("Pocket zip piping " + s,
         [(sign * 0.092, -0.118, 1.074), (sign * 0.13, -0.113, 1.008),
          (sign * 0.155, -0.098, 0.959)], 0.0009, shell_light, body, surface=torso)

    # Mitten, bent fingers and thumb form one readable dark hand silhouette.
    rings("Insulated mitten " + s, [
        (0.854, sign * 0.326, -0.097, 0.015, 0.022),
        (0.86, sign * 0.329, -0.103, 0.03, 0.03),
        (0.883, sign * 0.332, -0.103, 0.039, 0.04),
        (0.916, sign * 0.33, -0.09, 0.041, 0.046),
        (0.946, sign * 0.322, -0.074, 0.035, 0.039),
        (0.969, sign * 0.321, -0.071, 0.033, 0.035),
    ], reinforced, parent, count=16, square=2.4)
    thumb = ellipsoid("Mitten thumb " + s, (sign * 0.298, -0.115, 0.918),
                      (0.022, 0.023, 0.043), reinforced, parent, 12, 8)
    thumb.rotation_euler[1] = sign * -0.4
    line("Mitten reinforcement seam " + s,
         [(sign * 0.358, -0.12, 0.882), (sign * 0.365, -0.12, 0.911),
          (sign * 0.349, -0.108, 0.94)], 0.0016, pack_trim, parent)

# Upper pants bridge the legs under the jacket. Wide enough for a human pelvis.
rings("Snow pants seat", [
    (0.798, 0, 0.014, 0.119, 0.07),
    (0.815, 0, 0.008, 0.151, 0.092),
    (0.862, 0, 0.005, 0.168, 0.108),
    (0.922, 0, 0.004, 0.163, 0.102),
], pants, body, count=20, fold=0.0035)

for s, sign in (("L", 1), ("R", -1)):
    parent = legs[s]
    trouser = rings("Articulated snow pants " + s, [
        (0.177, sign * 0.143, 0.012, 0.06, 0.064),
        (0.19, sign * 0.143, 0.012, 0.074, 0.073),
        (0.228, sign * 0.145, 0.01, 0.076, 0.074),
        (0.254, sign * 0.147, 0.008, 0.072, 0.068),
        (0.274, sign * 0.147, 0.008, 0.067, 0.06),
        (0.299, sign * 0.147, 0.008, 0.073, 0.069),
        (0.345, sign * 0.148, 0.008, 0.073, 0.076),
        (0.415, sign * 0.146, 0.003, 0.075, 0.083),
        (0.469, sign * 0.143, -0.013, 0.084, 0.086),
        (0.494, sign * 0.141, -0.018, 0.075, 0.074),
        (0.531, sign * 0.138, -0.024, 0.083, 0.091),
        (0.573, sign * 0.134, -0.016, 0.084, 0.085),
        (0.637, sign * 0.128, -0.003, 0.091, 0.087),
        (0.718, sign * 0.117, 0.005, 0.098, 0.098),
        (0.799, sign * 0.109, 0.008, 0.101, 0.103),
        (0.87, sign * 0.107, 0.008, 0.093, 0.091),
        (0.907, sign * 0.107, 0.008, 0.074, 0.075),
    ], pants, parent, count=16, fold=0.0095, phase=sign * 0.75, square=2.15)
    # The knee dart and gaiter edge are restrained and remain attached to the cloth.
    line("Knee dart " + s,
         [(sign * 0.208, -0.052, 0.518), (sign * 0.171, -0.102, 0.503),
          (sign * 0.133, -0.112, 0.501), (sign * 0.077, -0.086, 0.514)],
         0.0015, reinforced, parent, surface=trouser)
    line("Pants outer seam " + s,
         [(sign * 0.204, 0.014, 0.853), (sign * 0.22, 0.008, 0.715),
          (sign * 0.22, -0.002, 0.54), (sign * 0.221, 0.008, 0.361),
          (sign * 0.214, 0.01, 0.224)], 0.0017, reinforced, parent, surface=trouser)
    rings("Reinforced gaiter " + s, [
        (0.17, sign * 0.143, 0.012, 0.06, 0.065),
        (0.178, sign * 0.143, 0.012, 0.074, 0.074),
        (0.207, sign * 0.143, 0.012, 0.075, 0.075),
        (0.216, sign * 0.143, 0.012, 0.07, 0.069),
    ], reinforced, parent, count=16)
    # Shaped toe box and heel, with a separately modeled solid hiking sole.
    rings("Boot lugged sole " + s, [
        (0.016, sign * 0.143, -0.031, 0.061, 0.133),
        (0.021, sign * 0.143, -0.031, 0.074, 0.151),
        (0.044, sign * 0.143, -0.031, 0.077, 0.153),
        (0.056, sign * 0.143, -0.031, 0.075, 0.15),
        (0.06, sign * 0.143, -0.031, 0.068, 0.142),
    ], rubber, parent, count=20, square=3.1)
    rings("Technical boot upper " + s, [
        (0.049, sign * 0.143, -0.032, 0.07, 0.142),
        (0.067, sign * 0.143, -0.03, 0.073, 0.147),
        (0.096, sign * 0.143, -0.027, 0.069, 0.138),
        (0.121, sign * 0.143, -0.014, 0.066, 0.117),
        (0.156, sign * 0.143, 0.004, 0.06, 0.086),
        (0.192, sign * 0.143, 0.012, 0.057, 0.066),
        (0.215, sign * 0.143, 0.015, 0.053, 0.06),
    ], pack_trim, parent, count=20, square=2.75)
    line("Boot toe rand " + s,
         [(sign * 0.202, -0.121, 0.082), (sign * 0.178, -0.163, 0.086),
          (sign * 0.143, -0.175, 0.087), (sign * 0.107, -0.163, 0.086),
          (sign * 0.085, -0.121, 0.082)], 0.006, reinforced, parent)
    for index, (z, y) in enumerate(((0.128, -0.097), (0.15, -0.077), (0.174, -0.059))):
        line("Boot lace %s %s" % (s, index),
             [(sign * 0.116, y, z), (sign * 0.143, y - 0.006, z - 0.003),
              (sign * 0.169, y, z)], 0.0027, rubber, parent)

# Hood is a real open cloth shell around a covered head, not a helmet sphere.
hood_sections = [
    (-0.135, 1.674, 0.104, 0.125),
    (-0.128, 1.674, 0.116, 0.139),
    (-0.107, 1.677, 0.126, 0.146),
    (-0.056, 1.68, 0.131, 0.147),
    (0.01, 1.68, 0.129, 0.144),
    (0.07, 1.676, 0.116, 0.134),
    (0.108, 1.67, 0.087, 0.11),
    (0.128, 1.669, 0.047, 0.065),
    (0.133, 1.667, 0.008, 0.014),
]
verts = []
count = 28
for row, (y, z, rx, rz) in enumerate(hood_sections):
    for i in range(count):
        t = 2 * math.pi * i / count
        x = rx * math.cos(t)
        zz = z + rz * math.sin(t)
        # A tiny fabric peak, angular cheek opening and natural gathered chin.
        yy = y - 0.006 * max(0, math.sin(t)) ** 4 * max(0, 1 - row / 6)
        if math.sin(t) < -0.5:
            x *= 0.86
        if 1 < row < 7:
            x += 0.002 * math.sin(t * 4 + row * 1.2)
            zz += 0.002 * math.sin(t * 5 + row)
        verts.append((x, yy, zz))
faces = []
for row in range(len(hood_sections) - 1):
    for i in range(count):
        n = (i + 1) % count
        faces.append((row * count + i, (row + 1) * count + i,
                      (row + 1) * count + n, row * count + n))
faces.append(tuple((len(hood_sections) - 1) * count + i for i in reversed(range(count))))
hood = mesh("Open insulated fabric hood", verts, faces, shell, head, 1)
rim = []
for i in range(29):
    t = 2 * math.pi * i / 28
    rim.append((0.105 * math.cos(t) * (0.86 if math.sin(t) < -0.5 else 1),
                -0.137 - 0.006 * max(0, math.sin(t)) ** 4,
                1.674 + 0.126 * math.sin(t)))
line("Bound hood opening", rim, 0.0045, shell_dark, head)
line("Hood crown seam", [(0, -0.107, 1.82), (0, -0.04, 1.825),
     (0, 0.055, 1.812), (0, 0.114, 1.759)], 0.0016, shell_dark, head, surface=hood)
ellipsoid("Black covered face", (0, -0.064, 1.668), (0.095, 0.084, 0.12),
          rubber, head, 24, 14)
rings("Raised shell storm collar", [
    (1.448, 0, 0.001, 0.086, 0.081),
    (1.47, 0, -0.004, 0.1, 0.09),
    (1.522, 0, -0.019, 0.106, 0.098),
    (1.557, 0, -0.026, 0.09, 0.09),
    (1.562, 0, -0.026, 0.083, 0.082),
], shell, head, count=24, fold=0.002)


def goggle_surface(name, half_width, half_height, y_offset, mat):
    # Curved cylindrical wrap, with a low nose relief and rounded corners.
    verts = []
    columns, rows = 16, 4
    for row in range(rows + 1):
        v = row / rows * 2 - 1
        for col in range(columns + 1):
            u = col / columns * 2 - 1
            x = u * half_width
            z = 1.707 + v * half_height * (1 - 0.14 * abs(u) ** 5)
            if v < 0:
                z += 0.007 * (1 - abs(u)) ** 7 * -v
            y = y_offset + 0.047 * abs(u) ** 2
            verts.append((x, y, z))
    faces = []
    for row in range(rows):
        for col in range(columns):
            i = row * (columns + 1) + col
            faces.append((i, i + 1, i + columns + 2, i + columns + 1))
    return mesh(name, verts, faces, mat, head, 1)


goggle_surface("Soft snow goggle frame", 0.106, 0.041, -0.158, rubber)
goggle_surface("One piece reflective snow lens", 0.097, 0.032, -0.163, lens)
line("Lens upper edge glint", [(-0.085, -0.128, 1.735), (-0.045, -0.156, 1.74),
     (0, -0.164, 1.739), (0.045, -0.156, 1.74), (0.085, -0.128, 1.735)],
     0.001, lens_edge, head)
for s, sign in (("L", 1), ("R", -1)):
    # The strap follows the side of the hood and remains dark and subdued.
    ribbon("Goggle strap " + s,
           [(sign * 0.105, -0.107, 1.707), (sign * 0.128, -0.061, 1.706),
            (sign * 0.131, 0.008, 1.704), (sign * 0.113, 0.073, 1.7)],
           0.017, rubber, head, 0.0015, surface=hood)

# A compact alpine pack, tailored rounded rectangular sections and a lid.
rings("Technical pack main volume", [
    (1.014, 0, 0.172, 0.098, 0.071),
    (1.038, 0, 0.199, 0.143, 0.097),
    (1.092, 0, 0.205, 0.151, 0.108),
    (1.184, 0, 0.21, 0.153, 0.111),
    (1.29, 0, 0.211, 0.149, 0.109),
    (1.382, 0, 0.203, 0.143, 0.102),
    (1.433, 0, 0.188, 0.129, 0.089),
    (1.447, 0, 0.18, 0.101, 0.066),
], pack_fabric, backpack, count=24, fold=0.003, square=3.6)
rings("Pack rain lid", [
    (1.36, 0, 0.225, 0.134, 0.095),
    (1.375, 0, 0.224, 0.153, 0.109),
    (1.423, 0, 0.208, 0.15, 0.109),
    (1.464, 0, 0.193, 0.12, 0.085),
    (1.474, 0, 0.186, 0.09, 0.062),
], pack_trim, backpack, count=20, square=3.2)
for s, sign in (("L", 1), ("R", -1)):
    ribbon("Padded shoulder harness " + s, [
        (sign * 0.11, 0.174, 1.426), (sign * 0.13, 0.085, 1.461),
        (sign * 0.144, -0.009, 1.454), (sign * 0.143, -0.098, 1.397),
        (sign * 0.129, -0.126, 1.311), (sign * 0.128, -0.128, 1.224),
        (sign * 0.145, -0.122, 1.149), (sign * 0.169, -0.077, 1.088),
        (sign * 0.16, 0.081, 1.074),
    ], 0.035, pack_trim, body, 0.005, surface=torso)
    line("Harness stitch " + s, [
        (sign * 0.132, -0.01, 1.455), (sign * 0.13, -0.104, 1.395),
        (sign * 0.116, -0.131, 1.311), (sign * 0.116, -0.133, 1.224),
        (sign * 0.133, -0.126, 1.155),
    ], 0.0011, pack_fabric, body, surface=torso)
    ribbon("Pack lid compression strap " + s,
           [(sign * 0.083, 0.298, 1.442), (sign * 0.087, 0.332, 1.374),
            (sign * 0.09, 0.323, 1.299), (sign * 0.09, 0.322, 1.24)],
           0.018, rubber, backpack, 0.003)
    line("Pack side binding " + s,
         [(sign * 0.117, 0.29, 1.08), (sign * 0.142, 0.302, 1.14),
          (sign * 0.138, 0.302, 1.29), (sign * 0.127, 0.29, 1.372)],
         0.0025, pack_trim, backpack)
line("Pack haul loop", [(-0.045, 0.18, 1.468), (-0.041, 0.18, 1.498),
     (0.041, 0.18, 1.498), (0.045, 0.18, 1.468)], 0.006, rubber, backpack)
line("Sternum webbing", [(-0.128, -0.133, 1.272), (0, -0.139, 1.266),
     (0.128, -0.133, 1.272)], 0.005, rubber, body, surface=torso)
ellipsoid("Sternum buckle", (0.022, -0.145, 1.267), (0.016, 0.006, 0.011),
          metal, body, 12, 6)

# Set a relaxed, near-neutral asymmetry without displacing the root.
arms["L"].rotation_euler[1] = math.radians(-1.8)
arms["R"].rotation_euler[0] = math.radians(2.5)
head.rotation_euler[2] = math.radians(-3)
bpy.context.view_layer.update()

# Smooth sculpture first, then modest surface simplification for a small web asset.
# Thin seam curves are preserved; the broad fabric surfaces carry the reduction.
depsgraph = bpy.context.evaluated_depsgraph_get()
for obj in asset_objects:
    if obj.type != "MESH":
        continue
    evaluated = obj.evaluated_get(depsgraph)
    data = evaluated.to_mesh()
    data.calc_loop_triangles()
    surface_triangles = len(data.loop_triangles)
    evaluated.to_mesh_clear()
    if surface_triangles > 300:
        simplify = obj.modifiers.new("Web silhouette budget", "DECIMATE")
        simplify.ratio = 0.75
        simplify.use_collapse_triangulate = True

# Put the actual sole on the zero plane while preserving the root at the origin.
bpy.context.view_layer.update()
depsgraph = bpy.context.evaluated_depsgraph_get()
ground_z = math.inf
for obj in asset_objects:
    if obj.type != "MESH":
        continue
    evaluated = obj.evaluated_get(depsgraph)
    data = evaluated.to_mesh()
    ground_z = min(ground_z, min((evaluated.matrix_world @ v.co).z for v in data.vertices))
    evaluated.to_mesh_clear()
for obj in asset_objects:
    if obj.parent == root:
        obj.location.z -= ground_z
bpy.context.view_layer.update()

# Export only explicit asset objects; cameras, ground and review lights are excluded.
bpy.ops.object.select_all(action="DESELECT")
for obj in asset_objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = root
glb_path = OUTPUT / "trekker.glb"
bpy.ops.export_scene.gltf(
    filepath=str(glb_path), export_format="GLB", use_selection=True,
    export_apply=True, export_yup=True, export_cameras=False, export_lights=False,
    export_extras=False, export_animations=False, export_materials="EXPORT",
    export_texcoords=False, export_tangents=False,
)

depsgraph = bpy.context.evaluated_depsgraph_get()
bounds = []
triangles = 0
for obj in asset_objects:
    if obj.type != "MESH":
        continue
    evaluated = obj.evaluated_get(depsgraph)
    data = evaluated.to_mesh()
    data.calc_loop_triangles()
    triangles += len(data.loop_triangles)
    bounds.extend(evaluated.matrix_world @ v.co for v in data.vertices)
    evaluated.to_mesh_clear()
bbox_min = [min(v[i] for v in bounds) for i in range(3)]
bbox_max = [max(v[i] for v in bounds) for i in range(3)]
assert triangles < 25000, f"Trekker exceeds triangle budget: {triangles}"
assert glb_path.stat().st_size < 1000000, "Trekker exceeds the 1MB export budget"
assert abs(bbox_min[2]) < 0.00001, "The soles must meet the ground plane"
metadata = {
    "name": "Original Alpine Trekker",
    "license": "Original artwork created for this portfolio; no third-party assets or textures.",
    "source_script": "scripts/alpine/create-trekker.py",
    "source_blend": str(args.review_dir / "trekker.blend"),
    "coordinate_system": {
        "authoring": "Right handed Blender Z up, front -Y, ground Z = 0",
        "gltf": "Right handed Y up, front +Z after Blender glTF export",
        "units": "meters",
    },
    "bbox_blender": {"min": bbox_min, "max": bbox_max},
    "dimensions_m": [bbox_max[i] - bbox_min[i] for i in range(3)],
    "triangles": triangles,
    "glb_bytes": glb_path.stat().st_size,
    "root": "Trekker",
    "animation_nodes": ["Body", "Arm_L", "Arm_R", "Leg_L", "Leg_R", "Head", "Backpack"],
    "node_pivots_blender": {obj.name: list(obj.location) for obj in asset_objects if obj.type == "EMPTY"},
    "materials": [mat.name for mat in bpy.data.materials],
    "mesh_nodes": [obj.name for obj in asset_objects if obj.type == "MESH"],
    "qa_images": ["trekker-three-quarter.png", "trekker-front.png", "trekker-back.png", "trekker-80px.png"],
    "notes": "Anonymous fully covered adult. Separate rigid limb pivots support gentle motion, not skeletal walking. No textures, no external dependencies.",
}
(OUTPUT / "trekker-metadata.json").write_text(json.dumps(metadata, indent=2) + "\n")
print("TREKKER_EXPORT " + json.dumps({"triangles": triangles, "bytes": metadata["glb_bytes"],
                                      "bounds": metadata["bbox_blender"]}))

# Neutral studio setup is saved for repeatable visual inspection only.
bpy.ops.object.select_all(action="DESELECT")
ground_mat = material("QA ground only", (0.29, 0.32, 0.33), 0.85)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0.003))
ground = bpy.context.object
ground.name = "QA ground - excluded from export"
ground.data.materials.append(ground_mat)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.cycles.device = "CPU"
scene.world.color = (0.28, 0.28, 0.28)
scene.view_settings.view_transform = "AgX"


def area(name, location, power, size, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.shape = "DISK"
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector((0, 0, 1)) - obj.location).to_track_quat("-Z", "Y").to_euler()


area("QA large soft key", (-3, -4, 5), 450, 4, (1, 0.91, 0.82))
area("QA cool fill", (3, -2, 3), 240, 3, (0.8, 0.9, 1))
area("QA soft back rim", (1, 3, 4), 450, 3, (0.92, 0.97, 1))
camera_data = bpy.data.cameras.new("QA camera")
camera = bpy.data.objects.new("QA camera", camera_data)
bpy.context.collection.objects.link(camera)
camera.data.type = "ORTHO"
scene.camera = camera
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False


def render(name, location, width, height, ortho, target=(0, 0, 0.94)):
    camera.location = location
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.ortho_scale = ortho
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(args.review_dir / name)
    bpy.ops.render.render(write_still=True)


if not args.skip_renders:
    render("trekker-three-quarter.png", (3.5, -6, 3.0), 768, 1024, 2.25)
    render("trekker-front.png", (0, -6, 1.9), 768, 1024, 2.2)
    render("trekker-back.png", (-3.5, 6, 2.8), 768, 1024, 2.25)
    render("trekker-80px.png", (3.5, -6, 2.6), 160, 160, 3.65)
bpy.ops.wm.save_as_mainfile(filepath=str(args.review_dir / "trekker.blend"))
print("TREKKER_DONE " + str(glb_path))
