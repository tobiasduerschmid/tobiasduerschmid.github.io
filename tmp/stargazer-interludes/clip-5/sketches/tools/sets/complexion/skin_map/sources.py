"""What the bake reads besides the mesh: the paintings, the old light calibration, the groom, and the per-person table."""
import sys
import json, re
from pathlib import Path
import numpy as np
from PIL import Image
from geometry import CLIP, FACES

GROOM = CLIP/'sketches/assets/clip5/groom'
JS = CLIP/'sketches/js'

SOURCES = CLIP/'film/assets/faces/sources'

# Everything that differs between the four people. Chart positions are (u, row) with row = 1 - v, as parts of the map.
#   scalp:  how much light the skin under the hair keeps (hair colour and density decide)
#   soot:   a mark that is a layer of its own: the painting with it, the same painting without it, their camera, and where it lies
#           (centre u, centre row, radius u, radius row). The base skin never has it; <key>-skin-soot.png puts it back.
PEOPLE = {
    'sophia':  {'scalp': (.34, .30, .29)},
    'mara':    {'scalp': (.30, .28, .27),
                'soot': {'worn': 'engineer-master.png', 'clean': 'clean/mara-front-clean.png', 'view': 'front', 'zone': (.325, .475, .075, .08)}},
    'malik':   {'scalp': (.36, .34, .33)},
    'captain': {'scalp': (.9, .88, .87)},
}

# The paintings each map is baked from. Add a line to use another painting.
#   view:  whose camera. 'front' and 'turn' are the two calibrated ones (the per-point places stored in faces/<key>.bin)
#   even:  evenly lit, so it may give the broad tone and the middle band; a painting with a hard key and rims gives only the finest band
#   sharp: how much finer it resolves the face than a 1254 px painting does
#   worn:  it shows gear and marks that the base skin must not have; those places are left to the other paintings
#   side:  a painted side view. It has no calibrated light: the bake fits one against the tone the front painting gave, then uses the
#          painting only where the front one is blind (cheek, jaw, temple, side of the neck). The side paintings disagree with the front
#          ones in heights (form builder, 29 Dec), so `ears=False` keeps the ear and the skin around it out (the Captain's and Malik's
#          painted ears sit about 10 mm too high).
PAINTINGS = {
    'sophia':  [dict(file='clean/sophia-front-clean.png', view='front', even=True, sharp=1.),
                dict(file='clean/sophia-three-quarter-clean.png', view='turn', even=False, sharp=1.),
                dict(file='sophia-turn.png', view='turn', even=False, sharp=2.3, worn=True),
                dict(file='side/sophia-facing-left.png', view='left', even=True, sharp=1., side=True, ears=True),
                dict(file='side/sophia-facing-right-clean.png', view='right', even=True, sharp=1., side=True, ears=True)],
    'mara':    [dict(file='clean/mara-front-clean.png', view='front', even=True, sharp=1.),
                dict(file='clean/mara-three-quarter-clean.png', view='turn', even=False, sharp=1.),
                dict(file='mara-turn.png', view='turn', even=False, sharp=2.3, worn=True),
                dict(file='side/mara-facing-left.png', view='left', even=True, sharp=1., side=True, ears=True),
                dict(file='side/mara-facing-right-clean.png', view='right', even=True, sharp=1., side=True, ears=True)],
    'malik':   [dict(file='pilot-master.png', view='front', even=True, sharp=1.),
                dict(file='malik-turn.png', view='turn', even=False, sharp=2.3),
                dict(file='side/malik-facing-left.png', view='left', even=True, sharp=1., side=True, ears=False),
                dict(file='side/malik-facing-right.png', view='right', even=True, sharp=1., side=True, ears=False)],
    'captain': [dict(file='captain-master.png', view='front', even=True, sharp=1.),
                dict(file='captain-turn.png', view='turn', even=False, sharp=2.3),
                dict(file='side/captain-facing-left.png', view='left', even=True, sharp=1., side=True, ears=False),
                dict(file='side/captain-facing-right.png', view='right', even=True, sharp=1., side=True, ears=False)],
}


def placement(head, view):
    """Where a calibrated camera saw every head point (u, v upwards), how far the calibration trusts it there, and the rest points it fits.

    'front' and 'turn' are stored per point in faces/<key>.bin and belong to the shape as first fitted. 'left' and 'right' are the side
    paintings' cameras from the form builder (tools/sets/likeness/form.py); they fit the corrected rest shape.
    """
    if view == 'front': return head.front_uv, head.features[:, 0], head.position
    if view == 'turn': return head.turning[:, :2], head.turning[:, 2], head.position
    if view in ('left', 'right'):
        import sys
        sys.path.insert(0, str(CLIP/'sketches/tools/sets/likeness'))
        import form
        points = form.corrected(head.key).astype(np.float64)
        place = form.project(points, form.views(head.key)[view])
        return np.c_[place[:, 0], 1 - place[:, 1]], np.ones(len(points)), points
    raise ValueError(f'No camera named {view}')


def painting(file):
    """Linear screen light of a painting (rows, columns, 3) and its opacity."""
    picture = np.asarray(Image.open(SOURCES/file).convert('RGBA')).astype(np.float32)/255
    rgb = picture[..., :3]
    linear = np.where(rgb <= .04045, rgb/12.92, ((rgb + .055)/1.055)**2.4)
    return linear, picture[..., 3]


LAYERS_IN = np.array([[.90, .05, .05], [.05, .90, .05], [.05, .05, .90]])
LAYERS_OUT = np.array([[1.10404, -.05202, -.05202], [-.05202, 1.10404, -.05202], [-.05202, -.05202, 1.10404]])


def undeveloped(screen):
    """The film curve backwards (js/light-curve.mjs): which light gives this light of the screen."""
    y = np.clip(screen@np.linalg.inv(LAYERS_OUT).T, 0, .985)
    a, b = 2.51 - 2.43*y, .07 - .59*y
    return np.maximum(((-b + np.sqrt(b*b + .56*a*y))/(2*a))@np.linalg.inv(LAYERS_IN).T/.74, 0)


def calibration(key):
    """Mid tone, the two fitted light fields of the paintings (9 x 3 stops each) and the white point."""
    text = (JS/'film-crew-calibration.mjs').read_text()
    data = json.loads(re.sub(r'(\w+):', r'"\1":', text[text.index('{'):text.rindex('}') + 1]).replace(',\n  }', '\n  }').replace('},\n}', '}\n}'))[key]
    light = (JS/'film-crew-light.mjs').read_text()
    white = re.search(key + r':\[([\d., ]+)\]', light[light.index('const whitePoint'):]).group(1)
    dermal = re.search(key + r':\s*\[([\d., ]+)\]', (JS/'crew/dermis.mjs').read_text()).group(1)
    return {'mid': np.array(data['mid']), 'front': np.array(data['front']), 'turn': np.array(data['turn']),
            'white': np.array([float(x) for x in white.split(',')]), 'dermal': np.array([float(x) for x in dermal.split(',')][:3])}


def stops(normal, field):
    """The fitted studio light of a painting in stops, by rest normal (film-crew-light.mjs, studioStops)."""
    x, y, z = normal[..., 0:1], normal[..., 1:2], normal[..., 2:3]
    return (field[0] + field[1]*x + field[2]*y + field[3]*z + field[4]*x*y + field[5]*y*z + field[6]*x*z
            + field[7]*(x*x - y*y) + field[8]*(3*z*z - 1))


class Groom:
    """Strands and gear of one person in the player's coordinates (metres, y up, z to the front)."""

    def __init__(self, key):
        self.key = key
        self.meta = json.loads((GROOM/f'{key}.json').read_text())
        self.raw = (GROOM/f'{key}.bin').read_bytes()

    def _points(self, offset, count):
        q = np.frombuffer(self.raw, np.uint16, count*3, offset).reshape(-1, 3).astype(np.float64)
        x, y, z = self.meta['origin']; d = self.meta['step']
        return np.stack([x + d*q[:, 0], z + d*q[:, 2], -y - d*q[:, 1]], 1)

    def strands(self, thin=True):
        """(name, points (n, m, 3), grows on the skin itself) for every lock. Locks tied to the surface are brows, beard and down.
        `thin=False` leaves out the lone hairs the hair builder marks as thin (fringe, tendrils, hairs before the hairline): they
        hang over skin but must not darken the scalp or the forehead under them (hair, round 3)."""
        for lock in self.meta['locks']:
            if not thin and lock.get('thin'): continue
            hairs = self._points(lock['xyz'], lock['n']*lock['m']).reshape(lock['n'], lock['m'], 3)
            if 'surface' in lock:
                sys.path.insert(0, str(CLIP/'sketches/tools/sets/likeness')); import form
                hairs = hairs + form.gone_along(self.key, hairs[:, 0])[:, None]      # grown before the head's last correction of shape
            yield lock['name'], hairs, 'surface' in lock

    def gear(self):
        """Points of everything worn on the head (earpiece, headset, studs), without the hair's undercoat."""
        parts = [self._points(p['xyz'], p['n']) for p in self.meta['hardware'] if p['finish'] != 'Hair']
        return np.concatenate(parts) if parts else np.zeros((0, 3))

    def undercoat(self):
        """Points spread over the cap that closes the hair toward the scalp: hair grows everywhere under it."""
        out = []
        for part in self.meta['hardware']:
            if part['finish'] != 'Hair': continue
            p = self._points(part['xyz'], part['n'])
            t = np.frombuffer(self.raw, np.uint16, part['count'], part['index']).reshape(-1, 3)
            for a, b in [(i/8, j/8) for i in range(9) for j in range(9 - i)]:
                out.append(a*p[t[:, 0]] + b*p[t[:, 1]] + (1 - a - b)*p[t[:, 2]])
        return np.concatenate(out) if out else np.zeros((0, 3))
