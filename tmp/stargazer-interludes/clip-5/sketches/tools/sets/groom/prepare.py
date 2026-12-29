"""Produce one shared 3D groom in cast space, plus a lighter live sampling."""
from pathlib import Path
import json
import sys
import numpy as np

from growth import ROOT, IDENTITIES, Skull, grow
from sculpt import Skin, finish, root_shadow
from hardware import FINISHES, Part, equipment
from conform import conform


OUT = ROOT/'sketches/assets/clip5/groom'
# The hair near the face gets more samples than the interior of a heavy knot.
# name -> live strands per group, live points per strand, hero strand fraction.
SAMPLES = {
    'Hairline': (2890,10,.79), 'Behind ears': (860,12,.83), 'Beard': (2010,5,.96),
    'Crest': (2830,22,.89), 'Temple fade': (3500,4,.52), 'Under lip': (357,5,.97),
    'Fine hair': (810,17,.99), 'Parting': (3290,23,.92), 'Face tendrils': (365,22,.95),
    'Sweep': (2880,14,.57), 'Twist': (1980,29,.76), 'Silk': (810,25,.96),
    'Chignon': (780,27,.44), 'Loops': (1740,31,.54),
    'Underlayer': (870,9,.62), 'Ringlets': (1240,51,.85),
    'Waves': (5060,20,.65), 'Coils': (4530,15,.48), 'Fade': (3900,4,.47),
    'Flyaways': (252,16,.91), 'Halo': (391,26,.98),
    'Tendrils': (362,17,.85), 'Fringe': (405,12,.96),
    'Brows': (820,5,1.), 'Stubble': (1950,3,1.), 'Jaw': (2350,4,.88),
    'Chin': (930,5,.99), 'Sideburns': (1100,5,.94), 'Moustache': (790,5,1.),
}
# Linear values remain the same in the offline and live renderers.
PIGMENT = {
    'sophia': (.0134,.0091,.0088), 'mara': (.0081,.0065,.0061),
    'malik': (.0084,.0075,.0067), 'captain': (.0153,.0147,.0154)
}


class Packet:
    """Store all points to within four microns on each side of their true position."""
    step = .5 / 65535

    def __init__(self, head, live):
        self.live = live
        self.bin = bytearray()
        self.origin = head.origin - .25
        self.locks = []
        self.parts = []
        self.meta = dict(key=head.key, keyColor=PIGMENT[head.key], live=live,
                         origin=self.origin.tolist(), step=self.step, locks=self.locks,
                         hardware=self.parts, finishes=FINISHES)

    def array(self, values, fmt):
        loc = len(self.bin)
        self.bin.extend(np.asarray(values,dtype=fmt).tobytes())
        self.bin.extend(bytes((-len(self.bin))%4))
        return loc

    def points(self, coords):
        scaled = np.round((coords-self.origin)/self.step)
        if not np.isfinite(scaled).all() or scaled.min()<0 or scaled.max()>65535:
            raise ValueError('Groom extends beyond the neutral head volume')
        return self.array(scaled,'<u2')

    def attachment(self, rec, anchor, n):
        if anchor is None:
            return
        ids,weights = anchor
        rec['surface'] = self.array(ids[:n],'<u2')
        rec['weights'] = self.array(np.round(65535*weights[:n,:2]),'<u2')

    def part(self, mesh, anchor):
        if len(mesh.vertices)>65535:
            raise ValueError('Split gear into smaller pieces before packing')
        self.parts.append(dict(name=mesh.name, finish=mesh.finish, smooth=mesh.smooth,
                               xyz=self.points(mesh.vertices), n=len(mesh.vertices),
                               index=self.array(mesh.faces,'<u2'), count=mesh.faces.size))

        self.attachment(self.parts[-1],anchor,1)

    def lock(self, lock, anchor):
        n,m = lock.points.shape[:2]
        count,steps,share = SAMPLES[lock.name]
        if self.live:
            n = min(n,count)
        ix = np.linspace(0,m-1,min(m,steps) if self.live else m).round().astype(int)
        rec = dict(name=lock.name,n=n,m=len(ix),radius=lock.radius[ix].tolist(),
                   xyz=self.points(lock.points[:n,ix,:]),share=1 if self.live else share)
        if lock.silver is not None:
            rec['grey'] = self.array(np.round(255*lock.silver[:n,ix]),'u1')
        self.attachment(rec,anchor,n)
        self.locks.append(rec)

    def write(self):
        OUT.mkdir(parents=True,exist_ok=True)
        stem = self.meta['key'] + ('-live' if self.live else '')
        (OUT/(stem+'.bin')).write_bytes(self.bin)
        (OUT/(stem+'.json')).write_text(json.dumps(self.meta,indent=1,allow_nan=False)+'\n')
        print(stem, sum(l['n'] for l in self.locks), 'strands,',
              sum(l['n']*l['m'] for l in self.locks),'points,',
              len(self.parts),'components,',len(self.bin),'bytes',flush=True)


def bake(key):
    head = Skull(key)
    skin = Skin(head)
    locks = list(finish(head,grow(head),skin))
    # Preserve a representative sample of *every* lock as the LOD gets lighter.
    rng = np.random.default_rng(2971)
    for group in locks:
        order = rng.permutation(len(group.points))
        group.points = group.points[order]
        if group.silver is not None:
            group.silver = group.silver[order]
    parts = [Part('Undercoat','Hair',*root_shadow(head,locks)),*equipment(key,skin)]
    anchored = {'Beard','Under lip','Brows','Stubble','Jaw','Chin','Moustache','Sideburns'}
    bind = {lock.name:skin.bind(lock.points[:,0]) for lock in locks if lock.name in anchored}
    for mesh in parts:
        if mesh.name=='Nose stud':
            bind[mesh.name] = skin.bind(mesh.vertices.mean(axis=0,keepdims=True))
    conform(head,locks,parts,bind)
    for live in (True,False):
        block = Packet(head,live)
        for mesh in parts:
            block.part(mesh,bind.get(mesh.name))
        for group in locks:
            block.lock(group,bind.get(group.name))
        block.write()


if __name__=='__main__':
    for key in sys.argv[1:] or IDENTITIES:
        bake(key)
