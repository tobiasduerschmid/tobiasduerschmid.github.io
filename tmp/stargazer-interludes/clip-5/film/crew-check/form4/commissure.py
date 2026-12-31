"""Sophia's relaxed mouth and the transition from the lower eyelid to the cheek.

Apply after lobule.py. Use a common field on the inner lip surfaces, without
moving the outer contour marks. Distances are in millimetres in the skull.
"""
import argparse
import numpy as np
from scipy.spatial import cKDTree

from refine import HERE, SKIN, check_surface, head, taper
from lobule import curves, save_shape

BASE = HERE / 'a16'


def dome(x, y, z):
    radius2 = x*x + y*y + z*z
    return np.exp(-.5*radius2) * taper(16, 10, radius2)


def mouth(p):
    u, v, z = p.T
    x = abs(u)
    y = v - 1495
    border = np.r_[curves['lip_up'], curves['lip_low']]
    distance = cKDTree(p[border]).query(p)[0]

    # Broaden the central tubercle. Both sides of the line of contact
    # move together. Preserve the lip line over the upper incisors.
    edge = taper(0., 3., distance)
    tissue = taper(-7, -2.8, y)*taper(5., 1., y)*taper(98.9, 103., z)*taper(111., 108., z)
    center = dome(x/3.45, y/5., (z-105.)/8.4)
    flanks = dome((x-7.5)/3.28, y/5., (z-103.)/7.9)
    lift = .84*edge*(.69*center - .31*flanks)*tissue
    depth = .20*lift*(taper(-3.5, 1.8, y) - .55)

    # The cheek folds over the seam, both above and below the corner.
    tip = dome((x-23.5)/2.5, (y-.17)/1.34, (z-92.4)/3.6)
    high = dome((x-25.6)/4.64, (y-3.7)/3.13, (z-96.)/4.8)
    low = dome((x-23.6)/4.45, (y+3.9)/2.41, (z-93.3)/4.75)
    basin = dome((x-27.7)/3.9, (y-1.45)/4.5, (z-94.2)/4.1)
    guard = taper(0., 2.68, distance)
    depth += .6*(.72*high + .82*low - .37*tip - .34*basin)*guard
    outward = .6*(.14*tip - .26*high - .16*low)*guard
    lift += .6*(.09*tip + .21*low - .21*high)*guard

    # The depression behind the corner opens onto a convex cheek.
    roll = dome((x-23.79)/4.83, (y+4.)/3.28, (z-92.6)/4.4)
    cheek = dome((x-27.83)/4.61, (y-4.03)/3.83, (z-93.8)/5.3)
    notch = dome((x-25.)/3.4, (y+.38+.27*(x-25.))/2.09, (z-92.)/4.8)
    weight = taper(.35, 3.48, distance)
    depth += 1.25*weight*(.93*roll + .77*cheek - .76*notch)
    outward += 1.25*weight*(.34*notch - .53*cheek - .6*roll)
    lift += 1.25*weight*(.27*roll - .15*cheek)

    # Two columns above the mouth terminate at the peaks of the bow.
    ridge = dome((x-4.05)/2.02, (y-10.91)/3.39, (z-108.)/5.4)
    medial = dome(x/2.67, (y-11.)/3.18, (z-107.7)/4.8)
    depth += .52*weight*(.67*ridge - .36*medial)
    return np.column_stack((np.sign(u)*outward, lift, depth))


def cheek(p):
    u, v, z = p.T
    x = abs(u)
    h = v - 1543
    well = dome((x-31.)/9.2, (h-2.2-.087*(x-30))/2.94, (z-90.7)/5.72)
    shelf = dome((x-31.)/8.93, (h-5.2-.13*(x-30.))/2.23, (z-92.1)/4.6)
    return .51*(.76*well - .52*shelf)*taper(8., 5.5, h)*taper(11., 17., x)*taper(51., 43., x)


def build(name):
    model = head('sophia')
    previous = np.fromfile(BASE / 'sophia-form.bin', '<f4').reshape(-1, 3)
    rest = (model['points'] + previous)*1000
    move = np.zeros_like(rest)
    move[:SKIN] = mouth(rest[:SKIN])
    move[:SKIN, 2] += cheek(rest[:SKIN])
    check_surface(rest, move, model['parts'][0])
    print(f'Largest displacement {np.linalg.norm(move, axis=1).max():.4f} mm')
    save_shape(BASE, HERE/name, move, 'Resting mouth and cheek from a16 (form4/commissure.py).')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('name')
    args = parser.parse_args()
    if not args.name.isalnum():
        parser.error('Choose a fresh name for the trial')
    build(args.name)
