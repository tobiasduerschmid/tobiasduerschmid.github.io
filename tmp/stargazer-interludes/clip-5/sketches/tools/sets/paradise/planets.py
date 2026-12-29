"""Three turning ocean planets with a separate deck of clouds above each sea."""
import numpy as np
from mathutils import Matrix, Euler
from stagecraft import group, sphere, rig, light, xyz, matrix, UP, DOWN, move
from optics import Graph
from catalogue import stars as catalogue


def swirls(g,uv):
    node=g.node('TexNoise','Wind shear')
    node.inputs['Scale'].default_value=4.8
    node.inputs['Detail'].default_value=6.
    node.inputs['Roughness'].default_value=.56
    node.inputs['Distortion'].default_value=.76
    g.link(uv,node.inputs['Vector'])
    bend=g.node('VectorMath','Folded air',operation='ADD')
    g.link(uv,bend.inputs[0])
    g.link(g.scale(node.outputs['Color'],.47),bend.inputs[1])
    p=bend.outputs[0]
    b=g.noise(p,6.72,7,.581,'Pressure systems')
    c=g.noise(p,53.15,5,.627,'Condensation')
    high=g.noise(p,242.,4,.604,'Tufts')
    return g.math('ADD',g.math('ADD',g.math('MULTIPLY',b,.67),
        g.math('MULTIPLY',c,.23)),g.math('MULTIPLY',high,.10))


def world(spec):
    sea=spec['water']
    brightness=spec['light']
    g=Graph('Warm ocean · '+spec['name'],sea,.43,.13)
    local_point=g.node('TexCoord').outputs['Object']
    grains=g.noise(local_point,129,5,.67,'Capillary waves')
    shoals=g.noise(local_point,14.3,6,.56,'Banks')
    rgb=g.mix(g.scale(sea,.53),g.scale(sea,1.78),shoals)
    g.set('Base Color',rgb)
    g.set('Normal',g.bump(grains,.00021,.46))
    # A thin turquoise limb remains visible through the upper haze.
    rim=g.node('LayerWeight').outputs['Facing']
    fog=g.math('POWER',rim,4)
    sunlight=g.node('VectorMath','Extent of atmosphere',operation='DOT_PRODUCT')
    g.link(g.node('NewGeometry').outputs['Normal'],sunlight.inputs[0])
    g.link(xyz(spec['sun']),sunlight.inputs[1])
    angle=g.math('MAXIMUM',0.,g.math('ADD',.374,sunlight.outputs['Value']))
    shine=g.math('MULTIPLY',angle,g.math('MULTIPLY',fog,brightness))
    g.illuminate((.091,.35,.66),g.math('ADD',.002,shine))
    return g.finish()


def clouds(spec):
    g=Graph('Cloud deck · '+spec['name'],(.73,.83,.86),.91)
    p=g.node('TexCoord').outputs['Object']
    cover=swirls(g,p)
    mask=g.node('MapRange','Broken layer',interpolation_type='SMOOTHSTEP')
    mask.inputs['From Min'].default_value=.483
    mask.inputs['From Max'].default_value=.608
    mask.inputs['To Min'].default_value=.012
    mask.inputs['To Max'].default_value=.82
    g.link(cover,mask.inputs[0])
    g.set('Normal',g.bump(cover,.004,.28))
    g.thin(g.math('SUBTRACT',1.,mask.outputs[0]))
    g.set('Base Color',g.mix((.161,.26,.31),(1.,.96,.88),cover))
    return g.finish()


def orbit(scene,take,sky):
    stars=group(scene,'04 · Galactic plane')
    vault=rig(stars,'Through the glass')
    catalogue(stars,sky,vault)
    vault.matrix_world=UP@Euler((-.18,-.06,.12),'ZYX').to_matrix().to_4x4()@DOWN
    first=take['view'][0]
    sun=first['planets'][0]['sun']
    light(stars,'Low star',sun,(1.,.938,.854),8.3,.119)
    for i,radius in enumerate((.49,.84,1.)):
        spec=first['planets'][i]
        name=spec['name']
        shelf=group(scene,'0%d · '%(i+1)+name)
        center=xyz(spec['centre'])*radius
        origin=rig(shelf,name)
        scale=Matrix.Scale(radius,4)
        for entry in take['view']:
            view=matrix(entry['world']).to_3x3()
            to_planet=Matrix(np.reshape(entry['planets'][i]['axis'],(3,3)).tolist())
            spin=UP@(view@to_planet).to_4x4()@DOWN
            move(origin,entry['f'],Matrix.Translation(center)@spin@scale)
        ocean=sphere(shelf,'Liquid water · '+name,1.,288,144)
        ocean.parent=origin
        ocean.data.materials.append(world(spec))
        layer=sphere(shelf,'Water vapour · '+name,1.0054,256,128)
        layer.parent=origin
        layer.data.materials.append(clouds(spec))
        layer.visible_shadow=False
