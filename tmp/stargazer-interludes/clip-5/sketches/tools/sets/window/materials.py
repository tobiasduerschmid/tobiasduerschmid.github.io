"""Skin, copper and translucent shell under the last light outside the city."""
from coordinates import ASSETS, MATERIALS
from optics import Graph, coating


def juvenile(number):
    g = Graph(f'Hatchling {number} • silk membrane',(.013,.125,.189),.37,.13)
    m = g.math
    wing, back, arm = g.separate(g.attribute('Mantle'))
    body = g.uv('Surface')
    leaf = g.uv('Lamellae')
    u,v,_ = g.separate(leaf)
    plates = g.texture(ASSETS/'textures'/'pair-wing-master.webp',leaf)
    form = g.texture(ASSETS/'textures'/'pair-wing-form-master.webp',leaf)
    cells = g.texture(MATERIALS/'builder-relief.webp',body)
    pigment = g.texture(MATERIALS/'builder-pigment.webp',body)
    thick, blood, cartilage = g.separate(plates)
    stripe = m('ADD',m('MULTIPLY',18,u),m('MULTIPLY',6,v))
    rings = m('POWER',m('ABSOLUTE',m('SINE',stripe)),3.)
    stripes = m('MULTIPLY',wing,rings)
    mineral = g.noise(body,223.,3,.58,'Cell walls')
    ridges = m('ADD',m('MULTIPLY',.64,pigment),m('MULTIPLY',.43,mineral))
    body_colour = g.mix((.002,.007,.051),(.008,.092,.164),ridges)
    band = g.mix((.001,.028,.073),(.016,.224,.31),stripes)
    base = g.mix(body_colour,band,wing,label='Pattern on the dorsal side')
    base = g.mix(base,(.011,.013,.054),arm)
    # The membrane thins towards the tip. The outermost web passes warm
    # light from the inside of the old house, except at its ribs.
    outer = m('MAXIMUM',0.,m('SUBTRACT',u,.46))
    edge = m('MINIMUM',1.,m('MULTIPLY',m('POWER',outer,1.6),3.6))
    edge = m('MULTIPLY',wing,m('MULTIPLY',edge,m('SUBTRACT',1.,m('MULTIPLY',thick,.41))))
    rim = g.mix((.55,.036,.045),(1.,.43,.135),m('SUBTRACT',1.,blood))
    colour = g.mix(base,rim,m('MULTIPLY',edge,.29))
    g.set('Base Color',colour)
    g.set('Coat Weight',.24)
    g.set('Coat Roughness',.26)
    g.set('Thin Film IOR',1.31)
    g.set('Thin Film Thickness',m('MULTIPLY',cartilage,412))
    g.set('Normal',g.bump(form,.0012,.24,g.bump(cells,.0026,.29)))
    glow = g.scale(g.mix(base,(.013,.241,.28),m('MULTIPLY',back,.23)),.56)
    glow = g.mix(glow,rim,m('MULTIPLY',edge,.48),'ADD')
    g.illuminate(glow)
    web = g.node('BsdfTranslucent','Light through the membrane')
    g.link(g.mix((.15,.004,.012),rim,edge),web.inputs[0])
    mix = g.node('MixShader')
    g.link(m('MULTIPLY',edge,.57),mix.inputs[0])
    g.link(g.coat.outputs[0],mix.inputs[1])
    g.link(web.outputs[0],mix.inputs[2])
    g.link(mix.outputs[0],g.end.inputs['Surface'])
    return g.finish()


def shell():
    g = Graph('Pearl shell • sunset through the windows',(.64,.33,.074),.48,.08)
    m = g.math
    at = g.node('TexCoord').outputs['Object']
    x,y,z = g.separate(at)
    bay = m('ARCTAN2',x,m('MULTIPLY',-1.,y))
    across = m('SINE',m('MULTIPLY',6.,bay))
    up = m('MULTIPLY',z,.27)
    radius = m('SQRT',m('ADD',m('MULTIPLY',across,across),m('MULTIPLY',up,up)))
    swirl = g.noise(at,1.2,4,.68,'Deposition')
    bands = m('ADD',m('MULTIPLY',radius,26.),m('MULTIPLY',swirl,6.))
    folds = m('ADD',.5,m('MULTIPLY',.5,m('SINE',bands)))
    fine = g.noise(at,8.2,3,.61,'Mother-of-pearl')
    iris = g.mix((.37,.059,.02),(1.,.58,.211),swirl)
    iris = g.mix(iris,(.57,.12,.028),m('MULTIPLY',.266,folds))
    crest = m('ADD',.68,m('MULTIPLY',.48,fine))
    bright = m('MAXIMUM',.34,m('SUBTRACT',1.35,m('MULTIPLY',.79,m('MULTIPLY',up,up))))
    g.illuminate(iris,m('MULTIPLY',bright,crest))
    g.set('Base Color',g.scale(iris,.52))
    g.set('Thin Film IOR',1.6)
    g.set('Thin Film Thickness',m('MULTIPLY',fine,475))
    g.set('Normal',g.bump(fine,.0042,.36,g.bump(folds,.002,.29)))
    return g.finish()


def clear(old=False):
    g = Graph('Old polished bay' if old else 'Uneven lamp glass',(.07,.16,.15),.106,.04)
    g.set('IOR',1.46)
    g.set('Transmission Weight',.91)
    g.set('Coat Weight',.44)
    g.set('Coat Roughness',.091)
    fine = g.noise(g.node('TexCoord').outputs['Object'],22 if old else 45,2,.56,'Flow')
    g.set('Normal',g.bump(fine,.0011,.22))
    g.thin(.93 if old else .86,(.977,.993,.995))
    return g.finish()


def lamp_seed(info):
    g = Graph('Pearl • first light',(.94,.32,.11),.4)
    grain = g.texture(MATERIALS/'stuff-nacre-kind.webp',g.scale(g.node('TexCoord').outputs['Object'],9.),box=True)
    g.set('Normal',g.bump(grain,.0009,.29))
    g.illuminate(g.mix((1.41,.31,.038),(1.38,.88,.29),grain),8.9)
    return g.finish()


def metal(info, key):
    data = dict(info,meters={2:.84,5:1.25,12:.72}.get(key,info.get('meters',.21)))
    if key in (2,5,12):
        data['light'] = [.0052,.0011,.0004]
        data['rough'] = .71 if key==5 else .53
    return coating(data)
