"""In Cycles the pond transmits rays into the actual starwater scene of shot 17."""
import math
import bpy
from mathutils import Matrix, Vector
from coordinates import UP, FILES, matrix, xyz
from optics import Graph
from pond import eddies, slope, xyz as combine

# Far enough for the outermost shell to miss the hall. The separation is an
# editorial choice, independent of the position of either camera.
ISLAND = Vector((0.,12000.,0.))
EXIT = xyz((.11,.76,1.28))
WATCH = xyz((.04,1.64,-9.29))


def heaven(workshop):
    source = FILES/'starwater/17-night.blend'
    names = ['01 · The sea','02 · The sky','03 · Life in the water']
    with bpy.data.libraries.load(str(source),link=False) as (base,loaded):
        if any(name not in base.collections for name in names):
            raise ValueError('Rebuild the starwater set')
        loaded.collections = names
    world = workshop.container('21 · The other shore')
    for group in loaded.collections:
        world.children.link(group)
        for obj in group.objects:
            if obj.parent is None:
                obj.location += ISLAND
    workshop.scene['Other shore'] = 'The night sea, sky and living light of 17 at +12000 m Y.'


def ray(graph,value,change):
    components = []
    for vector in change:
        n = graph.node('VectorMath',operation='DOT_PRODUCT')
        graph.link(value,n.inputs[0])
        graph.link(vector,n.inputs[1])
        components.append(n.outputs['Value'])
    return combine(graph,*components)


def open_water(lens):
    g = Graph('Borrowed sky · a refracting pond',(.003,.018,.039),.088,.064)
    geo = g.node('NewGeometry','Surface of the pond')
    def op(kind,a,b):
        node = g.node('VectorMath',operation=kind)
        g.link(a,node.inputs[0])
        g.link(b,node.inputs[1])
        return node.outputs[0]
    # Express the ray in the director's wide lens, then aim it into the
    # other sky. A change of viewpoint also shifts the ray origin.
    eye = UP@matrix(lens['world'])
    view = (WATCH-EXIT).to_track_quat('-Z','Y').to_matrix()
    zoom = math.tan(math.radians(27))/math.tan(math.radians(.565*lens['fov']))
    transform = view@Matrix.Diagonal(Vector((-zoom,-zoom,-1.)))@eye.to_3x3().transposed()
    direction = ray(g,geo.outputs['Incoming'],transform)
    length = g.node('LightPath').outputs['Ray Length']
    start = op('ADD',geo.outputs['Position'],g.scale(geo.outputs['Incoming'],length))
    travel = op('SUBTRACT',start,eye.translation)
    far = op('ADD',EXIT+ISLAND,op('MULTIPLY',travel,(.41,.5,.11)))
    x,y,_ = g.separate(geo.outputs['Position'])
    z = g.math('MULTIPLY',y,-1.)
    layer = eddies(g,x,z,.073,(0.,0.))
    detail = eddies(g,z,x,.31,(.17,.28))
    grain = eddies(g,x,z,.87,(.78,.45))
    nx,ny = [slope(g,layer[k],detail[k],grain[k]) for k in range(2)]
    distortion = combine(g,nx,0.,g.math('MULTIPLY',ny,-1.))
    outgoing = op('ADD',direction,g.scale(distortion,.46))
    g.set('Normal',op('ADD',(0.,0.,1.),combine(g,nx,g.math('MULTIPLY',ny,-1.),0.)))
    beyond = g.node('BsdfRayPortal','Light from Paradise')
    g.link(far,beyond.inputs['Position'])
    g.link(outgoing,beyond.inputs['Direction'])
    g.link((.65,.81,1.),beyond.inputs['Color'])
    both = g.node('MixShader','Silver crossing')
    g.link(.87,both.inputs[0])
    g.link(g.coat.outputs[0],both.inputs[1])
    g.link(beyond.outputs[0],both.inputs[2])
    g.link(both.outputs[0],g.end.inputs['Surface'])
    return g.finish()
