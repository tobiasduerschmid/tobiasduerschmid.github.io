"""One skin over many limbs. The ship of the Listeners was grown out of sea water, so all of it is a distance field before it is a mesh: limbs swell where they meet and close over their seams.

    body = Body(slices=12, kinds=12)                 so many slices go round, so many of them are different, then they repeat
    body.way(points, wide, high, up=…, soft=.04)     a limb along points; WIDE and HIGH are half its thickness beside UP and along it, one number or one for each point
    body.turned(profile, wide, middle, axis)         PROFILE [(radius, height), …] turned round an axis: rings, lips, cups, seats. Without MIDDLE and AXIS round the axis of the ship
    body.ball(middle, sizes, frame)                  a knuckle
    body.plate(r0, r1, y0, y1, thick)                a sheet across the ship
    body.cut() … body.add()                          what is drawn between the two is taken away from what was there before
    slice = body.slice(k)                            the K-th slice, turned so that its middle lies at +x
    points, faces, edge = slice.skin(Polar(…))

Metres; +y is the axis of the ship, angles grow from +x towards +z. Everything is drawn once for the whole ship. A slice takes what comes near it, always in the same order from low to high angles,
so two neighbours agree on every point of their border and close without a seam. Everything is bent by the same slow waves round the whole ship: nothing that grew is quite straight.
Runs in the Python of blend.sh light (numba); starship_library.py makes objects of the results in Blender itself."""
import numpy as np
from numba import njit, prange

TAU = 2*np.pi
WAY, TURNED, BALL, PLATE = 0, 1, 2, 3
# Columns of a limb: kind, first piece, how many, soft, sign, flutes, how deep, growth, growths in a metre, squareness, matter, then a frame (middle, axis, side) for what is turned, and the furrows round its section: how many, how deep, how much they turn.
LIMB, PIECE = 24, 22
# Columns of a piece of a way: a, b, side at a, side at b, wide a b, high a b, length so far a b, twist a b.   Turned: radius a, height a, radius b, height b in 0..3, wide in 12 13, high in 14 15.
quick = dict(cache=True, fastmath=True)


@njit(inline='always', **quick)
def across(x, z, e, w, h, power, flutes, deep, phase):
    """How far a place X beside, Z above and E beyond the end lies from a limb with half axes W and H."""
    if power <= 2.01:
        if abs(w-h) < 1e-7: d = np.sqrt(x*x+z*z+e*e)-w
        else:
            m = min(w, h); p, q, s = x/w, z/h, e/m; k = np.sqrt(p*p+q*q+s*s); g = np.sqrt((p/w)**2+(q/h)**2+(s/m)**2); d = k*(k-1.)/g if g > 1e-9 else -m
    else:
        m = min(w, h); p, q, s = abs(x/w)+1e-9, abs(z/h)+1e-9, abs(e/m)+1e-9; k = (p**power+q**power+s**power)**(1./power); f = k**(1.-power)
        g = f*np.sqrt((p**(power-1.)/w)**2+(q**(power-1.)/h)**2+(s**(power-1.)/m)**2); d = (k-1.)/max(g, 1e-9)
    if flutes > 0.: c = abs(np.cos(.5*(flutes*np.arctan2(z/h, x/w)+phase))); d += deep*(1.-c**.75)
    return d


@njit(inline='always', **quick)
def roughly(kind, s, L, P, x, y, z):
    """Distance from the middle line of a piece less its half width, and where on the line that is: enough to choose the nearest piece of a limb."""
    if kind == WAY:
        dx, dy, dz = P[s, 3]-P[s, 0], P[s, 4]-P[s, 1], P[s, 5]-P[s, 2]; qx, qy, qz = x-P[s, 0], y-P[s, 1], z-P[s, 2]; t = min(1., max(0., (qx*dx+qy*dy+qz*dz)/max(dx*dx+dy*dy+dz*dz, 1e-12)))
        return np.sqrt((qx-t*dx)**2+(qy-t*dy)**2+(qz-t*dz)**2)-min(P[s, 12]+(P[s, 13]-P[s, 12])*t, P[s, 14]+(P[s, 15]-P[s, 14])*t), t
    qx, qy, qz = x-L[11], y-L[12], z-L[13]; up = qx*L[14]+qy*L[15]+qz*L[16]; out = np.sqrt(max(qx*qx+qy*qy+qz*qz-up*up, 0.))
    dr, dh = P[s, 2]-P[s, 0], P[s, 3]-P[s, 1]; r, h_ = out-P[s, 0], up-P[s, 1]; t = min(1., max(0., (r*dr+h_*dh)/max(dr*dr+dh*dh, 1e-12)))
    return np.sqrt((r-t*dr)**2+(h_-t*dh)**2)-min(P[s, 12]+(P[s, 13]-P[s, 12])*t, P[s, 14]+(P[s, 15]-P[s, 14])*t), t


@njit(**quick)
def closely(kind, s, t, L, P, x, y, z):
    """Distance from one piece of a limb, how far along the limb that is, and at which angle round it."""
    if kind == WAY:
        ax, ay, az = P[s, 0], P[s, 1], P[s, 2]; dx, dy, dz = P[s, 3]-ax, P[s, 4]-ay, P[s, 5]-az; qx, qy, qz = x-ax-t*dx, y-ay-t*dy, z-az-t*dz; along = P[s, 16]+(P[s, 17]-P[s, 16])*t
        w, h = P[s, 12]+(P[s, 13]-P[s, 12])*t, P[s, 14]+(P[s, 15]-P[s, 14])*t; grown = L[7]*np.sin(TAU*L[8]*along+1.7*np.sin(along*L[8]*.71)) if L[7] > 0. else 0.
        long = np.sqrt(max(dx*dx+dy*dy+dz*dz, 1e-12)); tx, ty, tz = dx/long, dy/long, dz/long
        ux, uy, uz = P[s, 6]+(P[s, 9]-P[s, 6])*t, P[s, 7]+(P[s, 10]-P[s, 7])*t, P[s, 8]+(P[s, 11]-P[s, 8])*t; k = ux*tx+uy*ty+uz*tz; ux -= k*tx; uy -= k*ty; uz -= k*tz
        k = 1./max(np.sqrt(ux*ux+uy*uy+uz*uz), 1e-9); ux *= k; uy *= k; uz *= k; vx, vy, vz = ty*uz-tz*uy, tz*ux-tx*uz, tx*uy-ty*ux; a, b = qx*ux+qy*uy+qz*uz, qx*vx+qy*vy+qz*vz
        return across(a, b, qx*tx+qy*ty+qz*tz, w, h, L[9], L[5], L[6], P[s, 18]+(P[s, 19]-P[s, 18])*t)+grown, along, np.arctan2(b, a)
    if kind == TURNED:
        qx, qy, qz = x-L[11], y-L[12], z-L[13]; up = qx*L[14]+qy*L[15]+qz*L[16]; ox, oy, oz = qx-up*L[14], qy-up*L[15], qz-up*L[16]; out = np.sqrt(ox*ox+oy*oy+oz*oz)
        vx, vy, vz = L[15]*L[19]-L[16]*L[18], L[16]*L[17]-L[14]*L[19], L[14]*L[18]-L[15]*L[17]; a = np.arctan2(ox*vx+oy*vy+oz*vz, ox*L[17]+oy*L[18]+oz*L[19])
        r, h_ = out-P[s, 0]-t*(P[s, 2]-P[s, 0]), up-P[s, 1]-t*(P[s, 3]-P[s, 1]); d = across(r, h_, 0., P[s, 12]+(P[s, 13]-P[s, 12])*t, P[s, 14]+(P[s, 15]-P[s, 14])*t, L[9], L[20], L[21], L[22]*a)
        if L[5] > 0.: d += L[6]*(1.-abs(np.cos(.5*L[5]*a))**.75)
        return d, a*max(P[s, 0], .02), np.arctan2(h_, r)
    if kind == BALL:
        qx, qy, qz = x-L[11], y-L[12], z-L[13]; a, b, c = P[s, 12], P[s, 13], P[s, 14]; p = (qx*P[s, 0]+qy*P[s, 1]+qz*P[s, 2])/a; q = (qx*P[s, 3]+qy*P[s, 4]+qz*P[s, 5])/b; r = (qx*P[s, 6]+qy*P[s, 7]+qz*P[s, 8])/c
        k = np.sqrt(p*p+q*q+r*r); g = np.sqrt((p/a)**2+(q/b)**2+(r/c)**2); return (k*(k-1.)/g if g > 1e-9 else -min(a, min(b, c))), p*a, np.arctan2(r, q)
    r = np.sqrt(x*x+z*z); r0, r1, y0, y1, thick, bulge = P[s, 0], P[s, 1], P[s, 2], P[s, 3], P[s, 12], P[s, 4]
    u = (r-r0)/(r1-r0); m = min(1., max(0., u)); h_ = abs(y-(y0+(y1-y0)*u+bulge*4.*m*(1.-m)))-thick; return max(h_, max(r0-r, r-r1)), r, 0.


@njit(**quick)
def limb(l, first, last, near, limbs, pieces, x, y, z):
    """Distance from a whole limb: of its pieces the nearest one counts."""
    L = limbs[l]; kind = int(L[0]); s, t = near[first], 0.
    if kind < BALL:
        best = 1e9
        for i in range(first, last):
            d, u = roughly(kind, near[i], L, pieces, x, y, z)
            if d < best: best, s, t = d, near[i], u
    return closely(kind, s, t, L, pieces, x, y, z)


@njit(**quick)
def gather(cx, cy, cz, wide, limbs, pieces, balls, who, first, near):
    """Which pieces matter within WIDE of a place. Fills WHO (limbs), FIRST (where the pieces of each begin in NEAR) and NEAR."""
    many = found = 0
    for l in range(len(limbs)):
        L = limbs[l]; reach = wide+L[3]
        if (cx-balls[l, 0])**2+(cy-balls[l, 1])**2+(cz-balls[l, 2])**2 > (balls[l, 3]+reach)**2: continue
        kind = int(L[0]); begin = found
        if kind == PLATE:
            s = int(L[1]); r = np.sqrt(cx*cx+cz*cz); t = min(1., max(0., (r-pieces[s, 0])/(pieces[s, 1]-pieces[s, 0]))); d = abs(cy-(pieces[s, 2]+(pieces[s, 3]-pieces[s, 2])*t+pieces[s, 4]*4.*t*(1.-t)))*.7-pieces[s, 12]
            if max(d, max(pieces[s, 0]-r, r-pieces[s, 1])) < reach: near[found] = s; found += 1
        elif kind == BALL: near[found] = int(L[1]); found += 1
        else:
            for s in range(int(L[1]), int(L[1]+L[2])):
                w, h = max(pieces[s, 12], pieces[s, 13]), max(pieces[s, 14], pieces[s, 15]); thin = min(min(pieces[s, 12], pieces[s, 13]), min(pieces[s, 14], pieces[s, 15]))
                if roughly(kind, s, L, pieces, cx, cy, cz)[0]-(max(w, h)-thin) < reach: near[found] = s; found += 1
        if found > begin: who[many] = l; first[many] = begin; many += 1
    first[many] = found; return many


@njit(**quick)
def field(x, y, z, limbs, pieces, who, first, near, many):
    """The distance from the skin at a place, and of what it is made there."""
    best, matter = 9., -1
    for m in range(many):
        L = limbs[who[m]]; soft = L[3]; d = limb(who[m], first[m], first[m+1], near, limbs, pieces, x, y, z)[0]
        if L[4] > 0:
            if d < best: matter = int(L[10])
            h = max(soft-abs(best-d), 0.)/soft if soft > 0 else 0.; best = min(best, d)-h*h*h*soft/6.
        else:
            if -d > best: matter = int(L[10])
            h = max(soft-abs(best+d), 0.)/soft if soft > 0 else 0.; best = max(best, -d)+h*h*h*soft/6.
    return best, matter


@njit(parallel=True, **quick)
def fill(blocks, size, rs, cos, sin, wall, ys, limbs, pieces, balls, margin, out):
    """Fills the blocks of the grid OUT that lie near a limb. In a block only cells near the skin are looked at closely."""
    fine = 4
    for b in prange(len(blocks)):
        i0, j0, k0 = blocks[b]; i1, j1, k1 = min(i0+size, len(rs)), min(j0+size, len(cos)), min(k0+size, len(ys)); im, jm, km = (i0+i1)//2, (j0+j1)//2, (k0+k1)//2
        r = rs[im]+wall[km]; cx, cy, cz = r*cos[jm], ys[km], r*sin[jm]; far = 0.
        for i in (i0, i1-1):
            for j in (j0, j1-1):
                for k in (k0, k1-1): q = rs[i]+wall[k]; far = max(far, (q*cos[j]-cx)**2+(ys[k]-cy)**2+(q*sin[j]-cz)**2)
        far = np.sqrt(far); who = np.empty(len(limbs), np.int32); first = np.empty(len(limbs)+1, np.int32); near = np.empty(len(pieces), np.int32); many = gather(cx, cy, cz, far+margin, limbs, pieces, balls, who, first, near)
        if not many: continue
        d = field(cx, cy, cz, limbs, pieces, who, first, near, many)[0]
        if abs(d) > 1.6*far+margin:
            for i in range(i0, i1):
                for j in range(j0, j1):
                    for k in range(k0, k1): out[i, j, k] = margin if d > 0 else -margin
            continue
        for i2 in range(i0, i1, fine):
            for j2 in range(j0, j1, fine):
                for k2 in range(k0, k1, fine):
                    i3, j3, k3 = min(i2+fine, i1), min(j2+fine, j1), min(k2+fine, k1); im, jm, km = (i2+i3)//2, (j2+j3)//2, (k2+k3)//2; r = rs[im]+wall[km]; x, y, z = r*cos[jm], ys[km], r*sin[jm]; q = rs[i2]+wall[k2]
                    wide = np.sqrt((q*cos[j2]-x)**2+(ys[k2]-y)**2+(q*sin[j2]-z)**2); d = field(x, y, z, limbs, pieces, who, first, near, many)[0]
                    if abs(d) > 1.7*wide:
                        for i in range(i2, i3):
                            for j in range(j2, j3):
                                for k in range(k2, k3): out[i, j, k] = min(margin, max(-margin, d))
                        continue
                    for i in range(i2, i3):
                        for j in range(j2, j3):
                            for k in range(k2, k3): q = rs[i]+wall[k]; out[i, j, k] = field(q*cos[j], ys[k], q*sin[j], limbs, pieces, who, first, near, many)[0]


@njit(inline='always', **quick)
def passed(grid, i, j, k):
    """Whether the skin passes through a cell."""
    a = grid[i, j, k] < 0
    return (grid[i+1, j, k] < 0) != a or (grid[i, j+1, k] < 0) != a or (grid[i, j, k+1] < 0) != a or (grid[i+1, j+1, k] < 0) != a or (grid[i+1, j, k+1] < 0) != a or (grid[i, j+1, k+1] < 0) != a or (grid[i+1, j+1, k+1] < 0) != a


@njit(parallel=True, **quick)
def count(grid):
    """Through how many cells of each layer the skin passes."""
    ni, nj, nk = grid.shape; out = np.zeros(ni-1, np.int64)
    for i in prange(ni-1):
        c = 0
        for j in range(nj-1):
            for k in range(nk-1): c += passed(grid, i, j, k)
        out[i] = c
    return out


@njit(parallel=True, **quick)
def cells(grid, start):
    """One corner in each cell that the skin passes through, in the middle of its crossings; and which cell that is."""
    ni, nj, nk = grid.shape; at, which = np.empty((start[-1], 3), np.float64), np.empty(start[-1], np.int64)
    for i in prange(ni-1):
        n = start[i]
        for j in range(nj-1):
            for k in range(nk-1):
                if not passed(grid, i, j, k): continue
                x = y = z = 0.; c = 0
                for u in range(2):
                    for v in range(2):
                        p, q = grid[i, j+u, k+v], grid[i+1, j+u, k+v]
                        if (p < 0) != (q < 0): x += p/(p-q); y += u; z += v; c += 1
                        p, q = grid[i+u, j, k+v], grid[i+u, j+1, k+v]
                        if (p < 0) != (q < 0): x += u; y += p/(p-q); z += v; c += 1
                        p, q = grid[i+u, j+v, k], grid[i+u, j+v, k+1]
                        if (p < 0) != (q < 0): x += u; y += v; z += p/(p-q); c += 1
                at[n, 0], at[n, 1], at[n, 2] = i+x/c, j+y/c, k+z/c; which[n] = j*nk+k; n += 1
    return at, which


@njit(inline='always', **quick)
def find(which, a, b, cell):
    while a < b:
        m = (a+b)//2
        if which[m] < cell: a = m+1
        else: b = m
    return a


@njit(parallel=True, **quick)
def quads(grid, start, which, begin, out):
    """A face between the corners of the four cells round each edge of the grid that goes through the skin. With an empty OUT it only counts them, layer by layer."""
    ni, nj, nk = grid.shape; many = np.zeros(ni, np.int64); write = len(out) > 0
    for i in prange(ni-1):
        c = 0; a0, a1, b0 = start[i], start[i+1], start[max(i-1, 0)]
        for n in range(a0, a1):
            j, k = which[n]//nk, which[n] % nk; a = grid[i, j, k] < 0
            for way in range(3):
                if way == 0:
                    if j == 0 or k == 0 or (grid[i+1, j, k] < 0) == a: continue
                    if write: q1, q2, q3 = find(which, a0, a1, (j-1)*nk+k), find(which, a0, a1, (j-1)*nk+k-1), find(which, a0, a1, j*nk+k-1)
                elif way == 1:
                    if i == 0 or k == 0 or (grid[i, j+1, k] < 0) == a: continue
                    if write: q1, q2, q3 = find(which, a0, a1, j*nk+k-1), find(which, b0, a0, j*nk+k-1), find(which, b0, a0, j*nk+k)
                else:
                    if i == 0 or j == 0 or (grid[i, j, k+1] < 0) == a: continue
                    if write: q1, q2, q3 = find(which, b0, a0, j*nk+k), find(which, b0, a0, (j-1)*nk+k), find(which, a0, a1, (j-1)*nk+k)
                if write:
                    m = begin[i]+c; out[m, 0] = n; out[m, 2] = q2
                    if a: out[m, 1], out[m, 3] = q3, q1
                    else: out[m, 1], out[m, 3] = q1, q3
                c += 1
        many[i] = c
    return many


@njit(parallel=True, **quick)
def settle(p, starts, limbs, pieces, balls, reach):
    """Moves places near the skin onto it, along the slope of the field."""
    for g in prange(len(starts)-1):
        a, b = starts[g], starts[g+1]; cx = cy = cz = far = 0.
        for i in range(a, b): cx += p[i, 0]/(b-a); cy += p[i, 1]/(b-a); cz += p[i, 2]/(b-a)
        for i in range(a, b): far = max(far, np.sqrt((p[i, 0]-cx)**2+(p[i, 1]-cy)**2+(p[i, 2]-cz)**2))
        who = np.empty(len(limbs), np.int32); first = np.empty(len(limbs)+1, np.int32); near = np.empty(len(pieces), np.int32); many = gather(cx, cy, cz, far+.02, limbs, pieces, balls, who, first, near); h = .0006
        for i in range(a, b):
            x, y, z = p[i]; x0, y0, z0 = x, y, z
            for turn in range(2):
                f = field(x, y, z, limbs, pieces, who, first, near, many)[0]; gx = (field(x+h, y, z, limbs, pieces, who, first, near, many)[0]-f)/h; gy = (field(x, y+h, z, limbs, pieces, who, first, near, many)[0]-f)/h; gz = (field(x, y, z+h, limbs, pieces, who, first, near, many)[0]-f)/h
                k = f/max(gx*gx+gy*gy+gz*gz, .25); x -= k*gx; y -= k*gy; z -= k*gz
            if (x-x0)**2+(y-y0)**2+(z-z0)**2 < reach*reach: p[i, 0], p[i, 1], p[i, 2] = x, y, z


@njit(parallel=True, **quick)
def at_places(p, starts, limbs, pieces, balls, step, wide, slope, matter, bend, grown):
    """Slope of the field, matter, growth and bend at places that are sorted into groups of neighbours. BEND: how much the skin sticks out over a distance of WIDE, one divided by metres."""
    for g in prange(len(starts)-1):
        a, b = starts[g], starts[g+1]; cx = cy = cz = far = 0.
        for i in range(a, b): cx += p[i, 0]/(b-a); cy += p[i, 1]/(b-a); cz += p[i, 2]/(b-a)
        for i in range(a, b): far = max(far, np.sqrt((p[i, 0]-cx)**2+(p[i, 1]-cy)**2+(p[i, 2]-cz)**2))
        who = np.empty(len(limbs), np.int32); first = np.empty(len(limbs)+1, np.int32); near = np.empty(len(pieces), np.int32); many = gather(cx, cy, cz, far+.05, limbs, pieces, balls, who, first, near)
        for i in range(a, b):
            x, y, z = p[i]; h = step
            gx = field(x+h, y, z, limbs, pieces, who, first, near, many)[0]-field(x-h, y, z, limbs, pieces, who, first, near, many)[0]; gy = field(x, y+h, z, limbs, pieces, who, first, near, many)[0]-field(x, y-h, z, limbs, pieces, who, first, near, many)[0]; gz = field(x, y, z+h, limbs, pieces, who, first, near, many)[0]-field(x, y, z-h, limbs, pieces, who, first, near, many)[0]
            k = 1./max(np.sqrt(gx*gx+gy*gy+gz*gz), 1e-9); slope[i, 0], slope[i, 1], slope[i, 2] = gx*k, gy*k, gz*k
            if wide > 0:
                h = wide; here, matter[i] = field(x, y, z, limbs, pieces, who, first, near, many); s = -6*here
                for n in range(6): s += field(x+(h if n == 0 else -h if n == 1 else 0.), y+(h if n == 2 else -h if n == 3 else 0.), z+(h if n == 4 else -h if n == 5 else 0.), limbs, pieces, who, first, near, many)[0]
                bend[i] = s/(h*h); best = 9.
                for m in range(many):
                    d, along, angle = limb(who[m], first[m], first[m+1], near, limbs, pieces, x, y, z)
                    if limbs[who[m], 4] < 0: d = abs(d)+.002
                    if d < best: best = d; grown[i, 0], grown[i, 1], grown[i, 2] = along, angle, who[m]


@njit(parallel=True, **quick)
def distances(p, limbs, pieces, balls, reach):
    """How far places lie from the skin, up to REACH."""
    out = np.empty(len(p))
    for i in prange(len(p)):
        who = np.empty(len(limbs), np.int32); first = np.empty(len(limbs)+1, np.int32); near = np.empty(len(pieces), np.int32); many = gather(p[i, 0], p[i, 1], p[i, 2], reach, limbs, pieces, balls, who, first, near); out[i] = min(field(p[i, 0], p[i, 1], p[i, 2], limbs, pieces, who, first, near, many)[0], reach)
    return out


@njit(inline='always', **quick)
def read(grid, i, j, k):
    """The field between the points of its grid. Beyond the border slices follow each other."""
    ni, nj, nk = grid.shape
    if i < 0 or k < 0 or i >= ni-1.001 or k >= nk-1.001: return 1.
    j = 1.+(j-1.) % (nj-2); a, b, c = int(i), min(int(j), nj-2), int(k); x, y, z = i-a, j-b, k-c
    return ((grid[a, b, c]*(1-x)+grid[a+1, b, c]*x)*(1-y)+(grid[a, b+1, c]*(1-x)+grid[a+1, b+1, c]*x)*y)*(1-z)+((grid[a, b, c+1]*(1-x)+grid[a+1, b, c+1]*x)*(1-y)+(grid[a, b+1, c+1]*(1-x)+grid[a+1, b+1, c+1]*x)*y)*z


@njit(inline='always', **quick)
def row(low, high, inverse, v):
    t = (v-low)/(high-low)*(len(inverse)-1)
    if t < 0 or t >= len(inverse)-1: return -1.
    return inverse[int(t)]+(inverse[int(t)+1]-inverse[int(t)])*(t-int(t))


@njit(parallel=True, **quick)
def openness(p, n, rays, reach, grid, rs, inv_r, half, ys, inv_y, wall_h, wall_r):
    """How open each place is: rays that end on something near make it darker."""
    out = np.empty(len(p)); da = 2*half/(grid.shape[1]-2)
    for q in prange(len(p)):
        nx, ny, nz = n[q]; ux, uy, uz = (0., -nz, ny) if abs(nx) < .8 else (nz, 0., -nx); k = 1./np.sqrt(ux*ux+uy*uy+uz*uz); ux *= k; uy *= k; uz *= k; vx, vy, vz = ny*uz-nz*uy, nz*ux-nx*uz, nx*uy-ny*ux; shut = 0.
        for m in range(len(rays)):
            a, b, c = rays[m]; dx, dy, dz = a*ux+b*vx+c*nx, a*uy+b*vy+c*ny, a*uz+b*vz+c*nz; t = .008
            for step in range(26):
                x, y, z = p[q, 0]+dx*t, p[q, 1]+dy*t, p[q, 2]+dz*t; r = np.sqrt(x*x+z*z)-np.interp(y, wall_h, wall_r); i = row(rs[0], rs[-1], inv_r, r); l = row(ys[0], ys[-1], inv_y, y)
                if i < 0 or l < 0: break
                d = read(grid, i, 1.+(np.arctan2(z, x)+half)/da, l)
                if d < .001: shut += (1.-t/reach)**2; break
                t += max(d, .004)
                if t > reach: break
        out[q] = 1.-shut/len(rays)
    return out


class Polar:
    """The grid of one slice: RADII and HEIGHTS are rows of places, ANGLES how many steps one slice is wide. With a WALL (a function of the height) radii are counted from it.
    It begins one step before the border, so that a slice reaches its neighbour. Of two grids that follow each other along the ship the last two heights of one are the first two of the other."""
    def __init__(self, radii, heights, angles, slices=12, wall=None):
        self.rs, self.ys = np.asarray(radii, float), np.asarray(heights, float); self.half = np.pi/slices; self.angles = -self.half+(np.arange(angles+2)-1)*2*self.half/angles
        self.wall = np.zeros(len(self.ys)) if wall is None else np.asarray(wall(self.ys), float)
    def place(self, i):
        r, a, y = (np.interp(i[:, k], np.arange(len(v)), v) for k, v in enumerate((self.rs, self.angles, self.ys))); r = r+np.interp(y, self.ys, self.wall); return np.stack([r*np.cos(a), y, r*np.sin(a)], 1)


def graded(low, high, step):
    """Places from LOW to HIGH; STEP(place) is how far apart they are there."""
    out = [low]
    while out[-1] < high: out.append(out[-1]+step(out[-1]))
    return low+(np.array(out)-low)*(high-low)/(out[-1]-low)


def turned_by(angle): c, s = np.cos(angle), np.sin(angle); return np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])


class Body:
    def __init__(self, slices=12, kinds=12):
        self.slices, self.kinds, self.limbs, self.sign, self.stage, self.matters, self.calm = slices, kinds, [], 1., 0, [], (1e6, 2e6); self.waves = np.zeros((0, 8))

    def matter(self, name):
        if name not in self.matters: self.matters.append(name)
        return self.matters.index(name)
    def cut(self): self.sign = -1.; self.stage += 1; return self
    def add(self): self.sign = 1.; self.stage += 1; return self

    def _limb(self, kind, pieces, middle, size, soft, matter, flutes=0, deep=0., growth=0., often=0., power=2., frame=None):
        L = np.zeros(LIMB); L[0], L[2:11] = kind, (len(pieces), soft, self.sign, flutes, deep, growth, often, power, self.matter(matter))
        if frame is not None: L[11:11+len(frame)] = frame
        self.limbs.append((self.stage, L, pieces, np.asarray(middle, float), size))

    def way(self, points, wide, high=None, up=(0, 1, 0), soft=.04, matter='bronze', flutes=0, deep=0., twist=0., growth=0., often=0., power=2., phase=None):
        """UP: the direction of HIGH, one or one for each point. PHASE says for each point how far its furrows are turned, instead of TWIST. FLUTES: how many furrows run along it, DEEP how deep, TWIST how many turns they make in a metre. GROWTH and OFTEN: rings of its growth. POWER above 2 makes it squarer."""
        p = np.asarray(points, float); n = len(p); wide = np.broadcast_to(np.asarray(wide, float), n); high = wide if high is None else np.broadcast_to(np.asarray(high, float), n); up = np.broadcast_to(np.asarray(up, float), (n, 3))
        ahead = np.gradient(p, axis=0) if n > 2 else np.repeat(p[1:]-p[:1], 2, 0); ahead = ahead/np.maximum(np.linalg.norm(ahead, axis=1, keepdims=True), 1e-9); side = np.cross(up, ahead); weak = np.linalg.norm(side, axis=1, keepdims=True) < .02; side = np.where(weak, np.cross((1., .1, .2), ahead), side); side /= np.linalg.norm(side, axis=1, keepdims=True)
        long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; turn = long*twist*TAU*(flutes or 1) if phase is None else np.asarray(phase, float); middle = (p.min(0)+p.max(0))/2; rows = np.zeros((n-1, PIECE)); rows[:, 0:3], rows[:, 3:6], rows[:, 6:9], rows[:, 9:12] = p[:-1], p[1:], side[:-1], side[1:]
        for column, values in ((12, wide), (14, high), (16, long), (18, turn)): rows[:, column], rows[:, column+1] = values[:-1], values[1:]
        self._limb(WAY, rows, middle, np.linalg.norm(p-middle, axis=1).max()+max(wide.max(), high.max()), soft, matter, flutes, deep, growth, often, power); return self

    def turned(self, profile, wide, high=None, middle=(0, 0, 0), axis=(0, 1, 0), side=None, soft=.04, matter='bronze', flutes=0, deep=0., power=2., furrows=(0, 0., 0)):
        """FLUTES are notches across a ring, FURROWS (how many, how deep, how many turns round the whole ring) run along it."""
        p = np.atleast_2d(np.asarray(profile, float)); n = len(p); wide = np.broadcast_to(np.asarray(wide, float), n); high = wide if high is None else np.broadcast_to(np.asarray(high, float), n)
        if n == 1: p, wide, high = np.repeat(p, 2, 0), np.repeat(wide, 2), np.repeat(high, 2)
        rows = np.zeros((len(p)-1, PIECE)); rows[:, 0:2], rows[:, 2:4] = p[:-1], p[1:]
        for column, values in ((12, wide), (14, high)): rows[:, column], rows[:, column+1] = values[:-1], values[1:]
        middle, axis = np.asarray(middle, float), np.asarray(axis, float)/np.linalg.norm(axis); side = np.asarray(side if side is not None else ((1, 0, 0) if abs(axis[0]) < .9 else (0, 1, 0)), float); side = side-axis*(side@axis); side /= np.linalg.norm(side)
        self._limb(TURNED, rows, middle, np.hypot(p[:, 0], p[:, 1]).max()+max(wide.max(), high.max()), soft, matter, flutes, deep, power=power, frame=np.r_[middle, axis, side, furrows[0], furrows[1], furrows[0]*furrows[2]]); return self

    def ball(self, middle, sizes, frame=None, soft=.04, matter='bronze'):
        """FRAME: the three directions of its SIZES, as rows."""
        sizes, rows = np.broadcast_to(np.asarray(sizes, float), 3), np.zeros((1, PIECE)); rows[0, 0:9], rows[0, 12:15] = (np.eye(3) if frame is None else np.asarray(frame, float)).ravel(), sizes; self._limb(BALL, rows, middle, sizes.max(), soft, matter, frame=np.r_[middle, 0, 1, 0, 1, 0, 0]); return self

    def plate(self, r0, r1, y0, y1, thick, bulge=0., soft=.04, matter='bronze'): rows = np.zeros((1, PIECE)); rows[0, 0:5], rows[0, 12] = (r0, r1, y0, y1, bulge), thick; self._limb(PLATE, rows, (0, 0, 0), 1e6, soft, matter); return self

    def sway(self, amount, lengths, seed=1, many=7, calm=(1e6, 2e6)):
        """Slow waves that bend everything by about AMOUNT metres. LENGTHS: the shortest and the longest. Between the two heights CALM they end."""
        self.waves, self.calm = self._waves(amount, lengths, seed, many), calm; return self
    def _waves(self, amount, lengths, seed, many, radius=7.):
        chance = np.random.default_rng(seed); rows = []; each = self.slices//self.kinds
        for i in range(many):
            long = lengths[0]*(lengths[1]/lengths[0])**((i+.5)/many); d = chance.normal(size=3); d /= np.linalg.norm(d); k = TAU/long; around = each*round(k*d[0]*radius/each); w = chance.normal(size=3); w /= np.linalg.norm(w)
            rows.append([around, k*d[1], k*d[2], chance.uniform(0, TAU), amount*np.sqrt(2/many)*(long/lengths[1])**.5, *w])
        return np.array(rows)

    def slice(self, k):
        """What of the ship comes near slice K. A limb of the K-th kind stands in every KINDS-th slice."""
        half, step, found = np.pi/self.slices, TAU/self.slices, []; here = lambda waves: np.c_[waves[:, :3], waves[:, 3:4]+waves[:, :1]*k*step, waves[:, 4:]] if len(waves) else waves
        for number, (stage, L, rows, middle, size) in enumerate(self.limbs):
            out, angle = np.hypot(middle[0], middle[2]), np.arctan2(middle[2], middle[0])
            if out < 1e-6: found.append(((stage, -9., number), L, rows, middle, size)); continue
            for again in range(self.slices//self.kinds):
                turn = (again*self.kinds-k)*step; local = (angle+turn+np.pi) % TAU-np.pi
                if out > size+.1 and abs(local)-np.arcsin(min(1., (size+.1)/out)) > half: continue
                m = turned_by(turn); q = rows.copy()
                if L[0] == WAY:
                    # A long limb counts by its pieces: one of them has to come near.
                    for c in (0, 3, 6, 9): q[:, c:c+3] = rows[:, c:c+3]@m.T
                    a, r = np.arctan2(q[:, 2], q[:, 0]), np.hypot(q[:, 0], q[:, 2]); near = np.abs(a) < half+(np.maximum(q[:, 12:16].max(), .02)+.12+np.linalg.norm(q[:, 3:6]-q[:, :3], axis=1))/np.maximum(r, .2)
                    if not near.any(): continue
                    q = q[max(0, near.argmax()-1):len(near)-near[::-1].argmax()+1]
                elif L[0] == BALL:
                    for c in (0, 3, 6): q[:, c:c+3] = rows[:, c:c+3]@m.T
                M = L.copy(); M[2] = len(q)
                if L[0] in (TURNED, BALL):
                    for c in (11, 14, 17): M[c:c+3] = m@L[c:c+3]
                found.append(((stage, round(local, 6), number), M, q, m@middle, size))
        found.sort(key=lambda one: one[0]); limbs, first = np.array([one[1] for one in found]), 0
        for L, one in zip(limbs, found): L[1] = first; first += len(one[2])
        return Slice(limbs, np.concatenate([one[2] for one in found]), np.array([[*one[3], one[4]] for one in found]), here(self.waves), self.calm, self.matters, np.array([one[0][2] for one in found]))


class Slice:
    def __init__(self, limbs, pieces, balls, waves, calm, matters, numbers): self.shape, self.waves, self.calm, self.matters, self.numbers = (limbs, pieces, balls), waves, calm, matters, numbers

    def grid(self, polar, margin=.03, size=16):
        """The field at all places of a grid. Far from the skin only its sign is right."""
        out = np.full((len(polar.rs), len(polar.angles), len(polar.ys)), margin, np.float32); shape = out.shape; blocks = np.array([(i, j, k) for i in range(0, shape[0], size) for j in range(0, shape[1], size) for k in range(0, shape[2], size)], np.int64)
        fill(np.random.default_rng(1).permutation(blocks), size, polar.rs, np.cos(polar.angles), np.sin(polar.angles), polar.wall, polar.ys, *self.shape, margin, out); return out

    def skin(self, polar, grid=None):
        """Points and faces of the whole skin, as fine as the grid, and which points the neighbours have too."""
        grid = self.grid(polar) if grid is None else grid; start = np.r_[0, np.cumsum(count(grid))]; index, which = cells(grid, start); many = quads(grid, start, which, np.zeros(1, np.int64), np.empty((0, 4), np.int64))
        begin = np.r_[0, np.cumsum(many)]; faces = np.empty((begin[-1], 4), np.int64); quads(grid, start, which, begin, faces); points = polar.place(index); ni, nj, nk = grid.shape
        j, k = which//nk, which % nk; edge = (j == 0) | (j == nj-2) | (k == 0) | (k == nk-2); self._grouped(points, lambda p, starts: settle(p, starts, *self.shape, .9*max(np.diff(polar.ys).max(), np.diff(polar.rs).max())), back=True); return points, faces, edge

    def _grouped(self, points, work, back=False):
        """Calls WORK with the points in groups of neighbours, and says in which order they were."""
        p = np.asarray(points, float); key = np.floor(p/.10).astype(np.int64); order = np.lexsort(key.T); new = np.r_[True, (np.diff(key[order], axis=0) != 0).any(1)]; starts = np.r_[np.flatnonzero(new), len(p)]; q = p[order]; work(q, starts)
        if back: points[order] = q
        return order

    def about(self, points, step, wide=0.):
        """For each of POINTS: the direction in which the skin looks, its matter, how much it sticks out over a distance WIDE, and where on which limb it lies."""
        n = len(points); slope, matter, bend, grown = np.empty((n, 3)), np.zeros(n, np.int64), np.zeros(n), np.zeros((n, 3)); order = self._grouped(points, lambda p, starts: at_places(p, starts, *self.shape, step, wide, slope, matter, bend, grown))
        back = np.empty(n, np.int64); back[order] = np.arange(n); grown[:, 2] = self.numbers[grown[:, 2].astype(int)] if wide else 0; return slope[back], matter[back], bend[back], grown[back]

    def far(self, points, reach=.1): return distances(np.asarray(points, float), *self.shape, reach)

    def open(self, points, normals, polar, grid, rays=48, reach=1.):
        i = np.arange(rays)+.5; z = np.sqrt(1-i/rays); r = np.sqrt(i/rays); a = i*2.39996; ways = np.stack([r*np.cos(a), r*np.sin(a), z], 1); inverse = lambda v: np.interp(np.linspace(v[0], v[-1], 4*len(v)), v, np.arange(len(v)))
        return openness(np.asarray(points, float), np.asarray(normals, float), ways, reach, grid, polar.rs, inverse(polar.rs), polar.half, polar.ys, inverse(polar.ys), polar.ys, polar.wall)

    def bent(self, points, normals=None):
        """Bends finished points, and the way they look, by the slow waves of the ship."""
        def moved(p):
            a, r, s = np.arctan2(p[:, 2], p[:, 0]), np.hypot(p[:, 0], p[:, 2]), np.zeros_like(p)
            for W in self.waves: s += (W[4]*np.sin(W[0]*a+W[1]*r+W[2]*p[:, 1]+W[3]))[:, None]*W[5:8]
            t = np.clip((p[:, 1:2]-self.calm[0])/(self.calm[1]-self.calm[0]), 0, 1); s *= 1-t*t*(3-2*t); c, n = p[:, 0]/np.maximum(r, 1e-6), p[:, 2]/np.maximum(r, 1e-6); return p+np.stack([s[:, 0]*c-s[:, 2]*n, s[:, 1], s[:, 0]*n+s[:, 2]*c], 1)
        p = np.asarray(points, float); q = moved(p)
        if normals is None: return q
        # Normals turn with the inverse of what bends the points.
        h = 1e-3; J = np.stack([(moved(p+h*np.eye(3)[k])-q)/h for k in range(3)], 2); n = np.linalg.solve(J.transpose(0, 2, 1), np.asarray(normals, float)[..., None])[..., 0]; return q, n/np.linalg.norm(n, axis=1, keepdims=True)
