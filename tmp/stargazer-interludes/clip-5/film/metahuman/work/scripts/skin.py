"""SG_ONLY=<Name> ./ue.sh skin.py skin-<key>   (one character per editor run)
Sets each crew member's skin in the Creator (work/skin_choices.json), synthesizes, saves the character, and writes the stored maps:
export/<key>/skin/face_basecolor.png, face_normal.png, face_cavity.png (1024, MetaHuman head UV layout) and, for each variant in the choices, face_basecolor_<variant>.png (plus normal and cavity where the variant is another face texture).
Also writes export/<key>/skin/settings.json: the settings, the body textures the Creator picked (files are in export/shared/body/), body bias and gain."""
import sys, re; sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import *
CHOICES = json.loads((WORK / 'skin_choices.json').read_text())
NAMES = ('face_basecolor', 'face_normal', 'face_cavity')
def apply(c, choice, **override):
    """Commits the choice (inside the open editing session) and saves the character."""
    s = c.get_editor_property('skin_settings')
    skin = s.skin
    for k, v in {**choice['skin'], **override}.items(): skin.set_editor_property(k, v)
    s.skin = skin
    ED.commit_skin_settings(c, s)
    ue.EditorAssetLibrary.save_loaded_asset(c, False)
def run():
    only = os.environ.get('SG_ONLY')            # one character per editor run (memory)
    for name, key in CREW.items():
        if name not in CHOICES or (only and name != only): continue
        choice = CHOICES[name]; out = EXPORT / key / 'skin'; out.mkdir(parents=True, exist_ok=True)
        path = f'/Game/Crew/{name}'
        c = ue.load_asset(path)
        c.preview_material_type = ue.MetaHumanCharacterSkinPreviewMaterial.EDITABLE
        memory = [memory_mb()]
        with editing(c):
            for variant, override in choice.get('variants', {}).items():
                apply(c, choice, **override)
                images = stored_images(path)
                for n, image in zip(NAMES, images if 'face_texture_index' in override else images[:1]): (out / f'{n}_{variant}.png').write_bytes(image)
                memory.append(memory_mb())
            apply(c, choice)
            images = stored_images(path)
            for n, image in zip(NAMES, images): (out / f'{n}.png').write_bytes(image)
            memory.append(memory_mb())
        settings = text(c.get_editor_property('skin_settings'))
        body = {str(k).split('.')[-1].split(':')[0]: (t.get_path_name() if t else None) for k, t in c.get_editor_property('body_textures').items()}
        num = lambda m: [float(x) for x in re.findall(r'=(-?[0-9.]+)', m.group(1))] if m else None
        report = dict(character=name, choice=choice, editor_memory_mb=memory, stored_maps=len(images), settings=settings, body_textures=body,
                      body_bias=num(re.search(r'BodyBias=\(([^)]*)\)', settings)), body_gain=num(re.search(r'BodyGain=\(([^)]*)\)', settings)),
                      eyes=text(c.get_editor_property('eyes_settings')), head_model=text(c.get_editor_property('head_model_settings')))
        (out / 'settings.json').write_text(json.dumps(report, indent=1))
finish(run)
