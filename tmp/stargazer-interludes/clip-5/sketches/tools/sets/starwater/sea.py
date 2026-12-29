"""The night in Paradise. Build the water surface and the stellar population in Blender.
Re-export the edited .blend by passing it as the first argument after the script.
"""
import math
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from coordinates import ASSETS, FILES, DOWN, camera, columns, paint, positions, scalar, triangles, xyz
from optics import Graph
from constellations import to_points
from assemble import fresh, group, save
from blocking import export
from lighting import look

SHELF=FILES/'starwater'/'17-night.blend'
MODELS=ASSETS/'clip5/sets'
GLOW=(.113,.256,.53)
BOW=.303
LEAN=.47

# Swell trains in metres, radians and seconds. The editable surface contains
# the displacement at rest. Both project lenses add subsequent displacement
# relative to that pose, preserving local edits to the Blender mesh.
SWELL=[
    (15,-.94,2.4,.048),(5.34,.88,.13,.023),
    (2.17,.62,4.1,.016),(.91,1.98,.72,.0043),
    (.46,1.09,3.1,.0025),(.187,-1.6,3,.00079)
]


def basis():
    co,si=np.cos(LEAN),np.sin(LEAN)
    c,s=np.cos(BOW),np.sin(BOW)
    return np.array([[co,-c*si,-s*si],[si,c*co,s*co],[0.,s,-c]])


def star_positions(rng):
    """Three separate populations, with subclusters, flare stars and dust lanes."""
    count=202000
    lon=rng.uniform(-np.pi,np.pi,count)
    lat=np.arcsin(rng.uniform(-1,1,count))
    weights=rng.random(count)
    # Dense, irregular arms which ring the night. Near suns need not lie in the plane.
    disc=weights<.60
    lat[disc]=rng.normal(0,.042+.133*rng.random(disc.sum())**2)
    centre=weights<.27
    lon[centre]=rng.normal(-.13,.43,centre.sum())
    nursery=weights<.108
    k=rng.integers(0,410,nursery.sum())
    lon[nursery]=rng.uniform(-.87,1.07,410)[k]+rng.normal(0,.009,nursery.sum())
    lat[nursery]=rng.normal(0,.094,410)[k]+rng.normal(0,.006,nursery.sum())
    warp=.015*np.sin(lon*17)+.017*np.cos(lon*4.5)+.007*np.sin(lon*43+13*lat)
    lat+=warp*disc
    d=1400+5100*np.sqrt(rng.random(count))
    out=np.column_stack([np.cos(lat)*np.sin(lon),np.sin(lat),np.cos(lat)*np.cos(lon)])@basis()
    sharp=rng.random(count)
    rare=rng.random(count)
    energy=(.21+1.3*sharp**5+11.7*sharp**46+77*rare**460)
    temp=rng.random(count)
    shades=np.array([[.51,.84,1.64],[1.13,1.24,1.41],[1.64,1.13,.67],[1.56,.68,.43],[.35,.88,1.86]])
    which=np.select([temp<.42,temp<.73,temp<.91,temp<.978],[0,1,2,3],4)
    tint=shades[which]
    tint[nursery]*=np.array([.86,1.09,1.4])
    shore=.16+.84*np.clip(out[:,1]*19,0,1)
    extinction=1-.97*np.exp(-((lat-warp*2.1+.028)/.028)**2)
    energy*=np.where(disc,.38,1)*shore*np.where(disc,extinction,1)
    sizes=d*(.000135+.00028*sharp**11+.00065*rare**760)*np.where(disc,.78,1.)
    return out*d[:,None],tint*energy[:,None],sizes


def plankton(rng):
    n=20600
    x=rng.uniform(-11,11,n)
    z=rng.uniform(-17,5,n)
    distance=np.hypot(x,z)
    y=-rng.exponential(.125,n)-.04
    foam=.11+np.exp(-((z+1.62+.49*x+.33*np.sin(3*x))/ .31)**2)
    foam+=.56*np.exp(-((z+3.19-.55*x+.15*np.sin(10.*x))/.57)**2)
    power=foam*np.exp(y*6)*np.exp(-distance*.1)*(.47+12*rng.random(n)**5)
    color=np.array([.027,1.41,1.46])[None,:]*power[:,None]
    return np.column_stack([x,y,z]),color,rng.uniform(.00068,.0046,n)


def sources(collection,name,samples):
    pts,colours,sizes=samples
    mesh=triangles(name,positions(pts),None)
    scalar(mesh,'Radius',sizes)
    paint(mesh,'Spectrum',colours)
    shape=bpy.data.objects.new(name,mesh)
    collection.objects.link(shape)
    g=Graph('Radiance · '+name)
    g.radiance(g.attribute('Spectrum'),1.08)
    mat=g.finish()
    mat.cycles.emission_sampling='NONE'
    to_points(shape,mat)
    shape.visible_shadow=False
    shape.visible_diffuse=False
    shape['sample set']=name
    return shape


def water(shore):
    # Spend most of the vertices where they can lift the horizon seen from close up.
    # A broad ring of water is left behind the camera as well.
    rings,sides=405,672
    radius=.23*np.expm1(np.linspace(.003,np.log1p(920/.23),rings))
    a,r=np.meshgrid(np.arange(sides)*2*np.pi/sides,radius)
    x=r*np.cos(a)
    z=-r*np.sin(a)
    y=np.zeros_like(x)
    for period,angle,phase,amp in SWELL:
        q=(x*np.cos(angle)+z*np.sin(angle))*2*np.pi/period+phase
        y+=amp*np.sin(q+.21*np.sin(q*.84+z*.2))*np.exp(-np.square(.039*r/period))
    y-=r*r/84000
    p=np.stack((x.ravel(),y.ravel(),z.ravel()),axis=1)
    u=np.arange((rings-1)*sides).reshape(-1,sides)
    v=np.roll(u,-1,axis=1)
    indices=np.stack([u,u+sides,v,v,u+sides,v+sides],axis=2).reshape(-1,3)
    mesh=triangles('Outer ocean',positions(p),indices)
    obj=bpy.data.objects.new('Water · capillary waves',mesh)
    shore.objects.link(obj)
    obj['ocean']=True
    obj['wave trains']=[n for layer in SWELL for n in layer]
    obj['acceleration']=7.25
    g=Graph('Water · under the stars',(.005,.046,.066),.038)
    g.set('IOR',1.332)
    g.set('Transmission Weight',.85)
    g.set('Coat Weight',.29)
    g.set('Coat Roughness',.061)
    p=g.node('TexCoord').outputs['Object']
    surface=g.noise(p,7.,4.,.58,'Capillary waves')
    g.set('Normal',g.bump(surface,.0057,.84))
    g.illuminate((.0016,.012,.024),.46)
    mat=g.finish()
    mat.cycles.emission_sampling='NONE'
    mesh.materials.append(mat)
    return obj


def galactic_cloud(band):
    # Directional interstellar medium surrounds the light sources in a shell.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=160,ring_count=80,radius=7650)
    ob=bpy.context.object
    for c in list(ob.users_collection):c.objects.unlink(ob)
    band.objects.link(ob)
    ob.name='Stellar nursery · fine dust'
    ob.visible_shadow=False
    g=Graph('Blue dust and starlight')
    uv=g.scale(g.node('TexCoord').outputs['Object'],1/7650)
    x,y,z=g.separate(uv)
    m=g.math
    dot=g.node('VectorMath',operation='DOT_PRODUCT')
    g.link(uv,dot.inputs[0])
    g.link(xyz(basis()[1]),dot.inputs[1])
    grit=g.noise(uv,73,6,.66,'Dust knots')
    smoke=g.noise(uv,6,8,.63,'Molecular clouds')
    height=m('ADD',dot.outputs['Value'],m('MULTIPLY',m('SUBTRACT',smoke,.52),.196))
    gash=m('POWER',m('ABSOLUTE',height),2)
    halo=m('EXPONENT',m('MULTIPLY',gash,-27))
    core=m('EXPONENT',m('MULTIPLY',gash,-200))
    trace=m('MULTIPLY',halo,m('ADD',.26,core))
    gas=m('MULTIPLY',trace,m('MULTIPLY',grit,m('POWER',smoke,2)))
    tint=g.mix((.232,.429,1.),(.92,.633,.41),m('ADD',.16,m('MULTIPLY',x,-.49)))
    def bell(centre,width):
        return m('EXPONENT',m('MULTIPLY',m('MULTIPLY',centre,centre),-1/(width*width)))

    lane=m('ADD',m('ADD',height,.043),m('MULTIPLY',m('SUBTRACT',grit,.5),.078))
    peak=bell(m('ADD',x,.15),.521)
    core_light=m('MULTIPLY',peak,m('MULTIPLY',bell(m('ADD',height,.015),.075),grit))
    attenuate=m('SUBTRACT',1.,m('MULTIPLY',.96,bell(lane,.034)))
    stars=g.mix((.001,.003,.016),tint,m('MULTIPLY',gas,1.57),'ADD')
    stars=g.mix(stars,(.44,.178,.064),core_light,'ADD','Hot star nurseries')
    low=m('EXPONENT',m('MULTIPLY',m('ABSOLUTE',z),-22))
    warm=m('MULTIPLY',low,bell(m('ADD',x,.62),.307))
    horizon=g.mix(g.scale(stars,attenuate),(.074,.143,.205),low,'ADD','Low haze')
    g.radiance(g.mix(horizon,(.62,.21,.052),warm,'ADD','Last light'))
    mat=g.finish()
    mat.cycles.emission_sampling='NONE'
    ob.data.materials.append(mat)
    return ob


def build():
    scene=fresh()
    scene.name='17 · A sky close enough to touch'
    scene['study']='17-night'
    water(group(scene,'01 · The sea'))
    stars=group(scene,'02 · The sky')
    rng=np.random.default_rng(47721)
    sources(stars,'Suns',star_positions(rng))
    sources(group(scene,'03 · Life in the water'),'Blue tides',plankton(rng))
    galactic_cloud(stars)
    look(scene,type('Night',(),dict(key='17-night',info=dict(items=[],back=[.001,.003,.015])))())
    scene.cycles.use_light_tree=False
    scene.cycles.max_bounces=4
    scene.view_settings.exposure=.92
    cameras=group(scene,'00 · Cameras')
    eye=xyz([.11,.76,1.28])
    origin=xyz([.04,1.94,-9.29])
    world=(origin-eye).to_track_quat('-Z','Y').to_matrix().to_4x4()
    world.translation=eye
    lens=dict(world=columns(DOWN@world),near=.05,far=9750,aspect=16/9,fov=59.,focus=104.,aperture=0.)
    front=camera(scene,cameras,lens,'A · The shining sea')
    camera(scene,cameras,lens,'B · Along the wave',([-1.65,.49,1.8],[-6.83,1.28,-9.61]))
    front.select_set(True)
    bpy.context.view_layer.objects.active=front
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.region_3d.view_perspective='CAMERA'
                space.clip_end=15000
                space.overlay.show_overlays=False
    return scene


def export_arrays(scene):
    """Write exactly the vertex placements of the saved mesh and star fields."""
    from json import dumps
    meta=dict(basis=basis().tolist())
    with open(MODELS/'starwater.bin','wb') as f:
        def write(a,kind='<f4'):
            result=(f.tell(),a.size)
            f.write(a.astype(kind).tobytes())
            return result
        for ob in scene.objects:
            if not ob.get('sample set') and not ob.get('ocean'):continue
            mesh=ob.data
            pos=np.empty(len(mesh.vertices)*3,np.float32)
            mesh.vertices.foreach_get('co',pos)
            pos=pos.reshape(-1,3)@np.array(ob.matrix_world.to_3x3()).T+np.array(ob.matrix_world.translation)
            js=lambda a:np.column_stack((a[:,0],a[:,2],-a[:,1]))
            item=dict(positions=write(js(pos)))
            if ob.get('ocean'):
                mesh.calc_loop_triangles()
                faces=np.empty(3*len(mesh.loop_triangles),np.int32)
                mesh.loop_triangles.foreach_get('vertices',faces)
                item['faces']=write(faces,'<u4')
                meta['sea']=item
                meta['waves']=np.asarray(ob.get('wave trains',SWELL)).reshape(-1,4).tolist()
                meta['gravity']=ob.get('acceleration',7.25)
            else:
                sizes=np.empty(len(pos),np.float32)
                colours=np.empty(4*len(pos),np.float32)
                mesh.attributes['Radius'].data.foreach_get('value',sizes)
                mesh.color_attributes['Spectrum'].data.foreach_get('color',colours)
                item['colours']=write(colours.reshape(-1,4)[:,:3])
                item['radii']=write(sizes)
                meta[ob['sample set']]=item
    (MODELS/'starwater.json').write_text(dumps(meta,indent=2)+'\n')
    export(scene)


if __name__=='__main__':
    if len(sys.argv)>1:
        bpy.ops.wm.open_mainfile(filepath=str(Path(sys.argv[1]).resolve()))
        scene=bpy.context.scene
    else:
        scene=build()
        bpy.context.view_layer.update()
        save(SHELF)
    export_arrays(scene)
