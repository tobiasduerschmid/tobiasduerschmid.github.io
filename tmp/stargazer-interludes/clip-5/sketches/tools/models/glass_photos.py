"""Takes the photographs for `library` and `record` anew, whenever the scenes that they show have changed.   uv run --offline --no-project --with pillow python tools/models/glass_photos.py

It asks the picture service (tools/pictures.mjs, port 4766) and writes assets/photos: the first picture of `reef` in all three finenesses, into which `library` leads without a visible border, six other scenes, the photographs that
js/glass-photos.mjs has made only for this, and one sheet of sixteen small ones. Shots are found by their names, so the film may change its clock."""
import json
import subprocess
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

FILM = Path(__file__).resolve().parents[2]; PHOTOS = FILM/'assets/photos'
# Name of the photograph: the shot, and how many seconds after its beginning.
LARGE = dict(reef=('reef', .005), window=('window', 4.), array=('detector', 4.5), watch=('watch', 3.9), listen=('listen', 4.8), simulation=('simulation', 12.8), tide=('tide', 11.))
SMALL = [('reef', 4.), ('mind', 6.6), ('spots', 3.2), ('window', 12.), ('descent', 5.), ('ice', 2.5), ('crowd', 2.), ('silent', 3.)]
OWN = ['glass-flame', 'glass-house', 'glass-strings', 'glass-children']
CEREMONIES = ['glass-wedding', 'glass-sculpture']

def begins():
    code = "import {plan} from './js/edit.mjs'; import {readFileSync} from 'node:fs'; console.log(JSON.stringify(Object.fromEntries(plan(JSON.parse(readFileSync('voices/times.json'))).map(s => [s.name,s.from]))))"
    return json.loads(subprocess.run(['node', '--input-type=module', '-e', code], cwd=FILM, check=True, capture_output=True, text=True).stdout)

def take(moments, *, originals=(), **more):
    """Return pictures in order or save the renderer's original JPEGs under the given names."""
    with tempfile.TemporaryDirectory() as folder:
        ask = urllib.parse.urlencode({ 'at':','.join(f'{t:.3f}' for t in moments), 'fine':2, 'out':folder if len(moments) > 1 else folder+'/one.jpg', **more })
        with urllib.request.urlopen('http://127.0.0.1:4766/still?'+ask, timeout=900) as answer: files = json.load(answer)['files']
        if originals:
            for name, path in zip(originals, files, strict=True):
                (PHOTOS/f'{name}.jpg').write_bytes(Path(path).read_bytes())
            return
        return [Image.open(file).convert('RGB').copy() for file in files]

def keep(image, name, wide, quality): image.resize((wide, wide*9//16), Image.LANCZOS).save(PHOTOS/f'{name}.jpg', quality=quality, subsampling=0 if quality > 90 else 2)

if __name__ == '__main__':
    start = begins(); small = [image for image in take([start[shot]+t for shot, t in SMALL], w=960)]
    own = take(range(len(OWN)), page='/lab/glass-photos.html', w=1920); [keep(image, name, 1440, 86) for name, image in zip(OWN, own)]
    # Keep the small luminous plankton at the native resolution of the print.
    take(range(len(OWN), len(OWN)+len(CEREMONIES)), page='/lab/glass-photos.html', w=1440, originals=CEREMONIES)
    large = dict(zip(LARGE, take([start[shot]+t for shot, t in LARGE.values()], w=1920)))
    # Smaller computers draw the reef more simply, and the border has to be invisible for them, too.
    for fine, wide in ((0, 1280), (1, 1600)): keep(take([start['reef']+.005], fine=fine, w=wide)[0], f'reef-{fine}', wide, 92)
    for name, image in large.items(): keep(image, name, 1920 if name == 'reef' else 1280, 92 if name == 'reef' else 84)
    pick = small+[own[0], large['window'], own[1], large['watch'], own[2], large['tide'], own[3], large['array']]; sheet = Image.new('RGB', (1920, 1080))
    for i, image in enumerate(pick): k = i*7 % 16; sheet.paste(image.resize((480, 270), Image.LANCZOS), (k % 4*480, k//4*270))
    sheet.save(PHOTOS/'small.jpg', quality=84); print('taken anew:', ', '.join(sorted(p.name for p in PHOTOS.glob('*.jpg'))))
