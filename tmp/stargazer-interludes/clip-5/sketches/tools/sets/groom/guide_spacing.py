"""Control width and curvature for the shared full and preview guides."""
import numpy as np

from facial_fibres import unit


def broaden(group, scale):
    width = group.width if group.width is not None else np.ones(len(group.points))
    group.width = np.clip(width * scale,.16,1.95)


def soften(points,live_samples):
    """Round hairpins that would fold a ribbon when sampled more sparsely.

    Work on the same curves in both cases. Keep the roots fixed. Move
    just the knots near a tight bend toward the local chord and repeat
    with the same knot spacing used in the lower density packet.
    """
    m = points.shape[1]
    dense = np.arange(m)
    light = np.linspace(0,m-1,min(m,live_samples)).round().astype(int)
    active = np.arange(len(points))
    for _ in range(10):
        selected = points[active]
        move = np.zeros_like(selected)
        for knots in (dense,light):
            if knots is light and len(light)==m:
                continue
            q = selected[:,knots]
            edge = unit(np.diff(q,axis=1))
            dot = (edge[:,1:]*edge[:,:-1]).sum(axis=2)
            a,b = np.nonzero(dot<.09)
            d = .5*(q[a,b]+q[a,b+2])-q[a,b+1]
            move[a,knots[b+1]] += .38*d
        hot = np.flatnonzero(np.any(move!=0.,axis=(1,2)))
        if not len(hot):
            break
        active = active[hot]
        points[active] += move[hot]
    else:
        # A sharp reversal with an almost stationary point can survive
        # a local smoothing pass. Ease only those small folds toward the
        # tip chord until both polygonal samplings have a rounded turn.
        t = np.linspace(0.,1.,m)[None,:,None]
        for _ in range(16):
            selected = points[active]
            close = np.zeros(len(active),bool)
            for knots in (dense,light):
                d = np.diff(selected[:,knots],axis=1)
                itself = np.linalg.norm(d,axis=-1)
                c = unit(d)
                dot = np.sum(c[:,1:]*c[:,:-1],axis=2)
                close |= (dot<.15).any(axis=1)|(itself<.036).any(axis=1)
            active = active[close]
            if not len(active):
                break
            q = selected[close]
            chord = q[:,:1]+t*(q[:,-1:]-q[:,:1])
            points[active] += .19*(chord-q)
