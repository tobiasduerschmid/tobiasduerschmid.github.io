"""A manifold, grown socket shared by the great ring, the bench and the trial universes.

Like the instruments in the deep in clip 4, it is a smooth union of shells.
The aperture faces +z, x runs along a radius and y runs along the braid.
"""
import bpy
import numpy as np

from deep_grown import Growth
from pack import pack
from film_surface import polish


def socket():
    field = Growth([-.77, -.97, -.47], [.93, .97, .49], .017)
    field.small_hoop([0, 0, .17], [0, 0, 1], .36, .079)
    field.small_hoop([0, 0, -.11], [0, 0, 1], .345, .075)
    field.small_hoop([.55, 0, 0], [0, 1, 0], .34, .069)
    # Branch at the ankles. The two arms curve back around the three strands.
    for s in [-1, 1]:
        field.limb([[-.57, .018*s, .05], [-.35, .34*s, .16], [.22, .51*s, .14],
                    [.50, .71*s, .19], [.54, .84*s, .20]],
                   [.10, .055, .074, .12, .065], .115, 12)
        field.limb([[-.57, 0, .05], [-.32, .29*s, -.15], [.18, .35*s, -.18],
                    [.50, .71*s, -.21]], [.10, .06, .078, .105], .115, 9)
        field.small_hoop([.49, .65*s, 0], [0, 1, 0], .255, .069, .075)
        field.limb([[.22, .4*s, .14], [.31, .28*s, .27], [.49, 0, .33]],
                   [.075, .057, .088], .065, 7)
        field.limb([[.19, .29*s, -.14], [.31, .28*s, -.24], [.53, 0, -.33]],
                   [.065, .055, .094], .065, 7)
    for k in range(6):
        angle = k*np.pi/3
        x, y = np.cos(angle), np.sin(angle)
        field.limb([[.343*x, .343*y, -.11], [.39*x, .39*y, .047],
                    [.36*x, .36*y, .17], [.30*x, .30*y, .253]],
                   [.064, .031, .057, .024], .061, 7)
    x, y, z = field.p
    field.field += .0026*np.sin(26*x+8*y)*np.sin(29*y-5*z)*np.cos(18*z)
    return field


def sculpt(field, name, count):
    points, faces = field.skin(count)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.stack([points[:,0], -points[:,2], points[:,1]], axis=1).tolist(), [], faces.tolist())
    mesh.polygons.foreach_set('use_smooth', np.ones(len(mesh.polygons), dtype=bool))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shape = socket()
    pack('film-clasp', {name: sculpt(shape, name, triangles)
                        for name, triangles in [('close', 28500), ('stage', 4800), ('distant', 1090)]})
    polish('film-clasp', [('distant', 'close'), ('stage', 'close')])


if __name__ == '__main__':
    main()
