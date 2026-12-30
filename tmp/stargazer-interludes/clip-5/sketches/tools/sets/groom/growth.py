"""Fit the crew's hand-combed guides to their Clip 5 skulls, before any posing.

The combs use the same rest space as the earlier crew costumes. Baking the
guides once means neither Blender nor the player needs the modelling tools.
"""
from dataclasses import dataclass
from pathlib import Path
import sys
import numpy as np

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT.parent / 'clip-2/work-crew/src'))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'cast'))
import hair
from cast_source import ARCHIVE, IDENTITIES


class Skull:
    """Only outside skin contributes to the distance field at the scalp."""
    def __init__(self, key):
        self.key = key
        with np.load(ARCHIVE / 'source' / (IDENTITIES[key] + '.npz')) as packet:
            self.anchors = dict(zip(packet['bones'], packet['rest'][:, :3, 3]))
            head = packet['head_v']
            self.v = np.vstack((head, packet['body_v'])).astype(np.float64)
            face = packet['head_tri'][packet['head_mat'] == 0]
            neck = packet['body_tri'][packet['body_mat'] == 0]
            self.tri = np.vstack((face, neck + len(head))).astype(np.int64)
            self.surface = self.v[face]
            self.skin = np.unique(face)
        top = self.v[self.skin]
        ear = top[top[:, 2] > self.at('neck_02')[2]]
        self.origin = ear[ear[:, 0].argmax()].copy()
        self.origin[0] = 0

    def at(self, name):
        return self.anchors[name].astype(float)


@dataclass
class Locks:
    name: str
    points: np.ndarray
    radius: np.ndarray
    silver: np.ndarray | None = None
    exposure: np.ndarray | None = None
    tone: np.ndarray | None = None
    tint: np.ndarray | None = None
    width: np.ndarray | None = None


def combine(name, rows):
    return Locks(name, np.concatenate([row[0] for row in rows]), rows[0][1])


def grow(head):
    """Keep named locks separate for editing, and stagger samples across every lock."""
    key = head.key
    counts = {'sophia': .43, 'mara': .35, 'malik': .29, 'captain': .33}
    rows = hair.GROW[key](head, counts[key])
    if key == 'sophia':
        yield Locks('Sweep', *rows[0])
        # The short hairs behind the pinna are grown from the actual fold below.
        yield combine('Tendrils', rows[59:74])
        yield Locks('Flyaways', *rows[-3])
    elif key == 'mara':
        yield Locks('Sweep', *rows[0])
        yield Locks('Underlayer', *rows[1])
        yield combine('Chignon', rows[2:22])
        yield combine('Loops', rows[22:252])
        # Keep the central and rear ringlets. The shorter coils directly
        # in front of each ear are combed around the radio in this shot.
        ringlets = rows[252:-3]
        yield combine('Ringlets', ringlets[:84]+ringlets[92:104]+ringlets[112:])
        yield Locks('Flyaways', *rows[-3])
        yield Locks('Halo', *rows[-2])
    elif key == 'malik':
        for name, row in zip(('Coils', 'Fade', 'Flyaways', 'Stubble'), rows):
            yield Locks(name, *row)
    elif key == 'captain':
        scalp = hair.Scalp(head)
        rows = hair.tame(rows, scalp, .052)
        for name, row in zip(('Waves', 'Flyaways', 'Jaw', 'Chin', 'Moustache', 'Sideburns'), rows):
            yield Locks(name, *row)
