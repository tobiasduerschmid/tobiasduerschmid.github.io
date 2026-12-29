"""Editable petal and calyx positions, in metres. Shape keys stay on the Blender meshes."""
from dataclasses import dataclass
import bpy
import numpy as np
from lotus import Lotus, HERO, NEAR, BED, FAR


@dataclass(frozen=True)
class Head:
    seed: int
    pitch: float
    spin: float
    detail: object = HERO
    kind: int = 7
    age: int = 7
    height: float = 0.

    def plant(self,opening,bitten=False):
        flower = Lotus(self.seed,age=self.age,kind=self.kind,detail=self.detail,bitten=bitten)
        if self.height:
            flower.height = self.height
            flower.tip = flower.spine(1.)
        flower.pitch, flower.spin = self.pitch, self.spin
        flower.stem()
        flower.leaves()
        crown = flower.body.vertices
        if not bitten:
            flower.crown(opening)
        return flower, crown


def specimens():
    for tier,detail in [('Portrait',HERO),('First ripple',NEAR),('Field',BED),('Beyond',FAR)]:
        for i in range(3):
            yield f'{tier} {i}',Head(88+i*9,[.55,.25,.44][i],[-.42,.37,.09][i],detail)
    yield 'White seven',Head(426,.767,-.40)
    yield 'Copper eleven',Head(681,.623,.55,kind=11,age=11)
    yield 'Early six',Head(425,.514,.137,age=6)
    for n in range(2,14):
        yield f'Sieve {n}',Head(220+n,.56+.11*np.sin(n),.47*np.cos(n),NEAR,
                                11 if n==11 else 7,n,.61+.008*n+.018*np.cos(n))


def player_axes(p):
    return np.stack([p[:,0],p[:,2],-p[:,1]],axis=1)


def store(layer,faces,pairs):
    layer.uv.foreach_set('vector',np.asarray(pairs[faces],dtype='f4').ravel())


def fold(mesh,name,points):
    """The player packer keeps UV pairs at 16 bits. Store two matching 3D shapes there."""
    positions = np.asarray(points,dtype='f4')
    item = mesh.shape_key_add(name=name,from_mix=False)
    # Blender can activate each new key at one. Export exactly the open basis,
    # otherwise both folds are subtracted again when the player moves the bud.
    item.value = 0.
    item.relative_key = mesh.data.shape_keys.key_blocks[0]
    item.data.foreach_set('co',positions.ravel())
    vertices = mesh.data
    shape = vertices.copy()
    shape.vertices.foreach_set('co',positions.ravel())
    shape.update()
    normals = np.empty_like(positions)
    shape.vertices.foreach_get('normal',normals.ravel())
    bpy.data.meshes.remove(shape)
    order = np.empty(len(vertices.loops),dtype='i4')
    vertices.loops.foreach_get('vertex_index',order)
    joined = np.column_stack((.5+player_axes(positions)/3,.5+.5*player_axes(normals)))
    if not np.isfinite(joined).all() or joined.min()<-.0001 or joined.max()>1.0001:
        raise ValueError(f'Plant outside packed range {mesh.name}')
    for index in range(3):
        key = f'{name} {index+1}'
        store(vertices.uv_layers.new(name=key),order,np.clip(joined[:,index*2:index*2+2],0.,1.))


def articulated(library,material):
    anatomy = {}
    for name,spec in specimens():
        source,mark = spec.plant(1.)
        obj = library.add(name,source.body,material,bundle='bloom')
        obj.shape_key_add(name='Fully open')
        for phase,amount in [('Folded',.017),('Rising',.461)]:
            other,_ = spec.plant(amount)
            fold(obj,phase,np.concatenate(other.body.positions))
        anatomy[name] = dict(tip=player_axes(source.tip[None,:])[0].tolist(),
                             crown=mark,age=spec.age,period=spec.kind)
        if name.startswith('Sieve') and spec.age in (4,6,8,9,10,12):
            stub,_ = spec.plant(None,bitten=True)
            library.add('Empty '+str(spec.age),stub.body,material,bundle='bloom')
    single = Lotus(221,age=1,kind=7,detail=NEAR)
    library.add('First year',single.grow(),material,bundle='bloom')
    return anatomy
