"""A physical corneal window and recessed iris on each original skinned globe."""
from typing import NamedTuple

import bpy
import numpy as np

from coordinates import layer, scalar, triangles
from optics import Graph
from portrait_uv import smooth
from tissue_nodes import range_weight, scalar_field


class EyeProfile(NamedTuple):
    radius: float
    curvature: float
    pigment: tuple
    pupil: float
    phase: float
    roughness: float

    def phase_at(self, center):
        return self.phase+.731*np.sign(center[0])


# Measured in the native portraits. Radius and curvature are in mm. The
# pupil is a radius fraction under full light, pigment is linear reflectance.
# Cycles refracts the actual globe, so screen-space radii differ from GLSL.
IRIS = {
    'sophia': EyeProfile(5.790, 16.02, (.030, .014, .011), .298, 1.73, .07392),
    'mara': EyeProfile(5.781, 15.67, (.071, .029, .012), .283, 3.92, .081),
    'malik': EyeProfile(6.212, 15.9, (.060, .021, .007), .259, 5.14, .078),
    'captain': EyeProfile(5.799, 15.64, (.047, .020, .008), .275, 2.47, .07),
}


def radial(g, axis):
    length = g.node('VectorMath', 'Distance from the visual axis', operation='LENGTH')
    g.link(axis, length.inputs[0])
    return length.outputs['Value']


def episclera(g, xy, radius):
    """Two fine vessels taper and branch on the moving white of the eye."""
    x, y, _ = g.separate(xy)
    phase = scalar_field(g, 'Ocular phase')
    side = g.math('MULTIPLY', 1.41, g.math('SIGN', x))
    phase = g.math('ADD', phase, side)
    u = g.math('ABSOLUTE', x)
    t = range_weight(g, u, 2.16, 1.02, 'Inward course')
    spread = g.math('MULTIPLY', .128, range_weight(g, t, .23, .92, 'Bifurcation'))
    bend = g.math('ADD', phase, g.math('MULTIPLY', 3.8, t))
    curve = g.math('MULTIPLY', .065, g.math('SINE', bend))
    fine = g.math('SUBTRACT', g.noise(xy, 8.2, label='Small variations'), .5)
    curved = g.math('SUBTRACT', y, g.math('ADD', curve, g.math('MULTIPLY', .082, fine)))
    first = g.math('ADD', .083, g.math('MULTIPLY', .124, g.math('COSINE', phase)))
    second = g.math('ADD', -.307, g.math('MULTIPLY', .078, g.math('SINE', phase)))
    root = g.math('SUBTRACT', curved, first)
    branch = g.math('SUBTRACT', root, spread)
    other = g.math('SUBTRACT', curved, second)
    near = g.math('MINIMUM', g.math('ABSOLUTE', root), g.math('ABSOLUTE', other))
    distance = g.math('MINIMUM', near, g.math('MULTIPLY', 1.68, g.math('ABSOLUTE', branch)))
    strand = range_weight(g, distance, .014, .001, 'Translucent vessel')
    return g.math('MULTIPLY', strand, range_weight(g, radius, 1.04, 1.66, 'Taper'))


def globe_surface(key):
    g = Graph(key.title()+' · Cornea and sclera')
    xy = g.uv('Cornea')
    radius = radial(g, xy)
    edge = range_weight(g, radius, 1.08, 2.17, 'Vascular corners')
    web = g.noise(xy, 5.3, detail=3., rough=.59, label='Capillaries')
    tint = g.mix((.204, .170, .176), (.158, .076, .069), edge)
    vessel = episclera(g, xy, radius)
    tint = g.mix(tint, (.91, .68, .69), vessel, 'MULTIPLY', 'Vessel absorption')
    # Trace the moving folds of the tarsal plate, including the shadow behind
    # the tear duct. The local test excludes the hair, lamp and clothing.
    fold = g.node('AmbientOcclusion', 'Contact with the lids', samples=8, only_local=True)
    g.link(.0072, fold.inputs['Distance'])
    contact = g.math('ADD', .246, g.math('MULTIPLY', .754, fold.outputs['AO']))
    near = range_weight(g, radius, .977, 1.39, 'Scleral transition')
    tint = g.scale(tint, g.math('ADD', .49, g.math('MULTIPLY', .51, near)))
    tissue = g.scale(tint, g.math('ADD', .85, g.math('MULTIPLY', .22, web)))
    g.set('Base Color', g.scale(tissue, contact))
    g.set('Subsurface Weight', .22)
    g.set('Subsurface Scale', .00067)
    g.set('Specular IOR Level', .23)
    g.set('Roughness', .39)
    g.set('Coat Weight', g.math('ADD', .56, g.math('MULTIPLY', .44, contact)))
    g.set('Coat IOR', 1.376)
    g.set('Coat Roughness', .096)
    clear = g.node('BsdfGlass', 'Refracting anterior surface')
    g.link(IRIS[key].roughness, clear.inputs['Roughness'])
    attenuation = g.math('ADD', .481, g.math('MULTIPLY', .519, contact))
    g.link(g.scale((.991, .997, 1.), attenuation), clear.inputs['Color'])
    g.link(1.376, clear.inputs['IOR'])
    # Allow the key and fill to reach the iris without sampling caustics.
    light = g.node('LightPath', 'Indirect light')
    shadow = g.node('MixShader', 'Transmit shadow rays')
    g.link(light.outputs['Is Shadow Ray'], shadow.inputs[0])
    g.link(clear.outputs[0], shadow.inputs[1])
    incoming = g.node('BsdfTransparent','Light entering the chamber')
    g.link((.935, .934, .927), incoming.inputs['Color'])
    g.link(incoming.outputs[0], shadow.inputs[2])
    front = g.node('Attribute', 'Anterior hemisphere', attribute_name='Anterior').outputs['Fac']
    limbus = range_weight(g, radius, 1.092, .966, 'Limbus')
    wet = g.node('MixShader', 'Continuous wet surface')
    g.link(g.math('MULTIPLY', front, limbus), wet.inputs[0])
    g.link(g.coat.outputs[0], wet.inputs[1])
    g.link(shadow.outputs[0], wet.inputs[2])
    g.link(wet.outputs[0], g.end.inputs[0])
    return g.finish()


def iris_tissue(key):
    g = Graph(key.title()+' · Iris stroma')
    eye = IRIS[key]
    xy = g.uv('Pupil')
    radius = radial(g, xy)
    direction = g.node('VectorMath', 'Radial direction', operation='NORMALIZE')
    g.link(xy, direction.inputs[0])
    thread = g.node('CombineXYZ', 'Long fibres')
    x, y, _ = g.separate(direction.outputs[0])
    g.link(x, thread.inputs['X'])
    g.link(y, thread.inputs['Y'])
    phase = scalar_field(g, 'Ocular phase')
    g.link(g.math('ADD', phase, g.math('MULTIPLY', radius, .103)), thread.inputs['Z'])
    fibres = g.noise(thread.outputs[0], 32., detail=2.6, rough=.52, label='Stromal fibres')
    stroma = scalar_field(g, 'Stroma')
    striae = g.math('MULTIPLY', fibres, stroma)
    pigment = g.scale(eye.pigment, g.math('ADD', .047, g.math('MULTIPLY', striae, 1.27)))
    rim = range_weight(g, radius, eye.pupil+.569*(1.-eye.pupil), .963, 'Outer pigment')
    tissue = g.mix(pigment, (.0028, .0017, .0012), rim)
    aperture = range_weight(g, radius, eye.pupil-.023, eye.pupil+.027, 'Pupil edge')
    g.set('Base Color', g.mix((.00086, .00052, .00034), tissue, aperture))
    g.set('Roughness', .71)
    g.set('IOR', 1.12)
    g.set('Specular IOR Level', .019)
    g.set('Normal', g.bump(striae, .000036, .42))
    return g.finish()


def adaptation(obj, points):
    """Both apertures follow the same broad ambient exposure as the player."""
    obj.shape_key_add(name='Basis')
    key = obj.shape_key_add(name='Dim adaptation')
    key.data.foreach_set('co', np.ascontiguousarray(points.ravel(), dtype=np.float32))
    key.value = 0.
    driver = key.driver_add('value').driver
    driver.type = 'SCRIPTED'
    control = driver.variables.new()
    control.name = 'ambient'
    # A standalone collection is built before the bench installs its world.
    # Refer to the receiving scene so the portrait world stays behind.
    control.type = 'CONTEXT_PROP'
    target = control.targets[0]
    target.context_property = 'ACTIVE_SCENE'
    target.data_path = 'world.node_tree.nodes["Background"].inputs["Strength"].default_value'
    target.use_fallback_value = True
    target.fallback_value = .289
    driver.expression = 'smoothstep(0, 1, (.319-ambient)/.146)'


def attachment_faces(shape):
    """Use one central vertex to close the dark pupil without a pinhole."""
    rows = 1 + np.arange(np.prod(shape)).reshape(shape)
    a, b = rows[:-1].ravel(), rows[1:].ravel()
    c, d = np.roll(rows[1:], -1, 1).ravel(), np.roll(rows[:-1], -1, 1).ravel()
    center = np.zeros(shape[1], dtype=int)
    cap = np.c_[center, rows[0], np.roll(rows[0], -1)]
    return np.vstack((cap, np.c_[a,b,c], np.c_[a,c,d]))


def annulus(pupil, phase):
    """Concentric bundles curve around pits in the raised collarette."""
    segments = 256
    radii = np.r_[.14, np.linspace(pupil-.081, pupil+.035, 8),
                  np.linspace(pupil+.056, .91, 28), np.linspace(.931, 1.245, 9)]
    angle = np.arange(segments)*(2*np.pi/segments)
    s, theta = np.meshgrid(radii, angle, indexing='ij')
    t = np.clip((s-pupil)/(1.-pupil), 0., 1.)
    chamber = .55*np.sin(9*theta+phase)+.31*np.sin(13*theta+1.8*t-phase)
    tract = .54*np.sin(37*theta+phase+3.2*chamber)+.36*np.cos(63*theta-phase-2.9*t)
    collar = np.exp(-176.*(t-.288-.068*chamber-.037*tract)**2)
    crypts = smooth(.264, .632, chamber-.19*tract)*smooth(.09, .36, t)*smooth(.82, .59, t)
    stroma = .796+.242*tract+.121*chamber+.191*collar-.31*crypts
    height = .061*collar+.021*tract-.084*crypts
    recess = .54*smooth(pupil+.009, pupil-.074, s)+1.49*smooth(.88, 1.245, s)
    relief = height*smooth(0., .06, t)*smooth(.99, .64, t)-recess
    # The pigmented rim has a slight frill retained by both pupil sizes.
    frill = .011*tract*np.exp(-((s-pupil)/.052)**2)
    travel = .072*np.minimum(s/pupil, 1.-t)
    axis = np.c_[np.cos(theta).ravel(),np.sin(theta).ravel()]
    uv = np.vstack(([0.,0.], (s+frill).reshape(-1,1)*axis))
    excursion = np.vstack(([0.,0.], travel.reshape(-1,1)*axis))
    return uv, excursion, np.r_[-.54,relief.ravel()], np.r_[0.,stroma.ravel()], attachment_faces(s.shape)


def diaphragm(member, eye, center, profile, depth, material):
    """A changing pupil compresses the iris against its fixed outer insertion."""
    phase = profile.phase_at(center)
    uv, travel, relief, stroma, faces = annulus(profile.pupil, phase)
    points = np.tile(center, (len(uv),1))
    points[:, [0,2]] += uv*profile.radius
    points[:,1] -= depth+relief
    points[:,2] += .05*profile.radius/5.895
    name = member.key.title()+' · '+eye.name+' · Iris'
    mesh = triangles(name, points*.001, faces)
    layer(mesh, 'Pupil', uv, faces)
    scalar(mesh, 'Stroma', stroma)
    scalar(mesh, 'Ocular phase', np.full(len(points), phase))
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    member.group.objects.link(obj)
    obj.vertex_groups.new(name=eye.name).add(list(range(len(points))), 1., 'REPLACE')
    obj.parent = member.rig
    obj.modifiers.new('Ocular movement', 'ARMATURE').object = member.rig
    points[:, [0,2]] += travel*profile.radius
    adaptation(obj, points*.001)
    obj['Iris position, mm'] = float(depth)
    return obj


def install_eyes(member, data, eyes):
    mesh = member.head.data
    points = data['head_v']*1000.
    profile = IRIS[member.key]
    radius = profile.radius
    uv = np.zeros((len(points), 2))
    front = np.zeros(len(points))
    phase = np.zeros(len(points))
    stroma = iris_tissue(member.key)
    for center, slot, eye in zip(eyes, (4,3), member.eyes[::-1]):
        indices = np.unique(data['head_tri'][data['head_mat']==slot])
        q = points[indices]-center
        uv[indices] = q[:, [0,2]]/radius
        front[indices] = smooth(4., 9., -q[:,1])
        phase[indices] = profile.phase_at(center)
        ring = abs(np.linalg.norm(uv[indices],axis=1)-1.) < .115
        shoulder = np.percentile(-q[ring & (q[:,1]<0.),1], 10.)
        # The analytic window measures depth in a common 5.895 mm iris.
        gap = 56.55/profile.curvature*(radius/5.895)
        depth = min(-q[:,1].min()-gap, shoulder-.47)
        diaphragm(member, eye, center, profile, depth, stroma)
    layer(mesh, 'Cornea', uv, data['head_tri'])
    scalar(mesh, 'Anterior', front)
    scalar(mesh, 'Ocular phase', phase)
    mesh.materials[3] = mesh.materials[4] = globe_surface(member.key)
