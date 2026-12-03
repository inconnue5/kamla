"""Build a stylised-but-detailed rose and export it as a web-ready GLB.

Usage: blender --background --python tools/make_rose.py
"""
import bpy
import math
import os

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'public', 'models', 'rose', 'rose.glb'))
os.makedirs(os.path.dirname(OUT), exist_ok=True)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def petal_mesh(name, width, height, curl, rgb, nu=12, nv=14):
    verts, faces, colors = [], [], []
    for j in range(nv + 1):
        v = j / nv
        half = width * (math.sin(math.pi * (v * .88 + .06)) ** .75)
        if v > .9:
            half *= 1 - .3 * (v - .9) / .1
        for i in range(nu + 1):
            u = i / nu * 2 - 1
            x = u * half
            y = v * height
            z = -.18 * v * v + .08 * u * u + curl * v ** 3
            verts.append((x, y, z))
            shade = .62 + .38 * v
            colors.append((rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, 1.0))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            b = a + 1
            c = a + nu + 1
            d = c + 1
            faces.append((a, b, d, c))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = True
    attr = mesh.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT')
    for i, color in enumerate(colors):
        attr.data[i].color = color
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def stem_mesh():
    curve = bpy.data.curves.new('stem_curve', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = .022
    curve.bevel_resolution = 6
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(3)
    coords = [(0, -1.9, 0), (.05, -1.3, .03), (-.04, -.65, -.02), (0, -.02, 0)]
    for point, co in zip(spline.bezier_points, coords):
        point.co = co
        point.handle_left_type = 'AUTO'
        point.handle_right_type = 'AUTO'
    obj = bpy.data.objects.new('stem', curve)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.view_layer.objects.active
    colors = obj.data.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT')
    for i in range(len(obj.data.vertices)):
        colors.data[i].color = (.18, .48, .28, 1.0)
    return obj


# Vertex-colour PBR material (exports cleanly to glTF).
mat = bpy.data.materials.new('rose_petals')
mat.use_nodes = True
nodes = mat.node_tree.nodes
bsdf = nodes.get('Principled BSDF')
bsdf.inputs['Roughness'].default_value = .52
if 'Sheen Weight' in bsdf.inputs:
    bsdf.inputs['Sheen Weight'].default_value = .35
attr = nodes.new('ShaderNodeAttribute')
attr.attribute_name = 'Color'
mat.node_tree.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])

parts = []
layers = [
    (9, .52, -.12, .03, (.72, .07, .19)),
    (8, .45, -.04, .06, (.82, .12, .27)),
    (7, .37, .05, .10, (.93, .28, .42)),
    (5, .29, .12, .14, (1.0, .48, .58)),
    (4, .20, .18, .18, (1.0, .62, .68)),
]
for li, (count, width, z, curl, rgb) in enumerate(layers):
    for i in range(count):
        p = petal_mesh('petal_%d_%d' % (li, i), width, width * .82, curl, rgb)
        p.rotation_euler[2] = (i / count) * math.tau + li * .42
        p.rotation_euler[0] = -.28 + li * .06
        p.location.z = z
        parts.append(p)

# Sepals and leaves.
for i in range(5):
    s = petal_mesh('sepal_%d' % i, .12, .28, .05, (.17, .48, .28), nu=6, nv=8)
    s.rotation_euler[2] = (i / 5) * math.tau
    s.rotation_euler[0] = math.pi - .3
    s.location.z = -.12
    parts.append(s)

parts.append(stem_mesh())

bpy.ops.object.select_all(action='DESELECT')
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
rose = bpy.context.view_layer.objects.active
rose.name = 'Rose'
rose.data.materials.append(mat)

bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_normals=True,
    export_materials='EXPORT',
    export_cameras=False,
    export_lights=False,
    export_animations=False,
    export_draco_mesh_compression_enable=False,
)

print('ROSE_EXPORTED', OUT, 'triangles', len(rose.data.polygons))
