"""Shared by the scripts that run inside Unreal (work/ue.sh)."""
import json, os, traceback
from pathlib import Path
import unreal as ue
ROOT = Path(os.environ['SG_MH_ROOT'])          # film/metahuman
WORK = ROOT / 'work'
EXPORT = ROOT / 'export'
REPORT = WORK / 'reports'
REPORT.mkdir(exist_ok=True)
CREW = {'SophiaKo': 'sophia', 'MinhoKo': 'captain', 'MaraChawla': 'mara', 'MalikWright': 'malik'}
ED = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
def note(*a): ue.log('SGMH ' + ' '.join(map(str, a)))
def text(struct):
    try: return struct.export_text()
    except Exception as e: return f'<{e}>'
def save(name, data): (REPORT / name).write_text(json.dumps(data, indent=1, default=str))
def finish(run):
    try: run()
    except Exception: note('FAILED', traceback.format_exc())
    note('DONE')
    if not os.environ.get('SG_CHAIN'): ue.SystemLibrary.quit_editor()
class editing:
    def __init__(self, c): self.c = c
    def __enter__(self):
        if not ED.try_add_object_to_edit(self.c): raise RuntimeError(f'cannot edit {self.c.get_name()}')
        return self.c
    def __exit__(self, *a):
        if ED.is_object_added_for_editing(self.c): ED.remove_object_to_edit(self.c)
        return False

def export_texture(tex, path):
    """Writes a texture as an image file; returns the method that worked or the errors."""
    path = Path(path); path.parent.mkdir(parents=True, exist_ok=True)
    errors = []
    try:
        t = ue.AssetExportTask()
        t.object, t.filename, t.automated, t.prompt, t.replace_identical = tex, str(path), True, False, True
        if ue.Exporter.run_asset_export_task(t) and path.exists() and path.stat().st_size > 0: return 'exporter'
        errors.append('exporter: ' + str(list(t.errors)))
    except Exception as e: errors.append(f'exporter: {e}')
    try:
        world = ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_editor_world()
        ue.RenderingLibrary.export_texture2d(world, tex, str(path.parent), path.name)
        if path.exists() and path.stat().st_size > 0: return 'rendering_library'
        errors.append('rendering_library: no file')
    except Exception as e: errors.append(f'rendering_library: {e}')
    return errors
def skin_settings(c, **changes):
    """The character's skin settings with skin properties changed (u, v, face_texture_index, body_texture_index, roughness, …)."""
    s = c.get_editor_property('skin_settings')
    skin = s.skin
    for k, v in changes.items(): skin.set_editor_property(k, v)
    s.skin = skin
    return s

import struct, zlib
sys_path = __import__('sys').path
if str(WORK / 'tools') not in sys_path: sys_path.insert(0, str(WORK / 'tools'))
def write_png(path, width, height, rgba, step=1):
    """Plain 8-bit RGBA PNG from bytes (no libraries inside Unreal's Python). step = 2 keeps every second pixel."""
    rows = []
    for y in range(0, height, step):
        row = rgba[y * width * 4: (y + 1) * width * 4]
        if step > 1:
            m = bytearray(len(row) // step)
            for ch in range(4): m[ch::4] = row[ch::4 * step]
            row = bytes(m)
        rows.append(b'\0' + row)
    def chunk(tag, data): return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width // step, height // step, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(b''.join(rows), 3)) + chunk(b'IEND', b''))
def package_file(asset_path):
    """Disk file of a /Game/... asset of the work project."""
    return WORK / 'Crew/Content' / (asset_path.split('.')[0].replace('/Game/', '') + '.uasset')
def stored_images(asset_path):
    """After saving a character: the PNG files stored in its asset file (the synthesized face textures: base colour, normal, cavity, in that order)."""
    from payloads import payloads
    return [raw for at, raw in payloads(package_file(asset_path).read_bytes()) if raw[:8] == b'\x89PNG\r\n\x1a\n']

def memory_mb():
    """Resident memory of this editor in MB."""
    try: return int(os.popen(f'ps -o rss= -p {os.getpid()}').read()) // 1024
    except Exception: return -1
