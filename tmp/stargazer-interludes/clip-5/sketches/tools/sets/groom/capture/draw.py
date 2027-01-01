import numpy as np
from numba import njit


@njit(cache=False)
def lines(px, z, tone, zb, img):
    n, m = z.shape
    h, w = img.shape
    for i in range(n):
        for j in range(m-1):
            x0, y0, x1, y1 = px[i, j, 0], px[i, j, 1], px[i, j+1, 0], px[i, j+1, 1]
            steps = int(max(abs(x1-x0), abs(y1-y0))*1.3)+1
            for s in range(steps):
                f = (s+.5)/steps
                x, y = int(x0+(x1-x0)*f), int(y0+(y1-y0)*f)
                if x < 0 or y < 0 or x >= w or y >= h:
                    continue
                d = z[i, j]+(z[i, j+1]-z[i, j])*f
                if d < zb[y, x]:
                    zb[y, x] = d
                    img[y, x] = tone[i, j]+(tone[i, j+1]-tone[i, j])*f
