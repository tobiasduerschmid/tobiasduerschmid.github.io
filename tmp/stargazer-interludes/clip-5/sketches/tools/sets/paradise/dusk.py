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
    shell=sphere(shelf,'Air above the water',5500.,192,96)
    shell.visible_shadow=shell.visible_diffuse=False
    shell.display_type='WIRE'
    g=Graph('Dusk · Low cloud and star')
    m=g.math
    add=lambda a,b:m('ADD',a,b)
    mul=lambda a,b:m('MULTIPLY',a,b)
    fade=lambda x:m('EXPONENT',x)
    altitude=knob(g.tree,'Solar altitude',frames,lambda r:r['elevation'])
    drift=knob(g.tree,'Cirrus drift',frames,lambda r:r['wind'])
    normalize=g.node('VectorMath',operation='NORMALIZE')
    g.link(g.node('TexCoord').outputs['Object'],normalize.inputs[0])
    direction=normalize.outputs[0]
    x,y,z=g.separate(direction)
    sun=g.node('VectorMath','The sun',operation='NORMALIZE')
    path=[knob(g.tree,'Path · '+axis,frames,lambda r:xyz(r['sun'])[i])
          for i,axis in enumerate('XYZ')]
    g.link(vector(g,*path),sun.inputs[0])
    gap=g.node('VectorMath',operation='DISTANCE')
    g.link(sun.outputs[0],gap.inputs[0])
    g.link(direction,gap.inputs[1])
    r=gap.outputs['Value']
    heat=soft(g,-.071,.112,altitude)
    corona=fade(mul(-2.6,r))
    line=fade(mul(-10.7,m('ABSOLUTE',z)))
    upper=g.mix((.006,.014,.058),(.014,.174,.399),heat)
    tint=g.mix(upper,(.16,.041,.068),fade(mul(-6.8,m('ABSOLUTE',z))))
    tint=g.mix(tint,(.87,.202,.03),mul(line,add(.16,corona)),'ADD','Scattering')
    tint=g.mix(tint,(1.53,.63,.106),mul(mul(corona,corona),add(.13,mul(.84,heat))),'ADD','Limb')
    u=add(mul(m('ARCTAN2',x,y),3.5),mul(drift,-2.8))
    v=mul(z,13.77)
    field=vector(g,u,v,.147)
    broad=g.noise(field,1.2,7,.65,'Broad cloud bank')
    high=g.noise(field,3.8,6,.60,'Wind shear')
    low=g.noise(field,1.84,6,.62,'Pale streaks')
    layer=soft(g,.494,.799,add(mul(.51,broad),add(mul(.21,high),mul(.28,low))))
    thin=mul(mul(soft(g,.35,.71,high),soft(g,.06,.19,z)),fade(mul(-2.,saturate(g,z))))
    occlusion=mul(mul(soft(g,.064,.215,z),soft(g,-3.1,-1.7,u)),add(mul(.51,layer),mul(.19,thin)))
    under=g.mix((.129,.073,.093),(.53,.18,.041),corona,'ADD')
    direct=soft(g,-.12,.035,altitude)
    bright=g.scale((.89,.337,.116),mul(direct,add(.67,mul(2.,corona))))
    placed=g.mix(bright,under,m('POWER',layer,.72))
    tint=g.mix(tint,placed,occlusion)
    # Independently refracted limbs. Older shot data contains just the
    # direction. Use the apparent radius of the warm star in those takes.
    wide=knob(g.tree,'Horizontal semi-axis',frames,lambda row:row.get('limb',(.0134,.0134))[0])
    height=knob(g.tree,'Vertical semi-axis',frames,lambda row:row.get('limb',(.0134,.0134))[1])
    dz=m('SUBTRACT',z,path[2])
    horizontal=mul(m('SUBTRACT',r,dz),add(r,dz))
    radius2=add(m('DIVIDE',horizontal,mul(wide,wide)),m('DIVIDE',mul(dz,dz),mul(height,height)))
    central=m('SQRT',saturate(g,add(1.,mul(-1.,radius2))))
    # Kasten-Young optical air mass along each viewing ray. The last
    # grazing rays cross far more atmosphere than the top of the disc.
    sine=saturate(g,z)
    degrees=m('DEGREES',m('ARCSINE',sine))
    path_length=m('DIVIDE',1.,add(sine,mul(.50572,m('POWER',add(degrees,6.07995),-1.6364))))
    disk=vector(g,*(mul(power,fade(mul(-tau,path_length)))
                    for power,tau in ((63.,.084),(43.,.155),(22.,.267))))
    dip=knob(g.tree,'Horizon dip',frames,lambda row:row.get('dip',.00049))
    shine=mul(soft(g,-.002,-.0005,add(dip,z)),add(1.,mul(-.51,occlusion)))
    disk_mask=mul(shine,m('SUBTRACT',1.,soft(g,.97,1.03,m('SQRT',radius2))))
    disk=g.scale(disk,add(.48,mul(.52,central)))
    visible=soft(g,-1.,1.,m('DIVIDE',add(dip,path[2]),height))
    glint=mul(mul(fade(mul(-24.,r)),shine),visible)
    tint=g.mix(tint,(2.32,.86,.14),glint,'ADD','Bloom through the cloud')
    salt=mul(fade(mul(-23.,sine)),fade(mul(-2.6,r)))
    tint=g.mix(tint,(.71,.26,.11),salt,'MULTIPLY','Salt haze')
    tint=g.mix(tint,disk,disk_mask,'ADD','Direct sunlight through the haze')
    emitter=g.node('Emission')
    g.link(tint,emitter.inputs['Color'])
    blue=add(altitude,mul(.122,line))
    g.link(mul(.94,soft(g,-.204,.103,blue)),emitter.inputs['Strength'])
    mix=g.node('AddShader','Scattered light over the star catalogue')
    g.link(g.node('BsdfTransparent').outputs[0],mix.inputs[0])
    g.link(emitter.outputs[0],mix.inputs[1])
    g.link(mix.outputs[0],g.end.inputs['Surface'])
    mat=g.finish()
    mat.cycles.emission_sampling='NONE'
    shell.data.materials.append(mat)


def illumination(shelf,frames):
    star=light(shelf,'Last star',frames[0]['sun'],(1.,.425,.133),4.1,2*frames[0].get('limb',(.0134,))[0])
    star.rotation_mode='QUATERNION'
    for row in frames:
        altitude=row['elevation']
        star.rotation_quaternion=xyz(row['sun']).to_track_quat('Z','Y')
        heat=smooth(-.058,.18,altitude)
        star.data.color=(1.,.07+.476*heat,.014+.14*heat**2)
        semi=row.get('limb',(.0134,.0134))[1]
        visible=smooth(-semi,semi,row['sun'][1]+row.get('dip',.00049))
        star.data.energy=visible*4.6*smooth(-.051,.103,altitude)
        star.keyframe_insert(data_path='rotation_quaternion',frame=row['f'])
        star.data.keyframe_insert(data_path='color',frame=row['f'])
        star.data.keyframe_insert(data_path='energy',frame=row['f'])
    for name,at,color,power in [
        ('Dusk',(-3.7,1.34,-2.4),(1.,.347,.054),4.6),
        ('Blue rim',(.71,.29,1.06),(.165,.423,1.),.47)]:
        source=light(shelf,name,at,color,power,.206)
        source.data.specular_factor=.21
        source.visible_volume_scatter=False
        for row in frames:
            strength=row.get('dusk',power) if name=='Dusk' else power
            source.data.energy=strength*(1.-row['twilight'])
            source.data.keyframe_insert(data_path='energy',frame=row['f'])
