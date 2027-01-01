"""Writes Epic's textures as PNG straight from their .uasset files, without Unreal (the source pixels are a compressed buffer in the file).

    nice -n 15 python3 textures_extract.py            # the groups listed in GROUPS  ->  film/metahuman/export/shared/<group>/<name>.png + textures.json

The pixel format is the TSF_… name in the file's name table; the size follows from the byte count (square, or 2:1 / 1:2). 16-bit and float
sources are written as 16-bit PNG (float clipped to 0…1) and noted in textures.json. Normal maps are stored as Unreal has them (DirectX: green down).
sRGB or linear cannot be read here: textures.json guesses 'srgb' for names ending in _D, _BC, _C, BaseColor, Color and 'linear' for the rest."""
import json, math, re, sys
from pathlib import Path
import numpy as np
from PIL import Image
from payloads import payloads
CONTENT = Path('/Users/Shared/Epic Games/UE_5.9/Engine/Plugins/MetaHuman/MetaHumanCharacter/Content')
OUT = Path(__file__).resolve().parents[2] / 'export/shared'
GROUPS = {'skin': 'Lookdev_UHM/Skin/Textures', 'eye': 'Lookdev_UHM/Eye/Textures', 'teeth': 'Lookdev_UHM/Teeth/Textures', 'common': 'Lookdev_UHM/Common/Textures',
          'creator': 'Textures', 'body': 'Optional/BodyTextures', 'groom_highlights': 'Optional/Grooms/HighlightsTextures', 'groom_thumbnails': 'Optional/Grooms/Thumbnails'}
BYTES = {'TSF_G8': 1, 'TSF_BGRA8': 4, 'TSF_BGRE8': 4, 'TSF_RGBA16': 8, 'TSF_RGBA16F': 8, 'TSF_G16': 2, 'TSF_RGBA32F': 16, 'TSF_R16F': 2, 'TSF_R32F': 4}
def shape(pixels):
    for ratio in (1, 2, .5):
        w = math.sqrt(pixels * ratio)
        if abs(w - round(w)) < 1e-6 and (pixels / round(w)) % 1 == 0: return int(pixels // round(w)), int(round(w))
    return None
def cuts(items):
    if items <= 32768: return 1
    n = items // 32768
    while n > 512: n >>= 1
    return n
def row_cuts(w, h):
    per = (h + cuts(w * h) - 1) // cuts(w * h)
    return [(y, min(per, h - y)) for y in range(0, h, per)]
def undelta(a, bpp):
    """Undoes Unreal's "UE delta" source compression (ImageCore/Private/ImageCoreDelta.cpp): the picture is cut into tiles, each tile keeps its
    first row and stores every other row as the difference to the row above (16- and 32-bit samples with a bias of 0x80 per byte).
    a: (h, w, channels) array of uint8 / uint16 / uint32 samples; bpp: bytes per pixel."""
    h, w = a.shape[:2]
    if w * h <= 136 * 136: tiles = [(0, w, 0, h)]
    elif w * bpp <= 4096: tiles = [(0, w, y, n) for y, n in row_cuts(w, h)]
    else:
        parts = -(-w * bpp // 4096); part = (w * bpp + parts // 2) // parts; part = (part + 63) & ~63; pw = part // bpp
        tiles = [(x, min(pw, w - x), y, n) for x in range(0, w, pw) for y, n in row_cuts(min(pw, w - x), h)]
    bias = {1: 0, 2: 0x8080, 4: 0x80808080}[a.dtype.itemsize]
    out = a.copy()
    for x, tw, y, th in tiles:
        t = a[y: y + th, x: x + tw].copy()
        if bias: t[1:] -= np.array(bias, a.dtype)
        out[y: y + th, x: x + tw] = np.cumsum(t, axis=0, dtype=a.dtype)
    return out
def extract(path, target):
    data = path.read_bytes()
    formats = [f.decode() for f in set(re.findall(rb'TSF_[A-Z0-9]+', data))]
    fmt = formats[0] if len(formats) == 1 else None
    best = max(payloads(data), key=lambda t: len(t[1]), default=None)
    if best is None: return dict(error='no pixels found', formats=formats)
    raw = best[1]
    if raw[:8] == b'\x89PNG\r\n\x1a\n' or raw[:3] == b'\xff\xd8\xff':
        target = target.with_suffix('.png' if raw[1:4] == b'PNG' else '.jpg'); target.write_bytes(raw)
        im = Image.open(target); return dict(file=target.name, size=list(im.size), format='stored file', mode=im.mode)
    if fmt is None:
        fmt = 'TSF_BGRA8' if shape(len(raw) // 4) and len(raw) % 4 == 0 else 'TSF_G8'
    bpp = BYTES.get(fmt)
    if not bpp: return dict(error=f'format {fmt} not handled', bytes=len(raw))
    pixels = len(raw) // bpp; hw = shape(pixels); mips = 1
    if hw is None:                                   # a mip chain: the first level is 3/4 of the bytes
        for top in range(14, 3, -1):
            n = sum((1 << (top - i)) ** 2 for i in range(top + 1))
            if n == pixels: hw = (1 << top, 1 << top); mips = top + 1; break
        if hw is None:                               # not square: the widest power of two that divides the pixel count and is at least the height
            for top in range(13, 3, -1):
                if pixels % (1 << top) == 0 and pixels // (1 << top) <= (1 << top) * 8: hw = (pixels // (1 << top), 1 << top); break
            while hw and hw[0] > hw[1] and hw[0] % 2 == 0 and False: pass
        if hw is None: return dict(error='size not understood', bytes=len(raw), format=fmt)
    h, w = hw; first = raw[: h * w * bpp]
    delta = b'TSCF_UEDELTA' in data
    def px(dtype, channels):
        a = np.frombuffer(first, dtype).reshape(h, w, channels)
        return undelta(a, bpp) if delta else a
    if fmt in ('TSF_BGRA8', 'TSF_BGRE8'):
        a = px(np.uint8, 4)[..., [2, 1, 0, 3]]
        im = Image.fromarray(a if a[..., 3].min() < 255 else a[..., :3])
    elif fmt == 'TSF_G8': im = Image.fromarray(px(np.uint8, 1)[..., 0])
    elif fmt == 'TSF_G16': im = Image.fromarray(px('<u2', 1)[..., 0])
    elif fmt == 'TSF_RGBA16':
        a = px('<u2', 4); im = Image.fromarray((a[..., :3] >> 8).astype(np.uint8)); np.save(target.with_suffix('.rgba16.npy'), a)
    elif fmt in ('TSF_RGBA16F', 'TSF_RGBA32F'):
        a = px('<u2' if fmt == 'TSF_RGBA16F' else '<u4', 4).view('<f2' if fmt == 'TSF_RGBA16F' else '<f4').astype(np.float32)
        np.save(target.with_suffix('.float.npy'), a); im = Image.fromarray((np.clip(a[..., :3], 0, 1) * 255).astype(np.uint8))
    else: return dict(error=f'format {fmt} not written', bytes=len(raw))
    im.save(target)
    return dict(file=target.name, size=[w, h], format=fmt, mips_in_source=mips, channels=im.mode, delta_decoded=delta)
def main():
    index_path = OUT / 'textures.json'; index = json.loads(index_path.read_text()) if index_path.exists() else {}
    only = [a for a in sys.argv[1:] if a not in GROUPS]
    for group, folder in GROUPS.items():
        if [a for a in sys.argv[1:] if a in GROUPS] and group not in sys.argv[1:]: continue
        for path in sorted((CONTENT / folder).rglob('*.uasset')):
            name = path.stem
            if name.endswith('_VT') or name.startswith(('T_Flat', 'T_MipLevel', 'TAR_')) or path.stat().st_size < 4000: continue   # tiny files are redirectors
            if only and name not in only: continue
            sub = OUT / group / path.parent.relative_to(CONTENT / folder); sub.mkdir(parents=True, exist_ok=True)
            try: row = extract(path, sub / f'{name}.png')
            except Exception as e: row = dict(error=repr(e))
            row['asset'] = str(path.relative_to(CONTENT)); row['group'] = group
            if 'file' in row: row['file'] = str((sub / row['file']).relative_to(OUT))
            low = name.lower()
            row['colour_space_guess'] = 'srgb' if low.endswith(('_d', '_bc', '_c', 'basecolor', 'color', '_painted')) or 'thumb' in group else 'linear'
            index[f'{group}/{name}'] = row
            print(group, name, {k: v for k, v in row.items() if k in ('size', 'format', 'error', 'channels')}, flush=True)
        index_path.write_text(json.dumps(index, indent=1))
if __name__ == '__main__': main()
