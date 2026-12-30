"""Use the packed star catalogue and cloud sphere from the night library."""
from stagecraft import rig, knob, smooth
from constellations import to_points


def stars(shelf,library,parent=None,frames=None):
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
        if n.type=='EMISSION':
            n.inputs['Strength'].default_value=.55 if parent else .96
            if frames:
                arm=knob(tree,'Galaxy clears the twilight',frames,
                         lambda row:.96*smooth(.078,.31,-row['elevation']))
                tree.links.new(arm,n.inputs['Strength'])
    obj=rig(shelf,'Stars',library.objects['Suns'].data,parent)
    obj.visible_shadow=obj.visible_diffuse=False
    if frames and 'sidereal' in frames[0]:
        for body in (dust,obj):
            body.rotation_mode='QUATERNION'
            for row in frames:
                x,y,z,w=row['sidereal']
                body.rotation_quaternion=(w,x,-z,y)
                body.keyframe_insert(data_path='rotation_quaternion',frame=row['f'])
    material=next(node.inputs['Material'].default_value
        for node in library.objects['Suns'].modifiers[0].node_group.nodes
        if node.bl_idname=='GeometryNodeSetMaterial')
    visible=material.copy()
    for node in visible.node_tree.nodes:
        if node.type=='EMISSION':
            node.inputs['Strength'].default_value=1.53 if parent else 1.58
            if frames:
                contrast=knob(visible.node_tree,'Twilight contrast',frames,
                              lambda row:1.58*smooth(.019,.128,-row['elevation']))
                visible.node_tree.links.new(contrast,node.inputs['Strength'])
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
    size=scale.outputs[0]
    if frames:
        # The linked catalogue stores physical radii. Sort by the angular
        # size of each point so that distance doesn't reverse the order.
        def scalar(operation, a, b):
            node=tree.nodes.new('ShaderNodeMath')
            node.operation=operation
            for arg,port in zip((a,b),node.inputs):
                if isinstance(arg,float): port.default_value=arg
                else: tree.links.new(arg,port)
            return node.outputs[0]
        distance=tree.nodes.new('ShaderNodeVectorMath')
        distance.operation='LENGTH'
        tree.links.new(tree.nodes.new('GeometryNodeInputPosition').outputs[0],distance.inputs[0])
        angular=scalar('DIVIDE',radius.outputs['Attribute'],distance.outputs['Value'])
        threshold=knob(tree,'First points of light',frames,
                       lambda row:.00046+.0031*row['elevation'])
        growth=scalar('MULTIPLY',scalar('SUBTRACT',angular,threshold),4200.)
        amount=scalar('MINIMUM',1.,scalar('MAXIMUM',0.,growth))
        size=scalar('MULTIPLY',size,amount)
    tree.links.new(size,points.inputs['Radius'])
