"""The cloth, leather and trim of the four portrait uniforms."""
import numpy as np
from cast_skin import placeholder

BASE = {'sophia':('Shipboard twill',(.010,.017,.033)),
        'mara':('Fired canvas',(.285,.056,.015)),
        'malik':('Flight twill',(.008,.107,.115)),
        'captain':('Midnight wool',(.008,.012,.031))}
METALS = {'Brass':((.736,.391,.086),.29,.83),
          'Steel':((.194,.16,.127),.41,.72),
          'Oxide':((.067,.062,.059),.46,.63)}
TRIM = {'Lining':(.011,.014,.022), 'Shirt':(.026,.046,.075), 'Jersey rib':(.023,.041,.068),
        'Denim fold':(.012,.021,.039),'Thread':(.041,.059,.083), 'Linen':(.413,.355,.255),
        'Night':(.007,.009,.015),'Stripe':(.231,.255,.242), 'Webbing':(.171,.127,.087),
        'Harness':(.016,.017,.017),'Leather':(.020,.016,.016), 'Welt':(.034,.027,.020),
        'Rubber':(.009,.009,.011)}


def textile(mat,base,grain):
    """A finer diagonal weave over slower tonal variations. Coordinates stay pinned to the cut."""
    nodes = mat.node_tree.nodes
    connect = mat.node_tree.links.new
    bsdf = nodes.get('Principled BSDF')
    attr = nodes.new('ShaderNodeAttribute')
    attr.attribute_name = 'Cut'
    attr.location = (-1110,200)
    threads = nodes.new('ShaderNodeTexNoise')
    threads.location = (-864,200)
    threads.inputs['Scale'].default_value = 683*grain
    threads.inputs['Roughness'].default_value = .59
    threads.inputs['Detail'].default_value = 2.
    connect(attr.outputs['Vector'],threads.inputs['Vector'])
    dye = nodes.new('ShaderNodeTexNoise')
    dye.location = (-864,-145)
    dye.inputs['Scale'].default_value = 42.
    dye.inputs['Detail'].default_value = 4.
    connect(attr.outputs['Vector'],dye.inputs['Vector'])
    bump = nodes.new('ShaderNodeBump')
    bump.location = (-260,180)
    bump.inputs['Strength'].default_value = .38
    bump.inputs['Distance'].default_value = .00052
    connect(threads.outputs['Fac'],bump.inputs['Height'])
    connect(bump.outputs['Normal'],bsdf.inputs['Normal'])
    fibre = nodes.new('ShaderNodeMixRGB')
    fibre.location = (-582,7)
    fibre.inputs[1].default_value = (*(np.asarray(base)*.47),1.)
    fibre.inputs[2].default_value = (*(np.asarray(base)*1.58),1.)
    connect(dye.outputs['Fac'],fibre.inputs[0])
    stain = nodes.new('ShaderNodeMixRGB')
    stain.location = (-310,-177)
    stain.blend_type = 'MULTIPLY'
    stain.inputs[0].default_value = .25
    connect(fibre.outputs[0],stain.inputs[1])
    connect(threads.outputs['Color'],stain.inputs[2])
    connect(stain.outputs['Color'],bsdf.inputs['Base Color'])
    bsdf.inputs['Specular IOR Level'].default_value = .205
    bsdf.inputs['Sheen Weight'].default_value = .083
    bsdf.inputs['Sheen Roughness'].default_value = .32


class ClothColours:
    def __init__(self,key,name):
        self.key = key
        self.name = name
        self.colours = {}

    def __getitem__(self,title):
        if title not in self.colours:
            self.colours[title] = self.make(title)
        return self.colours[title]

    def make(self,title):
        worn = title in ('Leather','Rubber','Welt','Harness')
        if title=='Uniform':
            label,rgb = BASE[self.key]
        elif title=='Stitch':
            label = 'Double topstitch'
            rgb = (np.asarray(BASE[self.key][1])*1.9+.012).tolist()
        else:
            label = title
            rgb = TRIM.get(title)
        rough = .57 if worn else .79
        metal = 0.
        if title in METALS:
            rgb,rough,metal = METALS[title]
        mat = placeholder(self.name,label,rgb,rough)
        mat.roughness = rough
        mat.metallic = metal
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Metallic'].default_value = metal
        if not metal:
            textile(mat,rgb,.71 if worn else 1.)
        mat['crew_material'] = title
        return mat


def grain(obj,positions):
    cut = obj.data.attributes.new('Cut','FLOAT_VECTOR','POINT')
    cut.data.foreach_set('vector',np.ascontiguousarray(positions,dtype='f4').ravel())
