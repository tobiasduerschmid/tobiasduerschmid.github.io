"""What carries the glass in the lantern: the stand of the great plate, the rack of the archive, and the calculating instrument. A weak current has grown them on frames of wire, so nothing is screwed together:
limbs flow into each other like bone, thick where they carry and thin where they only hold.   blend.sh light glass_grown.py

Metres, in the film's frame (y up, z towards us). The numbers of the instrument are those of js/glass-machine.mjs, which hangs glass, fibres and gates into it."""
import math

import bpy
import numpy as np

from glass_kit import SURFACES, dress
from pack import pack

SURFACES['bright'] = ((.52, .33, .15), .28, 1., .2, 0.); SURFACES['pale'] = ((.62, .55, .45), .35, 0., 0., 0.); SURFACES['grown'] = ((.120, .078, .040), .40, 1., 1., 1.)
bpy.ops.wm.read_factory_settings(use_empty=True); tau = 2*math.pi


def smooth(points, many=14):
    p = np.asarray(points, float); p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]]); out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]): t = np.linspace(0, 1, many, endpoint=False)[:, None]; out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t**2+(3*b-a-3*c+d)*t**3))
    return np.vstack(out+[p[-2:-1]])

def grown(name, limbs, fine=.0032, most=60000):
    """LIMBS are lists of (x, y, z, thickness). All of them become one skin that closes over every joint. A ring simply ends where it begins."""
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1.; c.bevel_resolution = 5; c.use_fill_caps = True
    for limb in limbs:
        limb = np.asarray(limb, float); s = c.splines.new('POLY'); s.points.add(len(limb)-1); s.points.foreach_set('co', np.c_[limb[:, 0], -limb[:, 2], limb[:, 1], np.ones(len(limb))].astype('f4').ravel()); s.points.foreach_set('radius', limb[:, 3].astype('f4'))
    ob = bpy.data.objects.new(name, c); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.convert(target='MESH')
    for kind, settings in (('REMESH', dict(mode='VOXEL', voxel_size=fine)), ('SMOOTH', dict(iterations=9, factor=.5)), ('DECIMATE', {}), ('TRIANGULATE', {})):
        m = ob.modifiers.new(kind, kind); [setattr(m, k, v) for k, v in settings.items()]
        if kind == 'DECIMATE': m.ratio = min(1., most/max(1, 2*len(ob.data.polygons)))
        bpy.ops.object.modifier_apply(modifier=m.name)
    me = ob.data; me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.clear(); me.materials.append(bpy.data.materials.get('grown') or bpy.data.materials.new('grown'))
    if not me.uv_layers: me.uv_layers.new(name='uv')
    ob.select_set(False); return ob

def ring(middle, across, up, a, b, w, many=72): t = np.linspace(0, tau, many+1); m, x, y = (np.asarray(v, float) for v in (middle, across, up)); return np.c_[m+(a*np.cos(t))[:, None]*x+(b*np.sin(t))[:, None]*y, np.full(many+1, w)]
def rose(middle, r, w, petals=6):
    """A hub like a rose window: a rim, a small eye and petals between them."""
    m, x, y = np.asarray(middle, float), np.array([1., 0, 0]), np.array([0, 1., 0]); out = [ring(m, x, y, r, r, w), ring(m, x, y, r*.34, r*.34, w*.75, 30)]
    return out+[np.array([[*(m+(r*q)*(math.cos(t)*x+math.sin(t)*y)), w*(.62 if q == .6 else .9)] for q in (.34, .6, 1.)]) for t in np.arange(petals)*tau/petals]


def stand():
    """Two horns that rise from one root and hold a plate of 1.04 x .58 m at its lower corners and sides."""
    limbs = rose((0, -.47, -.045), .082, .012)
    for s in (-1, 1):
        limbs.append(smooth([(0, -.78, -.05, .050), (s*.16, -.60, -.05, .034), (s*.40, -.44, -.03, .024), (s*.555, -.27, -.005, .021), (s*.560, -.06, 0, .014), (s*.552, .13, .004, .009), (s*.535, .20, .008, .004)]))
        limbs.append(smooth([(s*.05, -.70, -.05, .030), (s*.12, -.46, -.04, .018), (s*.20, -.322, -.012, .016), (s*.30, -.314, 0, .014), (s*.46, -.314, 0, .014), (s*.545, -.285, 0, .016)])); limbs.append(smooth([(s*.20, -.322, -.012, .014), (s*.09, -.345, -.01, .010), (0, -.352, -.01, .010)]))
        for z in (-.034, .034): limbs.append(smooth([(s*.40, -.316, 0, .013), (s*.39, -.304, z*.8, .010), (s*.385, -.278, z, .0065), (s*.383, -.262, z*.98, .003)])); limbs.append(smooth([(s*.556, -.02, 0, .012), (s*.545, .0, z*.85, .008), (s*.520, .012, z, .0055), (s*.505, .016, z, .003)]))
        limbs.append(smooth([(s*.30, -.52, -.04, .016), (s*.31, -.42, -.03, .010), (s*.30, -.32, 0, .012)]))
    return grown('stand', limbs, .0028, 19000)

def rack():
    """A shelf with places for plates of 300 mm. Between the places stand slender ribs that part into arches behind them."""
    limbs, step = [], .345; xs = [step*(i-3.5) for i in range(8)]
    for y, z, w in ((-.170, .030, .013), (-.170, -.040, .013), (-.182, -.005, .018)): limbs.append(smooth([(x, y+.003*math.sin(i*2.1), z, w) for i, x in enumerate(np.linspace(-1.45, 1.45, 24))], 5))
    for i, x in enumerate(xs):
        limbs.append(smooth([(x, -.62, -.06, .030), (x, -.36, -.05, .020), (x, -.182, -.02, .020), (x, -.06, -.052, .011), (x, .10, -.058, .009), (x, .30, -.055, .011), (x, .62, -.05, .018)])); limbs.append(smooth([(x, -.180, 0, .014), (x, -.152, .034, .010), (x, -.118, .036, .006), (x, -.095, .030, .003)]))
        if i < 7:
            m = x+step/2
            limbs.append(smooth([(x, .06, -.057, .008), (x+.05, .185, -.058, .007), (m, .245, -.058, .008), (x+step-.05, .185, -.058, .007), (x+step, .06, -.057, .008)])); limbs.append(smooth([(x, -.62, -.06, .020), (x+.06, -.38, -.05, .010), (m, -.285, -.04, .010), (x+step-.06, -.38, -.05, .010), (x+step, -.62, -.06, .020)])); limbs.append([(m, -.285, -.04, .009), (m, -.23, -.02, .008), (m, -.18, 0, .010)])
    limbs.append(smooth([(x, .62, -.05, .020) for x in np.linspace(-1.5, 1.5, 12)], 4)); return grown('rack', limbs, .0036, 26000)

def machine():
    """Two frames that open towards us like a book, and behind them the ribs that carry the gates of the fibres."""
    limbs, half, turn, out = rose((0, .345, -.47), .052, .0075), .235, .62, .43; u = np.array([0, 1., 0]); q = half+.030
    for s in (-1, 1):
        back = -np.array([-s*math.sin(turn), 0, math.cos(turn)]); a = np.array([math.cos(turn), 0, s*math.sin(turn)]); m = np.array([s*out, .02, 0]); t = np.linspace(0, tau, 97)
        # A square that is nearly a circle, thicker at its corners, where the ribs leave it.
        r = (np.abs(np.cos(t))**5+np.abs(np.sin(t))**5)**(-1/5)*q; limbs.append(np.c_[m+(r*np.cos(t))[:, None]*a+(r*np.sin(t))[:, None]*u, .0125+.006*np.abs(np.sin(2*t))**3])
        for c in (-1, 1):
            for d in (-1, 1): p = m+c*q*.90*a+d*q*.90*u; limbs.append(smooth([(*p, .015), (*(p+back*.12+d*.02*u), .012), (s*.27, p[1]*1.06, -.36+.03*c*s, .011), (0, p[1]*1.05, -.47+.05*c*s, .012)]))
        limbs.append(smooth([(*(m-q*u), .017), (s*.34, -.36, -.07, .021), (s*.17, -.50, -.15, .028), (0, -.66, -.18, .044)])); limbs.append(smooth([(*(m-q*u*.96-a*s*.14), .012), (s*.40, -.34, -.10, .010), (s*.17, -.50, -.15, .016)])); limbs.append(smooth([(s*.17, -.50, -.15, .018), (s*.15, -.36, -.36, .014), (0, -.29, -.47, .015)]))
    limbs.append(smooth([(0, -.62, -.18, .050), (0, -.80, -.18, .060), (0, -1.1, -.18, .05)])); limbs.append(smooth([(0, -.60, -.18, .03), (0, -.45, -.36, .018), (0, -.29, -.47, .016)]))
    for x, z in ((-.20, -.385), (0, -.47), (.20, -.385)): limbs.append(ring((x, .02, z), (0 if x == 0 else -math.copysign(math.sin(.75), x), 0, 1 if x == 0 else math.cos(.75)), u, .205, .282, .0085))
    return grown('machine', limbs, .0030, 27000)

if __name__ == '__main__':
    parts = dict(stand=stand(), rack=rack(), machine=machine())
    for ob in parts.values(): dress(ob, reach=.10, rays=24)
    pack('glass-grown', parts)
