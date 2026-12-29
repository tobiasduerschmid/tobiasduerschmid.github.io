"""Verify that skin movement carries local roots and leaves the other brow alone.

Run with blend.sh light in an isolated process. The pose and changes below
exist in memory only. No production rig is written.
"""
from pathlib import Path
import sys
import bpy
from mathutils.bvhtree import BVHTree
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent),str(HERE.parent / 'cast')]
import crew
import groom
from conform import inspection_fit


def surface(ob):
    graph = bpy.context.evaluated_depsgraph_get()
    return ob.evaluated_get(graph).data


def fibres(curves):
    p = np.empty((len(curves.points),3),dtype='f4')
    curves.points.foreach_get('position',p.ravel())
    return p


def check_brow(member,brows):
    old = fibres(surface(brows))
    # Translate only the actor's right side of the face. A rigid head attachment
    # would incorrectly leave the right brow in place.
    amount = .003
    head = member.head.data
    xyz = np.empty((len(head.vertices),3),dtype='f4')
    head.vertices.foreach_get('co',xyz.ravel())
    moved = xyz.copy()
    moved[moved[:,0]<0,2] += amount
    head.vertices.foreach_set('co',moved.ravel())
    head.update()
    bpy.context.view_layer.update()
    delta = fibres(surface(brows))-old
    # Leave out the center line, where a hair can straddle the split.
    for side,displacement in [(-1,amount),(1,0.)]:
        mask = old[:,0]*side>.014
        error = np.abs(delta[mask]-[0.,0.,displacement])
        assert error.max()<2.e-5, f'{member.key} brow on side {side} drifted by {error.max()*1000:.3f} mm'
    head.vertices.foreach_set('co',xyz.ravel())
    head.update()
    bpy.context.view_layer.update()


def check_turn(member,brows):
    member.turn(yaw=32.,nod=-6.,lean=4.)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    face = BVHTree.FromObject(member.head,graph)
    matrix = member.head.matrix_world.inverted() @ brows.matrix_world
    comb = surface(brows)
    distance = np.array([face.find_nearest(matrix @ hair.points[0].position)[3] for hair in comb.curves])
    # Root burial is a tenth of a mm. Leave a tenth more for discretisation.
    assert np.max(distance)<.00020, f'{member.key} turned brow gap {distance.max()*1000:.3f} mm'


def main():
    for key in sys.argv[1:] or ('sophia','mara','captain','malik'):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        member = crew.load(bpy.context.scene,key)
        inspection_fit(member)
        group = groom.attach(member)
        bpy.context.view_layer.update()
        brows = next(obj for obj in group.objects if obj.name.startswith('Brows'))
        check_brow(member,brows)
        check_turn(member,brows)
        print(key,'posed contact and independent brow movement passed',flush=True)


if __name__=='__main__':
    main()
