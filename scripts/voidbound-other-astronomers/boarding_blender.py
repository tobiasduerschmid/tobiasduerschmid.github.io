"""Build the editable Stargazer in Blender, or export edits from its .blend.

Blender --background --factory-startup --python-exit-code 1 \
  --python boarding_blender.py -- design/ models/ Stargazer.blend [--export]

Run boarding-reference.mjs to populate design/ before the first build.
The two export meshes use the same coordinates, face finishes and corner
UVs as the flight renderer. The bridge and hall travel separately.
"""
import argparse
import gzip
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


# Material numbers from wanderer-mesh.mjs. Preview colours are linear RGB.
# The web renderer supplies its own lighting, patina and illuminated strips.
FINISHES = {
    0: ("Pressure hull", (.21, .26, .31), .74, .35),
    1: ("Black iron", (.049, .065, .083), .84, .44),
    2: ("Bright alloy", (.58, .65, .71), .92, .24),
    3: ("Brass", (.61, .32, .083), .86, .3),
    4: ("Turbine", (.072, .10, .14), .86, .27),
    5: ("Cabins", (1., .63, .29), .18, .22, 2.1),
    6: ("Floodlights", (1., .47, .16), .1, .16, 4.1),
    7: ("Beacon", (.075, .33, .64), .15, .17, 1.),
    8: ("Conductor", (.23, .37, .46), .91, .22),
    9: ("Copper", (.53, .19, .078), .88, .32),
    14: ("Armour", (.25, .29, .33), .68, .43),
    15: ("Recesses", (.009, .013, .018), .32, .6),
    16: ("Steel", (.13, .17, .22), .73, .35),
    17: ("Carbon", (.027, .037, .049), .33, .52),
    18: ("Burnished steel", (.17, .19, .20), .77, .49),
    19: ("Guidance lamps", (1., .39, .072), .12, .16, 4.2),
    20: ("Plasma", (.29, .66, 1.), .12, .16, 6.),
    21: ("Flux", (.10, .37, .83), .13, .23, 1.8),
    22: ("Ceramic", (.59, .61, .62), .32, .46),
    23: ("Nameplate", (.019, .032, .048), .66, .38),
    23.98: ("Lettering", (1., .85, .58), .21, .32, 1.4),
    24: ("Hazard yellow", (.85, .41, .025), .28, .45),
    25: ("Insulation foil", (.72, .42, .13), .91, .31),
    26: ("Tempered glass", (.021, .068, .103), .44, .11),
    27: ("Port", (1., .075, .029), .09, .23, 5.),
    28: ("Starboard", (.088, 1., .59), .09, .23, 5.),
    29: ("Strobe", (1., .97, .92), .08, .11, 4.),
    30: ("Coil", (.24, .55, 1.), .1, .25, 2.2),
    31: ("Coil jacket", (.087, .18, .27), .76, .34),
    32: ("Hot filament", (1., .51, .2), .12, .22, 2.5),
    33: ("Thermal shield", (.41, .19, .054), .8, .3),
}
REFERENCE_FINISHES = {"plates": 14, "works": 16, "bronze": 3, "glass": 26,
                      "lamp": 6, "deck": 17}
LAYERS = {"body": "01   Flight hull", "common": "02   Shuttle bay",
          "fine": "03   Bay detail", "bridge": "04   Command deck",
          "hall": "05   Hangar interior", "studio": "06   Cameras and lighting"}


def material(code):
    name, colour, metal, roughness, *emission = FINISHES[code]
    mat = bpy.data.materials.new(name)
    mat["flight_finish"] = code
    mat.diffuse_color = (*colour, 1.)
    mat.metallic = metal
    mat.roughness = roughness
    if mat.node_tree is None:
        mat.use_nodes = True
    inputs = mat.node_tree.nodes["Principled BSDF"].inputs
    inputs["Base Color"].default_value = mat.diffuse_color
    inputs["Metallic"].default_value = metal
    inputs["Roughness"].default_value = roughness
    if emission:
        inputs["Emission Color"].default_value = mat.diffuse_color
        inputs["Emission Strength"].default_value = emission[0]
    return mat


def finish_slots(values):
    # The illuminated characters and the dark mounting plate share ID 23.
    slots = np.floor(values)
    return np.where((slots == 23) & (values >= 23.5), 23.98, slots.astype(float))


def flight_hull(path):
    body = np.fromfile(path, dtype="<f4").reshape(-1, 6)
    finishes = body[:, 3].reshape(-1, 3)
    if not np.all(finishes == finishes[:, :1]):
        raise ValueError("A flight hull triangle carries multiple material codes")
    vertices, indices = np.unique(body[:, :3], axis=0, return_inverse=True)
    faces = indices.reshape(-1, 3)
    # A few end caps contain coincident corners. Blender needs distinct
    # vertex indices there even though we want to weld the rest of the shell.
    for i in (1, 2):
        repeated = np.any(faces[:, :i] == faces[:, i:i+1], axis=1)
        copies = vertices[faces[repeated, i]]
        faces[repeated, i] = np.arange(len(copies)) + len(vertices)
        vertices = np.concatenate((vertices, copies))
    return vertices, faces.tolist(), finishes[:, 0], body[:, 4:6]


def add_mesh(layer, name, vertices, faces, finishes, materials, uv=None):
    mesh = bpy.data.meshes.new(name)
    xyz = np.asarray(vertices, dtype=np.float32)
    native = xyz[:, [0, 2, 1]] * (1, -1, 1)
    mesh.from_pydata(native.tolist(), [], faces)
    mesh.update()
    values = np.ascontiguousarray(finishes, dtype=np.float32)
    if len(values) != len(mesh.polygons):
        raise ValueError(f"{name} needs one finish per face")
    attr = mesh.attributes.new("flight_finish", "FLOAT", "FACE")
    attr.data.foreach_set("value", values)
    keys, indices = np.unique(finish_slots(values), return_inverse=True)
    for key in keys:
        mesh.materials.append(materials[key])
    mesh.polygons.foreach_set("material_index", indices.astype(np.int32).ravel())
    if uv is not None:
        mesh.uv_layers.new(name="UVMap").uv.foreach_set(
            "vector", np.ascontiguousarray(uv, dtype=np.float32).ravel())
    obj = bpy.data.objects.new(name, mesh)
    obj["flight_layer"] = layer
    obj["flight_order"] = len(bpy.data.objects)
    bpy.data.collections[LAYERS[layer]].objects.link(obj)


def studio(scene, door):
    def fixture(data, location, target):
        obj = bpy.data.objects.new(data.name, data)
        bpy.data.collections[LAYERS["studio"]].objects.link(obj)
        obj.location = location
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
        return obj

    def camera(name, location, target, lens):
        data = bpy.data.cameras.new(name)
        data.lens = lens
        data.clip_end = 12000
        return fixture(data, location, target)

    centre = (702, 0, 32)
    entry = Vector((sum(door["along"])/2, -door["face"], sum(door["high"])/2))
    scene.camera = camera("Starboard overview", (-765, -2260, 760), centre, 58)
    camera("Shuttle approach", entry + Vector((-100, -87, 11)), entry, 63)
    for name, direction, colour, power in (
        ("Sun", (940, -270, 425), (1., .64, .26), 10.3),
        ("Earthshine", (-140, -810, 50), (.23, .46, 1.), 1.62),
        ("Rim", (-118, 1200, 410), (.46, .81, 1.), 7.),
    ):
        lamp = bpy.data.lights.new(name, "SUN")
        lamp.energy, lamp.color, lamp.angle = power, colour, .055
        fixture(lamp, Vector(centre) + Vector(direction), centre)
    lamp = bpy.data.lights.new("Receiving lights", "AREA")
    lamp.energy, lamp.color, lamp.size = 4400., (1., .60, .26), 26.
    fixture(lamp, entry + Vector((6, -24, 13)), entry)
    for x,y,z in [(612,-79,11), (638,-53,11), (641,-24,17)]:
        light = bpy.data.lights.new("Gallery lights", "AREA")
        light.energy, light.color, light.size = 13400., (1., .47, .13), 13.
        fixture(light,(x,y,z),(x+14,y+7,-5))
    scene.world = bpy.data.worlds.new("Deep space")
    scene.world.color = (.006, .011, .022)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.clip_end = 12000
            view.overlay.show_floor = view.overlay.show_extras = False
            view.shading.color_type = "MATERIAL"
            view.region_3d.view_distance = 1850
            view.region_3d.view_location = centre
            view.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()


def assemble(directory):
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).parent))
    from boarding_castings import build
    from boarding_materials import finish, starlight
    from boarding_surface import plates

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    for name in LAYERS.values():
        scene.collection.children.link(bpy.data.collections.new(name))
    materials = {code: material(code) for code in FINISHES}
    for code, mat in materials.items():
        finish(mat,code)
    reference = json.loads((directory / "reference.json").read_text())
    vertices, faces, values, uv = flight_hull(directory / "body.f32")
    add_mesh("body", "Stargazer", vertices, faces, values, materials, uv)
    for part in reference["sections"]:
        source = part["source"]
        xyz = np.fromfile(directory / (source + ".f32"), "<f4").reshape(-1, 3)
        triangles = np.fromfile(directory / (source + ".u32"), "<u4").reshape(-1, 3)
        codes = np.full(len(triangles), REFERENCE_FINISHES[part["surface"]])
        add_mesh(part["section"], source + "  " + part["surface"], xyz,
                 triangles.tolist(), codes, materials)

    def install(name, vertices, faces, finishes, fine):
        corners = ((0, 0), (1, 0), (1, 1), (0, 1))
        uv = [p for face in faces for p in corners[:len(face)]]
        add_mesh("fine" if fine else "common", name, vertices, faces, finishes, materials, uv)

    build(reference, install)
    plates(vertices,np.asarray(faces),values,install)
    studio(scene, reference["shuttleDoor"])
    starlight(scene.world)
    bpy.data.texts.new("About Stargazer").write(
        "Stargazer   /   1 Blender unit = 1 metre\n\n"
        "The bow points along +X, the starboard hangar faces -Y, and Z is up.\n"
        "The two cameras frame the whole ship and the shuttle approach.\n\n"
        "For flight, edit the existing meshes in collections 01 through 03. "
        "The common bay hardware in 02 appears on all devices. "
        "The deck and hall in 04 and 05 are separate reference assets.\n\n"
        "Assign existing materials to change the finish. Face attribute "
        "flight_finish stores the exact shade. UVMap holds flight coordinates.\n"
        "Save your scene and use boarding_blender.py with --export to publish edits.\n")


def stream(mesh, transform):
    def read(collection, field, count=1, dtype=np.float32):
        data = np.empty(len(collection) * count, dtype=dtype)
        collection.foreach_get(field, data)
        return data.reshape(-1, count) if count > 1 else data

    mesh.calc_loop_triangles()
    loops = read(mesh.loop_triangles, "loops", 3, np.int32).ravel()
    faces = read(mesh.loop_triangles, "polygon_index", 1, np.int32)
    indices = read(mesh.loops, "vertex_index", 1, np.int32)
    pos = read(mesh.vertices, "co", 3)
    if not transform.is_identity:
        matrix = np.asarray(transform, dtype=np.float32)
        pos = pos @ matrix[:3, :3].T + matrix[:3, 3]
    uv = read(mesh.uv_layers.active.uv, "vector", 2)
    values = read(mesh.attributes["flight_finish"].data, "value")
    materials = np.asarray([m["flight_finish"] for m in mesh.materials])
    assigned = materials[read(mesh.polygons, "material_index", 1, np.int32)]
    # Preserve the original floating-point shade unless the artist chose
    # a different material in Blender.
    values = np.where(finish_slots(values) == assigned, values, assigned)
    packed = np.empty((len(loops), 6), dtype="<f4")
    packed[:, :3] = pos[indices[loops]][:, [0, 2, 1]] * (1, 1, -1)
    packed[:, 3] = values[faces].repeat(3)
    packed[:, 4:] = uv[loops]
    return packed.tobytes()


def export(output):
    output.mkdir(parents=True, exist_ok=True)
    graph = bpy.context.evaluated_depsgraph_get()
    layers = {"body": [], "common": [], "fine": []}
    for obj in sorted(bpy.context.scene.objects, key=lambda o: o.get("flight_order", 0)):
        layer = obj.get("flight_layer")
        if layer in layers:
            evaluated = obj.evaluated_get(graph)
            layers[layer].append(stream(evaluated.data, evaluated.matrix_world))
    for name, parts in (("berth", ("common",)), ("exterior", tuple(layers))):
        payload = b"".join(chunk for part in parts for chunk in layers[part])
        path = output / f"ship-{name}.bin"
        path.write_bytes(gzip.compress(payload, compresslevel=9, mtime=0))
        print(f"{path}: {len(payload) // 72:,} triangles")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("blend", type=Path)
    parser.add_argument("--export", action="store_true", help="Read the existing .blend instead of building it")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    path = args.blend.resolve()
    if args.export:
        bpy.ops.wm.open_mainfile(filepath=str(path))
    else:
        assemble(args.reference)
        path.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True, check_existing=False)
    export(args.output)


if __name__ == "__main__":
    main()
