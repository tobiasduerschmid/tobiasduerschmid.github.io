"""Epic's assembly ("UE Cine, complete") of one character with her chosen grooms (work/render_choices.json), as Epic's Creator does it: baked textures, materials, face with rig, Blueprint.
SG_ONLY=SophiaKo SG_FROM=/Game/Crew UE_ASK=… ./gate.sh assemble.py assemble-<key> gpu  -> /Game/MetaHumans/<Name> of the work project. The character asset itself is not saved."""
import sys, time; sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import *
def run():
    name = os.environ['SG_ONLY']; key = CREW[name]; rep = {'memory': [memory_mb()], 't': []}; t0 = time.time()
    def step(k, v=True): rep[k] = v; rep['memory'].append(memory_mb()); rep['t'].append([k, round(time.time() - t0)]); save(f'assemble-{key}.json', rep)
    c = ue.load_asset(f"{os.environ.get('SG_FROM', '/Game/Crew')}/{name}"); c.preview_material_type = ue.MetaHumanCharacterSkinPreviewMaterial.EDITABLE; step('loaded')
    choices = json.loads((WORK / 'render_choices.json').read_text())[name]; col = c.internal_collection; got = {}
    for slot, item in choices.items():
        k = col.try_add_item_from_wardrobe_item(slot, ue.load_asset(f'/MetaHumanCharacter/Optional/Grooms/Bindings/{item}')); got[slot] = bool(col.default_instance.try_add_slot_selection(ue.MetaHumanPipelineSlotSelection(slot_name=slot, selected_item=k)))
    step('grooms', got)
    with editing(c):
        ue.SystemLibrary.collect_garbage(); step('editing', bool(ED.can_build_meta_human(c, True)))
        p = ue.MetaHumanCharacterEditorBuildParameters(); p.pipeline_type = ue.MetaHumanDefaultPipelineType.CINEMATIC; p.pipeline_quality = ue.MetaHumanQualityLevel.CINEMATIC
        p.absolute_build_path, p.common_folder_path, p.name_override, p.enable_wardrobe_item_validation = '/Game/MetaHumans', '/Game/MetaHumans/Common', os.environ.get('SG_AS', name), False
        # Epic's build logs an error about its face control board (not needed here), which Python gets as an exception although "assembly succeeded"
        try: ED.build_meta_human(c, p)
        except RuntimeError as e: rep['build said'] = str(e)
    store(); step('built', [str(x) for x in ue.EditorAssetLibrary.list_assets('/Game/MetaHumans', True)][:400]); store()
def store():
    """Saves every asset by itself, so that one bad asset does not lose the others."""
    bad = {}
    for a in ue.EditorAssetLibrary.list_assets('/Game/MetaHumans', True, False):
        try:
            if not ue.EditorAssetLibrary.save_asset(a, False): bad[str(a)] = 'not saved'
        except Exception as e: bad[str(a)] = str(e)[:300]
    save('assemble-not-saved.json', bad)
finish(run)
