"""Attach each moving camera to the water and its actual opposite bank."""

from brine import skin,submerged
from currents import shelf,displace
from dressing import library
from linked import put
from seagrass import tender,forest


def ambience(run,cast):
    scene=cast.scene
    scene.world=scene.world.copy()
    sky=next(n for n in scene.world.node_tree.nodes if n.type=='MIX_RGB')
    if run.key=='23':
        sky.inputs[1].default_value=(.016,.047,.11,1.)
        sky.inputs[2].default_value=(.003,.012,.041,1.)
        return
    index='s.9' if run.key=='19' else 's.1'
    if index not in run.curves:return
    changes=run.curves[index]
    source=next(row['light'] for row in run.extras['lamps'] if row['path']==index)
    colors=iter(changes.get('colour',[]))
    following=next(colors,None)
    colour=source['color']
    for frame,power in changes['power']:
        while following and following[0]<=frame:
            colour=following[1:]
            following=next(colors,None)
        put(sky.inputs[1],frame,tuple(.189*power*v for v in colour)+(1.,))


def dress(run,cast):
    ambience(run,cast)
    if run.key=='23':
        from beyond import below
        below(run,cast)
        return
    origin=library('22-goodbye')
    coast=next(c for c in origin.collection.children if c.name.startswith('21 ·'))
    cast.scene.collection.children.link(coast)
    info=run.extras['water']
    basin=cast.ids[info['path']]
    signal=run.curves[info['path']]
    shelf(basin,run.key!='19')
    displace(basin,info,signal)
    basin.data.materials.append(skin(run,signal))
    if run.key=='19':
        submerged(run,cast,signal)
        tender(run,cast)
        forest(run,cast)
