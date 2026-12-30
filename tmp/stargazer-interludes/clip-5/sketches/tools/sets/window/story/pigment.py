"""Light-bearing cups and the three evolving marks, in the animals' own UVs."""
import json
import bpy
import numpy as np
from coordinates import CACHE, ASSETS, MATERIALS
from optics import Graph
import cups


def dimmer(g, title, default):
    node=g.node('Value',title)
    node.name=title
    node.outputs[0].default_value=default
    return node.outputs[0]


def blue_spots(g, number, dorsal):
    """Use the actual opening positions and sizes under the juvenile skin."""
    source=json.loads((CACHE.parent/'window'/'cups.json').read_text())
    values=np.asarray(source[str(number)],dtype='f4')
    size=1536
    rgba=np.zeros((size,size,4),dtype='f4')
    for (x,y,z,r,*_),colour in zip(values,cups.spectrum(values,number,1.1)):
        cx=(x+1)*size*.5
        cy=(1-z)*size*.5
        radius=max(1.5,r*size*.63)
        reach=radius*4
        ax=max(0,int(cx-reach))
        ay=max(0,int(cy-reach))
        bx=min(size,int(cx+reach)+1)
        by=min(size,int(cy+reach)+1)
        if ax>=bx or ay>=by: continue
        yy,xx=np.mgrid[ay:by,ax:bx]
        d=np.hypot(xx+.5-cx,yy+.5-cy)/radius
        # The narrow ring returns light from the oblique faces of the cup.
        gain=3.2*np.exp(-3.5*d*d)+.26*np.exp(-31*(d-.76)**2)+.087*np.exp(-.35*d*d)
        rgba[ay:by,ax:bx,:3]+=gain[...,None]*colour/6.
    rgba[:,:,3]=1
    image=bpy.data.images.new('Light organs %02d'%number,width=size,height=size,float_buffer=False)
    image.colorspace_settings.name='Non-Color'
    image.pixels.foreach_set(np.minimum(1.,rgba).ravel())
    image.update()
    image.pack()
    node=g.node('TexImage','Dorsal cups',image=image)
    g.link(g.uv('Pattern'),node.inputs[0])
    return g.scale(node.outputs['Color'],g.math('MULTIPLY',dorsal,6.1))


def front(g,kind,uv):
    """Inverted V of the unrolled mantle must be returned to its rest Z."""
    m=g.math
    u,v,_=g.separate(uv)
    x=m('SUBTRACT',m('MULTIPLY',u,2.),1.)
    z=m('SUBTRACT',1.,m('MULTIPLY',v,2.))
    if kind=='skeptics':
        travel=m('SUBTRACT',m('MULTIPLY',m('ADD',z,.65),.62),m('MULTIPLY',m('ABSOLUTE',x),.05))
    else:
        from_neck=kind=='listeners'
        y=m('ADD',z,.64 if from_neck else .05)
        radius=m('SQRT',m('ADD',m('MULTIPLY',x,x),m('MULTIPLY',y,y)))
        travel=m('MULTIPLY',radius,.60 if from_neck else .89)
    if kind=='skeptics':travel=m('MAXIMUM',0.,travel)
    at=dimmer(g,'Growth front',1.18)
    difference=m('ADD',.075,m('SUBTRACT',at,travel))
    return m('MINIMUM',1.,m('MAXIMUM',0.,m('MULTIPLY',difference,6.667)))


def wing(stage,info,number):
    kind=info.get('faction')
    juvenile=kind is None
    friends=getattr(stage,'friends',False)
    palette=info.get('tint',[.06,.63,.7])
    g=Graph('Living skin · '+(kind or 'Young')+' '+str(number),(.023,.062,.153),.38,.126)
    m=g.math
    mantle,dorsal,arm=g.separate(g.attribute('Mantle'))
    body=g.uv('Surface')
    leaf=g.uv('Lamellae')
    uv=g.uv('Pattern')
    u,v,_=g.separate(leaf)
    texture=g.texture(ASSETS/'textures/pair-wing-master.webp',leaf)
    form=g.texture(ASSETS/'textures/pair-wing-form-master.webp',leaf)
    cells=g.texture(MATERIALS/'builder-relief.webp',body)
    pigment=g.texture(MATERIALS/'builder-pigment.webp',body)
    cut,blood,bone=g.separate(texture)
    grain=g.noise(body,272.,3,.7,'Cell walls')
    fine=m('ADD',m('MULTIPLY',.64,pigment),m('MULTIPLY',.4,grain))
    margin=m('MINIMUM',1.,m('MAXIMUM',0.,m('MULTIPLY',m('SUBTRACT',u,.17),1.81)))
    rib=m('MULTIPLY',mantle,m('SUBTRACT',1.,m('MULTIPLY',cut,.765)))
    shining=m('MULTIPLY',rib,m('ADD',.067,m('MULTIPLY',margin,.86)))
    colour=g.mix((.003,.007,.036),(.012,.117,.192),fine)
    cool=g.mix((.003,.032,.054),(.013,.244,.27),bone)
    scatter_level=.523 if juvenile else .713
    if juvenile or friends:
        stripes=m('SINE',m('ADD',m('MULTIPLY',18.,u),m('MULTIPLY',6.,v)))
        young=g.scale(cool,m('ADD',.37,m('POWER',m('ABSOLUTE',stripes),3.)))
        rim=g.mix((.21,.009,.051),(.952,.36,.072),m('SUBTRACT',1.,blood))
        child_web=g.mix(young,rim,m('POWER',margin,5.))
        spots=blue_spots(g,number,dorsal)
    if juvenile:
        web,light=child_web,spots
    else:
        growth=front(g,kind,uv)
        warm={'listeners':(.937,.151,.004),'architects':(.164,.027,.38),'skeptics':(.018,.126,.042)}[kind]
        rim=g.mix(warm,palette,m('ADD',.17,m('MULTIPLY',margin,.72)))
        web=g.mix(cool,g.mix(warm,rim,margin),growth)
        channel=g.texture(stage.colour_map(kind),uv)
        center,scatter,cup=g.separate(channel)
        brightness=m('ADD',m('MULTIPLY',center,4.6),m('MULTIPLY',scatter,1.42))
        brightness=m('MULTIPLY',m('MULTIPLY',brightness,dorsal),m('MULTIPLY',growth,dimmer(g,'Breath',1.)))
        light=g.scale(palette,brightness)
        if friends:
            # Each animal changes independently, keeping the exact mantle
            # and blue organs across the edit at the window.
            coat=dimmer(g,'Juvenile coat',1.)
            web=g.mix(web,child_web,coat)
            light=g.mix(light,spots,m('ADD',.27,m('MULTIPLY',.73,coat)),'ADD')
            scatter_level=m('SUBTRACT',.713,m('MULTIPLY',.19,coat))
            cup=m('MULTIPLY',cup,growth)
        elif number in (3,8,14):
            light=g.mix(light,blue_spots(g,number,dorsal),.27,'ADD')
        colour=g.scale(colour,m('SUBTRACT',1.,m('MULTIPLY',.88,cup)))
    albedo=g.mix(colour,web,shining)
    skin=g.mix(albedo,(.035,.008,.025),arm)
    g.set('Base Color',skin)
    g.set('Coat Weight',.28)
    g.set('Coat Roughness',.26)
    g.set('Thin Film IOR',1.31)
    g.set('Thin Film Thickness',m('MULTIPLY',bone,408.))
    g.set('Normal',g.bump(form,.0016,.26,g.bump(cells,.0024,.31)))
    radiance=g.mix(g.scale(skin,.24),web,m('MULTIPLY',shining,scatter_level),'ADD')
    g.illuminate(g.mix(radiance,light,1.,'ADD'))
    trans=g.node('BsdfTranslucent','Light through the webbing')
    g.link(g.mix((.593,.018,.004),web,mantle),trans.inputs[0])
    mix=g.node('MixShader')
    g.link(m('ADD',m('MULTIPLY',arm,.28),m('MULTIPLY',shining,.47)),mix.inputs[0])
    g.link(g.coat.outputs[0],mix.inputs[1])
    g.link(trans.outputs[0],mix.inputs[2])
    g.link(mix.outputs[0],g.end.inputs['Surface'])
    return g.finish()


def score(worn):
    g=Graph('Silt in the cuts' if worn else 'Freshly exposed copper',(.21,.074,.019),.49,.58)
    m=g.math
    tint=g.attribute('Spectrum')
    red,*_=g.separate(tint)
    floor=.313 if worn else .216
    sharp=m('MINIMUM',1.,m('MAXIMUM',0.,m('MULTIPLY',m('SUBTRACT',red,floor),2.8)))
    at=g.node('TexCoord').outputs['Object']
    grain=g.node('VectorMath','Lines left in the metal',operation='MULTIPLY')
    g.link(at,grain.inputs[0])
    grain.inputs[1].default_value=(.45,1.,9.4)
    bands=g.noise(grain.outputs[0],16.,5,.74,'Growth bands')
    noise=g.noise(at,37.,5,.65,'Tarnish')
    streak=g.noise(at,304.,3,.62,'Salt crystals')
    sea=g.mix((.008,.011,.017),(.062,.143,.125),m('POWER',bands,2.))
    ochre=g.mix((.039,.013,.004),(.34,.163,.043),m('POWER',bands,3.4))
    raw=g.mix(sea,ochre,m('MULTIPLY',noise,1.19 if worn else 1.63))
    copper=g.mix(raw,tint,sharp)
    g.set('Base Color',copper)
    g.set('Metallic',m('SUBTRACT',.68,m('MULTIPLY',sharp,.25)))
    g.set('Roughness',m('SUBTRACT',m('ADD',.292,m('MULTIPLY',noise,.48)),m('MULTIPLY',sharp,.26)))
    g.set('Normal',g.bump(bands,.0038,.71,g.bump(streak,.0013,.39)))
    # Broad, warm reflections from the nearby nacre wall in the newly cut V.
    if not worn:g.illuminate(g.scale(tint,m('MULTIPLY',sharp,.223)))
    return g.finish()
