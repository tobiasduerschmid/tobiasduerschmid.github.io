"""Use the studio's pore topography on the editable Blender control surface.

Store three neutral coordinates and their blending weights per control
point. At shading time sample the field in each plane. The normal of a
posed fold must never change which pore lies on that fold.
"""
from functools import lru_cache
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import bpy
import numpy as np

import dermal_band
import sampled_dermis
from portrait_uv import smooth
from tissue_nodes import scalar_field, range_weight


NAME = 'Tissue • Slopes, depth and melanin'


@lru_cache(maxsize=1)
def lookup():
    here = Path(__file__).resolve()
    modules = here.parents[1]/'lounge'/'modules.mjs'
    cmd = ['node', '--import', modules.as_uri(), here.with_suffix('.mjs'),
           'sophia', 'mara', 'malik', 'captain']
    header, table = subprocess.check_output(cmd).split(b'\n', 1)
    return json.loads(header), table


def packed_table():
    if NAME in bpy.data.images:
        return bpy.data.images[NAME]
    _, table = lookup()
    with TemporaryDirectory() as folder:
        path = Path(folder)/'Follicles.tga'
        path.write_bytes(table)
        image = bpy.data.images.load(str(path))
        image.colorspace_settings.name = 'Non-Color'
        image.alpha_mode = 'CHANNEL_PACKED'
        size = tuple(image.size)
        width = int.from_bytes(table[12:14], 'little')
        if size!=(width,width) or image.channels!=4:
            raise ValueError(f'Unreadable skin lookup {size} with {image.channels} channels')
        image.name = NAME
        image.pack()
        image.filepath = '//textures/Follicles.tga'
        return image


def trunk_response(key):
    info, _ = lookup()
    strength, pigment, flush, _ = info['profiles'][key]
    return np.array([1.042*strength, pigment, 1.09*flush])


def patch(key):
    info, _ = lookup()
    return info['patches'][key]


def contrast(key):
    return dermal_band.contrast(key, tuple(patch(key)['window']))


def edge(point):
    """Confidence falloff outside the two fitted camera projections."""
    x, y, z = point.T
    flank = (1.-smooth(39., 64., abs(x)))*(1.-smooth(20., 65., -z))
    low = smooth(48., 7., y)*smooth(20., -9., z)
    return (1.-(1.-low)*flank)*smooth(104., 75., y)


def address(key, p, normals):
    info, _ = lookup()
    offset = info['profiles'][key][3]
    # The two low-frequency variations that warp the repeat in addressPatch.
    x, y, z = (p*[.078,.056,.071]).T
    a = np.sin(x+offset)*np.cos(y+.63*z)
    b = np.sin(y-.71*offset)*np.cos(.84*x-.91*z)
    coords = p+np.c_[offset+1.26*b, .95*a-offset, 1.71*offset+1.34*(a-b)]
    bias = np.maximum(abs(normals),.001)**4
    bias /= bias.sum(axis=1)[:,None]
    # The site's larger pigment variations are independent of the
    # sinusoidal address warp, and shared between face and body.
    a = dermal_band.grain(coords*.081+offset)
    b = dermal_band.grain(coords[:, [1, 0, 2]]*.073+[81., offset, 73.])
    colour = np.c_[np.full(len(a), .276), .72*a+.17*b, .18*b]
    transfer = np.c_[np.full(len(a), contrast(key)), np.ones(len(a)), .169*b]
    return {'Skin site':coords/info['patchWidthMM']+12., 'Projection':bias,
            'Dermal pigment':colour, 'Skin transfer':transfer}, a


def bind(key, positions, normals, eyes, lip, lid, inside, pinna):
    info, _ = lookup()
    strength, pigment, flush, offset = info['profiles'][key]
    p = (positions-positions[16958])*1000.
    fields, a = address(key, p, normals)
    height = 1000.*(eyes[:,1].mean()-positions[:,1])
    cheek = np.exp(-.7*((.039*(abs(p[:,0])-34.))**2+(.054*(height-30.))**2))
    cheek *= smooth(-.056,.001,positions[:,2]-eyes[:,2].mean())
    nose = (positions-positions[17088])*1000.
    nasal = smooth(22.,9.,np.hypot(abs(nose[:,0])-10.,nose[:,1]))
    nasal *= smooth(-.008,.021,positions[:,2]-eyes[:,2].mean())
    forehead = smooth(7.,31.,-height)*smooth(61.,22.,abs(p[:,0]))
    # Pore scale and the surface oil film are independent of the
    # portrait coverage and continue through the neckline to the wrists.
    temple = smooth(42.,72.,abs(p[:,0]))*smooth(-28.,13.,p[:,1])
    outside = edge(p)
    fields['Dermal pigment'][:,0] = .207*cheek+.24*temple+.14*nasal+.276*outside
    clear = (1.-.91*lip)*(1.-.79*lid)*smooth(.65,.12,inside)
    force = clear*(1.042+.218*nasal-.035*pinna)*strength
    oil = clear*(patch(key)['sample'][3]+.254*nasal+.041*forehead)
    blood = clear*flush*(.44+.71*cheek+.54*nasal+.65*outside)
    fields['Skin transfer'][:, 2] *= clear
    # Offset the coordinates into the positive domain of colour attributes.
    # The vermilion creases fan out from the line of contact. Use a
    # skin-fixed field so that speech stretches the marks with each lip.
    x, height, depth = ((positions-positions[2883])*1000.).T
    arc = x*(1.-.007*abs(height))+.32*a
    folds = np.c_[arc*2.29, height*.264, offset+depth*.043]
    fields['Lip surface'] = folds
    fields['Pore response'] = np.c_[force, pigment*clear, blood]
    return fields, oil


def read_field(g):
    point = g.separate(g.attribute('Skin site'))
    weights = g.separate(g.attribute('Projection'))
    field = []
    for i, projection in enumerate(((1,2),(0,2),(0,1))):
        uv = g.node('CombineXYZ')
        for j, axis in enumerate(projection):
            g.link(point[axis],uv.inputs[j])
        tex = g.node('TexImage','Epidermis • '+'XYZ'[i], image=packed_table())
        g.link(uv.outputs[0],tex.inputs[0])
        height = g.separate(tex.outputs['Color'])[2]
        field.append([g.math('MULTIPLY',axis,weights[i]) for axis in (height,tex.outputs['Alpha'])])

    def combine(values):
        x, y, z = values
        return g.math('ADD',x,g.math('ADD',y,z))

    return tuple(combine(channel) for channel in zip(*field))


def vascular(g, rest):
    # Keep the small vascular structure in the same metric frame as
    # the glands. No extra fill from the camera or direct-light drivers.
    freckles, speckle, mottling = g.separate(g.attribute('Dermal pigment'))
    site = g.node('VectorMath', 'Dermal directions', operation='MULTIPLY')
    g.link(rest, site.inputs[0])
    g.link((.59, .37, .46), site.inputs[1])
    detail = g.noise(site.outputs[0], 1000., detail=1.76, rough=.59, label='Vessels')
    vessels = g.math('SUBTRACT', detail, .5)
    motes = range_weight(g, g.math('ADD', detail, mottling), .712, .916, 'Pigment flecks')
    patch = g.noise(rest, 133., detail=2.8, rough=.62, label='Capillary beds')
    rush = g.math('ADD', speckle, g.math('MULTIPLY', .52, g.math('SUBTRACT', patch, .5)))
    warmth = g.math('ADD', g.math('MULTIPLY', .234, rush), g.math('MULTIPLY', .075, vessels))
    return g.math('MULTIPLY', motes, freckles), warmth, vessels


def complexion(g, key, rest, tissue, wet, normal, *, lips=True):
    """Convert the stored heights back to metres before perturbing the film."""
    height, melanin = read_field(g)
    force, pigment, flush = g.separate(g.attribute('Pore response'))
    stained = g.math('SUBTRACT',melanin,245./255.)
    depth = g.math('SUBTRACT',height,124./255.)
    pits = g.math('MULTIPLY', depth, 255./128.)
    cavity = g.math('ADD',g.math('MULTIPLY',.46,stained),g.math('MULTIPLY',.249,pits))
    variation = g.math('MAXIMUM',-.135,g.math('MINIMUM',.095,cavity))
    motes, warmth, veins = vascular(g, rest)
    variation = g.math('SUBTRACT', variation, g.math('MULTIPLY', .211, motes))
    exposure = g.math('MULTIPLY', variation, pigment)
    reflected = g.scale(tissue, g.math('ADD', 1., exposure))
    intensity = g.math('MULTIPLY',flush,warmth)
    red = g.scale(reflected,intensity)
    red = g.mix(red,(.33,-.36,-.23),1.,'MULTIPLY','Dermal flush')
    toned = g.mix(reflected,red,1.,'ADD','Capillary return')
    oil = g.math('ADD',wet,scalar_field(g,'Local sebum'))
    oil = g.math('ADD', oil, g.math('MULTIPLY', .164, veins))
    oil = g.math('SUBTRACT', oil, g.math('MULTIPLY', .348, pits))
    toned, oil, normal = sampled_dermis.apply(g, key, patch(key)['window'], rest, toned, oil, normal)
    oil = g.math('MAXIMUM', .0, g.math('MINIMUM', .96, oil))
    # One numerical count represents 1/1780 mm. Dry skin has fine pores,
    # the wet vermilion uses radial folds instead of pits.
    texture = g.math('MULTIPLY',depth,force)
    normal = g.bump(texture,255./1780000.,.87,normal)
    if not lips:
        return toned, oil, normal
    score = g.noise(g.attribute('Lip surface'), 1., detail=2., rough=.48, label='Lip furrows')
    furrow = g.math('MULTIPLY',scalar_field(g,'Lips'),g.math('SUBTRACT',score,.5))
    toned = g.scale(toned,g.math('ADD',1.,g.math('MULTIPLY',.21,furrow)))
    normal = g.bump(furrow,.000057,.89,normal)
    return toned, oil, normal
