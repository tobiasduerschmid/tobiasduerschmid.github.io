"""Build the moving cumulus in Blender 5.3. Cycles and WebGL share one density field.

Run Blender -b --factory-startup -P cloudbank.py before assembling Paradise.
Local axes are east, seaward and up. Distances use the same scale as the bay.
"""
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[4]
VDB = ROOT / 'film/blender/paradise/Evening cumulus.vdb'
GRID = ROOT / 'sketches/assets/clip5/sets/evening-cumulus.bin'
SIZE = (576, 112, 176)
STEP = .4
ORIGIN = (-38., 182., 5.)
TRAVEL = 204.


def turbulence(seed, period):
    """Smooth trilinear noise. Interpolate the largest axis last."""
    rng = np.random.default_rng(seed)
    field = rng.random(tuple(int(n * STEP / period) + 2 for n in SIZE), dtype=np.float32)
    for axis in (1, 2, 0):
        u = np.arange(SIZE[axis], dtype=np.float32) * (STEP / period)
        i = u.astype(np.int32)
        t = u - i
        w = (t*t*(3.-2.*t)).astype(np.float32).reshape(
            tuple(SIZE[axis] if j == axis else 1 for j in range(3)))
        field = field.take(i, axis=axis)*(1.-w) + field.take(i+1, axis=axis)*w
    return field - .5


def cumulus():
    # Each cluster has a broad condensation base and an uneven rising head.
    # The smaller downwind tufts trail the two main towers.
    rng = np.random.default_rng(1717)
    density = np.full(SIZE, -1., np.float32)
    axes = [np.arange(n, dtype=np.float32)*STEP + a for n, a in zip(SIZE, ORIGIN)]

    def lobe(x, y, z, w, d, h):
        region = tuple(slice(*v.searchsorted((c-1.3*r, c+1.3*r))) for v, c, r in
                       zip(axes, (x, y, z), (w, d, h)))
        xx, yy, zz = np.ix_(*(v[s] for v, s in zip(axes, region)))
        contour = 1.-((xx-x)/w)**2-((yy-y)/d)**2-((zz-z)/h)**2
        np.maximum(density[region], contour, out=density[region])

    for x,y,z,width,depth,height in (
        (44,210,37,24,9,14), (63,205,39,17,8,23),
        (121,201,27,45,10,26), (152,211,31,32,8,36),
        (17,198,32,11,4,3), (36,208,26,18,6,3.6),
        (73,196,16,33,6,8), (139,199,13,25,4,3.1),
        (-15,205,62,20,6,6), (8,197,59,13,6,3),
        (-23,205,11,9,4,1.8), (8,212,18,11,3,2.4),
        (6,212,65,29,4,2.1), (34,202,34,36,3,1.9),
        (63,202,24,7,3,2.8), (79,219,43,14,5,5)
    ):
        lobe(x,y,z,width,depth,height*.21)
        for _ in range(32):
            offset = rng.uniform(-.98,.98)
            size = (1.-.74*offset**2)*rng.uniform(.33,.96)
            h = height*size
            u = x+width*offset
            v = y+depth*rng.uniform(-.67,.67)
            w = min(.4*width,1.4*h)*rng.uniform(.61,1.11)
            lobe(u,v,z+.35*h,w,depth*size,.64*h)
            lobe(u+.5*w,v+1,z+.66*h,.57*w,.65*depth*size,.46*h)
    # Erode the boundary at progressively finer scales, preserving voids
    # through the core and preventing any seam at the volume bounds.
    for k, scale in enumerate((10.,5.,2.5,1.25,.625)):
        erosion = turbulence(900+k,scale)
        density += (1.84 * .77**k)*erosion*np.clip(density+1.,0.,1.)
    # Wind shear leans the towers while local eddies curl the fine edges.
    # Interpolate between neighbouring voxels to keep thin filaments smooth.
    shift = 8.7*turbulence(351,6.8) + .174*(np.arange(SIZE[2],dtype=np.float32)-90.)
    for z in range(SIZE[2]):
        source = np.arange(SIZE[0],dtype=np.float32)[:,None]-shift[:,:,z]
        i = np.floor(source).astype(np.int32)
        t = source-i
        layer = density[:,:,z]
        a = np.take_along_axis(layer,i.clip(0,SIZE[0]-1),axis=0)
        b = np.take_along_axis(layer,(i+1).clip(0,SIZE[0]-1),axis=0)
        layer[:] = np.where((i>=0)&(i<SIZE[0]-1),a*(1.-t)+b*t,-1.)
    for i in range(3):
        for edge in (0,-1):
            idx = [slice(None)]*3
            idx[i] = edge
            density[tuple(idx)] = 0.
    return np.clip(density-.26,0.,1.)


def bake():
    import openvdb
    # Use Blender's OpenVDB implementation, then export the very same
    # voxel values in texture memory order (X contiguous) for the player.
    data = np.rint(cumulus()*255.).astype(np.uint8)
    grid = openvdb.FloatGrid()
    grid.name = 'density'
    grid.gridClass = openvdb.GridClass.FOG_VOLUME
    grid.transform = openvdb.createLinearTransform(voxelSize=STEP)
    grid.copyFromArray(data.astype(np.float32)/255.)
    VDB.parent.mkdir(exist_ok=True,parents=True)
    openvdb.write(str(VDB), grids=[grid])
    data.transpose(2,1,0).tofile(GRID)
    print('Cumulus voxels', grid.activeVoxelCount(), 'of', data.size)


def animate(shelf, frames):
    """Advect the actual fog grid past the camera, including its reflection."""
    import bpy
    from stagecraft import rig, knob, smooth
    from optics import Graph
    volume = bpy.data.volumes.new(VDB.stem)
    volume.filepath = str(VDB)
    volume.grids.load()
    if not volume.grids.get('density'):
        raise RuntimeError('Build Evening cumulus.vdb with cloudbank.py before assembly')
    obj = rig(shelf, 'Cumulus rolling east', volume)
    for row in frames:
        obj.location = (ORIGIN[0]+TRAVEL*row['wind'], ORIGIN[1], ORIGIN[2])
        obj.keyframe_insert(data_path='location', frame=row['f'])
    g = Graph('Evening · single scattering and sky fill')
    surface = g.end.inputs['Surface']
    g.tree.links.remove(surface.links[0])
    body = g.node('VolumePrincipled', 'Backlit water droplets')
    body.inputs['Density'].default_value = .36
    body.inputs['Density Attribute'].default_value = 'density'
    body.inputs['Color'].default_value = (.97,.89,.8,1.)
    body.inputs['Anisotropy'].default_value = .46
    fill = knob(g.tree, 'Blue skylight', frames,
                lambda f:.0006+.009*smooth(-.14,.085,f['elevation']))
    density = g.node('Attribute', attribute_name='density').outputs['Fac']
    g.link(g.math('MULTIPLY',density,fill),body.inputs['Emission Strength'])
    body.inputs['Emission Color'].default_value = (.49,.43,.87,1.)
    g.link(body.outputs[0],g.end.inputs['Volume'])
    volume.materials.append(g.finish())
    return obj


if __name__ == '__main__':
    bake()
