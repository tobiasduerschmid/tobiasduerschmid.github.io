"""Hair captured from the paintings (`capture/grow.py`) in the form the packer takes.

Only the scalp hair is replaced; what grows on the face comes from the person's style module.
"""
import json
import os

import numpy as np
from scipy.spatial import cKDTree

from base import CLIP
from craft import Lock, Surface, smooth
from facial import Face

STORE = CLIP/'film/assets/groom'
# dye: what a deep mass of hair at the painting's middle tone returns; gain: stops of pigment per painted stop;
# broad: how much of the painting's wide light and dark is pigment; radius and drawn widths in metres.
LOOK = {'captain': dict(flank=.95, roots=.9, root_light=.8, top=1.35, dye=(.0520, .0500, .0475), gain=1.55, broad=.7, radius=(40e-6, 9e-6), drawn=(1., 1.25), live=.62, points=18, deep=2.2),
        'sophia': dict(dye=(.0300, .0218, .0205), gain=1.1, broad=.5, radius=(42e-6, 11e-6), drawn=(1., 1.6), live=.42, points=18, deep=1.8),
        'malik': dict(dye=(.0098, .0086, .0082), gain=1.8, broad=.4, radius=(42e-6, 20e-6), drawn=(1., 1.6), live=.4, points=15, deep=2., master=16, coils=.45, fine=(40e-6, 14e-6)),
        'mara': dict(top=1.6, dye=(.0175, .0115, .0090), gain=1.8, broad=.6, radius=(44e-6, 11e-6), drawn=(1., 1.6), live=.42, points=20, deep=1.9)}

# Hair on the face (`capture/facehairs.py`): colour of a dark and of a white hair, root and tip radius in metres.
FACIAL = {'captain': dict(dark=(.0068, .0058, .0056), brow=(.0052, .0049, .0049), light=(.66, .60, .55)), 'malik': dict(dark=(.0085, .0070, .0062), brow=(.0052, .0046, .0044)),
          'sophia': dict(dark=(.0270, .0200, .0175)), 'mara': dict(dark=(.0095, .0062, .0050), brow=(.0046, .0040, .0038))}
THIN = {'sophia': .8}            # her brow hairs are finer
GAUGE = {'Brows': (33e-6, 5e-6), 'Moustache': (46e-6, 10e-6), 'Under lip': (44e-6, 10e-6), 'Beard': (52e-6, 12e-6), 'Sideburns': (37e-6, 8e-6), 'Stubble': (56e-6, 30e-6)}
ON_FACE = ('Brows', 'Moustache', 'Under lip', 'Beard', 'Sideburns', 'Stubble')

BROWS = {'sophia': ('Eyebrows_M_Thin+Eyebrows_S_FlatThin', (28e-6, 5e-6)), 'mara': ('Eyebrows_M_SlightArch+Eyebrows_M_Thick', (30e-6, 5e-6))}


def blender(p):
    return np.stack((p[..., 0], -p[..., 2], p[..., 1]), -1).astype('f8')


def tone_of(s, look):
    broad = s['broad']
    # The front painting shows silver temples that the side paintings, darker there, take back: stops added beside the forehead.
    q = s['points']-np.median(s['points'][:, -1], 0)*[0, 1, 0]
    az = np.degrees(np.arctan2(np.abs(q[..., 0]), q[..., 2]))
    flank = look.get('flank', 0)*smooth((az-28)/16)*smooth((158-az)/46)
    middle = np.median(broad)
    tone = (look['gain']*s['detail']+look['broad']*np.clip(broad-middle, -1.6, 1.2)*(1-.8*np.clip(s['lamp'], 0, 1))
                   +flank-look['deep']*(1-s['level'][:, None]))
    if look.get('roots'):               # a painted hairline is dark because one sees between the hairs there, not because they are black at the root
        u = np.linspace(0, 1, tone.shape[1])[None]
        tone = tone+(np.median(tone[:, tone.shape[1]//4:], 1, keepdims=True)-tone)*look['roots']*(1-smooth(u/.3))*(s['kind'] != 1)[:, None]
        tone = tone+look.get('root_light', 0)*(1-smooth(u/.35))
    if look.get('top') is not None:     # the painted light of a lock bends over before the packet's limit: above it every hair would have the same tone
        over = np.maximum(tone-look['top']+1, 0)
        tone = np.where(over > 0, look['top']-1+1.2*np.tanh(over/1.2), tone)
    return np.clip(tone+s['grain'][:, None], -3.6, 2.9)


def captured_style(Style, key):
    look = LOOK[key]

    class Captured(Style):
        def locks(self):
            if (STORE/f'{key}-detail.npz').exists():
                return detailed(os.environ.get('DETAIL', f'{key}-detail'))
            s = dict(np.load(STORE/f'{key}-strands.npz'))
            tone, pts = tone_of(s, look), blender(s['points'])
            out = []
            kinds = s['kind'] if 'kind' in s else np.zeros(len(pts), int)
            for kind, name, more in KINDS:
                sel = kinds == kind
                if sel.any():
                    if name == 'Nape':              # these grow out of the neck and move with its skin when the head turns
                        more = (lambda give, roots: lambda look: {**give(look), 'anchor': seat(self.head, roots)})(more, pts[sel][:, 0])
                    out.append(Lock(name, pts[sel], **{**dict(radius=look['radius'], live=look['live'], live_points=look['points'],
                                                              drawn=look['drawn'], tone=tone[sel], dye=look['dye']), **more(look)}))
            shade = cast_shade(self.head, s, pts, kinds)
            return out+shade+self.face()

        drops = tuple(dict.fromkeys(tuple(Style.drops)+ON_FACE+('Jaw', 'Chin', 'Lower beard', 'Fine stubble')))

        def face(self):
            return painted_hairs(key, self.rng)

        def old_face(self):
            if key in BROWS:
                return [Face(self.head, self.rng).epic_brows(*BROWS[key])]
            return super().face() if hasattr(super(), 'face') else super().locks()[:2]       # Malik: brows, stubble

        def solids(self):
            made = STORE/f"{os.environ.get('DETAIL', key+'-detail')}.npz"
            u = np.load(made if made.exists() and 'knot' in np.load(made) else STORE/f'{key}-under.npz')     # the inside of a knot: dark, so that no light shines through between its strands
            return [(blender(u['knot']), u['knot_faces'])] if 'knot' in u else []

        def under(self, p, inside):
            u = np.load(STORE/f'{key}-under.npz')
            i = cKDTree(self.head.v).query(p)[1]
            lift = u['lift'][i].astype('f8')
            if (STORE/f'{key}-detail.npz').exists() and key == 'sophia':        # along the parting one sees the scalp, not the dark layer
                lift = np.where((np.abs(p[:, 0]) < .0045) & (p[:, 1] < -.012), -.003, lift)
            return lift
    return Captured


def detailed(name):
    """The locks of `capture/detail.py` (round 7): one hair per strand, everything about it already decided there."""
    z = np.load(STORE/f'{name}.npz')
    out = []
    for i, about in enumerate(json.loads(str(z['about']))):
        got = {k.split('.', 1)[1]: z[k] for k in z.files if k.startswith(f'{i}.')}
        anchor = (got.pop('tri'), got.pop('w')) if 'tri' in got else None
        out.append(Lock(about['name'], blender(got.pop('points')), tuple(about['radius']), live=1., live_points=99, taper=1e-6, anchor=anchor,
                        dye=tuple(about['dye']), drawn=(1., 1.), thin=about['thin'], **got))
    return out


def seat(head, roots):
    """The skin triangle under every root and the place in it."""
    tri = head.tri[cKDTree(head.v[head.tri].mean(1)).query(roots)[1]]
    a, b, c = np.moveaxis(head.v[tri], 1, 0)
    ab, ac, aq = b-a, c-a, roots-a
    n = np.cross(ab, ac)
    den = np.maximum((n*n).sum(1), 1e-21)
    s, t = (np.cross(aq, ac)*n).sum(1)/den, (np.cross(ab, aq)*n).sum(1)/den
    w = np.clip(np.stack((1-s-t, s, t), 1), 0, 1)
    return tri, w/w.sum(1, keepdims=True)


def cast_shade(head, s, pts, kinds):
    """The soft shadow that lone hairs throw on the skin just under them, in short pieces.

    `Contact shade`: under fringe, tendrils and ringlets, which move with the head while the neck under them turns and
    bends. The packet holds the hair and the skin triangle below it; the player finds the shadow on the moving skin in every
    frame (`film-groom-binding.mjs`). `tone` is the number of hairs, in stops below 14.
    `Rooted shade`: under the hairs that grow on the neck itself; it lies on the skin and moves with it, like those hairs."""
    surface, out = Surface(head), []
    hang = np.flatnonzero((kinds == 3) & s['first'].astype(bool))
    if len(hang) > 420:                             # single hairs lying close together share one shadow
        lone = np.bincount(s['wisp'][kinds == 3].astype(int))[s['wisp'][hang].astype(int)] < 2
        hang = np.concatenate((hang[~lone], hang[lone][::4]))
    if len(hang):
        count = np.bincount(s['wisp'][kinds == 3].astype(int))
        p = pts[hang][:, np.linspace(0, pts.shape[1]-1, 14).round().astype(int)]
        h = surface.foot(p.reshape(-1, 3))[2].reshape(p.shape[:2])
        near = .5*(h[:, 1:]+h[:, :-1])
        hairs = np.repeat(np.clip(count[s['wisp'][hang].astype(int)], 1, 14)[:, None], near.shape[1], 1)
        ok = (near < .024) & (near > -.001) & (np.linalg.norm(np.diff(p, axis=1), axis=-1) < .024)
        a, b = p[:, :-1][ok], p[:, 1:][ok]
        out.append(Lock('Contact shade', np.stack((a, b), 1), (1e-3, 1e-3), live=1., live_points=2, anchor=seat(head, .5*(a+b)),
                        tone=np.repeat(np.log2(hairs[ok]/14)[:, None], 2, 1), dye=(1., 1., 1.), drawn=(1., 1.), thin=True, free=True))
    short = np.flatnonzero(kinds == 5)[::3]
    if len(short):
        p = pts[short][:, np.linspace(0, pts.shape[1]-1, 4).round().astype(int)]
        q, n, h = surface.foot(p.reshape(-1, 3))
        q, h = (q+n*.00012).reshape(p.shape), np.maximum(h, 0).reshape(p.shape[:2])
        mid = .5*(h[:, 1:]+h[:, :-1])
        wide = .0006+.6*mid
        dark = .00015/(2*wide)*(1-np.clip((mid-.003)/.007, 0, 1))
        ok = dark > .02
        a, b = q[:, :-1][ok], q[:, 1:][ok]
        if len(a):
            out.append(Lock('Rooted shade', np.stack((a, b), 1), (1e-3, 1e-3), width=wide[ok]/1e-3, live=1., live_points=2, anchor=seat(head, .5*(a+b)),
                            tone=np.repeat(np.log2(dark[ok])[:, None], 2, 1), dye=(1., 1., 1.), drawn=(1., 1.), thin=True))
    return out


def painted_hairs(key, rng):
    """The hairs traced in the paintings, a lock of dark and a lock of white ones for each part of the face."""
    s = np.load(STORE/f'{key}-facehairs.npz')
    out = []
    for i, name in enumerate(ON_FACE):
        for light in (False, True):
            m = (s['lock'] == i) & (s['light'] == light)
            if not m.any():
                continue
            pts, strong = blender(s['points'][m]), s['tone'][m]
            k, n = len(pts), pts.shape[1]
            rank = np.argsort(np.argsort(strong))/max(k-1, 1)
            # The clearest painted hairs are the thickest and, if white, the whitest; copies lie under them.
            tone = (rank-.6)*(1.1 if light else -.6)-np.where(s['copy'][m], .7 if light else 0., 0.)+rng.normal(0, .22, k)
            if light and name == 'Brows':
                tone = tone-1.6                    # a few pale hairs, not white ones
            if light and name == 'Sideburns':
                tone = tone-1.05                # thin hairs over skin: silver, not white
            along = np.linspace(0, 1, n)
            tone = tone[:, None]-(.9 if light else .1)*(1-along)**2
            out.append(Lock(name, pts, GAUGE[name], width=np.clip((.72+.5*rank)*(.55+.45*s['full'][m]), .35, 1.4)*THIN.get(key, 1.), live=1., live_points=6 if name != 'Stubble' else 4,
                            taper=.45, anchor=(s['tri'][m], s['w'][m]), tone=tone, dye=FACIAL[key]['light' if light else 'brow' if name == 'Brows' and 'brow' in FACIAL[key] else 'dark'], drawn=(1.15, 1.15), thin=True))
    return out


KINDS = ((0, 'Waves', lambda look: dict(master_points=look.get('master', 0))),
         (1, 'Flyaways', lambda look: dict(radius=(30e-6, 8e-6), drawn=(1., 1.15), live=.7, live_points=26, thin=True)),
         (2, 'Fine hair', lambda look: dict(radius=look.get('fine', (27e-6, 5e-6)), drawn=(1., 1.15), live=.8, live_points=10, master_points=min(16, look.get('master', 16)), thin=True)),
         (3, 'Fringe', lambda look: dict(radius=(44e-6, 11e-6), drawn=(1., 1.15), live=1., live_points=22, thin=True)),
         (5, 'Nape', lambda look: dict(radius=(30e-6, 7e-6), drawn=(1.15, 1.15), live=1., live_points=7, master_points=10, thin=True)),
         (4, 'Loops', lambda look: dict(radius=(46e-6, 13e-6), live=look.get('coils', .5), live_points=min(24, look.get('master', 24)), master_points=look.get('master', 0))))
