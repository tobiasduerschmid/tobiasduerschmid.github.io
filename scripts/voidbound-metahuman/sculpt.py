"""Create and export neutral heads in Unreal Editor 5.9, entirely locally.

Use -ExecutePythonScript (the Geometry exporter syncs the Content Browser).
No remote rigging, textures, or login. Work in a fresh project so a new
sculpt cannot overwrite a character an artist has already edited.
"""
from pathlib import Path
import json
import math
import os
import unreal as ue

SCULPTS = Path(__file__).with_name('sculpts.json')
OUTPUT = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir())) / 'Heads'
EDITOR = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
ASSETS = ue.EditorAssetLibrary


def coordinates(points):
    return [[p.x, p.y, p.z] for p in points]


def shape_targets(neutral, definitions):
    """Anatomical offsets in mm, positive outwards, forwards and up."""
    goals = {}
    for group, (width, depth, height) in definitions.items():
        for index in map(int, group.split()):
            p = neutral[index]
            if index in goals:
                raise ValueError(f'Duplicate face control {index}')
            goals[index] = p + ue.Vector(math.copysign(1, p.x)*width/10, depth/10, height/10)
    return goals


def fit(character, definitions):
    neutral = EDITOR.get_face_landmarks(character)
    if len(neutral) != 79:
        raise RuntimeError('Review facial control mapping for this Creator version')
    goals = shape_targets(neutral, definitions)
    # The editor regularizes a drag against its anatomical model. Re-measure
    # after each pass rather than scaling a single, unbounded displacement.
    best = math.inf
    landmarks = neutral
    for _ in range(15):
        errors = [target - landmarks[i] for i, target in goals.items()]
        rms = math.sqrt(sum(e.length()**2 for e in errors)/len(errors))*10
        if rms >= best or rms < .35:
            break
        best = rms
        coefficients = EDITOR.get_face_model_coefficients(character)
        steps = [e * min(.88, .42/max(e.length(), .001)) for e in errors]
        EDITOR.translate_face_landmarks(character, list(goals), steps)
        landmarks = EDITOR.get_face_landmarks(character)
    if rms > best:
        EDITOR.set_face_model_coefficients(character, coefficients)
    EDITOR.commit_face_state(character)
    ue.log(f'AVATAR {character.get_name()} landmark RMS {min(best,rms):.2f} mm')


def conform(character, filename):
    # Source vertices are already in the project frame. Scaling to the
    # default body here would change every camera and the neck seam.
    target = json.loads(filename.read_text())
    if len(target) != 33845:
        raise ValueError(f'Incompatible Creator topology in {filename}')
    options = ue.FitToTargetOptions()
    options.disable_high_frequency_delta = False
    options.adapt_neck = True
    options.alignment_options = ue.MetaHumanAlignmentOptions.NONE
    params = ue.MetaHumanCharacterFitToVerticesParams()
    params.options = options
    params.head_vertices = [ue.Vector(*v) for v in target[:24049]]
    params.teeth_vertices = [ue.Vector(*v) for v in target[24049:28295]]
    params.left_eye_vertices = [ue.Vector(*v) for v in target[28955:29725]]
    params.right_eye_vertices = [ue.Vector(*v) for v in target[29725:30495]]
    if not EDITOR.fit_state_to_target_vertices(character, params):
        raise ValueError(f'Cannot conform {filename}')
    EDITOR.commit_face_state(character)


def export_head(character):
    name = character.get_name()
    params = ue.MetaHumanGeometryExportParams()
    params.project_path = '/Game/Geometry'
    params.head_skeletal_mesh = True
    params.body_skeletal_mesh = False
    params.full_body_skeletal_mesh = False
    params.overwrite_existing_assets = False
    ue.MetaHumanCharacterExportBlueprintLibrary.export_geometry(character, params)
    head = ASSETS.load_asset(f'/Game/Geometry/{name}_Head')
    if not head or not ASSETS.save_loaded_asset(head, False):
        raise RuntimeError(f'Could not save the {name} head')
    points, indices, *_ = EDITOR.get_mesh_data_for_conforming(head)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    data = dict(vertices=coordinates(points), triangles=list(indices),
                landmarks=coordinates(EDITOR.get_face_landmarks(character)))
    (OUTPUT / f'{name}.json').write_text(json.dumps(data, allow_nan=False))
    ue.log(f'AVATAR {name} saved {len(points)} vertices, {len(indices)//3} triangles')


def build(sculpts):
    targets = os.environ.get('STARGAZER_TARGETS')
    for name in sculpts:
        if targets and not (Path(targets)/f'{name}.json').is_file():
            raise FileNotFoundError(f'Missing likeness target for {name}')
        for path in (f'/Game/Crew/{name}', f'/Game/Geometry/{name}_Head'):
            if ASSETS.does_asset_exist(path):
                raise FileExistsError(path)
    tools = ue.AssetToolsHelpers.get_asset_tools()
    for name, definitions in sculpts.items():
        factory = ue.new_object(type=ue.MetaHumanCharacterFactoryNew)
        character = tools.create_asset(name, '/Game/Crew', ue.MetaHumanCharacter, factory)
        if not EDITOR.try_add_object_to_edit(character):
            raise RuntimeError(f'Cannot edit {name}')
        try:
            if targets:
                conform(character, Path(targets)/f'{name}.json')
            else:
                fit(character, definitions)
            if not ASSETS.save_loaded_asset(character, False):
                raise RuntimeError(f'Could not save {name}')
            export_head(character)
        finally:
            EDITOR.remove_object_to_edit(character)


build(json.loads(SCULPTS.read_text()))
