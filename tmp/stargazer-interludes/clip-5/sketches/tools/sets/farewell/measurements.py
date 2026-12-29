"""Read the numerical snapshots of film-2, in native frame units."""

from pathlib import Path
import gzip
import json
import numpy as np

CACHE=Path(__file__).resolve().parent/'measurements'
MOVIES={'19':'19 - The cutting', '22':'22 - The last evening',
        '23':'23 - The other side', '25':'25 - The last light'}
EDIT='19 to 26 - Farewell'
STILLS={'19':212.08,'22':236.25,'23':266.52,'25':289.9}
ORIGINAL={'19':'14-first-light','22':'22-goodbye','23':'22-goodbye','25':'26-afterwards'}


class Run:
    def __init__(self,key):
        self.key=key
        self.script=json.loads(gzip.decompress((CACHE/(key+'.json.gz')).read_bytes()))
        self.start=self.script['start']
        self.end=self.script['end']
        self.curves={o['path']:o for o in self.script['curves']}
        self.extras=self.script['extras']
        self._binary=None

    def read(self,block,width=1,dtype='<f4'):
        if self._binary is None:
            self._binary=gzip.decompress((CACHE/(self.key+'.bin.gz')).read_bytes())
        offset,size=block
        return np.frombuffer(self._binary,dtype=dtype,count=size//np.dtype(dtype).itemsize,
                             offset=offset).reshape((-1,width))

    def time(self,frame):
        return (frame+self.script['anchor'])/self.script['fps']

    def frame(self,t):
        return round(t*self.script['fps'])-self.script['anchor']

    def poses(self,artist):
        previous=None
        for frame,block in artist['forms']:
            delta=self.read(block,3,'<i2')
            previous=delta if previous is None else delta+previous
            yield frame,previous.astype(np.float32)/8192.
