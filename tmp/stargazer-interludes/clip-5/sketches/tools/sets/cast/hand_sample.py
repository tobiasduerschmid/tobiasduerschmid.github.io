"""Sample the same hand poses used at the table, without Blender or a renderer."""
import json
from pathlib import Path
import numpy as np

DIRECTORY = Path(__file__).resolve().parents[4]/'sketches/assets/clip5/costumes/seated'


def sample(key,time,*,directory=DIRECTORY):
    """Return a function (costume part name, seated positions) → posed positions."""
    base = directory/(key+'-hands')
    meta = json.loads(base.with_suffix('.json').read_text())
    blob = base.with_suffix('.bin').read_bytes()
    def read(ref,dtype='<f4'):
        start,count = ref
        return np.frombuffer(blob,offset=start,count=count,dtype=dtype)
    times = read(meta['times'])
    index = min(len(times)-2,max(0,np.searchsorted(times,time)-1))
    t = np.clip((time-times[index])/(times[index+1]-times[index]),0.,1.)
    bank = read(meta['palette']).reshape(len(times),-1,3,4)
    palette = (1.-t)*bank[index]+t*bank[index+1]
    parts = {part['name']:part for part in meta['parts']}
    def place(name,vertices):
        part = parts.get(name)
        if part is None:
            return vertices
        ids = read(part['index'],'<u2')
        joints = read(part['joints'],'u1')
        offsets = read(part['offsets'],'<u4')
        weights = read(part['weights'])
        rest = read(part['rest']).reshape(-1,3)
        matrices = np.add.reduceat(palette[joints]*weights[:,None,None],offsets[:-1],axis=0)
        out = vertices.copy()
        out[ids] = np.einsum('nij,nj->ni',matrices[:,:,:3],rest)+matrices[:,:,3]
        return out
    return place
