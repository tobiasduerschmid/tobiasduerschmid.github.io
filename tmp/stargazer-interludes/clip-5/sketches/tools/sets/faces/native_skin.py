"""Editable Blender skin, iris and enamel for the same rest samples as the player."""
import numpy as np
from cast_source import TONE
from coordinates import layer, paint, scalar
from optics import Graph
from portrait_uv import IDENTITY, SOURCE, smooth



def scalar_field(g,name):
    return g.node('Attribute',name,attribute_name=name).outputs['Fac']


def skin(key):
    g = Graph(key.title()+' · Skin')
    base = TONE[key]
    uv = g.uv('Features')
    file = SOURCE/(IDENTITY[key]+'-master.png')
    photo = g.texture(file,uv,linear=False)
    pigment = g.mix(base,photo,scalar_field(g,'Portrait'))
    rgb = g.scale(pigment,scalar_field(g,'Creases'))
    g.set('Base Color',rgb)
    g.set('Roughness',g.math('SUBTRACT',.52,g.math('MULTIPLY',.20,scalar_field(g,'Moisture'))))
    g.set('Specular IOR Level',.32)
    g.set('Subsurface Weight',.16)
    g.set('Subsurface Radius',(1.,.37,.21))
    g.set('Subsurface Scale',.00134)
    # A procedural bump in the original UVs follows every expression and does
    # not crawl over the pores when the character turns.
    pore = g.noise(g.uv('UVMap'),960.,detail=2.8,rough=.61,label='Pores')
    g.set('Normal',g.bump(pore,.000055,.24))
    return g.finish()


def iris(key):
    g = Graph(key.title()+' · Iris and sclera')
    uv = g.uv('Cornea')
    d = g.node('VectorMath',operation='LENGTH')
    g.link(uv,d.inputs[0])
    r = d.outputs['Value']
    def step(start,stop):
        t = g.math('DIVIDE',g.math('SUBTRACT',r,start),stop-start)
        return g.math('MAXIMUM',0.,g.math('MINIMUM',t,1.))
    threads = g.noise(uv,32.,detail=3.3,label='Radial pigment')
    tint = g.mix((.028,.012,.006),(.211,.092,.044),threads)
    iris = g.mix(tint,(.012,.008,.006),step(.75,.98))
    iris = g.mix((.001,.0007,.001),iris,step(.441,.49))
    g.set('Base Color',g.mix(iris,(.39,.358,.315),step(.94,1.035)))
    g.set('Roughness',.125)
    g.set('Coat Weight',.85)
    g.set('Coat IOR',1.378)
    g.set('Coat Roughness',.039)
    return g.finish()


def install(member,packet):
    data,uv,painted,regions,eyes,rings,shapes = packet
    obj,mesh = member.head,member.head.data
    t = data['head_tri']
    p = data['head_v'].astype(float)
    mesh.vertices.foreach_set('co',np.ascontiguousarray(p,dtype='f4').ravel())
    mesh.update()
    layer(mesh,'Features',uv,t)
    scalar(mesh,'Portrait',painted)
    scalar(mesh,'Creases',np.maximum(.28,regions[:,0]**.55))
    scalar(mesh,'Moisture',regions[:,1])
    eyeUV = np.zeros_like(uv)
    for center,part in zip(eyes,[4,3]):
        index = np.unique(t[data['head_mat']==part])
        eyeUV[index] = (p[index][:,[0,2]]*1000-center[[0,2]]-[0.,.42])/6.67
    layer(mesh,'Cornea',eyeUV,t)
    iris_mat = iris(member.key)
    hidden = Graph('Auxiliary geometry · UE')
    hidden.thin(1.)
    invisible = hidden.finish()
    teeth = Graph('Enamel',(.50,.416,.334),.30)
    teeth.set('Subsurface Weight',.09)
    teeth.set('Subsurface Scale',.00039)
    teeth.set('Coat Weight',.31)
    mesh.materials[0] = skin(member.key)
    mesh.materials[1] = teeth.finish()
    mesh.materials[3] = mesh.materials[4] = iris_mat
    for i in (2,5,6,7,8):
        mesh.materials[i] = invisible
    mesh.normals_split_custom_set([(0.,0.,0.)]*len(mesh.loops))
    obj.shape_key_add(name='Basis')
    for name,delta in shapes.items():
        shape = obj.shape_key_add(name=name,from_mix=False)
        shape.data.foreach_set('co',np.ascontiguousarray(p+delta,dtype='f4').ravel())
        shape.slider_min,shape.slider_max = -.75,1.5
    obj.data.shape_keys.key_blocks['restLids'].value = 1.
    obj['Portrait'] = 'Neutral bind with separate wet surfaces. Shape keys are in metres.'
    return eyes*.001
