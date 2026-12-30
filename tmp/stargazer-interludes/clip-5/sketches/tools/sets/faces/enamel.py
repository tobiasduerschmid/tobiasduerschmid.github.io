"""Dental coordinates in millimetres measured per performer, unrelated to UV paint."""
import numpy as np
from tissues import clusters


def oral_tissues(data):
    vertices = data['head_v']*1000.
    shape = slice(24049,28295)
    p = vertices[shape]
    weights = clusters(data)[shape]
    def part(label):
        return weights@np.array([label in name for name in data['bones']],float)
    tongue = np.clip(part('Tongue'),0,1)
    upper,lower = part('TeethUpper'),part('TeethLower')
    center = vertices[[2883,2905]].mean(0)
    x = p[:,0]-center[0]
    z = p[:,2]-center[2]
    depth = p[:,1]-center[1]
    # Upper and lower central incisors are offset in depth. Find the biting
    # edge of each arch on the actual sculpt, including the Captain's overbite.
    incisor = abs(x)<5.8
    occlusal = []
    for high,w in [(True,upper),(False,lower)]:
        region = incisor&(w>.997)
        front = np.percentile(depth[region],5.)
        region &= depth<front+5.
        occlusal.append(np.percentile(z[region],1. if high else 99.))
    high = upper>lower
    height = np.where(high,z-occlusal[0],occlusal[1]-z)
    # Distance behind the most anterior enamel on either side of the midline.
    facing = np.percentile(depth[(upper>.997)&incisor&(abs(height)<3.)],7.)
    return np.column_stack((upper-lower,tongue,height,depth-facing))


def contour_incisors(data):
    """Round the free incisal edges on the editable, neutral upper arch.

    The lower arch, tongue, labial and palatal contact planes and central
    speech strip stay fixed. Both halves of the source topology use the
    same ordering. Deltas run along local up, measured in millimetres.
    """
    p = data['head_v']
    for offset in (0, 2167):
        shoulder = np.array([25032, 25019, 25006, 24997]) + offset
        p[shoulder, 2] += .001*np.array([.038, .074, .051, .016])
        # The lateral cutting edge runs from the canine towards the midline.
        edge = slice(24924+offset, 24932+offset)
        p[edge, 2] += .001*np.array([.046, .083, .112, .123, .106, .084, .055, .028])
        bevel = np.array([24912, 24909, 24905, 24904, 24907, 24913]) + offset
        p[bevel, 2] += .001*np.array([.034, .054, .063, .062, .041, .027])


def oral_layers(data, boundary):
    """Measure how far the skin wraps *inside* the vermilion loop.

    Euclidean distance from the incisors confuses the wall of the cheek
    with the outside of the face. Follow the actual loops of the mesh from
    the palate up to that edge. The seal lies 8 rings in at the midline.
    """
    triangles = data['head_tri'][data['head_mat']==0]
    count = len(data['head_v'])
    graph = [[] for _ in range(count)]
    for a,b,c in triangles.tolist():
        graph[a].append(b)
        graph[b].append(c)
        graph[c].append(a)
    allowed = np.ones(count,bool)
    allowed[boundary] = False
    depth = np.zeros(count)
    rim = [3154]
    allowed[3154] = False
    for index in rim:
        for neighbour in graph[index]:
            if allowed[neighbour]:
                allowed[neighbour] = False
                rim.append(neighbour)
    if not allowed[17088] or allowed[12415] or allowed[12742]:
        raise ValueError('The mouth boundary must separate inner lips from face')
    allowed[boundary] = True
    layer = list(map(int,boundary))
    for step in range(1,17):
        following = []
        for index in layer:
            for neighbour in graph[index]:
                if not allowed[neighbour]:
                    allowed[neighbour] = True
                    depth[neighbour] = step
                    following.append(neighbour)
        layer = following
    depth[~allowed] = 16
    return depth


def inner_mouth(data, boundary):
    return np.clip((oral_layers(data,boundary)-4.)/12.,0.,1.)
