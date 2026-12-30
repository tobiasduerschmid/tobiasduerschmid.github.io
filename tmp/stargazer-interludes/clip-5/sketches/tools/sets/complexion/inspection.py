"""Small dependency-graph checks for editable crew portraits, in millimetres."""

from math import radians

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from wrinkle_fields import REGIONS


def cornea_window(skin, globe, origin):
    """Sample the physical gap, accounting for the rolled inner lid surface.

    The measured contour on the outer lashes lies several millimetres ahead
    of the eye. A blink must also cover the wet interior from every angle.
    """
    widths = []
    for slope in (-.45, 0., .45):
        direction = Vector((slope, 1., 0.)).normalized()
        for x in (-.006, 0., .006):
            clear = 0
            for step in range(-32, 33):
                p = Vector(origin)*.001+Vector((x, -.016, step*.00025))-direction*.036
                _, _, _, glass = globe.ray_cast(p, direction)
                if glass is not None and skin.ray_cast(p, direction, glass)[0] is None:
                    clear += 1
            widths.append(.25*clear)
    return widths


def eye_contact(member, packet, head, blink, pose):
    """The lid margin is a wet fold around the outside of the skinned globe."""
    data, _, _, _, eyes, rings, _ = packet
    graph = bpy.context.evaluated_depsgraph_get()
    tissue = data['head_tri'][data['head_mat']==0]
    skin = BVHTree.FromPolygons([v.co for v in head.data.vertices], tissue.tolist(), all_triangles=True)
    iris = [o for o in member.group.objects if o.name.endswith(' · Iris')]
    if len(iris) != 2:
        raise ValueError('Missing paired iris surfaces')
    for eye, center, loop, layer in zip(member.eyes[::-1], eyes, rings[:2], (4, 3)):
        sign = 1. if layer == 4 else -1.
        yaw = pose['eyeYaw']+sign*pose['convergence']
        nod = pose['eyeNod']+sign*pose.get('slant',0.)
        ray = Matrix.Rotation(radians(yaw), 3, 'Z')@Matrix.Rotation(radians(nod), 3, 'X')
        aim = ray@Vector((0., -1., 0.))
        disk, = [o for o in iris if eye.name in o.name]
        if disk.modifiers[0].object != member.rig:
            raise ValueError('Recessed iris has no aiming joint')
        posed = disk.evaluated_get(graph)
        rest = disk.data.vertices[0].co
        expected = Vector(center)*.001+ray@(rest-Vector(center)*.001)
        error = 1000.*(posed.data.vertices[0].co-expected).length
        if error > .008:
            raise ValueError(f'{eye.name} aiming error {error:.5f} mm')
        direction = (posed.data.vertices[0].co-Vector(center)*.001).normalized()
        if aim.dot(direction) < .999:
            raise ValueError('Iris points away from the requested target')
        faces = data['head_tri'][data['head_mat']==layer]
        ids, reindex = np.unique(faces.ravel(), return_inverse=True)
        globe = BVHTree.FromPolygons([head.data.vertices[i].co for i in ids],
                                    reindex.reshape(-1, 3).tolist(), all_triangles=True)
        gap = []
        for index in loop:
            p = head.data.vertices[index].co
            near, n, _, _ = globe.find_nearest(p)
            gap.append(1000.*(p-near).dot(n))
        n = len(loop)
        lower = head.data.vertices[loop[n//4]].co
        top = head.data.vertices[loop[3*n//4]].co
        opening = (top.z-lower.z)*1000.
        if blink == 0. and not 1. < opening < 16.:
            raise ValueError(f'Invalid neutral aperture {opening:.3f} mm')
        if blink == 1. and opening > .64:
            raise ValueError(f'Blink still open by {opening:.3f} mm')
        window = cornea_window(skin, globe, center)
        if blink == 0. and window[4] < 1.:
            raise ValueError('Eye obscured while open')
        if blink == 1. and max(window) > .25:
            raise ValueError('A closed lid still exposes the cornea')
        print(eye.name, 'blink', blink, 'aperture', round(opening, 3), 'clear', window,
              'lid margin 5/50/95%', np.round(np.quantile(gap, [.05, .5, .95]), 3),
              'aim error', round(error, 4))


def lash_contacts(lashes, graph, head):
    """Check every root on both upper and lower lids in world coordinates."""
    posed = lashes.evaluated_get(graph)
    errors, slopes = [], []
    anchors = lashes.data.attributes
    if len(posed.data.curves) != len(lashes.data.curves):
        raise ValueError('Lashes dropped during deformation')
    for j, strand in enumerate(posed.data.curves):
        point = posed.matrix_world@strand.points[0].position
        target = Vector((0., 0., 0.))
        for i in (0, 1):
            index = anchors['vertex_'+str(i)].data[j].value
            weight = anchors['weight_'+str(i)].data[j].value
            target += head.data.vertices[index].co*weight
        errors.append(1000.*(point-head.matrix_world@target).length)
        source = lashes.data.curves[j].points
        lengths = lambda pts: np.linalg.norm(np.diff([k.position for k in pts], axis=0), axis=1)
        if not np.allclose(lengths(source), lengths(strand.points), rtol=0., atol=2.e-6):
            raise ValueError(f'Lash {j} stretched during the blink')
        slopes.append(1000.*(strand.points[-1].position-strand.points[0].position).z)
    if max(errors) > .025:
        raise ValueError(f'Floating eyelash root {max(errors)} mm')
    print(len(errors), 'root distances min/max', np.round([min(errors), max(errors)], 4))
    return np.asarray(slopes)


def verify(member, packet, pose):
    """Exercise the entire armature, expression and geometry-node stack."""
    keys = member.head.data.shape_keys.key_blocks
    for key in keys:
        if key.name not in ('Basis', 'restLids') and key.value != 0.:
            raise ValueError('Unposed expression active: '+key.name)
    lashes, = [o for o in member.group.objects if o.type=='CURVES' and 'Lash follicles' in o.name]
    controls = [region+side for region in REGIONS for side in ('L', 'R')]
    slope = []
    gap = []
    try:
        for amount in (0., .5, 1.):
            for i, name in enumerate(controls):
                member.head[name] = amount*(i+1)/len(controls)
            member.head.update_tag()
            keys['blink'].value = amount
            keys['jaw'].value = .66*amount
            bpy.context.view_layer.update()
            graph = bpy.context.evaluated_depsgraph_get()
            arc = member.head.data.shape_keys.evaluated_get(graph).key_blocks['lidArc']
            if abs(arc.value - 4.*amount*(1.-amount))>.0001:
                raise ValueError('The eyelids do not follow the corneal arc')
            head = member.head.evaluated_get(graph)
            mesh = head.data
            tree = mesh.materials[0].node_tree
            drives = {n.label: n.outputs[0].default_value for n in tree.nodes if n.type=='VALUE'}
            for name in controls:
                if abs(drives[name]-member.head[name]) > .0001:
                    raise ValueError('Unresponsive facial crease '+name)
            if len(mesh.vertices) != len(packet[0]['head_v']):
                raise ValueError('Surface modifier changed original vertex IDs')
            eye_contact(member, packet, head, amount, pose)
            slope.append(lash_contacts(lashes, graph, head))
            expected = (mesh.vertices[12415].co-mesh.vertices[12742].co).length
            measured = mesh.attributes['Lip separation'].data[24049].value
            if abs(expected-measured) > .000001:
                raise ValueError('The enamel uses an incorrect lip aperture')
            gap.append(measured*1000.)
    finally:
        for name in controls:
            member.head[name] = 0.
        member.head.update_tag()
        keys['blink'].value = 0.
        keys['jaw'].value = 0.
        bpy.context.view_layer.update()
    travel = slope[0]-slope[-1]
    # The outside fan is longer than the inner row. Each moving tip
    # must follow its own arc, and the lower row must stay on its lid.
    expected = []
    for row, strand in enumerate(lashes.data.curves):
        hinge = lashes.data.attributes['Upper roll'].data[row].value
        shaft = strand.points[-1].position-strand.points[0].position
        turn = Matrix.Rotation(hinge,3,'X')
        expected.append(1000.*(shaft.z-(turn@shaft).z))
    if max(travel)<1.8 or not np.allclose(travel, expected, rtol=0., atol=.003):
        raise ValueError('Incorrect upper lash tip rotation')
    print('Peak lash rotation', round(max(travel), 3), 'mm, lip separation', np.round(gap, 3))
