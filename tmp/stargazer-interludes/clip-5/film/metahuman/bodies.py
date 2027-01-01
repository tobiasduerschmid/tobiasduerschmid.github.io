"""Gives the four crew characters their bodies and writes each as one skinned mesh (head and body) in FBX and DNA."""
import json, traceback
from pathlib import Path
import unreal as ue
HERE = Path(__file__).parent
OUT = HERE / 'out'
ED = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
LIB = ue.MetaHumanCharacterExportBlueprintLibrary
AL = ue.EditorAssetLibrary
builds = json.loads((HERE / 'builds.json').read_text())
report = {}
def note(*a): ue.log('CREW ' + ' '.join(map(str, a)))

def fbx(asset, path):
    o = ue.FbxExportOption()
    for key, value in dict(level_of_detail=False, collision=False, vertex_color=False, ascii=False, export_morph_targets=False).items():
        try: o.set_editor_property(key, value)
        except Exception as e: note('option', key, e)
    t = ue.AssetExportTask()
    t.object, t.filename, t.automated, t.prompt, t.replace_identical, t.options = asset, str(path), True, False, True, o
    t.exporter = ue.SkeletalMeshExporterFBX()
    ok = ue.Exporter.run_asset_export_task(t)
    note('fbx', path.name, ok, list(t.errors))

try:
    for name, wanted in builds.items():
        c = ue.load_asset(f'/Game/Crew/{name}')
        if not ED.try_add_object_to_edit(c): raise RuntimeError(f'cannot edit {name}')
        try:
            rows = list(ED.get_body_constraints(c, False))
            for k in rows:
                n = str(k.name)
                k.set_editor_property('is_active', n in wanted)
                if n in wanted: k.set_editor_property('target_measurement', float(wanted[n]))
            ED.set_body_constraints(c, rows)
            ED.commit_body_state(c)
            got = {str(k.name): round(k.target_measurement, 2) for k in ED.get_body_constraints(c, False)}
            report[name] = got
            note(name, {n: (wanted[n], got[n]) for n in wanted})
            g = ue.MetaHumanGeometryExportParams()
            g.project_path = '/Game/Geometry'
            g.head_skeletal_mesh, g.body_skeletal_mesh, g.full_body_skeletal_mesh, g.overwrite_existing_assets = True, True, True, True
            LIB.export_geometry(c, g)
            for part in ('FullBody', 'Head', 'Body'):
                mesh = ue.load_asset(f'/Game/Geometry/{name}_{part}')
                note(name, part, mesh)
                if mesh: fbx(mesh, OUT / f'{name}_{part}.fbx')
            try:
                d = ue.MetaHumanDNAExportParams()
                d.external_path, d.dna_head, d.dna_body = str(OUT), True, True
                LIB.export_dna(c, d)
            except Exception as e: note('dna', e)
        finally:
            ED.remove_object_to_edit(c)
except Exception:
    note('FAILED', traceback.format_exc())
(OUT / 'bodies.json').write_text(json.dumps(report, indent=1))
note('DONE')
ue.SystemLibrary.quit_editor()
