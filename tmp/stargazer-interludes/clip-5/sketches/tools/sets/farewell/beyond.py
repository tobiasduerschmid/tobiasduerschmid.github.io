"""Looking back from the starwater ocean to the real, empty landing."""

import math
import bmesh
import bpy
from mathutils import Vector

from assemble import group
from brine import Interface
from constellations import catalogue
from coordinates import FILES, local, surface, xyz
from currents import control
from dressing import library
from linked import Cast
from optics import Graph
from other_shore import ISLAND, ray
from pond import smooth, xyz as point
from lab.radiance import frustum, volume


def sky_lens(run):
    """Critical-angle window from film-strange-tide over the 17-night sky."""
    g=Interface('Surface · sky through the swells')
    m=g.math
    geo=g.node('NewGeometry')
    clock=control(g,'Seconds at sea',[[f,run.time(f)-251.55] for f in (run.start,run.end)])
    drift=m('MULTIPLY',.003,clock)
    uv=g.vector('ADD',g.scale(geo.outputs['Position'],.064),point(g,drift,drift,0.))
    x,y,_=g.separate(g.ripples(uv))
    base=g.vector('ADD',g.scale(geo.outputs['Normal'],.52),(0.,0.,-.48))
    uv2=g.vector('ADD',g.scale(geo.outputs['Position'],.39),point(g,drift,0.,0.))
    lace=g.ripples(uv2)
    slope=g.vector('ADD',base,g.scale(point(g,x,y,0.),.159))
    slope=g.vector('ADD',slope,g.scale(lace,.078))
    normal=g.node('VectorMath',operation='NORMALIZE')
    g.link(slope,normal.inputs[0])
    n=normal.outputs[0]
    view=geo.outputs['Incoming']
    refract=g.node('VectorMath','Critical angle from below',operation='REFRACT')
    g.link(g.scale(view,-1.),refract.inputs[0])
    g.link(n,refract.inputs[1])
    g.link(1.332,refract.inputs[3])
    through=g.node('BsdfRayPortal','The stellar population of the new sea')
    g.link(point(g,0.,0.,6.),through.inputs['Position'])
    g.link(refract.outputs[0],through.inputs['Direction'])
    g.link((1.53,1.91,2.16),through.inputs['Color'])
    cosine=g.vector('DOT_PRODUCT',view,n)
    window=smooth(g,cosine,.655,.67,'Snell window')
    silver=g.node('Emission','Internal reflection')
    g.link((.002,.004,.019),silver.inputs['Color'])
    border=m('EXPONENT',m('MULTIPLY',-67.,m('ABSOLUTE',m('SUBTRACT',cosine,.66))))
    haze=m('ADD',m('MULTIPLY',window,.127),m('MULTIPLY',.64,border))
    seal=g.node('Emission','Light at the waterline')
    g.link((.14,.322,.69),seal.inputs['Color'])
    g.link(haze,seal.inputs['Strength'])
    lens=g.node('MixShader','Refraction through the gradient')
    g.link(window,lens.inputs[0])
    g.link(silver.outputs[0],lens.inputs[1])
    g.link(through.outputs[0],lens.inputs[2])
    out=g.node('AddShader','Sea and sky')
    g.link(lens.outputs[0],out.inputs[0])
    g.link(seal.outputs[0],out.inputs[1])
    g.link(out.outputs[0],g.end.inputs['Surface'])
    mat=g.finish()
    mat.cycles.emission_sampling='NONE'
    return mat


def sea(run,cast):
    original=library('22-goodbye')
    island=next(c for c in original.collection.children if c.name.startswith('21 ·'))
    layer=group(cast.scene,'01 · The sea overhead')
    for prop in island.all_objects:
        part=prop.copy()
        part.location+=Vector((0,0,4.14))-ISLAND
        layer.objects.link(part)
        if prop.get('ocean'):
            slot=part.material_slots[0]
            slot.link='OBJECT'
            slot.material=sky_lens(run)
    for camera in cast.scene.objects:
        if camera.type=='CAMERA':camera.data.clip_end=228


def landing(cast):
    """A distant ray reaches the crooked lamp on its own rail, with no camera card."""
    def leave(o):
        path=o.get('stage_id','')
        return o.type!='CAMERA' and not path.startswith(('s.14','s.16'))
    hall=Cast(cast.scene,FILES/'26-afterwards.blend',accept=leave,prefix='56 · Across',setup=False)
    landing=group(cast.scene,'55 · The far landing')
    horizon=bpy.data.objects.new('Opposite world',None)
    horizon.location=ISLAND
    landing.objects.link(horizon)
    for part in hall.parts.values():
        if part.parent is None:part.parent=horizon
        if 'stage_id' in part:
            part['held address']=part['stage_id']
            del part['stage_id']


def glass(run):
    g=Interface('Reverse · the last glimpse')
    m=g.math
    mul=lambda a,b:m('MULTIPLY',a,b)
    add=lambda a,b:m('ADD',a,b)
    sub=lambda a,b:m('SUBTRACT',a,b)
    t=control(g,'Seconds since 260',[[frame,run.time(frame)-260.] for frame in (run.start,run.end)])
    u,v,_=g.separate(g.uv('Surface'))
    p=point(g,sub(u,.5),sub(v,.5),0.)
    def offset(period,flow,origin):
        d=add(origin,mul(t,flow))
        return g.vector('ADD',g.scale(p,period),point(g,d,d,0.))
    dx,dy,dz=g.separate(g.ripples(offset(1.2,.012,0.)))
    wx,wy,_=g.separate(g.ripples(offset(.54,-.009,.35)))
    skew=add(mul(.034,dx),add(mul(.043,wy),mul(.061,mul(wx,dz))))
    radius=add(g.vector('DISTANCE',p,(0.,0.,0.)),skew)
    enough=smooth(g,radius,.423,.47,'Fading edge of the window')
    seam=m('ABSOLUTE',sub(radius,.424))
    profile=add(m('EXPONENT',mul(-197.,seam)),mul(.13,m('EXPONENT',mul(-39.,seam))))
    wave=m('SINE',add(mul(32.,sub(u,.5)),add(mul(9.,dz),mul(.9,t))))
    strength=mul(profile,add(1.34,add(mul(.73,wave),add(mul(1.04,wx),mul(1.21,dy)))))
    eye=xyz((.68,1.72,1.27))
    direction=(xyz((-.83,5.3,10.19))-eye).to_track_quat('-Z','Y').to_matrix()
    scale=2.*math.tan(math.radians(35.))
    a=mul(scale,add(sub(u,.5),add(mul(.046,dx),mul(.058,wx))))
    b=mul(scale,add(sub(v,.5),add(mul(.046,dy),mul(.058,wy))))
    view=g.node('BsdfRayPortal','A real ray up to the rail')
    g.link(point(g,*(eye+ISLAND)),view.inputs['Position'])
    g.link(ray(g,point(g,a,b,-1.),direction),view.inputs['Direction'])
    g.link((4.1,4.1,4.1),view.inputs['Color'])
    trace=g.node('Emission','Edge light')
    g.link((.078,.37,.72),trace.inputs[0])
    g.link(add(.042,strength),trace.inputs[1])
    add_light=g.node('AddShader','Light caught on the edge')
    g.link(view.outputs[0],add_light.inputs[0])
    g.link(trace.outputs[0],add_light.inputs[1])
    a=run.extras['beacon']['matrix']
    centre=point(g,a[12]/9.7,a[13]/9.7,0.)
    radius=g.vector('DISTANCE',p,centre)
    amber=g.node('Emission','The light left burning')
    g.link((1.,.452,.061),amber.inputs[0])
    g.link(m('EXPONENT',mul(-28.4,radius)),amber.inputs[1])
    lit=g.node('AddShader','Halo in the glass')
    g.link(amber.outputs[0],lit.inputs[0])
    g.link(add_light.outputs[0],lit.inputs[1])
    soft=g.node('MixShader','Surface tension')
    g.link(enough,soft.inputs[0])
    g.link(lit.outputs[0],soft.inputs[1])
    g.link(g.node('BsdfTransparent').outputs[0],soft.inputs[2])
    g.link(soft.outputs[0],g.end.inputs[0])
    return g.finish()


def reverse(run,cast):
    landing(cast)
    aperture=group(cast.scene,'08 · The last glimpse')
    root=bpy.data.objects.new('Window to the old strand',None)
    aperture.objects.link(root)
    cast.ids['s.8']=root
    g=Graph('The lamp from far away')
    g.radiance((7.6,3.14,.48),1.)
    for key,name,mat in [('disc','Density edge',glass(run)),('beacon','Crooked lamp',g.finish())]:
        desc=run.extras[key]
        mesh=surface(run,name,desc)
        mesh.materials.append(mat)
        actor=bpy.data.objects.new(name,mesh)
        actor.parent=root
        aperture.objects.link(actor)
        actor.matrix_basis=local(desc['matrix'])
        actor.visible_shadow=False
        if key=='beacon':cast.ids['s.8.2']=actor


def water_volume(layer):
    shape=bpy.data.meshes.new('Water column')
    body=bmesh.new()
    bmesh.ops.create_cube(body,size=2.)
    body.to_mesh(shape)
    body.free()
    column=bpy.data.objects.new('Water column',shape)
    column.location=(0.,8.,-12.)
    column.scale=(52.,52.,16.145)
    column.display_type='WIRE'
    column.visible_shadow=False
    layer.objects.link(column)
    g=Graph('Sea · suspended light')
    g.tree.links.remove(g.end.inputs['Surface'].links[0])
    scatter=g.node('VolumePrincipled','Clear blue water')
    g.link(.014,scatter.inputs['Density'])
    g.link((.073,.317,.62),scatter.inputs['Color'])
    g.link(.43,scatter.inputs['Anisotropy'])
    g.link((.004,.012,.079),scatter.inputs['Emission Color'])
    g.link(.0046,scatter.inputs['Emission Strength'])
    g.link(scatter.outputs[0],g.end.inputs['Volume'])
    shape.materials.append(g.finish())


def shafts(layer):
    """Rebuild the 35 paths in film-strange-tide as soft, tapered volumes."""
    state=657
    def sample():
        nonlocal state
        state=(1664525*state+1013904223)%(2**32)
        return state/2**32
    travel=xyz((-9.81,-22.21,4.12))
    for i in range(35):
        top=xyz((-8+22*sample(),5.21,-21+27*sample()))
        central=sample()>.3
        half=.5*(.17+.34*sample() if central else .91)
        flux=.48*(.084+.073*sample() if central else .047)
        name='Starlight '+str(i+1).zfill(2)
        mesh=frustum(name,travel.length,half,half*1.45,16)
        beam=bpy.data.objects.new(name,mesh)
        layer.objects.link(beam)
        beam.location=top+travel*.5
        beam.rotation_euler=travel.to_track_quat('Z','Y').to_euler()
        beam.display_type='BOUNDS'
        beam.visible_shadow=False
        g=Graph(name)
        x,y,z=g.separate(g.node('TexCoord').outputs['Object'])
        m=g.math
        t=m('ADD',.5,m('DIVIDE',z,travel.length))
        radius=m('MULTIPLY',half,m('ADD',1.,m('MULTIPLY',.45,t)))
        r2=m('DIVIDE',m('ADD',m('MULTIPLY',x,x),m('MULTIPLY',y,y)),m('MULTIPLY',radius,radius))
        cone=m('MULTIPLY',m('EXPONENT',m('MULTIPLY',-4.5,r2)),m('MAXIMUM',0.,m('SUBTRACT',1.,r2)))
        decay=m('MULTIPLY',m('EXPONENT',m('MULTIPLY',-1.5,t)),
                m('SUBTRACT',1.,smooth(g,t,.55,1.,'Falloff')))
        energy=m('MULTIPLY',1.04*flux/half,m('MULTIPLY',decay,cone))
        mesh.materials.append(volume(g,(.143,.521,1.21),energy))


def below(run,cast):
    sea(run,cast)
    reverse(run,cast)
    light=group(cast.scene,'09 · The water column')
    cast.ids['s.5']=catalogue(run,run.extras['particles'],'Suspended light',light)
    water_volume(light)
    shafts(light)
