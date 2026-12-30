"""Read MetaHuman control values and evaluate neutral-relative joint transforms."""
from io import BytesIO
import subprocess

import numpy as np
from scipy.spatial.transform import Rotation
from rig_sdk import TOOL, DNA


class FaceRig:
    def __init__(self,path=DNA):
        self.path = path
        rows = BytesIO(self.call('describe'))
        nc,nj,nm = map(int,rows.readline().split())
        def line():
            return rows.readline().decode('utf-8').strip()
        self.controls = [line().removeprefix('CTRL_expressions.') for _ in range(nc)]
        pairs = [line().rsplit(' ',1) for _ in range(nj)]
        self.joints = [p[0] for p in pairs]
        self.parents = np.array([int(p[1]) for p in pairs])
        self.maps = [line() for _ in range(nm)]
        self.neutral = np.frombuffer(rows.read(),'<f4').reshape(nj,10)

    def call(self,mode,values=b''):
        return subprocess.run([TOOL,self.path,mode],input=values,stdout=subprocess.PIPE,check=True).stdout

    def evaluate(self,curves,count):
        inputs = np.zeros((count,len(self.controls)),dtype='<f4')
        for key,column in curves.items():
            inputs[:,self.controls.index(key)] = column
        if not np.isfinite(inputs).all():
            raise ValueError('Invalid facial control')
        response = self.call('solve',inputs.tobytes())
        split = len(self.joints)*10
        result = np.frombuffer(response,'<f4').reshape(count,split+len(self.maps))
        if not np.isfinite(result).all():
            raise ValueError('Invalid pose output')
        return result[:,:split].reshape(count,-1,10),result[:,split:]
