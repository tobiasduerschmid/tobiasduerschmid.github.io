"""Native shader nodes for the materials shared by Clip 4 and 5."""
import bpy
import numpy as np
from coordinates import ASSETS, MATERIALS


def rgba(rgb):
    return (*rgb[:3], 1.0)


def image(path, linear=True):
    found = bpy.data.images.load(str(path),check_existing=True)
    found.colorspace_settings.name = 'Non-Color' if linear else 'sRGB'
    return found


class Graph:
    """Keep the full node graph editable, with labelled stages arranged left to right."""
    def __init__(self, title, base=(.12,.14,.18),rough=.41,metal=0):
        mat=self.material=bpy.data.materials.new(title)
        mat.diffuse_color=rgba(base)
        mat.use_nodes=True
        self.tree=mat.node_tree
        self.tree.nodes.clear()
        self.end=self.node('OutputMaterial')
        self.coat=self.node('BsdfPrincipled')
        self.set('Base Color',base)
        self.set('Roughness',rough)
        self.set('Metallic',metal)
        self.link(self.coat.outputs[0],self.end.inputs['Surface'])

    def node(self,kind,label='',**settings):
        node=self.tree.nodes.new('ShaderNode'+kind)
        if label:
            node.label=label
        for key,value in settings.items():
            setattr(node,key,value)
        return node

    def link(self,a,b):
        if isinstance(a,bpy.types.NodeSocket):
            self.tree.links.new(a,b)
        elif b.type=='RGBA':
            b.default_value=rgba(a)
        elif b.type=='VECTOR':
            b.default_value=a
        else:
            b.default_value=float(a)
        return b

    def set(self,name,value):
        return self.link(value,self.coat.inputs[name])

    def uv(self,name):
        return self.node('UVMap',name,uv_map=name).outputs[0]

    def attribute(self,name):
        return self.node('Attribute',name,attribute_name=name).outputs['Color']

    def texture(self,path,uv,box=False,linear=True):
        n=self.node('TexImage',path.stem,image=image(path,linear))
        if box:
            n.projection='BOX'
            n.projection_blend=.33
        self.link(uv,n.inputs[0])
        return n.outputs['Color']

    def math(self,kind,a,b=None,label=''):
        n=self.node('Math',label,operation=kind)
        self.link(a,n.inputs[0])
        if b is not None:self.link(b,n.inputs[1])
        return n.outputs[0]

    def scale(self,v,size):
        n=self.node('VectorMath',operation='SCALE')
        self.link(v,n.inputs[0])
        self.link(size,n.inputs['Scale'])
        return n.outputs[0]

    def separate(self,v):
        n=self.node('SeparateXYZ')
        self.link(v,n.inputs[0])
        return n.outputs[:]

    def mix(self,a,b,t,method='MIX',label=''):
        n=self.node('MixRGB',label,blend_type=method)
        self.link(t,n.inputs[0])
        self.link(a,n.inputs[1])
        self.link(b,n.inputs[2])
        return n.outputs[0]

    def noise(self,uv,scale,detail=3,rough=.56,label=''):
        n=self.node('TexNoise',label)
        for param,number in [('Scale',scale),('Detail',detail),('Roughness',rough)]:
            self.link(number,n.inputs[param])
        self.link(uv,n.inputs['Vector'])
        return n.outputs['Fac']

    def bump(self,h,distance,strength=.5,normal=None):
        n=self.node('Bump')
        self.link(h,n.inputs['Height'])
        self.link(distance,n.inputs['Distance'])
        self.link(strength,n.inputs['Strength'])
        if normal is not None:self.link(normal,n.inputs['Normal'])
        return n.outputs['Normal']

    def thin(self,value,transmit=(1,1,1)):
        see=self.node('BsdfTransparent')
        self.link(transmit,see.inputs[0])
        mix=self.node('MixShader','Transmission')
        self.link(value,mix.inputs[0])
        self.link(self.coat.outputs[0],mix.inputs[1])
        self.link(see.outputs[0],mix.inputs[2])
        self.link(mix.outputs[0],self.end.inputs['Surface'])

    def illuminate(self,value,strength=1):
        self.set('Emission Color',value)
        self.set('Emission Strength',strength)

    def radiance(self,value,strength=1):
        source=self.node('Emission')
        self.link(value,source.inputs[0])
        self.link(strength,source.inputs[1])
        self.link(source.outputs[0],self.end.inputs['Surface'])

    def finish(self):
        levels={}
        def visit(node,rank):
            if node in levels and rank<=levels[node]: return
            levels[node]=rank
            for port in node.inputs:
                for edge in port.links:
                    visit(edge.from_node,rank+1)
        visit(self.end,0)
        tops={}
        for node in list(self.tree.nodes):
            if node not in levels: self.tree.nodes.remove(node)
        for node,level in levels.items():
            y=tops.get(level,0.)
            node.location=(-300*level,y)
            tall=670 if node==self.coat else 520 if node.type in {'TEX_IMAGE','TEX_NOISE','TEX_COORD'} else 300
            tops[level]=y-tall
        return self.material


def coating(info):
    kind=info['kind']
    bronze=kind=='bronze'
    base=info.get('base',[1]*3)
    g=Graph(kind.capitalize()+' · '+('spun' if info.get('rough',1)<.68 else 'sediment'),base,
            info.get('rough',.62)*(.43 if bronze else .8),info.get('metal',0))
    uv=g.scale(g.node('TexCoord').outputs['Object'],1/max(.001,info.get('meters',1)))
    colour=g.texture(MATERIALS/f'stuff-{kind}-color.webp',uv,box=True,linear=False)
    layers=g.texture(MATERIALS/f'stuff-{kind}-kind.webp',uv,box=True)
    rough,oxidised,height=g.separate(layers)
    grain=g.noise(uv,223,4,.64,'Fine abrasion')
    metal=info.get('metal',.61)
    if bronze:
        burnish=info.get('rough',.9)<.75
        rgb=g.mix(colour,(.84,.421,.129),.44 if burnish else .094,'MIX','Worn edges')
        rgb=g.mix(rgb,(.047,.075,.061),g.math('MULTIPLY',oxidised,.25),'MIX','Patina')
        g.set('Base Color',g.mix(rgb,base,1,'MULTIPLY'))
        g.set('Metallic',max(.51,metal))
        g.set('Coat Weight',.32 if burnish else .21)
        g.set('Coat Roughness',.16)
        g.set('Roughness',g.math('ADD',.141,g.math('MULTIPLY',rough,.47*info.get('rough',.83))))
        g.material.diffuse_color=(.315,.171,.069,1)
    else:
        g.set('Base Color',g.mix(colour,base,1,'MULTIPLY'))
    if kind=='nacre':
        g.set('Thin Film IOR',1.59)
        g.set('Thin Film Thickness',g.math('MULTIPLY',height,710))
        g.set('Coat Weight',.42)
    g.set('Normal',g.bump(grain,.0016,.18,g.bump(height,.0052,.32)))
    if 'light' in info:g.illuminate(info['light'])
    return g.finish()


def swimmer(stage,info):
    faction=info.get('faction','young')
    strength=info.get('tint',[.12,.43,.68])
    young=info.get('young',0)
    body=[.032,.011,.062] if not young else [.016,.084,.088]
    g=Graph('Living skin · '+faction,body,.29,.11)
    uv=g.uv('Surface')
    mantle,dorsal,arm=g.separate(g.attribute('Mantle'))
    wing=g.uv('Lamellae')
    plates=g.texture(ASSETS/'textures/pair-wing-master.webp',wing)
    ridges=g.texture(ASSETS/'textures/pair-wing-form-master.webp',wing)
    cells=g.texture(MATERIALS/'builder-relief.webp',uv)
    pigment=g.texture(MATERIALS/'builder-pigment.webp',uv)
    grooves,veins,leaf=g.separate(plates)
    tints=g.mix((.008,.006,.022),body,pigment)
    tints=g.mix(tints,[a*.113 for a in strength],g.math('MULTIPLY',mantle,leaf))
    # Keep a little cool reflected light on the thick pads, even with
    # the warm lamp behind the web. Limit the fine ridges to the wings.
    tints=g.mix(tints,(.009,.019,.029),arm,'ADD','Finger pads')
    polish=g.math('MULTIPLY',mantle,grooves)
    g.set('Coat Roughness',g.math('SUBTRACT',.25,g.math('MULTIPLY',polish,.061)))
    g.set('Thin Film IOR',1.31)
    g.set('Thin Film Thickness',g.math('MULTIPLY',grooves,400))
    g.set('Coat Weight',.35)
    g.set('Normal',g.bump(ridges,.001,g.math('MULTIPLY',mantle,.27),g.bump(cells,.003,.38)))
    light=g.math('MULTIPLY',mantle,g.math('ADD',.009,g.math('MULTIPLY',veins,.115)))
    path=stage.colour_map(faction)
    if path:
        star,scatter,rim=g.separate(g.texture(path,g.uv('Pattern')))
        dots=g.math('ADD',g.math('MULTIPLY',star,3.8),g.math('MULTIPLY',scatter,1.24))
        light=g.math('ADD',light,g.math('MULTIPLY',dorsal,dots,'Luminous cups'))
        edge=g.math('MULTIPLY',dorsal,rim)
        tints=g.mix(tints,(.14,.14,.14),edge,'MULTIPLY','Dark cup rims')
        lens=g.math('MULTIPLY',dorsal,star)
        g.set('Roughness',g.math('SUBTRACT',.29,g.math('MULTIPLY',lens,.08)))
    g.set('Base Color',tints)
    n=g.noise(uv,178,3,.59,'Smaller photophores')
    speck=g.math('POWER',g.math('MAXIMUM',n,0.),17)
    light=g.math('ADD',light,g.math('MULTIPLY',speck,123 if young else 29))
    g.illuminate(strength,light)
    # Backlit ribbed membranes show the denser channels in silhouette.
    back=g.node('BsdfTranslucent','Translucent web')
    # Pigment hue is independent of the brightness of the light organs.
    # Across the web retain the incident colour and the shadows of the ribs.
    tissue=g.mix((.102,.006,.013),(.98,.46,.112),grooves)
    if not young and faction:
        hue=np.asarray(strength)/max(.001,np.linalg.norm(strength))
        pigment=g.mix(tuple(hue*.095),tuple(hue),grooves)
        tissue=g.mix(tissue,pigment,g.math('MULTIPLY',mantle,.60),label='Pigment in transmitted light')
    g.link(tissue,back.inputs[0])
    mix=g.node('MixShader')
    span=g.separate(wing)[0]
    edge=g.math('MULTIPLY',mantle,g.math('POWER',span,1.4))
    thin=g.math('ADD',g.math('MULTIPLY',mantle,.35),g.math('MULTIPLY',edge,.65))
    strength=(.38 if young else .092)*np.sqrt(info.get('membraneTransmission',1.))
    g.link(g.math('MULTIPLY',thin,strength,'Light through the tips'),mix.inputs[0])
    g.link(g.coat.outputs[0],mix.inputs[1])
    g.link(back.outputs[0],mix.inputs[2])
    g.link(mix.outputs[0],g.end.inputs['Surface'])
    return g.finish()


def simple(info,title):
    kind=info.get('kind')
    base=info.get('base',[.087,.061,.034])
    g=Graph(title,base,info.get('rough',.46),info.get('metal',0))
    if kind=='MeshBasicMaterial':
        g.radiance(base,1.84 if max(base)>1 else 1)
    elif kind=='glass':
        g.set('IOR',1.414)
        g.set('Transmission Weight',.84)
        g.set('Coat Weight',.48)
        g.set('Coat Roughness',.086)
        g.thin(.65, (.96,.98,1.))
    else:
        if info.get('vertexColors'):g.set('Base Color',g.mix(base,g.attribute('Spectrum'),1,'MULTIPLY'))
        if 'light' in info:g.illuminate(info['light'])
        if info.get('opacity',1)<1:g.thin(1-info['opacity'])
    return g.finish()
