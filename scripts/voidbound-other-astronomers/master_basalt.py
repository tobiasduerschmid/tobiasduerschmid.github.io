"""Reconstruct each basalt prism as a continuous, weathered stone.

Each crown, its oblique bevel, joint faces and vertical facets use one
wrapped grid. This matters under water, where even a hairline crack in a
lit silhouette can admit an entire shaft of light.
"""
from math import tau

import numpy as np

from master_columns import fields
from master_geometry import preserve_winding, shading, subdivide, unit


def density(distance):
    """Samples along each facet and the largest vertical step, in metres."""
    if distance < 23:
        return 10, .18
    if distance < 36:
        return 7, .34
    if distance < 46:
        return 5, .62
    return 4, .95


def outline(ring):
    """Open very short Voronoi edges that collapsed during 16-bit packing."""
    local = ring[:, [0, 2]]-ring[:, [0, 2]].mean(axis=0)
    following = np.roll(local, -1, axis=0)
    width = np.linalg.norm(following-local, axis=1)
    spread = np.clip(.075-width, 0, .075)[:, None]
    local += spread*unit(np.roll(local, 1, axis=0)-local)*.5
    local += np.roll(spread, 1, axis=0)*unit(following-local)*.5
    return local


def bevel(polygon, steps, wear, rng):
    """Barycentric sampling weights. Leave a small, irregular arris at every corner."""
    n = len(polygon)
    width = np.linalg.norm(np.roll(polygon, -1, axis=0)-polygon, axis=1)
    cut = np.minimum(.29, wear*rng.uniform(.77, 1.34, (2, n))/width)
    frac = np.linspace(cut[0], 1-cut[1], steps-1).T
    here = np.eye(n)[:, None, :]
    there = np.roll(here, -1, axis=0)
    flat = here + frac[:, :, None]*(there-here)
    turn = (flat[:, -1] + np.roll(flat[:, 0], -1, axis=0))*.4 + there[:, 0]*.2
    return np.concatenate([flat, turn[:, None]], axis=1).reshape(-1, n)


def section(column, step):
    """Retain all original joints and sample both lips around each recessed seam."""
    height = column.rings[:, :, 1].mean(axis=1)
    cuts = np.maximum(1, np.ceil(-np.diff(height)/step)).astype(int)
    cuts[[0, -1]] = [2 if column.distance < 36 else 1, 1]
    # The outer field only stored the two lips. Give it a row for the seam.
    # Stored camera distance was rounded. Distinguish a centre row from
    # the next block geometrically at the original level-of-detail boundary.
    stride = 3 if len(height)>4 and height[3]-height[4] < .1 else 2
    if stride == 2:
        cuts[2:-2:2] = 2
    anchors = np.r_[0, cuts.cumsum()]
    levels = np.interp(np.arange(anchors[-1]+1), anchors, np.arange(len(height)))
    joints = np.arange(2, len(height)-2, stride)
    creases = anchors[joints]+1
    return levels, anchors, creases


def distance_on_ring(arc, center, perimeter):
    return (arc-center+.5*perimeter) % perimeter - .5*perimeter


def open_joints(height, line, creases):
    """Cut the seam around a common axis. Sliding two blocks past each
    other across a centimetre-wide gap would fold the narrow facets.
    """
    for k in creases:
        half = np.clip((height[k-1]-height[k+1])*.95, .047, .077)
        height[k-1] = height[k]+np.minimum(half, .43*(height[k-2]-height[k]))
        height[k+1] = height[k]-np.minimum(half, .43*(height[k]-height[k+2]))
        line[k-1:k+2] = line[k-1:k+2].mean(axis=0)
    for k in range(1, len(line)-2):
        slip = line[k]-line[k-1]
        limit = .23*np.min(height[k-1]-height[k])
        line[k] = line[k-1]+slip*min(1, limit/max(1e-8, np.linalg.norm(slip)))


def fracture(arc, perimeter, rng):
    """A broad snapped corner and smaller adjoining flakes, cut in metres."""
    breaks = np.zeros(len(arc))
    for scale in (1., .66, .42):
        offset = distance_on_ring(arc, rng.uniform(0, perimeter), perimeter)
        width = rng.uniform(.26, .59)*scale
        chip = np.maximum(0., 1-abs(offset)/width)
        breaks += scale*rng.uniform(.075, .205)*chip
    return breaks


def wall_heights(column, weights, levels, centers, chips, phase, angle):
    """The tilted crown can fall below the first ring. Measure the shaft
    between its local shoulder and foot so the joints cannot fold over it.
    """
    rings = column.rings
    high = weights @ rings[0, :, 1]
    low = weights @ rings[-2, :, 1]
    wear = column.wear
    lip = .025+.75*wear+.017*np.sin(4*angle+phase)+.85*chips
    shoulder = high-np.minimum(lip, (high-low)*.37)
    # The upper surface fractures in shallow plates. Some of the chipped
    # edge runs into the break and some of it follows the inclined top.
    crown = high-np.minimum(.23*chips+.007, .35*(high-shoulder))
    span = centers[1, 1]-centers[-2, 1]
    ramp = (centers[1, 1]-np.interp(levels, np.arange(len(centers)), centers[:, 1]))/span
    v = np.clip(ramp, 0, 1)[:, None]
    # An oblique stratum peeks out where the shaft's tilt subsides.
    sag = shoulder.mean()-shoulder+.095*np.sin(2*angle+phase)
    height = shoulder+v*(low-shoulder)+v*(1-v)*np.clip(sag*2., -.85*(shoulder-low), .85*(shoulder-low))
    cap = levels < 1
    height[cap] = crown+(shoulder-crown)*levels[cap, None]**1.45
    height[-1] = weights @ rings[-1, :, 1]
    return height


def erosion(column, levels, creases, height, angle, arc, perimeter, chips, phase, rng):
    """Faceted spalls, the shadowed joints between blocks, and a worn upper bevel."""
    depth = height[1].mean()-height
    wave = np.sin(4*angle+phase+1.4*depth)
    groove = np.cos(2*angle-.88*depth+phase)
    inset = .011+.013*wave+.008*groove+.007*np.cos(9*angle+3.7*depth)
    # Cut a few local flakes out of the broad wall planes, with pointed ends.
    for _ in range(min(5, 1+int(np.ptp(height)*.7))):
        d = depth-rng.uniform(0, depth[-2].mean())
        s = distance_on_ring(arc, rng.uniform(0, perimeter), perimeter)+.19*d
        facet = 1.-abs(d)/rng.uniform(.21, .61)-abs(s)/rng.uniform(.16, .41)
        inset += rng.uniform(.042, .12)*np.maximum(0, facet)
    for k in creases:
        bite = rng.uniform(.043, .094)*(.82+.26*wave[k]+.23*groove[k])
        reach = np.minimum(height[k-1]-height[k], height[k]-height[k+1])
        bite = np.minimum(bite, 1.25*reach)
        inset[k] += bite
        inset[k+1] += .23*bite
    cap = levels <= 1
    above = 1.-levels[cap, None]
    inset[cap] += (.038+.43*column.wear+.68*chips)*above**1.55+.11*chips
    if column.hanging:
        inset[-1] += .057+.36*chips
    return inset


def wrapped_grid(column, rng):
    """A single perimeter follows the original column's lean, plates and chipped corners."""
    steps, pitch = density(column.distance)
    levels, rows, creases = section(column, pitch)
    polygon = outline(column.rings[1])
    weights = bevel(polygon, steps, column.wear, rng)
    radial = weights @ polygon
    ds = np.linalg.norm(radial-np.roll(radial, 1, axis=0), axis=1)
    arc = ds.cumsum()-ds[0]
    perimeter = ds.sum()
    angle = arc*(tau/perimeter)
    phase = rng.uniform(0, tau)
    chips = fracture(arc, perimeter, rng)
    centers = column.rings.mean(axis=1)
    height = wall_heights(column, weights, levels, centers, chips, phase, angle)
    line = np.column_stack([np.interp(levels, np.arange(len(centers)), centers[:, axis])
                            for axis in (0, 2)])
    open_joints(height, line, creases)
    inset = erosion(column, levels, creases, height, angle, arc, perimeter, chips, phase, rng)
    grid = np.empty((*height.shape, 3))
    grid[:, :, 1] = height
    # Every chip is a radial cut, so even narrow edges keep their angular order.
    direction = unit(radial)
    for i, axis in enumerate((0, 2)):
        grid[:, :, axis] = line[:, i, None]+radial[:, i]-inset*direction[:, i]
    shade = weights @ column.light
    low = np.minimum(levels.astype(int), len(centers)-2)
    light = shade[low]+(levels-low)[:, None, None]*np.diff(shade, axis=0)[low]
    if column.distance < 36:
        # An inner shelf catches a different facet of light behind the broken lip.
        shelf = centers[0]+.63*(grid[0]-centers[0])
        shelf[:, 1] += .012*np.cos(3*angle-phase)-.12*chips
        grid = np.concatenate([shelf[None], grid])
        light = np.concatenate([(.63*light[0]+.37*light[0].mean(axis=0))[None], light])
        rows += 1
    return grid, light, rows, steps


def tessellate(grid):
    """Close both ends and prefer the shorter diagonal on irregular facets."""
    size = grid.shape[0]*grid.shape[1]
    ring = np.arange(size, dtype=np.int32).reshape(grid.shape[:2])
    side = np.roll(ring, -1, axis=1)
    a, b, c, d = ring[:-1], ring[1:], side[1:], side[:-1]
    p = grid.reshape(-1, 3)
    flip = np.sum((p[a]-p[c])**2, axis=2) > np.sum((p[b]-p[d])**2, axis=2)
    order = np.where(flip, [b, c, d, b, d, a], [a, b, c, a, c, d])
    walls = order.reshape(6, -1).T.reshape(-1, 3)
    center = np.full(grid.shape[1], size, np.int32)
    top = np.column_stack((center, ring[0], side[0]))
    base = np.column_stack((center+1, side[-1], ring[-1]))
    return np.concatenate([top, walls, base]), ring


def stone(column):
    """Return indexed stone geometry plus the IDs retained by the web control."""
    grid, shade, rows, steps = wrapped_grid(column, np.random.default_rng(8147+column.seed))
    faces, ring = tessellate(grid)
    points = np.vstack([grid.reshape(-1, 3), column.rings[[0, -1]].mean(axis=1)])
    light = np.vstack([shade.reshape(-1, 2), shade[[0, -1]].mean(axis=1)])
    # Match the center and rim of each visible lid, then the two endpoints
    # of each original side. A corner sits between the incoming and outgoing facet.
    controls = []
    for end in range(1+column.hanging):
        rim = ring[rows[-end], steps-1::steps]
        controls.append(np.r_[ring.size+end, np.roll(rim, 1)])
    side = ring[rows[column.control_rows]].reshape(-1, steps)
    controls.append(side[:, [0, steps-2]].ravel())
    return points, light, faces, np.concatenate(controls)


def basalt(part):
    """Assemble the entire culling field, leaving the compact mesh at the vertex prefix."""
    points, light, faces, controls = [], [], [], []
    total = 0
    for column in fields()[int(part.name)]:
        p, l, f, c = stone(column)
        points.append(p)
        light.append(l)
        faces.append(total+f)
        controls.append(total+c)
        total += len(p)
    prefix = np.concatenate(controls)
    p = np.concatenate(points).astype(np.float32)
    if len(prefix) != len(part.positions) or len(np.unique(prefix)) != len(prefix):
        raise ValueError('Column topology does not match the film')
    for center in np.r_[0, np.cumsum([len(c) for c in controls[:-1]])].astype(int):
        if not np.allclose(p[prefix[center]], part.positions[center], rtol=0., atol=.00001):
            raise ValueError('A basalt field changed its order')
    new = np.ones(len(p), bool)
    new[prefix] = False
    order = np.r_[prefix, np.flatnonzero(new)]
    reverse = np.empty(len(order), np.int32)
    reverse[order] = np.arange(len(order))
    light = np.rint(np.concatenate(light)[order]).astype(np.uint8)
    rgba = np.zeros((len(p), 4), np.uint8)
    rgba[:, :2] = light
    rgba[:, 3] = 255
    rgba[:len(prefix)] = part.layers['light']
    result = part.with_layers(position=p[order], light=rgba)
    result.faces = reverse[np.concatenate(faces)]
    return result.with_layers(normal=shading(result.positions, result.faces))


def abrasion(points, variant):
    """Round loose pieces in the current but leave traces of their cooling joints."""
    rng = np.random.default_rng(4723+variant)
    x, y, z = points.T
    phase = rng.uniform(0, tau)
    strike = np.cos(phase)*x+np.sin(phase)*z
    dip = y+.19*strike+.034*np.sin(6*strike+3*z+phase)
    band = np.abs(np.sin(5.7*dip+phase))
    cut = .032*np.maximum(0, 1-band/.31)
    cut += .012*np.sin(8.5*x+3.8*z+phase)*np.cos(7*dip+.8*x)
    for _ in range(6):
        # Broad planar spalls at broken corners. Use the same plane
        # directions in both grades so the shadow follows the stone.
        axis = unit(rng.normal(size=(1, 3)))[0]
        distance = points @ axis
        edge = distance.max()*rng.uniform(.79, .92)
        cut += .60*np.maximum(0, distance-edge)
    # Keep the foot seated where the living reef was planted.
    return np.clip(cut, -.02, .14)*np.clip(1.1+1.65*y, 0, 1)


def boulder(part):
    """Keep the film's corner attributes and use one cut on both sides of a seam."""
    # The coarsest packed stone contains a few nearly polar facets. Guide
    # subdivision along the radial direction to keep those joins convex.
    refined = subdivide(subdivide(part.with_layers(normal=unit(part.positions))))
    p, unique = np.unique(refined.positions, axis=0, return_inverse=True)
    faces = unique[refined.faces]
    wear = abrasion(p, int(part.name.split('-')[1]))
    worn = (p-unit(p)*wear[:, None]).astype(np.float32)
    worn = preserve_winding(p, worn, faces)
    return refined.with_layers(position=worn[unique], normal=shading(worn, faces)[unique])
