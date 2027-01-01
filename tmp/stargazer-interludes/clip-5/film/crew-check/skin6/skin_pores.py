"""Pore relief fixed in the rest chart, reconstructed from exported slopes."""
import cv2
import numpy as np
from scipy.fft import rfft2, irfft2, fftfreq, rfftfreq
from scipy.ndimage import gaussian_filter

from face_chart import (EXPORT, HEIGHT, PER_MM, RECT, WIDTH, crop, fade, feather,
                        noise_field, read, smooth)

ROOT = EXPORT / "Scalable_Normals"


def tile_height(tile):
    """Integrate a periodic tangent map. Orient row slopes by the mixed derivative."""
    texture = read(ROOT / f"T_Pores_{tile}_Normal3C.png").astype("f4") / 255.
    x, y, tight, open_ = texture.transpose(2, 0, 1)
    x = (x-x.mean())*2
    y = (y-y.mean())*2
    cross = np.mean(np.gradient(x, axis=0)*np.gradient(y, axis=1))
    y *= np.sign(cross)

    # Least-squares height. The zero frequency and very long slopes
    # already belong to the fitted mesh and the face's scanned relief.
    rows, cols = x.shape
    v = (np.float32(2*np.pi)*fftfreq(rows)).astype("f4")[:, None]
    u = (np.float32(2*np.pi)*rfftfreq(cols)).astype("f4")[None, :]
    radius = u*u+v*v
    coefficients = 1j*(u*rfft2(x)+v*rfft2(y))/np.maximum(1.e-7, radius)
    highpass = 1-np.exp(-.5*(.051*cols)**2*radius)
    height = irfft2(coefficients*highpass, s=x.shape)
    crest = gaussian_filter(.56*(1.-tight)+.44*open_, .64, mode="wrap")
    crest -= gaussian_filter(crest, 9.3, mode="wrap")
    curvature = irfft2(radius*rfft2(height)*np.exp(-.5*1.15**2*radius), s=x.shape)
    if not np.corrcoef(curvature.ravel(), crest.ravel())[0, 1] > .71:
        raise ValueError(f"Incorrect relief orientation in {tile}")
    return np.stack((height, crest), axis=2)


def coordinates(noise):
    """Vary the pore scale along the exported flow without folding the UV chart."""
    flow = np.load(ROOT / "T_Pores_FlowMap.rgba16.npy")[..., :2].astype("f4")/32767.5-1.
    flow = gaussian_filter(flow, (3.3, 3.3, 0))

    def displacement():
        return .72*noise(11.5)+.23*noise(4.4)+.064*noise(.94)

    y, x = np.ogrid[:HEIGHT, :WIDTH]
    u = (x.astype("f4")+RECT[0])/PER_MM + .83*crop(flow[..., 0]) + displacement()
    v = (y.astype("f4")+RECT[1])/PER_MM - .83*crop(flow[..., 1]) + displacement()
    uy, ux = np.gradient(u)
    vy, vx = np.gradient(v)
    if not np.min(ux*vy-uy*vx)*PER_MM**2 > .05:
        raise ValueError("Folded pore chart")
    return u, v


def grooves(regions):
    noise = noise_field(seed=45032)
    u, v = coordinates(noise)
    density = fade(.56*noise(3.1)+.32*noise(1.01)+.24*noise(.53), -.89, .71)
    height = np.zeros_like(u)
    crest = np.zeros_like(u)
    nose, cheek, _, lids = map(crop, regions)
    bridge = fade(nose, .17, .87)

    def add(tile, period, angle, weight, stretch=1.):
        data = tile_height(tile)
        cosine, sine = np.float32(np.cos(angle)), np.float32(np.sin(angle))
        # Reduce modulo in floating point before the fixed-point tap lookup.
        x = ((cosine*u-sine*v)*(data.shape[1]/period)) % data.shape[1]
        y = ((sine*u+cosine*v)*(data.shape[0]*stretch/period)) % data.shape[0]
        detail = cv2.remap(data, x, y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
        height[:] += detail[..., 0]*(period/data.shape[1])*weight
        crest[:] += detail[..., 1]*weight

    # The spacing of the primary field is broader on the cheek. The
    # nose and lids keep close pores and interrupted parallel furrows.
    size = 1.98
    add("Neutral", 24.*size, .29, (.47+.69*density)*(1.-.70*bridge), 1.16)
    add("Nose", 16.4*(.77+.23*size), -.18, (.13+.52*bridge+.037*cheek)*(1.18-.4*density))
    add("Horizontal", 18.7*(.32+.68*size), .064, (.104+.21*lids+.043*cheek)*(1.2-.5*density))
    add("Vertical", 13.1*(.32+.68*size), -.38, (.03+.072*cheek)*(.47+density))
    mask = read(ROOT / "T_Pores_PoreMask.png")[..., 0].astype("f4")
    detail = crop(mask.repeat(2, 0).repeat(2, 1)/255.)
    weight = fade(detail, .035, .49)*(.91+.33*detail)

    # Differentiate after remapping so the slopes agree with the height.
    height *= weight
    crest *= weight
    height = smooth(height, .035)-smooth(height, 1.46)
    dy, dx = np.gradient(height)
    crest = smooth(crest, .042)-smooth(crest, .34)
    cavity = crest*.96+.49*(height-smooth(height, .27))/.047
    edge = feather(12., 72.)
    red = read(ROOT / "T_Pores_RegionMask.png")[..., 0].astype("f4")/255.
    temple = smooth(crop(red), 1.3)*(1.-fade(np.arange(HEIGHT)[:, None]/HEIGHT, .29, .45))*weight

    def encode(field, span):
        return np.uint8(np.clip(np.round(edge*field*(127./span))+128, 0, 255))

    relief = np.stack((encode(-PER_MM*dx, .42), encode(PER_MM*dy, .42),
                       encode(cavity, .84), np.uint8(np.clip(temple*edge*255+.5, 0, 255))), axis=-1)
    return secondary_furrows(relief, nose, cheek)


def secondary_furrows(relief, nose, cheek):
    """Add short, interrupted creases in the flow frame of the scanned pores."""
    seed = 65478
    rng = np.random.default_rng(seed)
    noise = noise_field(seed=seed)
    u, v = coordinates(noise)
    parcel = noise(3.8)
    size = round(180*PER_MM)

    def family(count, angle, scatter, length, depth):
        field = np.zeros((size, size), np.float32)
        x, y = rng.uniform(10, size-10, (2, count))
        heading = rng.normal(angle, scatter, count)
        run = (.35+np.minimum(3., rng.exponential(.78, count)))*length*PER_MM
        x1 = (x+np.cos(heading)*run).round().astype(int)
        y1 = (y+np.sin(heading)*run).round().astype(int)
        contrast = depth*rng.uniform(.2, 1.9, count)
        for a, b, c, d, value in zip(x.astype(int), y.astype(int), x1, y1, contrast):
            cv2.line(field, (a, b), (c, d), float(value), 1)
        blur = cv2.GaussianBlur(field, (0, 0), .082*PER_MM)
        # Each side follows the same broad direction with its own local bends.
        offset = .38*noise(4.1)
        along = np.abs(u-104.17)+.34*offset+.025*noise(.5)
        across = v+.13*noise(1.7)+.032*noise(.49)
        return cv2.remap(blur, PER_MM*along, PER_MM*across, cv2.INTER_CUBIC,
                         borderMode=cv2.BORDER_WRAP)

    height = -family(16900, -.67, .18, 1.98, .084)
    height -= family(19900, .52, .21, 1.43, .073)
    height -= family(23040, 1.68, .32, 1.09, .042)
    height *= np.clip(1.+.42*parcel+.18*noise(.72), .23, 1.65)
    height -= smooth(height, .34)
    weight = np.clip(.72*cheek+.62*relief[..., 3]/255.+.22*nose, 0, 1.)
    height *= weight*feather(6, 58)
    dy, dx = np.gradient(height)
    delta = np.stack((-dx*PER_MM/.42, dy*PER_MM/.42, (height-smooth(height, .28))/.050), axis=-1)
    relief[..., :3] = np.uint8(np.clip(np.rint(relief[..., :3]+delta*(127.*.82)), 0, 255))
    return relief
