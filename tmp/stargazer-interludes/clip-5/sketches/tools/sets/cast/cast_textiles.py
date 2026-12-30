"""The cloth, leather and trim of the four portrait uniforms."""
import bpy
import numpy as np
from cast_weave import TILE,WIDTH
from cast_yarn import WEAVES,YARN_TILE
from cast_skin import placeholder

# Calibrated under the portrait lights. The neutral packet stores these
# same colours so the cut and the metalwork travel with the actor.
BASE = {'sophia':('Shipboard twill',(.00935,.01359,.0279)),
        'mara':('Fired canvas',(.297,.0447,.0151)),
        'malik':('Flight twill',(.0061,.0826,.0963)),
        'captain':('Midnight wool',(.01237,.01591,.03105))}
METALS = {'Brass':((.624,.265,.064),.29,.83),
          'Brushed brass':((.588,.228,.047),.46,.82),
          'Gilt edging':((.663,.313,.105),.325,.88),
          'Gold braid':((.479,.208,.065),.52,.57),
          'Skid plate':((.311,.240,.204),.34,.73),
          'Blackened steel':((.054,.054,.059),.38,.78),
          'Steel':((.115,.111,.111),.324,.77),
          'Oxide':((.067,.062,.059),.46,.63)}
TRIM = {'Lining':(.011,.014,.022), 'Shirt':(.0213,.0392,.0862), 'Jersey rib':(.0248,.0437,.0932),
        'Denim fold':(.0118,.0148,.0278),'Thread':(.019,.026,.044), 'Linen':(.408,.303,.222),
        'Night':(.007,.009,.015),'Stripe':(.231,.255,.242), 'Webbing':(.286,.167,.131),
        'Harness':(.016,.017,.017),'Leather':(.020,.016,.016), 'Welt':(.034,.027,.020),
        'Rubber':(.009,.009,.011),'Graphite lip':(.009,.011,.013),'Canvas tape':(.083,.017,.006),
        'Flight piping':(.011,.034,.035),'Twill braid':(.013,.014,.021),
        'Seal':(.006,.006,.008),'Fire seams':(.14,.025,.007),
        'Sail':(.012,.059,.073),'Flight webbing':(.0393,.0368,.0351),
        'Overlock':(.023,.019,.016),'Bone thread':(.302,.228,.17)}


STAINS = {'Fired canvas':.87,'Flight twill':.62,'Linen':.54,'Midnight wool':.09,
          'Shipboard twill':.19,'Denim fold':.24,'Shirt':.08,'Jersey rib':.08}


# The unlaundered dye is the player packet colour. The same fade is applied
# in the live shader with the finer variation of each strand in the weave.
WASH = {'Shipboard twill':2.37,'Denim fold':2.37,'Thread':2.37,
        'Shirt':1.4672,'Jersey rib':1.73}


def sample_tile(node,connect,attr,path,repeat,y):
    """Read the shared linear channels on the original unposed cut."""
    size = node('VectorMath',-1270,y)
    size.operation = 'SCALE'
    size.inputs['Scale'].default_value = 1./repeat
    connect(attr.outputs['Vector'],size.inputs['Vector'])
    tile = node('TexImage',-1050,y+110)
    image = bpy.data.images.load(str(path),check_existing=True)
    image.colorspace_settings.name = 'Non-Color'
    if not image.packed_file:
        image.pack()
    tile.image = image
    tile.projection = 'BOX'
    tile.projection_blend = .49
    connect(size.outputs['Vector'],tile.inputs['Vector'])
    channel = node('SeparateColor',-750,y+70)
    connect(tile.outputs['Color'],channel.inputs['Color'])
    return channel,image


def woven_finish(node,connect,attr,weave,stain,height,bsdf):
    """A dyed crest rides above the broader dirt and wear already in the cloth."""
    channels,_ = sample_tile(node,connect,attr,YARN_TILE,weave['repeat'],-722)
    thread = channels.outputs[weave['channel']]
    # The same soft saturation as the player. Individual dyed ends retain
    # their contrast while the filtered crest tends towards neutral at range.
    curve = node('MapRange',-571,-692)
    curve.inputs['To Min'].default_value = -2.56
    curve.inputs['To Max'].default_value = 2.56
    connect(thread,curve.inputs['Value'])
    density = node('Math',-377,-692)
    density.operation = 'TANH'
    connect(curve.outputs['Result'],density.inputs[0])
    expose = node('Math',-187,-692)
    expose.operation = 'MULTIPLY_ADD'
    expose.inputs[1].default_value = .5
    expose.inputs[2].default_value = .5
    connect(density.outputs[0],expose.inputs[0])
    dye = node('MixRGB',10,-707)
    dye.label = 'Thread dye'
    for slot,sign in ((1,-1.),(2,1.)):
        tone = np.asarray(weave['dye'])*(1.+sign*.5*weave['contrast'])
        dye.inputs[slot].default_value = (*tone,1.)
    connect(expose.outputs[0],dye.inputs[0])
    colour = node('MixRGB',243,267)
    colour.blend_type = 'MULTIPLY'
    colour.inputs[0].default_value = 1.
    connect(stain.outputs[0],colour.inputs[1])
    connect(dye.outputs[0],colour.inputs[2])
    connect(colour.outputs[0],bsdf.inputs['Base Color'])
    crest = node('Bump',243,-265)
    crest.inputs['Distance'].default_value = weave['height']
    crest.inputs['Strength'].default_value = .65
    connect(thread,crest.inputs['Height'])
    connect(height.outputs['Normal'],crest.inputs['Normal'])
    connect(crest.outputs['Normal'],bsdf.inputs['Normal'])
    bsdf.inputs['Sheen Weight'].default_value = weave['sheen']
    bsdf.inputs['Sheen Roughness'].default_value = .46


def textile(mat,base,label,metal,worn):
    """The linear fabric tile is packed with each rig and stays pinned to the cut."""
    base = np.asarray(base)*WASH.get(label,1.)
    tree = mat.node_tree
    connect = tree.links.new
    bsdf = tree.nodes.get('Principled BSDF')
    def node(kind,x,y):
        out = tree.nodes.new('ShaderNode'+kind)
        out.location = (x,y)
        return out
    attr = node('Attribute',-1480,140)
    attr.attribute_name = 'Cut'
    channel,image = sample_tile(node,connect,attr,TILE,WIDTH,140)
    weave = WEAVES.get(label)
    height = node('Bump',-364,-231)
    height.inputs['Strength'].default_value = .26 if metal else .57
    height.inputs['Distance'].default_value = .00010 if metal else .00018 if worn else .00030
    relief = channel.outputs['Red']
    if metal:
        # The fine finish is brushed across the stock. Dirt and gradual
        # variations in the alloy use the original, unstretched repeat.
        grain = node('VectorMath',-1280,-276)
        grain.operation = 'MULTIPLY'
        grain.inputs[1].default_value = (3.4,18.7,19.3)
        connect(attr.outputs['Vector'],grain.inputs[0])
        grooves = node('TexImage',-1040,-296)
        grooves.image = image
        grooves.projection = 'BOX'
        grooves.projection_blend = .63
        connect(grain.outputs['Vector'],grooves.inputs['Vector'])
        relief = grooves.outputs['Color']
    connect(relief,height.inputs['Height'])
    if weave and label!='Midnight wool':
        height.inputs['Strength'].default_value *= .83
    dye = node('MixRGB',-566,281)
    dye.inputs[1].default_value = (*(np.asarray(base)*.64),1.)
    dye.inputs[2].default_value = (*(np.asarray(base)*1.41),1.)
    connect(channel.outputs['Green'],dye.inputs[0])
    wear = node('MapRange',-560,28)
    wear.inputs['From Min'].default_value = .30
    wear.inputs['From Max'].default_value = .80
    wear.inputs['To Max'].default_value = STAINS.get(label,.19 if metal else .26)
    connect(channel.outputs['Blue'],wear.inputs['Value'])
    stain = node('MixRGB',-275,255)
    stain.inputs[2].default_value = (*(np.asarray(base)*.15),1.)
    connect(wear.outputs[0],stain.inputs[0])
    connect(dye.outputs[0],stain.inputs[1])
    if weave:
        bsdf.location.x += 760
        for output in tree.nodes:
            if output.type=='OUTPUT_MATERIAL':
                output.location.x += 760
        woven_finish(node,connect,attr,weave,stain,height,bsdf)
    else:
        connect(stain.outputs[0],bsdf.inputs['Base Color'])
        connect(height.outputs['Normal'],bsdf.inputs['Normal'])
    if label=='Graphite lip':
        # Friction polishes the highest part of the seal over the rougher skirt.
        geometry = node('NewGeometry',-1120,-465)
        axis = node('SeparateXYZ',-911,-465)
        polish = node('MapRange',-549,-424)
        polish.inputs['From Min'].default_value = .07
        polish.inputs['From Max'].default_value = .76
        polish.inputs['To Min'].default_value = .49
        polish.inputs['To Max'].default_value = .306
        connect(geometry.outputs['Normal'],axis.inputs['Vector'])
        connect(axis.outputs['Z'],polish.inputs['Value'])
        connect(polish.outputs['Result'],bsdf.inputs['Roughness'])
    elif not metal:
        bsdf.inputs['Specular IOR Level'].default_value = .19
        if not weave:
            bsdf.inputs['Sheen Weight'].default_value = .024 if worn else .052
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
        worn = title in ('Leather','Rubber','Graphite lip','Welt','Harness')
        if title=='Uniform':
            label,rgb = BASE[self.key]
        elif title=='Stitch':
            label = 'Double topstitch'
            rgb = (np.asarray(BASE[self.key][1])*1.9+.012).tolist()
        else:
            label = title
            rgb = TRIM.get(title)
        rough = .57 if worn else .79
        if label=='Graphite lip':
            rough = .388
        if label in ('Fired canvas','Flight twill','Flight piping','Sail'):
            rough = .735
        metal = 0.
        if title in METALS:
            rgb,rough,metal = METALS[title]
        if self.key=='malik':
            if title=='Steel':
                rgb,rough,metal=(.167,.165,.164),.393,.75
            if title=='Skid plate':
                rgb,rough,metal=(.226,.183,.161),.379,.71
            if title=='Seal':
                rgb=(.019,.019,.021)
        mat = placeholder(self.name,label,rgb,rough)
        mat.roughness = rough
        mat.metallic = metal
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Metallic'].default_value = metal
        textile(mat,rgb,label,metal,worn)
        mat['crew_material'] = title
        return mat


def grain(obj,positions):
    cut = obj.data.attributes.new('Cut','FLOAT_VECTOR','POINT')
    cut.data.foreach_set('vector',np.ascontiguousarray(positions,dtype='f4').ravel())
