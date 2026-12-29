"""Light re-emitted by thin wings and by the exposed lamp."""

from cabin import lit_wing
from linked import independent_material, put


VIOLET=[(.005,.002,.011),(.072,.003,.019),(.418,.039,.172),(.71,.17,.79),(.43,.16,1.31)]
JADE=[(.008,.011,.019),(.091,.008,.001),(.48,.084,.019),(.27,.61,.32),(.14,.72,.45)]
FAR=[(.004,.001,.011),(.034,.001,.018),(.46,.008,.024),(.81,.07,.28),(.64,.29,.8)]


def membrane(material,colours):
    output=lit_wing(material,False)
    ramp=next(n for n in material.node_tree.nodes if n.type=='VALTORGB')
    for colour,knot in zip(colours,ramp.color_ramp.elements,strict=True):
        knot.color=(*colour,1.)
    ramp.label='Transmitted light from leading edge to tip'
    material.cycles.emission_sampling='NONE'
    return output


def fingers(actor,lamp):
    """Warm transmitted light dies away as soon as the hand leaves the handle."""
    tree=actor.active_material.node_tree
    source=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
    skin=source.inputs['Surface'].links[0].from_socket
    def node(kind,x,y):
        part=tree.nodes.new('ShaderNode'+kind)
        part.location=x,y
        return part
    link=tree.links.new
    ls=node('TexCoord',-1520,-1710)
    ls.object=lamp
    distance=node('VectorMath',-1270,-1710)
    distance.operation='LENGTH'
    link(ls.outputs['Object'],distance.inputs[0])
    radius=node('Math',-1020,-1710)
    radius.operation='MULTIPLY'
    radius.inputs[1].default_value=-4.83
    link(distance.outputs['Value'],radius.inputs[0])
    falloff=node('Math',-800,-1710)
    falloff.operation='EXPONENT'
    link(radius.outputs[0],falloff.inputs[0])
    mask=node('Attribute',-1270,-1970)
    mask.attribute_name='Mantle'
    arm=node('SeparateXYZ',-1020,-1970)
    link(mask.outputs['Color'],arm.inputs[0])
    glow=node('Math',-580,-1710)
    glow.operation='MULTIPLY'
    link(arm.outputs['Z'],glow.inputs[0])
    link(falloff.outputs[0],glow.inputs[1])
    warm=node('Emission',-360,-1710)
    warm.label='Light through fingers'
    warm.inputs['Color'].default_value=(2.91,.81,.11,1.)
    link(glow.outputs[0],warm.inputs['Strength'])
    together=node('AddShader',420,-310)
    link(warm.outputs[0],together.inputs[1])
    link(skin,together.inputs[0])
    source.location.x=672
    link(together.outputs[0],source.inputs['Surface'])


def backlight(run,cast):
    for row in run.script['players']:
        actor=cast.ids[row['path']]
        role=row['role']
        tint=JADE if role=='Skeptic' else FAR if run.key=='23' else VIOLET
        gain=membrane(independent_material(actor),tint)
        if run.key=='19':
            beats=[(202.65,.43),(209.5,.52),(212.2,.67),(216.2,.43),(218.7,.034),(223.8,.034),(225.,.69)]
        elif run.key=='22':
            beats=[(229.25,.42),(233.41,.91),(236.,1.59),(242.,.84),(247.5,.47),(253.,.61)]
        elif run.key=='23':
            beats=[(253.13,.42),(260.,.41),(264.62,.82),(267.1,.93),(270.75,.42)]
        else:
            beats=[(278.,.28),(285.,.43),(289.71,.91),(292.5,.77),(296.41,.31)]
        for t,level in beats:put(gain,run.frame(t),level)
    if run.key in ('19','22','23'):
        # Many bodies share one material. Preserve local shade in the deep seats.
        lit={}
        for actor in cast.scene.objects:
            if actor.type!='MESH' or not actor.active_material or 'element' not in actor:continue
            mat=actor.active_material
            if not mat.name.startswith('Living skin'):continue
            if mat not in lit:
                copy=independent_material(actor)
                glow=membrane(copy,VIOLET)
                glow.default_value=.112 if run.key=='19' else .27 if run.key=='22' else .084
                lit[mat]=copy
            else:
                slot=actor.material_slots[0]
                slot.link='OBJECT'
                slot.material=lit[mat]
    if run.key in ('22','25'):
        path='s.20.44' if run.key=='22' else 's.13.44'
        # The physical emitter sits in a double glass envelope. Allow light
        # through the seed and pane before it reaches the hand on the ring.
        for suffix in ('.15','.16'):
            part=cast.ids[path+suffix]
            part.visible_shadow=False
        seed=independent_material(cast.ids[path+'.16'])
        for node in seed.node_tree.nodes:
            if node.type=='BSDF_PRINCIPLED':
                node.inputs['Emission Color'].default_value=(1.,.51,.21,1.)
                node.inputs['Emission Strength'].default_value=41.
        key=cast.ids[path+'.17']
        key.data.shadow_soft_size=.104
        key.data.use_shadow=False
        hand=cast.ids[run.script['players'][0]['path']]
        fingers(hand,key)
