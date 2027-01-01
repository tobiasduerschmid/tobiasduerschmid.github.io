"""What Epic's assembly really gives the shaders: baked maps as pictures, skin profiles, remaining material values. UE_ASK=8 ./gate.sh baked.py baked -> export/sophia/baked/*.{png,exr,tga}, export/sophia/baked/values.json"""
import sys; sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import *
def run():
    N = 'SophiaKo'; OUT = EXPORT / 'sophia/baked'; OUT.mkdir(exist_ok=True); lib = ue.EditorAssetLibrary; E = ue.MaterialEditingLibrary; rep = {'textures': {}, 'profiles': {}, 'materials': {}}; keep = lambda: (OUT / 'values.json').write_text(json.dumps(rep, indent=1, default=str))
    for a in lib.list_assets('/Game/MetaHumans', True, False):
        a = str(a); o = ue.load_asset(a)
        if isinstance(o, ue.SubsurfaceProfile): rep['profiles'][o.get_name()] = text(o.get_editor_property('settings'))
        if isinstance(o, ue.MaterialInstanceConstant) and f'/{N}/' in a:
            r = {'parent': o.get_editor_property('parent').get_name()}
            for kind in ('scalar', 'vector', 'texture', 'static_switch'):
                try: r[kind] = {str(k): (lambda v: v.get_name() if isinstance(v, ue.Object) else v.to_tuple() if hasattr(v, 'to_tuple') else v)(getattr(E, f'get_material_instance_{kind}_parameter_value')(o, k)) for k in getattr(E, f'get_{kind}_parameter_names')(o)}
                except Exception as e: r[kind] = str(e)
            rep['materials'][o.get_name()] = r
        if isinstance(o, ue.Texture2D) and '/Baked/' in a and 'LOD' not in o.get_name():
            t = dict(size=[o.blueprint_get_size_x(), o.blueprint_get_size_y()]); rep['textures'][o.get_name()] = t
            for k in ('srgb', 'compression_settings', 'virtual_texture_streaming', 'max_texture_size', 'lod_bias'):
                try: t[k] = str(o.get_editor_property(k))
                except Exception: pass
            t['file'] = export_texture(o, OUT / f'{o.get_name()}.png')
        keep()
finish(run)
