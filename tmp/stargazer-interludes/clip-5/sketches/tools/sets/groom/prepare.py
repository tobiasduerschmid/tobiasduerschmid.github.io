"""Produce one shared 3D groom in cast space, plus a lighter live sampling."""
import argparse
from pathlib import Path
import json
import numpy as np

from growth import ROOT, IDENTITIES, Skull, grow, Locks
from wisps import escaped
from accents import accents
from clumps import Scalp, comb, respace, tie_back
from shelter import shelter
from sculpt import Skin, finish, root_shadow
from hardware import Part, equipment, finishes
from conform import conform, performance
from pigment import pigment
from facial_fibres import facial_locks, cheek_trim
from forelock import forelock, round_tips
from temple import settle
import pinned
import finishing
from ear_growth import ear_curls
from short_growth import shape_beard
from front_wave import style_crown, taper_nape
from front_wave import first_row, wisps, curl_glints, soften_row


OUT = ROOT/'sketches/assets/clip5/groom'
# The hair near the face gets more samples than the interior of a heavy knot.
# name -> live strands per group, live points per strand, hero strand fraction.
SAMPLES = {
    'Forelock': (1430,14,1.), 'Ear curls': (850,14,1.), 'Crown wisps': (532,39,1.),
    'Lower beard': (2580,6,1.), 'Fine stubble': (2640,3,1.), 'Vellus': (1360,3,1.),
    'Hairline': (2890,10,.79), 'Behind ears': (860,12,.83), 'Beard': (1340,8,.99),
    # The very short temple hairs cover exposed skin above the ear.
    # Keeping more of these short strands costs less than a denser crown.
    'Crest': (3390,24,.89), 'Temple fade': (10900,4,.52), 'Under lip': (357,5,.97),
    'Feather': (797,22,.94),
    'Fine hair': (1360,17,.99), 'Parting': (3290,23,.92), 'Face tendrils': (365,22,.95),
    'Temples': (960,19,.88), 'Loose curls': (1120,31,.96),
    'Sweep': (2880,14,.57), 'Twist': (1980,29,.76), 'Silk': (810,25,.96),
    'Chignon': (780,27,.44), 'Loops': (1740,31,.54), 'Crown': (1070,28,.81),
    'Underlayer': (870,9,.62), 'Ringlets': (1240,51,.85),
    'Waves': (5060,20,.65), 'Coils': (6900,17,.84), 'Fade': (7860,4,.47),
    'Twists': (2140,16,.81),
    # Keep all bends in this sparse layer. Skipping a sample can
    # turn a tight curl back across itself at the lower resolution.
    'Ear sweep': (887,23,.94), 'Nape': (994,23,.96),
    'Wisps': (300,43,1.), 'Flyaways': (252,16,.91), 'Halo': (391,26,.98),
    'Tendrils': (362,17,.85), 'Fringe': (405,12,.96),
    'Brows': (820,5,1.), 'Stubble': (1950,3,1.), 'Jaw': (2350,4,.88),
    'Chin': (930,5,.99), 'Sideburns': (2680,5,.94), 'Moustache': (790,5,1.),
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
                         hardware=self.parts, finishes=finishes(head.key))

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

    def lock(self, lock, anchor, window=None):
        n,m = lock.points.shape[:2]
        count,steps,share = SAMPLES[lock.name]
        if self.live:
            n = min(n,count)
        ix = np.linspace(0,m-1,min(m,steps) if self.live else m).round().astype(int)
        rec = dict(name=lock.name,n=n,m=len(ix),radius=lock.radius[ix].tolist(),
                   xyz=self.points(lock.points[:n,ix,:]),share=1 if self.live else share)
        if lock.silver is not None:
            rec['grey'] = self.array(np.round(255*lock.silver[:n,ix]),'u1')
        if lock.exposure is not None:
            # The film player approximates the shadow of its neighbours on a
            # lock. Cycles traces the same occlusion through the actual hairs.
            rec['exposure'] = self.array(np.round(127*lock.exposure[:n]),'u1')
        if lock.width is not None:
            # Per-strand width relative to the common taper. 128 means 1:1.
            rec['width'] = self.array(np.round(128*lock.width[:n]),'u1')
        if lock.tone is not None:
            rec['tone'] = self.array(lock.tone[:n,ix],'u1')
            rec['tint'] = self.array(lock.tint[:n],'u1')
        if window is not None:
            rec['window'] = self.array(window[:n,ix],'<u2')
        self.attachment(rec,anchor,n)
        self.locks.append(rec)

    def write(self,folder):
        folder.mkdir(parents=True,exist_ok=True)
        stem = self.meta['key'] + ('-live' if self.live else '')
        (folder/(stem+'.bin')).write_bytes(self.bin)
        (folder/(stem+'.json')).write_text(json.dumps(self.meta,indent=1,allow_nan=False)+'\n')
        print(folder/stem, sum(l['n'] for l in self.locks), 'strands,',
              sum(l['n']*l['m'] for l in self.locks),'points,',
              len(self.parts),'components,',len(self.bin),'bytes',flush=True)


def bake(key,folder=OUT):
    head = Skull(key)
    skin = Skin(head)
    locks = list(finish(head,grow(head),skin))
    # Preserve a representative sample of *every* lock as the LOD gets lighter.
    rng = np.random.default_rng(2971)
    for group in locks:
        order = rng.permutation(len(group.points))
        group.points = group.points[order]
        for field in ('silver','exposure','width'):
            values = getattr(group,field)
            if values is not None:
                setattr(group,field,values[order])
    parts = [Part('Undercoat','Hair',*root_shadow(head,locks)),*equipment(key,skin)]
    anchored = {'Beard','Under lip','Brows','Stubble','Jaw','Chin','Moustache','Sideburns'}
    bind = {lock.name:skin.bind(lock.points[:,0]) for lock in locks if lock.name in anchored}
    for mesh in parts:
        if mesh.name=='Nose stud':
            bind[mesh.name] = skin.bind(mesh.vertices.mean(axis=0,keepdims=True))
    conform(head,locks,parts,bind)
    pigment(head,locks)
    neutral = performance(key)[1]
    scalp = Scalp(neutral,head.tri[head.tri.max(axis=1)<len(neutral)],key,head.origin)
    comb(key,head.origin,locks,bind,Packet.step,scalp)
    # The loose ends share existing fitted roots, including the light packet.
    for name,fields in accents(key,head.origin,locks,SAMPLES,Packet.step):
        sweep = Locks(name,**fields)
        scalp.lift(sweep)
        respace(sweep.points,Packet.step)
        locks.append(sweep)
    tips = escaped(key,head.origin,locks,SAMPLES,Packet.step)
    locks.append(Locks('Wisps',**tips))
    scalp.lift(locks[-1])
    tie_back(scalp,locks,bind)
    settle(scalp,locks,parts[0],Packet.step)

    def add_growth(name, fields):
        brush = Locks(name,**fields)
        scalp.lift(brush)
        round_tips(brush.points)
        respace(brush.points,Packet.step)
        locks.append(brush)

    if key=='sophia':
        pinned.shape(scalp,locks,Packet.step)
        add_growth('Crown wisps',pinned.outline(
            scalp,locks,SAMPLES,Packet.step,neutral,head.tri[:len(head.surface)]))
    add_growth('Forelock',forelock(scalp))
    if key=="malik":
        add_growth("Ear curls",taper_nape(scalp,neutral,head.tri[:len(head.surface)]))
        add_growth('Behind ears',taper_nape(scalp,neutral,head.tri[:len(head.surface)],temple=True))
        soften_row(locks[-1],Packet.step,SAMPLES)
    if key in ('sophia','mara'):
        add_growth('Ear curls',ear_curls(scalp,neutral,head.tri[:len(head.surface)]))
    if key=='sophia':
        pinned.dress(scalp,locks,Packet.step)
        finishing.comb(scalp,locks,Packet.step,SAMPLES)
        add_growth('Crown',finishing.loose_ends(
            scalp,locks,SAMPLES,Packet.step,neutral,head.tri[:len(head.surface)]))
        finishing.close_curls(locks[-1],Packet.step,SAMPLES)
    if key in ('captain','malik'):
        style_crown(key,locks,head.origin,SAMPLES)
        if key=="captain":
            wisps(locks,scalp,Packet.step,SAMPLES)
        else:
            curl_glints(locks,scalp)
        add_growth("Fine hair",first_row(scalp))
        soften_row(locks[-1],Packet.step,SAMPLES)
    open_sky = shelter(key,locks,bind)
    # Sample follicles per square millimetre of the fitted cheek, jaw and
    # chin. These fine, moving hairs cast no approximation of a scalp shadow.
    for fields,anchor in facial_locks(key,neutral,head.tri[:len(head.surface)]):
        group = Locks(**fields)
        locks.append(group)
        bind[group.name] = anchor
    if key=='captain':
        cheek_trim(locks,bind,neutral,head.tri[:len(head.surface)])
    if key in ('captain','malik'):
        shape_beard(key,locks,bind,neutral,head.tri[:len(head.surface)],SAMPLES)
    for live in (True,False):
        block = Packet(head,live)
        for mesh in parts:
            block.part(mesh,bind.get(mesh.name))
        for group in locks:
            block.lock(group,bind.get(group.name),open_sky.get(group.name))
        block.write(folder)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('keys',nargs='*')
    parser.add_argument('--out',type=Path,default=OUT,
                        help='Directory for the two groom packets per actor')
    arguments = parser.parse_args()
    for key in arguments.keys or IDENTITIES:
        bake(key,arguments.out)
