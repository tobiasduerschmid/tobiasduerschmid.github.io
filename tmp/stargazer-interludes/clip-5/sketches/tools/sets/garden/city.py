"""Restore Clip 4's reef materials on the transferred geometry.

The player's custom shader decodes each house from its paired skin/light
channels. The workshop transfer carries the resulting mesh but not those
channels. Match the original model by topology, then put the channels back
as editable vertex attributes in the Blender file.
"""
import json
import zlib

import numpy as np
from coordinates import MATERIALS, paint
from optics import Graph

# Body and tip pigmentation on the same models used by the city player.
REEF = {
    'kelp': ((.047,.138,.040),(.26,.30,.055)),
    'fan': ((.32,.043,.055),(.60,.19,.115)),
    'branch': ((.16,.098,.175),(.52,.47,.61)),
    'plate': ((.065,.066,.105),(.39,.42,.38)),
    'sponge': ((.32,.124,.018),(.48,.33,.11)),
    'tuft': ((.085,.075,.026),(.26,.20,.085)),
    'boulder': ((.045,.047,.044),(.10,.09,.07)),
    'cup': ((.006,.033,.075),(.032,.17,.19)),
}


def archive(name):
    """Decode the shared .bin file. Byte planes are stored separately, then delta coded."""
    path = MATERIALS.parent / 'models' / (name+'.bin')
    raw = zlib.decompress(path.read_bytes())
    cursor = 4+int.from_bytes(raw[:4],'little')
    info = json.loads(raw[4:cursor])
    rows = {}
    for record in info['parts']:
        count = record['count']
        dtype = np.dtype(record['type'])
        width = dtype.itemsize
        size = count*width
        if record['name'].endswith((' skin',' light',' position',' life')):
            planes = np.frombuffer(raw,'u1',count=size,offset=cursor).reshape(width,count)
            values = planes.T.copy().view(dtype).ravel()
            step = record.get('steps')
            if step:
                fields = values.reshape(-1,step)
                np.cumsum(fields,axis=0,dtype=dtype,out=fields)
            rows[record['name']] = values
        cursor += size
    index = {}
    for shape in info['about']['meshes']:
        title = shape['name']
        points = rows[title+' position'].reshape(-1,3)
        key = (len(points),shape['triangles'])
        start = np.asarray(shape['low'])+shape['size']*points[0].astype(float)/65535
        layers = {layer:rows[title+' '+layer].reshape(-1,4).astype('f')/255
                  for layer in info['about']['layers']}
        index.setdefault(key,[]).append((title,start,layers))
    return index


def matched(stage, data, index):
    vertices = stage.read(data['position'],3)
    key = (len(vertices),data.get('index',[0,0])[1]//12)
    for title,start,layers in index.get(key,()):
        if np.allclose(start,vertices[0],atol=.0003):
            return title,layers
    return None, None


def house_colours(mesh,layers):
    skin = layers['skin']
    kind = np.clip(np.round(skin[:,0]*8).astype(int),0,6)
    # Verdigris, glazed shell, window, spire light, algae, worn shell, recessed lamp.
    base = np.array([(.235,.108,.036),(.011,.073,.167),(.136,.08,.033),
                     (.4,.22,.09),(.032,.133,.085),(.33,.282,.211),(.05,.04,.025)])[kind]
    age = layers['light'][:,3]
    openness = layers['light'][:,0]
    base *= (.34+.66*openness[:,None])
    crust = ((kind==0)*np.maximum(age-openness*.3,0))[:,None]
    base = (1-crust)*base + crust*(.008,.057,.070)
    rim = ((kind==1)*np.clip((skin[:,1]-.91)*12,0,1))[:,None]
    base = (1-rim)*base + rim*(.47,.193,.046)
    centre = np.exp(-16*(skin[:,3]-.55)**2)
    core = (kind==2)*(.76+2.83*centre)+(kind==3)*5.5+(kind==6)*.45
    soft = .17+.83*np.sin(128.*skin[:,1]+.53)**2
    amber = core[:,None]*soft[:,None]*np.array([1.,.34,.056])
    paint(mesh,'Surface colour',base)
    paint(mesh,'Warm panes',amber)


def city_surface(key):
    graph = Graph('House shells · '+key, (.086,.042,.021), .43,.44)
    graph.set('Base Color',graph.attribute('Surface colour'))
    coords = graph.node('TexCoord').outputs['Object']
    rock = graph.noise(coords,21.4,detail=4)
    graph.set('Normal',graph.bump(rock,.037))
    if key!='66':
        variation = graph.node('ObjectInfo','A separate household').outputs['Random']
        warmth = graph.math('POWER',variation,1.86)
        strength = graph.math('MULTIPLY',warmth,2.33 if key=='36' else 4.8)
        graph.illuminate(graph.attribute('Warm panes'),strength)
    return graph.finish()


def reef_colours(mesh,layers,species):
    body,tip = REEF.get(species,REEF['cup'])
    age = np.clip(layers['life'][:,0:1],0,1)**1.35
    shade = .43+.57*layers['light'][:,0:1]
    paint(mesh,'Living ends',shade*((1-age)*body+age*tip))


def reef_surface():
    graph = Graph('Reef · Living ends',(.013,.077,.095),.55)
    graph.set('Base Color',graph.attribute('Living ends'))
    coords = graph.node('TexCoord').outputs['Object']
    grain = graph.noise(coords,65.,detail=3)
    graph.set('Normal',graph.bump(grain,.011))
    return graph.finish()


def darken(material):
    for node in material.node_tree.nodes:
        if node.type=='EMISSION':
            node.inputs['Strength'].default_value=0.
        elif node.type=='BSDF_PRINCIPLED':
            socket = node.inputs.get('Emission Strength')
            if socket:
                for link in list(socket.links):
                    material.node_tree.links.remove(link)
                socket.default_value=0.


class City:
    def __init__(self):
        self.houses = archive('reef-city')
        self.beds = archive('reef-life')
        self.reef = reef_surface()

    def finish(self,work):
        key = '66' if work.stage.key == 'garden-houses' else work.stage.key
        facade = city_surface(key)
        if key=='66':
            for mat in work.coats.values():
                darken(mat)
        for (index,paint_id),mesh in work.meshes.items():
            if not mesh:
                continue
            item = work.data['meshes'][index]
            title,layers = matched(work.stage,item,self.houses)
            if title:
                house_colours(mesh,layers)
                mesh.name = 'House · '+title
                mesh.materials[0] = facade
                continue
            title,layers = matched(work.stage,item,self.beds)
            if title:
                reef_colours(mesh,layers,title.split('-')[0])
                mesh.name = 'Colony · '+title
                mesh.materials[0] = self.reef
                continue
            # Unpainted rock uses the player's procedural ground shader.
            # Subdue it in the offline set, clear of the luminous animals.
            spec = work.data['materials'][paint_id]
            if spec.get('base')==[1,1,1] and spec['kind']=='MeshStandardMaterial':
                for node in mesh.materials[0].node_tree.nodes:
                    if node.type=='BSDF_PRINCIPLED':
                        node.inputs['Base Color'].default_value=(.038,.078,.094,1.)
