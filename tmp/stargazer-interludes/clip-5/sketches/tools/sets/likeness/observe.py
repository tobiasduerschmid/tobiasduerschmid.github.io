"""Read existing portrait art or render frames through on-device Vision."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import numpy as np

CLIP = Path(__file__).resolve().parents[4]
OUT = CLIP / 'study/keylight/likeness'
ART = CLIP.parents[1] / 'stargazer-faces'
ASSETS = CLIP.parents[2] / 'assets/voidbound'
MASTERS = CLIP / 'film/assets/faces/sources'
ACTORS = {'sophia':'sophia', 'engineer':'mara', 'pilot':'malik', 'captain':'captain'}


def references():
    for actor, key in ACTORS.items():
        portraits = ART / 'to-camera' / key
        if (portraits / f'{key}-chosen.png').exists():
            yield f'{key}-chosen', portraits / f'{key}-chosen.png'
        yield f'{key}-first', portraits / f'{key}-first.png'
        yield f'{actor}-master', MASTERS / f'{actor}-master.png'
        yield f'{actor}-call', ASSETS / 'portraits/calls' / f'{actor}.webp'
        yield f'{key}-detail-2', ART / 'detail' / f'{key}-detail-2.png'
    yield 'sophia-still', ASSETS / 'other-astronomers/stills/sophia.jpg'


def detection(path, window):
    run = subprocess.run([OUT / 'vision', path, *map(str, window)], check=False,
                         capture_output=True, text=True)
    if run.returncode:
        raise RuntimeError(run.stderr)
    return json.loads(run.stdout)


def windows(face):
    # The image stays unchanged. Only the search region varies.
    contour = np.array(face['regions']['faceContour']['points'])
    mid = (contour.max(0) + contour.min(0))/2
    radius = np.ptp(contour,axis=0)/2
    for left, top, right, bottom in ((1.3,2.2,1.4,1.3), (1.7,2.5,1.3,1.4),
                                      (1.5,2.3,1.8,1.15), (1.22,2.1,1.22,1.18)):
        x,y = np.maximum(0.,mid - radius*[left,top])
        u,v = np.minimum(1.,mid + radius*[right,bottom])
        yield float(x),float(y),float(u-x),float(v-y)


def capture(name, path, vary):
    if name != Path(name).name or not name:
        raise ValueError('Provide an output stem only.')
    dest = OUT / f'{name}.vision.json'
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    data = json.loads(dest.read_text()) if dest.exists() else {}
    if data.get('sha256') != digest:
        faces = detection(path, ())
        if len(faces)!=1:
            print(f'{name} has {len(faces)} detections. Expected one.', flush=True)
            return
        data = dict(source=str(path.resolve().relative_to(CLIP.parents[2])),
                    sha256=digest, primary=faces[0], windows=[])
        dest.write_text(json.dumps(data))
    if vary and not data['windows']:
        for window in windows(data['primary']):
            candidates = detection(path,window)
            if len(candidates)==1:
                data['windows'].append(dict(window=window,face=candidates[0]))
        dest.write_text(json.dumps(data))
    face = data['primary']
    print(f"{name} {face['width']}×{face['height']} detection {face['detection']:.2f}",
          f"landmarks {face['confidence']:.2f} windows {len(data['windows'])}",flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--references', action='store_true')
    parser.add_argument('--windows', action='store_true')
    parser.add_argument('frames', nargs='*', metavar='label=path')
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    targets = dict(references()) if args.references else {}
    for frame in args.frames:
        label,path = frame.split('=',1)
        targets[label] = Path(path)
    for label,path in targets.items():
        capture(label,path,args.windows)
