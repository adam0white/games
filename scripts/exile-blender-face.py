"""Model the rider and horse portrait heads in Blender. All coordinates are original.

Rebuild from the games root with Blender 5.3.1, using one worker.
blender --background --factory-startup --threads 1 --python-exit-code 1 --python scripts/exile-blender-face.py
Pass -- --blend /tmp/sculpt.blend to inspect the editable control cages.
Pass -- --check to verify the exported mesh without writing a file.
The checked-in game loads only the evaluated, quantised half-meshes.
"""

import argparse
import base64
from math import exp
from pathlib import Path
import struct
import sys
import textwrap

import bmesh
import bpy

OUTPUT = Path(__file__).resolve().parents[1] / "experiments/exile/frontier/art/facial-surface.js"
# Transverse sections in millimetres. The first four values are height,
# width from the midline, temple depth, and rear depth. The final eleven
# are depths along the anterior arc. Vary the control spacing to retain
# the philtrum, nasal wings, lower lid fat pads, and dip at the temples.
FRONT = (0, .060, .123, .193, .280, .376, .477, .573, .682, .821, .937)
SECTIONS = (
    (1546, 24, 61, 37,  88,88,88,88,87,86,85,83,80,75,69),
    (1550, 38, 53, 12, 103,103,103,102,101,100,98,94,89,81,71),
    (1560, 57, 34,-18, 111,111,110,110,109,107,104,99,92,78,62),
    (1571, 66, 27,-36, 113,113,112,112,111,108,105,100,92,75,56),
    (1581, 72, 24,-49, 110,110,110,110,109,107,104,101,91,74,55),
    # Lower vermilion, lip seam and the peaks of Cupid's bow.
    (1588, 74, 23,-56, 114,114,114,113,111,109,106,102,92,75,55),
    (1592, 75, 23,-58, 120,120,120,118,115,110,106,102,92,75,55),
    (1595, 76, 22,-60, 121,121,121,120,116,111,107,103,93,76,55),
    (1596, 76, 22,-60, 117,117,117,117,115,111,107,103,93,76,55),
    (1597, 76, 22,-60, 122,122,122,121,117,111,107,103,93,76,55),
    (1600, 77, 22,-61, 123,123,122,120,115,111,107,103,93,76,55),
    (1604, 78, 22,-62, 118,120,120,117,114,110,107,104,94,77,55),
    (1611, 80, 21,-65, 116,118,118,116,113,110,107,104,95,78,55),
    # Subnasale, columella, alar grooves and nose tip.
    (1617, 81, 21,-68, 120,120,119,117,114,111,109,106,97,80,56),
    (1620, 82, 20,-69, 128,125,122,122,114,112,110,106,97,81,56),
    (1623, 83, 20,-71, 135,130,126,132,115,113,110,107,98,82,57),
    (1628, 84, 20,-73, 141,139,134,132,116,113,111,108,99,83,58),
    (1634, 85, 19,-75, 144,142,132,126,116,114,112,109,101,84,59),
    (1640, 87, 18,-77, 138,135,126,120,118,116,114,111,103,87,61),
    (1650, 89, 17,-81, 131,127,121,119,117,116,114,112,105,90,64),
    # Inferior orbital margin and recess, supraorbital arch, glabella.
    (1657, 89, 16,-82, 126,122,117,114,112,112,111,108,103,90,65),
    (1664, 89, 15,-83, 122,119,114,110,106,105,105,103,101,89,63),
    (1670, 89, 15,-84, 120,118,113,107,102,101,101,100,99,88,61),
    (1677, 90, 14,-85, 121,119,114,109,106,104,103,102,100,88,61),
    (1684, 91, 14,-86, 122,121,119,115,113,113,112,109,103,90,62),
    (1691, 92, 14,-87, 122,122,121,119,118,117,116,113,106,92,63),
    (1704, 92, 13,-88, 119,119,119,118,117,116,114,110,104,90,61),
    (1728, 90, 12,-88, 114,114,114,113,112,110,107,104,97,82,56),
    (1747, 85, 11,-84, 107,107,107,106,104,102,99,95,89,77,53),
    (1765, 76, 11,-73,  95,95,94,93,91,89,86,82,75,66,47),
    (1783, 53, 11,-48,  70,70,69,69,68,66,63,60,55,47,34),
    (1793, 26, 11,-17,  39,39,38,38,37,36,35,33,31,27,21),
)

SKIN, LOWER, SEAM, UPPER = range(4)
MATERIALS = (("Skin", (.51, .243, .105)), ("Lower lip", (.44, .127, .084)),
             ("Mouth", (.062, .017, .014)), ("Upper lip", (.332, .083, .057)))


def sculpt():
    mesh = bpy.data.meshes.new("Alder · portrait topology")
    bm = bmesh.new()
    rows = []

    def vertex(x, y, z):
        return bm.verts.new((x * .001, -z * .001, (y - 1669) * .001))

    for y, width, side, rear, *depths in SECTIONS:
        assert len(FRONT) == len(depths)
        ring = []
        slope = max(0, (1580 - y) / 34) * 8
        for i, (t, z) in enumerate(zip(FRONT, depths)):
            # Turn the lip edges into the cheek and flare the alae. Keep
            # the shell continuous when the lower jaw moves in the client.
            h = y + t * t * slope
            if 1588 <= y <= 1604 and i <= 5:
                h += (1597 - y) * (t / .376) ** 2 * .80
                if y == 1604:
                    h += (0, 1.9, 1.6, 0, -.4, 0)[i]
                if y in (1595, 1596, 1597) and i in (1, 2):
                    h += .49
            ring.append(vertex(t * width, h, z))
        ring.append(vertex(width, y + slope, side))
        for x, depth in ((.928, .381), (.707, .707), (.381, .928), (0, 1)):
            ring.append(vertex(width * x, y + slope * x * x, side + (rear - side) * depth))
        rows.append(ring)

    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        y = SECTIONS[i][0]
        for k in range(len(a) - 1):
            face = bm.faces.new((a[k], a[k+1], b[k+1], b[k]))
            if k < 5 and 1588 <= y < 1604:
                material = LOWER if y < 1595 else SEAM if y < 1597 else UPPER
                if k == 4 and y in (1588, 1600):
                    material = SKIN
                face.material_index = material

    for ring, height, z in ((rows[0], 1545, 60), (rows[-1], 1795, 11)):
        pole = vertex(0, height, z)
        for a, b in zip(ring, ring[1:]):
            bm.faces.new((pole, a, b))
    return finish(mesh, bm, rows[23][0], (0, -1, 0), "Heir", .414, MATERIALS)


# Transverse planes perpendicular to a poll-to-muzzle axis inclined in a
# three-to-four ratio. Each tuple gives longitudinal position, half-breadth,
# dorsal bridge height, and lower jaw height. Units are millimetres.
POLL = (
    (-184, 31, 73, -39), (-156, 77, 112, -83), (-116, 109, 137, -122),
    (-78, 126, 148, -155), (-42, 140, 154, -176), (-6, 147, 155, -187),
    (30, 150, 154, -186), (60, 148, 154, -179), (80, 144, 151, -167),
    (98, 141, 147, -155), (118, 138, 143, -144), (144, 132, 137, -131),
    (173, 125, 129, -118), (208, 116, 119, -107), (254, 106, 109, -98),
    (288, 99, 104, -92), (330, 95, 96, -84), (362, 96, 94, -77),
    (386, 101, 96, -78), (405, 106, 100, -81), (429, 111, 104, -82),
    (451, 111, 103, -77), (471, 102, 94, -70), (488, 85, 79, -57),
    (502, 58, 56, -29), (510, 32, 40, -8),
)
SECTION = ((0, 1), (.36, .958), (.624, .816), (.798, .639), (.886, .47),
           (.973, .25), (1, 0), (.989, -.229), (.923, -.484), (.78, -.730),
           (.554, -.905), (.289, -.971), (0, -1))


def mount():
    mesh = bpy.data.meshes.new("Alder · equine topology")
    bm = bmesh.new()
    rows = []

    def vertex(x, t, h):
        y, z = 1800 - .6 * t + .8 * h, 980 + .8 * t + .6 * h
        return bm.verts.new((x * .001, -z * .001, (y - 1669) * .001))

    for t, width, bridge, chin in POLL:
        ring = []
        for u, v in SECTION:
            h = v * (bridge if v >= 0 else -chin)
            # Hollow orbital fossa, broad supraorbital ridge, and the
            # descending facial crest running from eye toward upper molars.
            socket = exp(-((t - 97) / 34) ** 2 - ((h - 69) / 24) ** 2)
            arch = exp(-((t - 78) / 56) ** 2 - ((h - 94) / 26) ** 2)
            cheek = exp(-((t - 116) / 88) ** 2 - ((h - 16) / 19) ** 2)
            nose = exp(-((t - 441) / 37) ** 2 - ((h - 71) / 24) ** 2)
            chin_fold = exp(-((t - 449) / 57) ** 2 - (h / 13) ** 2)
            x = u * (width + 24 * arch - 11 * socket + 8 * cheek + 12 * nose - 6 * chin_fold)
            ring.append(vertex(x, t, h))
        rows.append(ring)
    for a, b in zip(rows, rows[1:]):
        for k in range(len(a) - 1):
            bm.faces.new((a[k], b[k], b[k+1], a[k+1]))
    for ring, t, h in ((rows[0], -198, 14), (rows[-1], 515, 16)):
        pole = vertex(0, t, h)
        for a, b in zip(ring, ring[1:]):
            bm.faces.new((pole, a, b))
    return finish(mesh, bm, rows[10][0], (0, -.6, .8), "Horse", .337,
                  (("Coat", (.38, .153, .061)),))


def finish(mesh, bm, reference, outward, name, ratio, materials):
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()
    if sum(a * b for a, b in zip(reference.normal, outward)) < 0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    for ink_name, colour in materials:
        ink = bpy.data.materials.new(name=ink_name)
        ink.diffuse_color = (*colour, 1)
        mesh.materials.append(ink)
    obj = bpy.data.objects.new(name + " · portrait master", mesh)
    bpy.context.collection.objects.link(obj)
    for face in mesh.polygons:
        face.use_smooth = True
    mirror = obj.modifiers.new("Median plane", "MIRROR")
    mirror.merge_threshold = .00001
    smooth = obj.modifiers.new("Cheek, lips and brow", "SUBSURF")
    smooth.levels = smooth.render_levels = 1
    smooth.use_limit_surface = True
    reduced = obj.modifiers.new("Client topology", "DECIMATE")
    reduced.ratio = ratio
    reduced.use_symmetry = True
    reduced.symmetry_axis = "X"
    reduced.use_collapse_triangulate = True
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    return obj


def evaluated(obj, origin):
    graph = bpy.context.evaluated_depsgraph_get()
    graph.update()
    result = obj.evaluated_get(graph)
    mesh = result.to_mesh()
    mesh.calc_loop_triangles()
    check = bmesh.new()
    check.from_mesh(mesh)
    assert all(e.is_manifold for e in check.edges), "non-manifold aperture"
    assert check.calc_volume(signed=True) > 0, "inside-out portrait"
    check.free()

    vertices, indices, paints = [], [], []
    lookup = {}
    for poly in mesh.loop_triangles:
        points = [mesh.vertices[i].co for i in poly.vertices]
        if sum(p.x for p in points) < 0:
            continue
        assert min(p.x for p in points) > -.000011, "asymmetric decimation"
        for i, p in zip(poly.vertices, points):
            if i not in lookup:
                lookup[i] = len(vertices)
                vertices.append((round(p.x * 50000), round(p.z * 50000), round((-p.y - origin) * 50000)))
                paints.append(SKIN)
            slot = lookup[i]
            indices.append(slot)
            tag = poly.material_index
            if tag == SEAM or (tag != SKIN and paints[slot] == SKIN):
                paints[slot] = tag
    assert len(indices) == 3 * len(mesh.loop_triangles) // 2
    assert len(indices) < 6200 and len(vertices) < 1600
    result.to_mesh_clear()
    return vertices, indices, paints


def block(obj, count, encoded, origin=0):
    vertices, indices, paints = evaluated(obj, origin)
    binary = bytearray()
    for (x, y, z), pigment in zip(vertices, paints):
        binary.extend(struct.pack("<hhhB", x, y, z, pigment))
    binary.extend(struct.pack(f"<{len(indices)}H", *indices))
    data = base64.b64encode(binary).decode("ascii")
    body = "\n".join(textwrap.wrap(data, width=112, break_on_hyphens=False))
    print(f"{obj.name}: {len(vertices)} half vertices, {len(indices)*2//3} triangles, {len(binary)} bytes")
    return f"""export const {count}={len(vertices)};
export const {encoded}=`
{body}
`;
"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--blend", type=Path)
    parser.add_argument("--check", action="store_true")
    opts = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source = """// Blender 5.3.1 · original rider and horse heads.
// Rebuild with scripts/exile-blender-face.py. Units are 0.02 mm.
// Half-head XYZ and pigment byte, then triangle indices, little endian.
"""
    rider = sculpt()
    source += block(rider, "count", "encoded")
    # Couriers may carry any of fourteen loads drawn from one dynamic
    # index range. Their lower-detail portrait shares the same control cage.
    reduction = rider.modifiers["Client topology"]
    ratio = reduction.ratio
    reduction.ratio = .071
    source += block(rider, "streetCount", "streetEncoded")
    reduction.ratio = ratio
    horse = mount()
    source += block(horse, "mountCount", "mountEncoded", 1)
    if opts.check:
        assert opts.output.read_text() == source, "portrait differs from the Blender source"
    else:
        opts.output.write_text(source)
    if opts.blend:
        # Present the editable cages side by side. The packed vertices
        # stay in object space, aligned with the animation skeletons.
        rider.location.x = -.219
        horse.location = (.227, 1.038, 0)
        bpy.ops.wm.save_as_mainfile(filepath=str(opts.blend.resolve()))


if __name__ == "__main__":
    main()
