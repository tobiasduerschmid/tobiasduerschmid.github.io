"""The offline archive keeps the film's original per-family metadata intact."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np


MODELS = Path(__file__).resolve().parents[2] / 'assets/voidbound/other-astronomers/models'
TEXTURES = MODELS.parent / 'textures'


def sources(cache):
    """Return the shipped packed meshes and the sets expanded by control-meshes.mjs."""
    result = {}
    for path in sorted(MODELS.glob('*.json')):
        data = json.loads(path.read_text())
        if 'meshes' in data and 'attributes' in data['meshes'][0]:
            result[path.stem] = path
    for path in sorted((cache/'control').glob('*.json')):
        result[path.stem] = path
    return result


def describe(part, file):
    def write(values):
        data = np.ascontiguousarray(values, dtype=values.dtype.newbyteorder('<'))
        offset = file.tell()
        file.write(data)
        file.write(bytes((-data.nbytes) % 4))
        return dict(type=data.dtype.name, offset=offset, count=len(data))

    attributes = {}
    for key, values in part.layers.items():
        if len(values) != len(part.positions) or not np.isfinite(values).all():
            raise ValueError(f'Invalid {key} on {part.name}')
        attributes[key] = dict(**write(values), size=values.shape[1], normalized=part.normalized[key])
    kind = np.uint16 if len(part.positions) < 65536 else np.uint32
    spec = dict(name=part.name, vertices=len(part.positions), triangles=len(part.faces),
                attributes=attributes, index=write(part.faces.astype(kind).ravel()))
    if part.grades:
        spec['grades'] = part.grades
    return spec


def publish(cache, name, source, parts):
    """Stream the family out as it is built. A failed build leaves the last archive intact."""
    folder = cache/'models'
    folder.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=folder) as work:
        binary = Path(work)/f'{name}.bin'
        with binary.open('wb') as f:
            meshes = [describe(part, f) for part in parts]
        index = binary.with_suffix('.json')
        index.write_text(json.dumps(dict(source=source, meshes=meshes), separators=(',', ':'))+'\n')
        binary.replace(folder/binary.name)
        index.replace(folder/index.name)
    return sum(m['triangles'] for m in meshes)
