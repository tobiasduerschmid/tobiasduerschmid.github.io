"""The pressure hull is grown directly on the window, roots and eight bays of shot 34."""

import json
from pathlib import Path

import bpy
import numpy as np
from starship_plan import BEGIN, BAY, BAYS, NOSE, wall
from atelier import Surface, geometry, place, ring, unit, bent_path, section, Z
from forepeak import GALLERIES, STEP, habitation, twist

CLIP = Path(__file__).resolve().parents[4]
MODELS = CLIP / 'sketches/assets/models'
TAU = 2*np.pi


def imported(model, part, finish):
    """Re-use an island from the project's Blender pack including its original metre scale."""
    root = MODELS if model == 'starship' else CLIP / 'borrowed/clip-4/assets/models'
    source = json.loads((root/f'{model}.json').read_text())
    data = next(entry for entry in source['meshes'] if entry['name'] == part)
    def read(slot):
        return np.fromfile(root/f'{model}.bin', dtype=slot['type'], count=slot['count']*slot.get('size', 1),
                           offset=slot['offset'])
    p = read(data['attributes']['position']).reshape(-1, 3)
    mesh = geometry(part, p[:, (0, 2, 1)]*[1., -1., 1.], read(data['index']).reshape(-1, 3))
    mesh.materials.append(bpy.data.materials[finish])
    mesh['source'] = model
    mesh['part'] = part
    return mesh


def interior():
    collection = section('05   /   Shot 34   ·   nave, roots and rose')
    for kind in ['window', 'root', 'bay']:
        mesh = imported('starship', kind+'1', 'Old bronze')
        for j in range(BAYS if kind == 'bay' else 1):
            for k in range(12):
                part = place(collection, mesh, f'{kind.title()}   {j+1:02d} / {k+1:02d}')
                part.location.z = j*BAY
                part.rotation_euler.z = -k*STEP


def choir():
    collection = section('06   /   The amber whirl')
    occupants = json.loads((MODELS/'pair-school.json').read_text())['rows']
    mesh = imported('builder', 'far1', 'Wings')
    for index, (angle, z, radius, size, bank, phase, speed, power, seed) in enumerate(occupants):
        swimmer = place(collection, mesh, f'Listener   {index+1:02d}')
        swimmer.location = ring(radius, z, -angle)
        # Local +Y is the nose. Roll the back of each swimmer into the turn.
        swimmer.rotation_euler = (phase*.02-.22, bank, -angle+np.pi)
        swimmer.scale = (size, size, size)


def pressure_shell():
    shell, pane = Surface(), Surface()
    angles = TAU*np.arange(144)/144
    z = np.r_[np.linspace(.08, BEGIN, 23), np.linspace(BEGIN+.6, 71, 30), np.linspace(71.2, NOSE, 110)][:, None]
    shell.grid(ring(.105+wall(z), z, angles), closed=True)
    pane.grid(ring(np.linspace(.001, 8.52, 33)[:, None], .075, angles), closed=True)
    return shell, pane


def stabilizer(frame, inlay, rib):
    """A grown spar runs without interruption from the window to a pin below the clew."""
    z = np.linspace(.05, 129.6, 158)
    t = z/NOSE
    angle = rib*STEP + twist(z)
    radius = wall(z)+.209
    wide = .18+.07*np.sin(t*np.pi)**2+.084*np.cos(.393*(z-6.62))**28
    frame.cord(ring(radius, z, angle), wide, sides=10, side=ring(1., 0., rib*STEP))
    inlay.cord(ring(radius+wide*.947, z, angle), .05, sides=6, side=ring(1., 0., rib*STEP))


def gallery(arms, lamps, angle, foot, side):
    a = np.linspace(0., 1., 17)
    z = foot + 4.21*(2*a-a*a)
    turn = angle + side*.5*STEP*(.13*a+.87*a*a)
    turn += twist(z)
    p = ring(wall(z)+.186, z, turn)
    arms.cord(p, .091+.053*np.cos(2*a*np.pi)**8, sides=7, side=ring(1., 0., angle))
    if side == 1:
        lamps.bead(p[-1], .157, long=1.64)


def ribs():
    frame, inlay, branches, lamps = (Surface() for _ in range(4))
    for i in range(12):
        stabilizer(frame, inlay, i)
        for j in range(BAYS):
            for side in (-1, 1):
                gallery(branches, lamps, i*STEP, BEGIN+8*j+.48, side)
    for z in [0., 1.26, 2.07, 6.62]+[6.62+BAY*(i+1) for i in range(BAYS)]+[74., 82., 100., 117.]:
        r = wall(z)+.19
        frame.hoop([0., 0., z], Z, r, .19, segments=120)
        inlay.hoop([0., 0., z], Z, r+.157, .057, segments=120, sides=6)
    # The bronze lip of the window catches the low sun. Narrow glass channels
    # carry that light around the circumference and up to the first fork.
    for z, width in [(.49, .215), (1.66, .083), (6.97, .058)]:
        lamps.hoop([0., 0., z], Z, wall(z)+.234, width, segments=144)
    return frame, inlay, branches, lamps


def gills():
    """The nose shuts in overlapping ribs with a seam of water between each pair."""
    surface, lips, ports = Surface(), Surface(), Surface()
    for k in range(12):
        for j in range(5):
            if j < 3 and k in GALLERIES:
                continue
            a = (k+.5)*STEP if j < 3 else k*STEP
            span = 14.5-j*.68
            u = np.linspace(-1., 1., 15)
            t = np.linspace(0., 1., 23)[:, None]
            z = 70.71 + j*10.2 + (span-4*u*u)*t + 1.6*(1-u*u)
            angle = a + .195*(z/NOSE)**3+.454*STEP*u*(.88+.11*np.sin(t*np.pi))
            r = wall(z)+.216 + (.48+np.sin(t*np.pi)*.63)*(1.-u*u)
            leaf = ring(r, z, angle)
            surface.grid(leaf)
            lips.cord(leaf[-1], .076, sides=7, side=Z)
            lips.cord(leaf[:, 7], .13, sides=7, side=ring(1., 0., a))
            for i in (4, 10, 16):
                ports.bead(leaf[i, 9], .142, long=1.66)
    return surface, lips, ports


def crown():
    joint, spurs, studs = Surface(), Surface(), Surface()
    for t, r, thick in [(119, 6.4, .28), (123, 5.16, .54), (126, 4.19, .43),
                        (129, 2.61, .34), (130, 2.26, .235), (131, 1.82, .32)]:
        joint.hoop([0., 0., t], Z, r, thick, segments=96)
        studs.hoop([0., 0., t], Z, r+thick, .067, segments=96)
    for i in range(12):
        path = bent_path(np.array([[116., 7.35, .123], [123., 5.36, .216],
                                   [126., 4.1, .231], [129., 2.5, .23], [131., 1.82, .19]]))
        z, r, a = path.T
        spurs.cord(ring(r, z, a+i*STEP), .255, side=ring(1., 0., i*STEP))
        joint.bead(ring(4.19, 126, i*STEP+.231), .52)
    return joint, spurs, studs


def vessel():
    interior()
    choir()
    frame, inlay, branches, lamps = ribs()
    shell, pane = pressure_shell()
    leaves, lips, ports = gills()
    joint, spurs, studs = crown()
    for z, r in [(123, 5.16), (129, 2.61)]:
        lamps.hoop([0., 0., z+.53], Z, r+.07, .17, segments=96)
    home = section('03   /   An ocean held in glass')
    front = section('04   /   The forepeak')
    return [
        shell.finish(home, 'Pressure hull', 'Sea glass'),
        pane.finish(home, 'Aft window', 'Ocean panes'),
        frame.finish(home, 'Carrying ribs', 'Old bronze'),
        inlay.finish(home, 'Gold along the spines', 'Polish'),
        branches.finish(home, 'Branching arches', 'Braid'),
        lamps.finish(home, 'Light at each fork', 'Windows'),
        leaves.finish(front, 'Overlapping gills', 'Gills'),
        lips.finish(front, 'Lips of the gills', 'Pearly growth'),
        ports.finish(front, 'Ports', 'Plankton'),
        *habitation(),
        joint.finish(front, 'Throat', 'Old bronze'),
        spurs.finish(front, 'Spurs', 'Braid'),
        studs.finish(front, 'Attachment pins', 'Polish'),
    ]
