"""Fitted maintenance hardware for the exposed plates of the flight hull.

All distances are in metres. Use Blender's spatial index on the welded
hull before adding any fittings so a deck under a window or behind
another plate never gets hardware that would break through its cover.
"""
from math import ceil, cos, sin, tau

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from boarding_castings import (Casting, AMBER, BRASS, IRON, RECESS, SILVER,
                               SLATE, SMOKE, STEEL, WEATHERED)


def socket(part, x, y, z, radius):
    back = [(x+radius*cos(i*tau/6), y+radius*sin(i*tau/6), z) for i in range(6)]
    head = [(a,b,z+.05) for a,b,_ in back]
    part.strip(back,head,IRON)
    part.face(STEEL,*head[:4])
    part.face(STEEL,head[0],*head[3:])


def cover(width, height, style):
    """A lightly bevelled inspection plate or a recessed air exchanger."""
    part = Casting()
    w,h = min(9.8,width*.78),min(4.7,height*.74)
    part.panel(RECESS,0,0,.061,w,h,.18,.05,0,.21)
    if style%4 == 1 and w>3.9 and h>1.54:
        for i in range(6):
            part.panel(STEEL if i%2 else IRON,0,(i-2.5)*h*.13,.174,w-.46,h*.089,.142,.04)
        part.panel(BRASS,w*.26,0,.19,.107,h-.28,.15,.022)
    else:
        paint = (SMOKE,IRON,SLATE,WEATHERED,SMOKE,STEEL)[style%6]
        part.panel(paint,0,0,.116,w-.25,h-.25,.101,.062,0,.19)
        part.panel(IRON,.26*w,.08*h,.151,.39,h*.41,.081,.03)
        part.panel(SILVER,.26*w,.08*h,.17,.106,h*.31,.035,.018)
        if style%3 == 0:
            part.panel(AMBER,-.24*w,-.23*h,.145,.21*w,.097,.07,.017)
        if w>=4.3 and h>1.79:
            for side in (-1,1):
                for end in (-1,1):
                    socket(part,(w*.5-.31)*side,(h*.5-.34)*end,.112,.094)
    return part


def plates(vertices, faces, finishes, install):
    # The original loft was emitted as ABC, ACD. Restrict the search
    # to those continuous quads. Never bridge a cut edge or a material.
    tree = BVHTree.FromPolygons(vertices.tolist(), faces.tolist(), all_triangles=True)
    pair = (faces[:-1,0] == faces[1:,0]) & (faces[:-1,2] == faces[1:,1])
    solid = np.isin(np.floor(finishes[:-1]), [0,1,14,15,16,18,22])
    banks = [Casting(),Casting()]
    for i in np.flatnonzero(pair & solid & (finishes[:-1]==finishes[1:])):
        a,b,c,d = (Vector(vertices[k]) for k in (*faces[i],faces[i+1,2]))
        if (d-b).length<1:
            continue
        if (d-a).length>(b-a).length:
            a,b,c,d = d,a,b,c
        width = min((c-d).length,(b-a).length)
        height = min((d-a).length,(c-b).length)
        if width<5.7 or height<2.25 or width>124 or height>40:
            continue
        normal = (b-a).cross(d-a).normalized()
        if abs(normal.dot(c-a))>.25 or abs(normal.z)<.22:
            continue
        centre = (a+b+c+d)*.25
        if abs(centre.z)<22 or not 148<centre.x<1120:
            continue
        if normal.z*centre.z<0:
            normal.negate()
        u = (b-a).normalized()
        v = normal.cross(u)
        height = min(height,abs(v.dot(d-a)),abs(v.dot(c-b)))
        if height<2.2 or (c-d).normalized().dot(u)<.94:
            continue
        # Leave a broad margin around a skewed end on a swept plate.
        width -= abs((d-a).dot(u)) + abs((c-b).dot(u))
        if width<5.2:
            continue
        count = max(1,ceil(width/17))
        for j in range(count):
            origin = centre+u*(width*((j+.5)/count-.5))
            x,y,z = origin
            if z>0 and 548<x<653 and -15<y<29:
                continue
            # Put most relief on the side seen by the approaching camera.
            # The continuous hull and its silhouette remain unchanged.
            style = int(abs(x*23+y*53+z*17))
            if (z<0 or x>825 or x<275 or z<50) and style%11:
                continue
            if style%9<2:
                continue
            # Test the actual sight lines, including the oblique final
            # approach. No handles buried behind the higher armour strakes.
            views = ((350,31,268),(472,17,199),(494,14,183)) if z>0 else ((630,32,-380),)
            def exposed(view):
                ray = Vector(view)-origin
                return ray.dot(normal)>0 and tree.ray_cast(origin+normal*.05,ray.normalized(),ray.length)[0] is None
            if not any(exposed(view) for view in views):
                continue
            for at in (origin,origin+u*2,origin-u*2):
                if tree.ray_cast(at+normal*.026,normal,1.4)[0] is not None:
                    break
            else:
                piece = cover(width/count,height,style)
                bank = banks[z<0]
                points = [origin+u*a+v*b+normal*c for a,b,c in piece.points]
                for face,finish in zip(piece.faces,piece.coats):
                    # Rear faces are bonded flush to the underlying plate.
                    if max(piece.points[k][2] for k in face) > 0:
                        bank.face(finish,*(points[k] for k in face))
    for bank,side in zip(banks,('Starboard','Port')):
        bank.finish(install,side+'   Flush covers, fasteners and cooling vanes',True)
