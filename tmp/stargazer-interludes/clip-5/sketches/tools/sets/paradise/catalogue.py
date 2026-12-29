"""Use the packed star catalogue and cloud sphere from the night library."""
from stagecraft import rig
from constellations import to_points


def stars(shelf,library,parent=None):
    # A local material override removes the horizon glow while in orbit.
    source=library.objects['Stellar nursery · fine dust']
    dust=rig(shelf,source.name,source.data,parent)
    dust.visible_shadow=dust.visible_diffuse=False
    original=source.data.materials[0]
    mat=original.copy()
    mat.name='Distant arm' if parent else 'Milky Way'
    dust.material_slots[0].link='OBJECT'
    dust.material_slots[0].material=mat
    tree=mat.node_tree
    if parent:
        for n in tree.nodes:
            if n.label in ('Low haze','Last light'):
                for edge in list(n.inputs[0].links): tree.links.remove(edge)
                n.inputs[0].default_value=0.
    for n in tree.nodes:
        if n.type=='EMISSION': n.inputs['Strength'].default_value=.55 if parent else .96
    obj=rig(shelf,'Stars',library.objects['Suns'].data,parent)
    obj.visible_shadow=obj.visible_diffuse=False
    material=next(node.inputs['Material'].default_value
        for node in library.objects['Suns'].modifiers[0].node_group.nodes
        if node.bl_idname=='GeometryNodeSetMaterial')
    visible=material.copy()
    for node in visible.node_tree.nodes:
        if node.type=='EMISSION':
            node.inputs['Strength'].default_value=1.53 if parent else 1.58
    to_points(obj,visible)
    tree=obj.modifiers[0].node_group
    radius=next(node for node in tree.nodes if node.bl_idname=='GeometryNodeInputNamedAttribute')
    radius.location=(-495,-140)
    scale=tree.nodes.new('ShaderNodeMath')
    scale.location=(-282,-140)
    scale.operation='MULTIPLY'
    scale.inputs[1].default_value=1.77 if parent else 1.806
    points=next(node for node in tree.nodes if node.bl_idname=='GeometryNodeMeshToPoints')
    tree.links.new(radius.outputs['Attribute'],scale.inputs[0])
    tree.links.new(scale.outputs[0],points.inputs['Radius'])
