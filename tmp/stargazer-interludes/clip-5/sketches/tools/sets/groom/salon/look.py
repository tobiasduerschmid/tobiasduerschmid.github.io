"""Quick pictures of a head of hair from any side, drawn on the processor in a second or two.

They show shape, outline, flow, coverage and hairline. They do not show the film's light;
for that use the player. Run through blend.sh light (needs numba).
"""
import numpy as np
from numba import njit, prange
from PIL import Image


@njit(cache=True)
def _mesh(px, depth, tri, shade, zbuf, img, colour):
    h, w = zbuf.shape
    for t in range(len(tri)):
        a, b, c = tri[t]
        x0, y0, x1, y1, x2, y2 = px[a, 0], px[a, 1], px[b, 0], px[b, 1], px[c, 0], px[c, 1]
        lo_x, hi_x = int(max(0, np.floor(min(x0, x1, x2)))), int(min(w-1, np.ceil(max(x0, x1, x2))))
        lo_y, hi_y = int(max(0, np.floor(min(y0, y1, y2)))), int(min(h-1, np.ceil(max(y0, y1, y2))))
        den = (y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
        if abs(den) < 1e-12:
            continue
        for y in range(lo_y, hi_y+1):
            for x in range(lo_x, hi_x+1):
                u = ((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/den
                v = ((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/den
                s = 1-u-v
                if u < -1e-4 or v < -1e-4 or s < -1e-4:
                    continue
                z = u*depth[a]+v*depth[b]+s*depth[c]
                if z < zbuf[y, x]:
                    zbuf[y, x] = z
                    k = u*shade[a]+v*shade[b]+s*shade[c]
                    for q in range(3):
                        img[y, x, q] = k*(u*colour[a, q]+v*colour[b, q]+s*colour[c, q])


@njit(cache=True)
def _hair(px, depth, n, m, tone, width, zbuf, near, cover, colour, bias):
    h, w = zbuf.shape
    for i in range(n):
        for j in range(m-1):
            a, b = i*m+j, i*m+j+1
            dx, dy = px[b, 0]-px[a, 0], px[b, 1]-px[a, 1]
            steps = int(np.ceil(max(abs(dx), abs(dy))*1.5))+1
            for s in range(steps):
                f = (s+.5)/steps
                x, y = int(px[a, 0]+dx*f), int(px[a, 1]+dy*f)
                if x < 0 or y < 0 or x >= w or y >= h:
                    continue
                z = depth[a]+(depth[b]-depth[a])*f
                if z > zbuf[y, x]+bias:
                    continue
                k = tone[a]+(tone[b]-tone[a])*f
                cover[y, x] += width[i]/1.5
                if z < near[y, x]:
                    near[y, x] = z
                    colour[y, x, 0] = k
                    colour[y, x, 1] = float(i % 97)/97.


def camera(yaw, pitch):
    """Yaw 0 looks at the face, 90 at the person's left ear, 180 at the back. Pitch looks down."""
    u, p = np.radians(yaw), np.radians(pitch)
    fwd = -np.array([np.sin(u)*np.cos(p), -np.cos(u)*np.cos(p), np.sin(p)])
    right = np.cross(fwd, [0, 0, 1.])
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    return right, up, fwd


def picture(head, locks, yaw=0, pitch=0, size=900, span=.34, centre=None, paint=None,
            hair=(.032, .024, .02), light=(.4, -.5, .75)):
    """locks: list of (points n×m×3, width in pixels or None). paint: colour per skin point."""
    right, up, fwd = camera(yaw, pitch)
    c = head.origin+[0, 0, .03] if centre is None else np.asarray(centre)
    scale = size/span

    def project(p):
        d = p-c
        return np.stack((size/2+d@right*scale, size/2-d@up*scale), -1), d@fwd
    zbuf = np.full((size, size), 1e9)
    img = np.zeros((size, size, 3))
    img[:] = (.05, .09, .13)
    px, depth = project(head.v)
    L = np.asarray(light, float)
    L /= np.linalg.norm(L)
    world = right*L[0]+up*L[2]-fwd*L[1]*-1 if False else L
    shade = .35+.65*np.clip(head.normal@world, 0, 1)
    colour = np.tile(np.array([[.78, .58, .47]]), (len(head.v), 1)) if paint is None else np.asarray(paint, float)
    _mesh(px, depth, head.tri, shade, zbuf, img, colour)
    near = np.full((size, size), 1e9)
    cover = np.zeros((size, size))
    tint = np.zeros((size, size, 2))
    half = L-fwd
    half /= np.linalg.norm(half)
    for points, width in locks:
        n, m = points.shape[:2]
        flat = points.reshape(-1, 3)
        px, depth = project(flat)
        t = np.gradient(points, axis=1)
        t /= np.maximum(np.linalg.norm(t, axis=2, keepdims=True), 1e-12)
        tl = t.reshape(-1, 3)@world
        th = t.reshape(-1, 3)@half
        tone = .30+.55*np.sqrt(np.clip(1-tl*tl, 0, 1))+1.6*np.clip(1-th*th, 0, 1)**40
        wid = np.full(n, 1. if width is None else width) if np.isscalar(width) or width is None else np.asarray(width, float)
        _hair(px, depth, n, m, tone, wid, zbuf, near, cover, tint, .0004)
    alpha = 1-np.exp(-cover)
    k = tint[..., 0]*(.8+.4*tint[..., 1])
    out = img*(1-alpha[..., None])+alpha[..., None]*k[..., None]*np.array(hair)*3.2
    return Image.fromarray((255*np.clip(out, 0, 1)**(1/2.2)).astype('u1'))


def sheet(pictures, columns, labels=None):
    from PIL import ImageDraw
    w, h = pictures[0].size
    rows = -(-len(pictures)//columns)
    page = Image.new('RGB', (w*columns, h*rows))
    for i, p in enumerate(pictures):
        page.paste(p, (w*(i % columns), h*(i//columns)))
        if labels:
            ImageDraw.Draw(page).text((w*(i % columns)+6, h*(i//columns)+4), labels[i], fill=(255, 255, 90))
    return page


ROUND = ((0, 0), (40, 0), (90, 0), (140, 0), (180, 0), (-140, 0), (-90, 0), (-40, 0), (0, 70), (180, 40), (90, 35), (-90, 35))


def all_round(head, locks, size=640, views=ROUND, **more):
    return sheet([picture(head, locks, y, p, size, **more) for y, p in views], 4,
                 ['yaw %d pitch %d' % v for v in views])
