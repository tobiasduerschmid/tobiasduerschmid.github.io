"""Measure the three lines that play in the cabin, before the music mix."""
from pathlib import Path
import json
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt
from scipy.ndimage import gaussian_filter1d

ROOT = Path(__file__).resolve().parents[4]
ASSETS = ROOT / 'sketches/assets/clip5'
FPS=60

def band(samples,sr,frequencies):
    sos=butter(3,frequencies,fs=sr,btype='bandpass',output='sos')
    f=sosfilt(sos,samples)
    n=round(sr/FPS)
    f=np.pad(f,(0,n-len(f)%n))
    level=np.sqrt(np.mean(f.reshape(-1,n)**2,axis=1))
    peak=np.quantile(level,.97)
    envelope=np.clip((level/peak-.018)*1.07,0,1)**.62
    return gaussian_filter1d(envelope,1.64).round(4).tolist()

def collect():
    lines=[]
    for line in json.loads((ASSETS/'draft-4e-board.json').read_text())['lines']:
        if line['speaker']!='Kite' or line['n'] not in [51,53,78]:
            continue
        sound,sr=sf.read(ROOT/'draft/voices-4'/f"{line['n']:02}.wav",always_2d=True)
        samples=sound.mean(axis=1)
        assert abs(len(samples)/sr-line['length'])<.015
        lines.append(dict(start=line['start'],end=line['start']+line['length'],fps=FPS,
                     low=band(samples,sr,[83,1210]),high=band(samples,sr,[1280,8240])))
    (ASSETS/'kite.json').write_text(json.dumps(lines,separators=(',',':')))

if __name__=='__main__':
    collect()
