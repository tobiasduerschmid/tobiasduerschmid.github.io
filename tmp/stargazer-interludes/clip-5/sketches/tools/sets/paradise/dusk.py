"""Atmosphere between the viewer and the linked star field. The sun really sets."""
from stagecraft import sphere, knob, smooth, light, xyz
from optics import Graph


def saturate(g,x,low=0.,high=1.):
    return g.math('MINIMUM',high,g.math('MAXIMUM',low,x))


def soft(g,a,b,x):
    node=g.node('MapRange',interpolation_type='SMOOTHSTEP')
    node.inputs['From Min'].default_value=a
    node.inputs['From Max'].default_value=b
    node.clamp=True
    g.link(x,node.inputs['Value'])
    return node.outputs[0]


def vector(g,*components):
    v=g.node('CombineXYZ')
    for value,entry in zip(components,v.inputs): g.link(value,entry)
    return v.outputs[0]


def sky(shelf,frames):
    shell=sphere(shelf,'Air above the water',1100.,192,96)
    shell.visible_shadow=shell.visible_diffuse=False
    shell.display_type='WIRE'
    g=Graph('Dusk · Low cloud and star')
    m=g.math
    add=lambda a,b:m('ADD',a,b)
    mul=lambda a,b:m('MULTIPLY',a,b)
    fade=lambda x:m('EXPONENT',x)
    twilight=knob(g.tree,'Twilight',frames,lambda r:r['twilight'])
    altitude=knob(g.tree,'Solar altitude',frames,lambda r:r['elevation'])
    time=knob(g.tree,'Cirrus drift',frames,lambda r:r['wind'])
    normalize=g.node('VectorMath',operation='NORMALIZE')
    g.link(g.node('TexCoord').outputs['Object'],normalize.inputs[0])
    direction=normalize.outputs[0]
    x,y,z=g.separate(direction)
    sun=g.node('VectorMath','The sun',operation='NORMALIZE')
    g.link(vector(g,-.326,1.,altitude),sun.inputs[0])
    gap=g.node('VectorMath',operation='DISTANCE')
    g.link(sun.outputs[0],gap.inputs[0])
    g.link(direction,gap.inputs[1])
    r=gap.outputs['Value']
    heat=soft(g,-.081,.098,altitude)
    haze=saturate(g,mul(add(z,.04),1.72))
    corona=fade(mul(-2.42,r))
    line=fade(mul(-9.3,m('ABSOLUTE',add(z,-.005))))
    upper=g.mix((.26,.062,.047),(.013,.036,.14),m('SQRT',haze))
    sunlight=g.mix((.19,.083,.063),(.023,.108,.24),haze)
    tint=g.mix(upper,sunlight,heat,'ADD','Deep sky')
    tint=g.mix(tint,(.66,.109,.023),add(mul(.63,corona),mul(.41,line)),'ADD','Scattering')
    tint=g.mix(tint,(1.,.63,.25),mul(mul(corona,line),add(.51,mul(heat,1.23))),'ADD','Limb')
    u=add(mul(m('ARCTAN2',x,y),1.91),mul(time,.0027))
    v=mul(z,9.77)
    field=vector(g,u,v,.147)
    broad=g.noise(field,1.2,7,.65,'Broad cloud bank')
    high=g.noise(field,3.8,6,.60,'Wind shear')
    low=g.noise(field,1.84,6,.62,'Pale streaks')
    layer=soft(g,.494,.799,add(mul(.51,broad),add(mul(.21,high),mul(.28,low))))
    thin=mul(mul(soft(g,.35,.71,high),soft(g,.06,.19,z)),fade(mul(-2.,haze)))
    occlusion=mul(soft(g,.012,.068,z),add(mul(.69,layer),mul(.38,thin)))
    under=g.mix((.129,.073,.093),(.53,.18,.041),corona,'ADD')
    bright=g.scale((.87,.534,.279),add(1.35,mul(2.,corona)))
    placed=g.mix(bright,under,m('POWER',layer,.72))
    tint=g.mix(tint,placed,occlusion)
    central=m('SQRT',saturate(g,add(1.,mul(-840.34,mul(r,r)))))
    disk=g.mix((3.1,.55,.079),(8.1,3.01,.61),central)
    shine=mul(soft(g,-.001,.002,z),add(1.,mul(-.91,occlusion)))
    disk_mask=mul(shine,m('SUBTRACT',1.,soft(g,.031,.035,r)))
    tint=g.mix(tint,disk,disk_mask)
    glint=mul(mul(fade(mul(-15.,r)),shine),soft(g,-.069,.05,altitude))
    tint=g.mix(tint,(2.32,.46,.077),glint,'ADD','Bloom through the cloud')
    emitter=g.node('Emission')
    g.link(tint,emitter.inputs['Color'])
    g.link(1.38,emitter.inputs['Strength'])
    mix=g.node('MixShader','Where the stars return')
    g.link(twilight,mix.inputs[0])
    g.link(g.node('BsdfTransparent').outputs[0],mix.inputs[1])
    g.link(emitter.outputs[0],mix.inputs[2])
    g.link(mix.outputs[0],g.end.inputs['Surface'])
    mat=g.finish()
    mat.cycles.emission_sampling='NONE'
    shell.data.materials.append(mat)


def illumination(shelf,frames):
    star=light(shelf,'Last star',(-.326,.17,-1.),(1.,.425,.133),4.1,.067)
    for row in frames:
        altitude=row['elevation']
        star.rotation_euler=xyz((-.326,altitude,-1.)).to_track_quat('Z','Y').to_euler()
        star.data.energy=3.9*row['twilight']*smooth(-.021,.069,altitude)
        star.keyframe_insert(data_path='rotation_euler',frame=row['f'])
        star.data.keyframe_insert(data_path='energy',frame=row['f'])
    for name,at,color,power in [
        ('Dusk',(-3.7,1.34,-2.4),(1.,.347,.054),4.6),
        ('Blue rim',(.71,.29,1.06),(.165,.423,1.),.47)]:
        source=light(shelf,name,at,color,power,.206)
        source.data.specular_factor=.21
        for row in frames:
            source.data.energy=power*(1.-row['twilight'])
            source.data.keyframe_insert(data_path='energy',frame=row['f'])
