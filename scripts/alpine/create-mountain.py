"""Build an Ama Dablam-inspired sculpture from verified SRTM and CC0 PBR assets.

Run with Python (numpy/Pillow installed), which invokes background Blender:
    python3 scripts/alpine/create-mountain.py --sources /private/tmp/descent-assets

Source elevations stay unchanged on disk. The model deliberately crops, tapers,
adds restrained fine erosion, and exaggerates relief for a small hero sculpture.
No lighting is baked into the exported material. See the asset report for rights.
"""

import argparse
import json
import math
from pathlib import Path
import struct
import subprocess
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BUILD = Path("/Users/mruthunjay/.codex/visualizations/2026/11/06/01a1afea-80e9-7551-bd29-bc4ead53e0ab/alpine-build/mountain")


def smooth(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def sample(image, u, v, repeat=False):
    if repeat:
        u, v = u % 1, v % 1
    else:
        u, v = np.clip(u, 0, 1), np.clip(v, 0, 1)
    x, y = u * (image.shape[1] - 1), v * (image.shape[0] - 1)
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    jx, jy = np.minimum(ix + 1, image.shape[1] - 1), np.minimum(iy + 1, image.shape[0] - 1)
    fx, fy = x - ix, y - iy
    if image.ndim == 3:
        fx, fy = fx[..., None], fy[..., None]
    return (image[iy, ix] * (1 - fx) + image[iy, jx] * fx) * (1 - fy) + (image[jy, ix] * (1 - fx) + image[jy, jx] * fx) * fy


def noise(x, y):
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)

    def corner(a, b):
        value = np.sin(a * 127.1 + b * 311.7) * 43758.5453
        return value - np.floor(value)

    return (corner(ix, iy) * (1 - fx) + corner(ix + 1, iy) * fx) * (1 - fy) + (corner(ix, iy + 1) * (1 - fx) + corner(ix + 1, iy + 1) * fx) * fy


def surface(dem, x, y):
    # Meters, centered on the measured summit. Explicit connected ridge chains
    # provide planes, saddles and buttresses that the coarse DEM cannot resolve.
    elevation = sample(dem, (x / 16.8940676567 + 160) / 320, (160 - y / 16.8940676567) / 320)
    X, Y = x / 1000, y / 1000
    chains = [
        [(0, 0, 3.3), (.08, .30, 3.03), (.34, .64, 2.56), (.59, .91, 2.72), (.93, 1.13, 2.02), (1.40, 1.68, .65), (1.96, 2.06, 0)],
        [(0, 0, 3.3), (-.34, -.30, 2.72), (-.59, -.78, 2.30), (-1.03, -1.16, 1.40), (-1.57, -1.62, .53), (-2.06, -1.93, 0)],
        [(0, 0, 3.3), (.23, -.39, 2.68), (.73, -.73, 1.98), (1.13, -1.21, 1.29), (1.50, -1.72, .48), (2.23, -1.98, 0)],
        [(0, 0, 3.3), (-.25, .14, 2.95), (-.55, .27, 2.56), (-.80, .38, 2.64), (-1.03, .39, 2.12), (-1.43, .53, 1.20), (-2.06, .71, .37), (-2.48, .86, 0)],
        [(0, 0, 3.3), (.32, .15, 2.70), (.69, .35, 2.19), (1.24, .29, 1.91), (1.78, .62, .91), (2.48, .82, 0)],
        [(-.59, -.78, 2.30), (-1.17, -.67, 1.48), (-1.91, -.64, .44), (-2.57, -.91, 0)],
        [(.73, -.73, 1.98), (1.62, -.61, .82), (2.57, -.66, 0)],
        [(-.91, .25, 2.20), (-1.02, 1.03, 1.37), (-1.54, 1.67, .48), (-1.83, 2.10, 0)],
        [(.43, .73, 2.64), (-.11, 1.28, 1.48), (-.35, 1.96, .48), (-.67, 2.44, 0)],
    ]
    field = np.full_like(X, -100.0, dtype=np.float64)
    along, across = np.zeros_like(X), np.zeros_like(X)
    for chain_id, chain in enumerate(chains):
        cumulative = 0.0
        for a, b in zip(chain[:-1], chain[1:]):
            vx, vy = b[0] - a[0], b[1] - a[1]
            length = math.hypot(vx, vy)
            t = ((X - a[0]) * vx + (Y - a[1]) * vy) / length ** 2
            tc = np.clip(t, 0, 1)
            q = ((X - a[0]) * vy - (Y - a[1]) * vx) / length
            # L1 end caps and lateral planes preserve ridgelines and saddles.
            local_along = cumulative + tc * length
            slope = 1.8 + .17 * (chain_id % 4) + .20 * (noise(local_along * 4, chain_id + 17) - .5)
            crest_breaks = .055 * (noise(local_along * 15, chain_id * 3.7) - .5) * np.sin(tc * np.pi)
            candidate = a[2] + (b[2] - a[2]) * tc + crest_breaks - np.abs(q) * slope - np.abs(t - tc) * length * 3.8
            selected = candidate > field
            along = np.where(selected, cumulative + tc * length, along)
            across = np.where(selected, q, across)
            field = np.maximum(field, candidate)
            cumulative += length
    # Measured terrain modulates the sculpture's asymmetric mass distribution.
    source_factor = .88 + .12 * np.clip((elevation - 4800) / 1870, 0, 1)
    field *= source_factor
    # Fissures run down each buttress, branching away from its crest. A second
    # anisotropic layer supplies broken strata, rather than isotropic lumps.
    warp = noise(along * 2.0 + 9, across * .8 - 11)
    fracture = smooth(.52, .83, noise(along * 9 + warp * 1.6, across * 1.8))
    incision = fracture * .19 * smooth(.025, .18, np.abs(across))
    strata = (noise(along * 3.0 + 50, across * 15 + 16) - .5) * .055
    fine = (noise(X * 27 + 13, Y * 27 - 5) - .5) * .018
    detail_mask = smooth(.03, .22, field) * (1 - smooth(3.0, 3.3, field))
    field = np.maximum(field - (incision + strata + fine) * detail_mask, 0)
    return field * 650, elevation, np.abs(across)


def quantize_glb(path):
    """Use standard glTF quantized attributes; no Draco/Meshopt decoder needed."""
    raw = path.read_bytes()
    json_length = struct.unpack_from("<I", raw, 12)[0]
    document = json.loads(raw[20:20 + json_length])
    binary = raw[28 + json_length:]
    semantics = {}
    for mesh in document["meshes"]:
        for primitive in mesh["primitives"]:
            for name in ["POSITION", "NORMAL", "TEXCOORD_0"]:
                index = primitive["attributes"][name]
                semantics[document["accessors"][index]["bufferView"]] = (index, name)
    result = bytearray()
    for index, view in enumerate(document["bufferViews"]):
        source = binary[view.get("byteOffset", 0):view.get("byteOffset", 0) + view["byteLength"]]
        if index in semantics:
            accessor_index, name = semantics[index]
            accessor = document["accessors"][accessor_index]
            columns = 2 if name == "TEXCOORD_0" else 3
            values = np.frombuffer(source, dtype="<f4", count=accessor["count"] * columns, offset=accessor.get("byteOffset", 0)).reshape(-1, columns)
            if name == "POSITION":
                quantized = np.zeros((len(values), 4), dtype="<i2")
                quantized[:, :3] = np.round(np.clip(values / 4, -1, 1) * 32767)
                accessor["componentType"], view["byteStride"] = 5122, 8
                accessor["min"] = quantized[:, :3].min(axis=0).astype(int).tolist()
                accessor["max"] = quantized[:, :3].max(axis=0).astype(int).tolist()
            elif name == "NORMAL":
                quantized = np.zeros((len(values), 4), dtype="i1")
                quantized[:, :3] = np.round(np.clip(values, -1, 1) * 127)
                accessor["componentType"], view["byteStride"] = 5120, 4
            else:
                quantized = np.round(np.clip(values, 0, 1) * 65535).astype("<u2")
                accessor["componentType"], view["byteStride"] = 5123, 4
            accessor["normalized"] = True
            accessor["byteOffset"] = 0
            source = quantized.tobytes()
        while len(result) % 4:
            result.append(0)
        view["byteOffset"], view["byteLength"] = len(result), len(source)
        result.extend(source)
    for node in document["nodes"]:
        if "mesh" in node:
            node["scale"] = [float(value * 4) for value in node.get("scale", [1, 1, 1])]
    document["buffers"][0]["byteLength"] = len(result)
    for key in ["extensionsUsed", "extensionsRequired"]:
        document.setdefault(key, [])
        if "KHR_mesh_quantization" not in document[key]:
            document[key].append("KHR_mesh_quantization")
    encoded = json.dumps(document, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    result.extend(b"\0" * (-len(result) % 4))
    header = struct.pack("<III", 0x46546C67, 2, 28 + len(encoded) + len(result))
    path.write_bytes(header + struct.pack("<II", len(encoded), 0x4E4F534A) + encoded + struct.pack("<II", len(result), 0x004E4942) + result)


def prepare(args):
    from PIL import Image

    args.build.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    dem = np.fromfile(args.sources / "ama_dablam_hero_321.f32", dtype="<f4").reshape(321, 321)
    np.save(args.build / "source-dem.npy", dem)
    size = 1024
    # v0 at the south edge in glTF UVs; raster row0 is the north edge.
    grid = np.linspace(-3000, 3000, size)
    x, y = np.meshgrid(grid, grid[::-1])
    height, elevation, radial = surface(dem, x, y)
    dy, dx = np.gradient(height * 1000 / 650, 6000 / (size - 1))
    nz = 1 / np.sqrt(1 + dx * dx + dy * dy)
    curvature = np.gradient(dx, 6000 / (size - 1), axis=1) + np.gradient(dy, 6000 / (size - 1), axis=0)
    pocket = smooth(.001, .007, curvature)
    texture_noise = noise(x / 95, y / 95) * 2 - 1
    snow_score = (height / 2145 - .27) * 1.20 + (nz - .45) * 1.60 + pocket * .40 + texture_noise * .045
    snow = smooth(.32, .48, snow_score)
    snow *= smooth(260, 650, height)
    maps = {}
    for asset in ["rock_face_03", "snow_02"]:
        for channel in ["diff", "nor_gl", "rough"]:
            maps[asset, channel] = np.asarray(Image.open(args.sources / f"{asset}_{channel}_2k.jpg").convert("RGB"), dtype=np.float32) / 255

    def rock(channel):
        # Triplanar albedo/roughness reduces stretching on the steep rock walls.
        image = maps["rock_face_03", channel]
        weights = np.stack([np.abs(dx), np.abs(dy), np.ones_like(dx)], axis=-1) ** 3
        weights /= weights.sum(axis=-1, keepdims=True)
        yz = sample(image, y / 840, height / 840, True)
        xz = sample(image, x / 840 + .3, height / 840, True)
        xy = sample(image, x / 900, y / 900, True)
        return yz * weights[..., :1] + xz * weights[..., 1:2] + xy * weights[..., 2:3]

    rock_rgb = rock("diff")
    luminance = rock_rgb @ np.array([.2126, .7152, .0722])
    # Color treatment only; no AO, shadow, or lighting term in the albedo.
    stone = (np.maximum(luminance, .01) / .5) ** 1.15
    stone = stone[..., None] * np.array([.265, .285, .305])
    snow_rgb = sample(maps["snow_02", "diff"], x / 180, y / 180, True)
    snow_albedo = (.86 + .14 * snow_rgb) * np.array([.86, .91, .94])
    diffuse = stone * (1 - snow[..., None]) + snow_albedo * snow[..., None]
    Image.fromarray(np.uint8(np.clip(diffuse, 0, 1) * 255)).save(args.output / "mountain-color.jpg", quality=78, optimize=True)

    rock_normal = sample(maps["rock_face_03", "nor_gl"], x / 500, y / 500, True) * 2 - 1
    snow_normal = sample(maps["snow_02", "nor_gl"], x / 155, y / 155, True) * 2 - 1
    xy_normal = rock_normal[..., :2] * (.57 * (1 - snow[..., None])) + snow_normal[..., :2] * (.10 * snow[..., None])
    normal = np.dstack([xy_normal, np.sqrt(np.maximum(1 - (xy_normal ** 2).sum(axis=-1), .01))])
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    Image.fromarray(np.uint8(np.clip(normal * .5 + .5, 0, 1) * 255)).resize((512, 512), Image.Resampling.LANCZOS).save(args.output / "mountain-normal.jpg", quality=84, optimize=True)
    rough = rock("rough")[..., 0] * .28 + .66
    rough = rough * (1 - snow) + (.74 + .14 * sample(maps["snow_02", "rough"], x / 180, y / 180, True)[..., 0]) * snow
    orm = np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)])
    Image.fromarray(np.uint8(orm * 255)).resize((512, 512), Image.Resampling.LANCZOS).save(args.output / "mountain-orm.jpg", quality=89, optimize=True)
    np.savez_compressed(args.build / "surface-reference.npz", snow=snow[::4, ::4], raw_height=elevation[::4, ::4])
    if args.textures_only:
        return
    command = [str(args.blender), "--background", "--factory-startup", "--python", str(Path(__file__).resolve()), "--", "--in-blender", "--sources", str(args.sources), "--build", str(args.build), "--output", str(args.output)]
    subprocess.run(command, check=True)
    quantize_glb(args.output / "mountain.glb")
    metadata_path = args.build / "mountain-metadata.json"
    metadata = json.loads(metadata_path.read_text())
    metadata["glb_bytes"] = (args.output / "mountain.glb").stat().st_size
    metadata["compression"] = "KHR_mesh_quantization; native GLTFLoader support. Mesh node has uniform scale4 that restores quantized position range."
    metadata_path.write_text(json.dumps(metadata, indent=2))
    with Image.open(args.build / "mountain-front.png") as image:
        image.save(args.output / "mountain-poster.webp", quality=84, method=6)
    print(json.dumps({"glb_bytes": (args.output / "mountain.glb").stat().st_size, "poster_bytes": (args.output / "mountain-poster.webp").stat().st_size, "texture_bytes": sum((args.output / name).stat().st_size for name in ["mountain-color.jpg", "mountain-normal.jpg", "mountain-orm.jpg"])}))


def build_blender(args):
    import bpy
    from mathutils import Vector

    dem = np.load(args.build / "source-dem.npy")
    dimension = 321
    axis = np.linspace(-3000, 3000, dimension)
    x, y = np.meshgrid(axis, axis)
    x, y = x.ravel(), y.ravel()
    h, _, _ = surface(dem, x, y)
    h = h / h.max() * 3.3
    row, col = np.mgrid[:dimension - 1, :dimension - 1]
    a = (row * dimension + col).ravel()
    b, c, d = a + 1, a + dimension, a + dimension + 1
    triangles = np.concatenate([np.stack([a, b, c], axis=1), np.stack([b, d, c], axis=1)])
    # Trim to the sculpture's actual contour. There is no radial base/taper.
    triangles = triangles[np.max(h[triangles], axis=1) > .018]
    used, inverse = np.unique(triangles, return_inverse=True)
    faces = [tuple(map(int, face)) for face in inverse.reshape(-1, 3)]
    xx, yy, h = x[used] / 1000, y[used] / 1000, h[used]
    vertices = list(zip(xx.tolist(), yy.tolist(), h.tolist()))
    uv = list(zip(((x[used] + 3000) / 6000).tolist(), ((y[used] + 3000) / 6000).tolist()))
    top_face_count = len(faces)
    edge_counts = {}
    for a, b, c in faces:
        for edge in [(a, b), (b, c), (c, a)]:
            key = tuple(sorted(edge))
            if key in edge_counts:
                edge_counts[key] = None
            else:
                edge_counts[key] = edge
    bottom = len(vertices)
    vertices.append((0, 0, 0))
    uv.append((.5, .5))
    for edge in edge_counts.values():
        if edge is not None:
            faces.append((bottom, edge[1], edge[0]))
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    mesh = bpy.data.meshes.new("Ama Dablam Sculpted Terrain")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Ama Dablam Mountain", mesh)
    bpy.context.collection.objects.link(obj)
    layer = mesh.uv_layers.new(name="TerrainUV")
    for polygon in mesh.polygons:
        polygon.use_smooth = polygon.index < top_face_count
        for loop in polygon.loop_indices:
            layer.data[loop].uv = uv[mesh.loops[loop].vertex_index]
    material = bpy.data.materials.new("Scanned Alpine Rock and Snow")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    principled = nodes.get("Principled BSDF")
    principled.inputs["Metallic"].default_value = 0
    for name, color_space in [("color", "sRGB"), ("normal", "Non-Color"), ("orm", "Non-Color")]:
        image = bpy.data.images.load(str(args.output / f"mountain-{name}.jpg"))
        image.colorspace_settings.name = color_space
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        node.label = name
        if name == "color":
            links.new(node.outputs["Color"], principled.inputs["Base Color"])
        elif name == "normal":
            normal = nodes.new("ShaderNodeNormalMap")
            links.new(node.outputs["Color"], normal.inputs["Color"])
            links.new(normal.outputs["Normal"], principled.inputs["Normal"])
        else:
            separate = nodes.new("ShaderNodeSeparateColor")
            links.new(node.outputs["Color"], separate.inputs["Color"])
            links.new(separate.outputs["Green"], principled.inputs["Roughness"])
            links.new(separate.outputs["Blue"], principled.inputs["Metallic"])
    mesh.materials.append(material)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(args.output / "mountain.glb"), export_format="GLB", use_selection=True, export_yup=True, export_materials="EXPORT", export_image_format="AUTO", export_texcoords=True, export_normals=True, export_tangents=False, export_extras=True)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1100
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "AgX"
    world = bpy.data.worlds.new("Alpine Ambient")
    world.use_nodes = True
    scene.world = world
    env = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(str(args.sources / "studio_small_09_1k.hdr"))
    world.node_tree.links.new(env.outputs["Color"], world.node_tree.nodes["Background"].inputs["Color"])
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = .025

    def aim(obj, target):
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

    def light(name, location, power, color, size):
        data = bpy.data.lights.new(name, "AREA")
        data.energy, data.color, data.shape, data.size = power, color, "DISK", size
        light_obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(light_obj)
        light_obj.location = location
        aim(light_obj, (0, 0, 1.3))

    light("Warm high key", (-5, -6, 9), 1550, (1, .86, .72), 1.7)
    light("Glacial edge", (4, 3, 7), 1450, (.42, .64, 1), 1.5)
    light("Low blue fill", (-5, 3, 3), 120, (.45, .64, 1), 5)
    camera_data = bpy.data.cameras.new("Mountain Review Camera")
    camera = bpy.data.objects.new("Mountain Review Camera", camera_data)
    bpy.context.collection.objects.link(camera)
    scene.camera = camera
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = 7.8
    camera.location = (0, -12, 4)
    aim(camera, (0, 0, 1.38))
    scene.render.filepath = str(args.build / "mountain-front.png")
    bpy.ops.render.render(write_still=True)
    camera.location = (7, -10, 6.0)
    aim(camera, (0, 0, 1.2))
    scene.render.filepath = str(args.build / "mountain-three-quarter.png")
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(args.build / "mountain-authoring.blend"))
    metadata = {"vertices": len(vertices), "triangles": len(faces), "glb_bytes": (args.output / "mountain.glb").stat().st_size, "source_grid": "Ama Dablam SRTM 321x321 crop, 6670m DEM maximum", "bounds_blender_z_up": {"min": [float(xx.min()), float(yy.min()), float(h.min())], "max": [float(xx.max()), float(yy.max()), float(h.max())]}, "glTF_axis": "Y up; ground Y=0, summit Y=3.3; front+Z sees the sculpted south-facing buttresses; no additional yaw needed", "runtime_camera_three": {"position": [0, 2.62, 12], "target": [0, 0, 0], "group_position": [0, -1.38, 0], "orthographic_vertical_span": 7.8}, "poster": {"source": str(args.build / "mountain-front.png"), "alpha": True, "blender_camera": [0, -12, 4], "blender_target": [0, 0, 1.38], "ortho_scale": 7.8}, "credits": "Rock Face03 (Dario Barresi/Rico Cilliers), Snow02 (Rob Tuytel), Studio Small09 (Sergej Majboroda), Poly Haven CC0. SRTM and GMTED2010 terrain courtesy of USGS via Mapzen/AWS Terrain Tiles. DEM-informed original ridge network with sculpted shoulders, directional fissures and artist-placed snow; not a faithful geographic reconstruction.", "material": "Unlit albedo, OpenGL normal and packed roughness/metallic maps; all shadows are runtime/render lighting."}
    (args.build / "mountain-metadata.json").write_text(json.dumps(metadata, indent=2))
    print(json.dumps(metadata))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sources", type=Path, default=Path("/private/tmp/descent-assets"))
    parser.add_argument("--build", type=Path, default=DEFAULT_BUILD)
    parser.add_argument("--output", type=Path, default=ROOT / "public/alpine")
    parser.add_argument("--blender", type=Path, default=Path("/Applications/Blender.app/Contents/MacOS/Blender"))
    parser.add_argument("--in-blender", action="store_true")
    parser.add_argument("--textures-only", action="store_true")
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    options = parser.parse_args(argv)
    build_blender(options) if options.in_blender else prepare(options)
