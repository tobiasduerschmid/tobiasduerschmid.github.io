"""Exports the Creator plug-in's installed look-development textures (skin detail tiles and masks, eyes, teeth, lashes, make-up)
as PNG (EXR where the source is floating point) and writes the parameters of the eye, teeth and skin materials.
Output: export/shared/<group>/<name>.png, export/shared/textures.json, export/shared/materials.json"""
import sys; sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import *
OUT = EXPORT / 'shared'
GROUPS = {'/MetaHumanCharacter/Lookdev_UHM/Skin/Textures': 'skin', '/MetaHumanCharacter/Lookdev_UHM/Eye/Textures': 'eye',
          '/MetaHumanCharacter/Lookdev_UHM/Teeth/Textures': 'teeth', '/MetaHumanCharacter/Lookdev_UHM/Common/Textures': 'common',
          '/MetaHumanCharacter/Textures': 'creator', '/MetaHumanCharacter/Optional/BodyTextures': 'body',
          '/MetaHumanCharacter/Optional/Grooms/Thumbnails': 'groom_thumbnails', '/MetaHumanCharacter/Optional/Grooms/HighlightsTextures': 'groom_highlights'}
MATERIALS = ['/MetaHumanCharacter/Lookdev_UHM/Eye/Materials', '/MetaHumanCharacter/Lookdev_UHM/Teeth/Materials', '/MetaHumanCharacter/Lookdev_UHM/Skin/Materials',
             '/MetaHumanCharacter/Lookdev_UHM/Hair/Materials', '/MetaHumanCharacter/Materials']
def export_texture(tex, path):
    t = ue.AssetExportTask()
    t.object, t.filename, t.automated, t.prompt, t.replace_identical = tex, str(path), True, False, True
    ok = ue.Exporter.run_asset_export_task(t)
    return ok, list(t.errors)
def run():
    reg = ue.AssetRegistryHelpers.get_asset_registry()
    index = {}
    for root, group in ({} if os.environ.get('SG_MATERIALS_ONLY') else GROUPS).items():
        (OUT / group).mkdir(parents=True, exist_ok=True)
        for a in reg.get_assets_by_path(root, recursive=True):
            cls = str(a.asset_class_path.asset_name)
            if cls not in ('Texture2D', 'Texture2DArray'): continue
            name = str(a.asset_name)
            if name.endswith('_VT') or name.startswith('T_Flat') or name.startswith('T_MipLevel'): continue
            tex = a.get_asset()
            row = dict(asset=str(a.package_name), cls=cls)
            for p in ('srgb', 'compression_settings', 'lod_group', 'address_x', 'address_y', 'virtual_texture_streaming'):
                try: row[p] = str(tex.get_editor_property(p))
                except Exception as e: row[p] = f'<{e}>'
            if cls == 'Texture2D':
                try: row['size'] = [tex.blueprint_get_size_x(), tex.blueprint_get_size_y()]
                except Exception: pass
                ok, errors = export_texture(tex, OUT / group / f'{name}.png')
                if not ok:
                    ok2, errors2 = export_texture(tex, OUT / group / f'{name}.exr')
                    row['file'] = f'{group}/{name}.exr' if ok2 else None; row['errors'] = errors + errors2
                else: row['file'] = f'{group}/{name}.png'
            index[name] = row
            note('texture', name, row.get('file'), row.get('size'))
    if index: (OUT / 'textures_unreal.json').write_text(json.dumps(index, indent=1))
    MEL = ue.MaterialEditingLibrary
    mats = {}
    for root in MATERIALS:
        for a in reg.get_assets_by_path(root, recursive=True):
            cls = str(a.asset_class_path.asset_name)
            if cls not in ('MaterialInstanceConstant', 'Material'): continue
            m = a.get_asset(); row = dict(cls=cls, asset=str(a.package_name))
            try:
                if cls == 'MaterialInstanceConstant':
                    row['parent'] = str(m.parent.get_path_name()) if m.parent else None
                    row['scalar'] = {str(n): MEL.get_material_instance_scalar_parameter_value(m, n) for n in MEL.get_scalar_parameter_names(m)}
                    row['vector'] = {str(n): list(MEL.get_material_instance_vector_parameter_value(m, n).to_tuple()) for n in MEL.get_vector_parameter_names(m)}
                    row['texture'] = {str(n): (lambda t: t.get_path_name() if t else None)(MEL.get_material_instance_texture_parameter_value(m, n)) for n in MEL.get_texture_parameter_names(m)}
                    row['switch'] = {str(n): MEL.get_material_instance_static_switch_parameter_value(m, n) for n in MEL.get_static_switch_parameter_names(m)}
                else:
                    row['scalar'] = {str(n): MEL.get_material_default_scalar_parameter_value(m, n) for n in MEL.get_scalar_parameter_names(m)}
                    row['vector'] = {str(n): list(MEL.get_material_default_vector_parameter_value(m, n).to_tuple()) for n in MEL.get_vector_parameter_names(m)}
                    row['texture'] = {str(n): (lambda t: t.get_path_name() if t else None)(MEL.get_material_default_texture_parameter_value(m, n)) for n in MEL.get_texture_parameter_names(m)}
                    for p in ('shading_model', 'blend_mode', 'two_sided'):
                        try: row[p] = str(m.get_editor_property(p))
                        except Exception: pass
            except Exception: row['error'] = traceback.format_exc()
            mats[str(a.asset_name)] = row
    (OUT / 'materials.json').write_text(json.dumps(mats, indent=1))
finish(run)
