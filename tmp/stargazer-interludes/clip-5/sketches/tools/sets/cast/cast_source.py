"""Read the existing neutral Unreal skeletal exports without resampling their point order."""
from dataclasses import dataclass
import os
from pathlib import Path
import struct
import zlib

import numpy as np

ROOT = Path(__file__).resolve().parents[4]
ARCHIVE = ROOT/'film/blender/cast'
BODY = ROOT.parent/'clip-2/work-crew/data'
SOURCE = Path(os.environ.get('STARGAZER_CREW_FBX',
    '/private/tmp/claude-501/s/984984879154/scratchpad/work/crew/unreal/out'))
IDENTITIES = {'sophia':'SophiaKo', 'mara':'MaraChawla', 'malik':'MalikWright', 'captain':'MinhoKo'}
TONE = {'sophia':(.474,.205,.119), 'mara':(.311,.109,.049),
        'malik':(.157,.058,.032), 'captain':(.334,.139,.071)}


@dataclass
class Node:
    label: str
    values: list
    children: list

    def find(self, key):
        return next(n for n in self.children if n.label==key)

    @property
    def value(self):
        return self.values[0]


class FBX:
    """A reader for the UE 5.9 binary FBX 7.3 export in this production."""
    _scalar = {'Y':'<h', 'C':'<?', 'I':'<i', 'F':'<f', 'D':'<d', 'L':'<q'}
    _vector = {'f':'<f4','d':'<f8','i':'<i4','l':'<i8','b':'u1'}

    def __init__(self, path):
        self.raw = path.read_bytes()
        if self.raw[:18]!=b'Kaydara FBX Binary' or struct.unpack_from('<I',self.raw,23)[0]!=7300:
            raise ValueError(f'Expected an Unreal FBX 7.3 export: {path}')
        self.root = Node('File',[],self._children(27,len(self.raw)))
        self.objects = {n.value:n for n in self.root.find('Objects').children}
        self.edges = [n.values[1:3] for n in self.root.find('Connections').children if n.values[0]=='OO']

    def of_type(self, kind):
        return [n for n in self.objects.values() if n.label==kind]

    def _items(self, offset, count):
        for _ in range(count):
            kind = chr(self.raw[offset])
            offset += 1
            if kind in self._scalar:
                fmt = self._scalar[kind]
                yield struct.unpack_from(fmt,self.raw,offset)[0]
                offset += struct.calcsize(fmt)
            elif kind in self._vector:
                n,codec,size = struct.unpack_from('<III',self.raw,offset)
                offset += 12
                chunk = self.raw[offset:offset+size]
                yield np.frombuffer(zlib.decompress(chunk) if codec else chunk,
                                    dtype=self._vector[kind],count=n)
                offset += size
            elif kind in ('S','R'):
                size = struct.unpack_from('<I',self.raw,offset)[0]
                offset += 4
                chunk = self.raw[offset:offset+size]
                yield chunk.split(b'\0',1)[0].decode('utf-8') if kind=='S' else chunk
                offset += size
            else:
                raise ValueError(f'Unexpected field {kind!r} at {offset}')

    def _children(self, offset, end):
        rows = []
        while offset+13<=end:
            stop,count,span,width = struct.unpack_from('<IIIB',self.raw,offset)
            if not stop:
                break
            offset += 13
            label = self.raw[offset:offset+width].decode('utf-8')
            offset += width
            items = list(self._items(offset,count))
            rows.append(Node(label,items,self._children(offset+span,stop)))
            offset = stop
        return rows
