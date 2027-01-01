"""Epic's audio-driven face animation on the film's recordings (tools/takes.py first), Epic's face poses and loops, and Epic's own mesh evaluator as a check of tools/rig_pose.py.
SG_PARTS=check,poses,voices SG_TAKES=line03,line04 SG_MOODS=<file> UE_ASK=10 ./gate.sh voices.py <log>
voices: one MetaHuman Performance per take and mood -> work/performance/raw/<take>-<mood>.json (rate, names, frames × controls, head pose). Nothing is saved in the project."""
import sys, time, re; sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import *
W = WORK / 'performance'; RAW = W / 'raw'; RAW.mkdir(parents=True, exist_ok=True); parts = os.environ.get('SG_PARTS', 'voices').split(','); rep = {'memory': [memory_mb()]}
tag = os.environ.get('SG_TAG', 'voices'); keep = lambda: save(f'{tag}.json', rep); tools = ue.AssetToolsHelpers.get_asset_tools()
def bring(path, folder):
    t = ue.AssetImportTask(); t.automated, t.save, t.replace_existing, t.destination_path, t.filename = True, False, True, folder, str(path); tools.import_asset_tasks([t]); return list(t.get_objects())
def check():
    rep['dna_names'] = [x for x in dir(ue) if 'DNA' in x]; f = None; path = str(EXPORT / 'sophia/rig/SophiaKo_Head.dna'); a = []
    # Epic's evaluator wants the DNA in its source axes (x left, y up, z front); the importer would turn it into Unreal's by the project default.
    try:
        k = ue.get_default_object(ue.load_class(None, '/Script/RigLogicEditor.DNAImportSettings')); d = k.get_editor_property('default_dna_config'); d.import_text('(CoordinateSystem=(XAxis=Left,YAxis=Up,ZAxis=Front),RotationSequence=XYZ,RotationSign=(XAxis=Positive,YAxis=Positive,ZAxis=Positive),FaceWindingOrder=CCW)'); k.set_editor_property('default_dna_config', d); rep['config'] = k.get_editor_property('default_dna_config').export_text(); keep()
    except Exception: rep['config'] = traceback.format_exc()
    try: ue.load_module('RigLogicEditor'); f = ue.new_object(ue.load_class(None, '/Script/RigLogicEditor.DNAAssetImportFactory')); t = ue.AssetImportTask(); t.automated, t.save, t.destination_path, t.filename, t.factory = True, False, '/Game/Check', path, f; tools.import_asset_tasks([t]); a = list(t.get_objects())
    except Exception: rep['factory'] = traceback.format_exc()
    if not a:
        mesh = ue.load_asset('/MetaHumanCoreTech/ArchetypeDNA/SKM_Face') or ue.load_asset('/MetaHumanCoreTechLib/ArchetypeDNA/SKM_Face'); rep['mesh'] = str(mesh); ue.DNAImporterLibrary.import_and_attach_dna(path, mesh, True)
        for u in ue.ObjectIterator(ue.DNA): rep.setdefault('dna_objects', []).append(u.get_path_name()); a = [u] if mesh.get_name() in u.get_path_name() else a
    rep['dna'] = [f'{x.get_path_name()} {x.get_class().get_name()}' for x in a]; keep()
    e = ue.new_object(ue.EvaluateRig); rep['set'] = bool(e.set_rig_dna_from_asset(a[0])); q = json.loads((W / 'check-in.json').read_text()); keep(); t = time.time()
    with open(W / 'check-out.float32', 'wb') as f:
        for i, c in enumerate(q['vectors']):
            r = e.evaluate_raw_controls({k: float(v) for k, v in c.items()}, q['meshes'], 0)
            if i == 0: rep['returned'] = str(type(r)) + ' ' + str([type(x).__name__ for x in r] if isinstance(r, tuple) else ''); keep()
            m = next(x for x in (r if isinstance(r, tuple) else (r,)) if not isinstance(x, bool))
            for one in m: v = one.vertices; f.write(struct.pack(f'<{3*len(v)}f', *[k for p in v for k in (p.x, p.y, p.z)]))
    rep['check_s'] = time.time() - t; keep()
def poses():
    L = ue.AnimationLibrary; root = '/MetaHumanCharacter/Optional/Animation/TemplateAnimations'; out = {}
    for path in ue.EditorAssetLibrary.list_assets(root, True, False):
        if '_f_' not in path and 'rom_face' not in path and 'fmn_f' not in path: continue
        s = ue.load_asset(path)
        if not isinstance(s, ue.AnimSequence): continue
        curves = {}
        for n in L.get_animation_curve_names(s, ue.RawCurveTrackTypes.RCT_FLOAT):
            t, v = L.get_float_keys(s, n)
            if any(abs(x) > 1e-5 for x in v): curves[str(n)] = [[round(float(x), 4) for x in t], [round(float(x), 5) for x in v]]
        out[path] = dict(length=L.get_sequence_length(s), frames=L.get_num_frames(s), curves=curves); rep.setdefault('poses', {})[path] = len(curves); keep()
    (W / 'poses-raw.json').write_text(json.dumps(out))
def voices():
    man = json.loads((W / 'manifest.json').read_text()); want = os.environ.get('SG_TAKES'); want = want.split(',') if want else list(man); moods = json.loads(Path(os.environ.get('SG_MOODS', W / 'moods.json')).read_text())
    clock = ue.FootageCaptureData() if hasattr(ue, 'FootageCaptureData') else None; rate = float(os.environ.get('SG_RATE', '50'))
    if clock:            # The performance takes its frame rate from the first image sequence, if there is one: 50 a second is what the model itself gives.
        try: i = ue.new_object(ue.ImgMediaSource, clock); i.set_editor_property('frame_rate_override', ue.FrameRate(int(rate), 1)); clock.set_editor_property('image_sequences', [i]); m = clock.get_editor_property('metadata'); m.set_editor_property('frame_rate', rate); clock.set_editor_property('metadata', m); rep['clock'] = True
        except Exception: rep['clock'] = traceback.format_exc(); clock = None
    rep['done'] = {}
    for take in want:
        if not os.environ.get('SG_AGAIN') and all((RAW / f'{take}-{k}.json').exists() for k in moods.get(take, moods['*'])): continue
        audio = next(a for a in bring(W / 'wav' / f'{take}.wav', '/Game/Voices') if isinstance(a, ue.SoundWave))
        for label, (mood, amount) in moods.get(take, moods['*']).items():
            if not os.environ.get('SG_AGAIN') and (RAW / f'{take}-{label}.json').exists(): continue
            t = time.time(); p = tools.create_asset(f'P_{take}_{re.sub("[^A-Za-z0-9]", "_", label)}', '/Game/Voices', ue.MetaHumanPerformance, ue.MetaHumanPerformanceFactoryNew()); o = ue.AudioDrivenAnimationSolveOverrides(); o.mood, o.mood_intensity = getattr(ue.AudioDrivenAnimationMood, mood), amount
            for k, v in dict(input_type=ue.DataInputType.AUDIO, audio=audio, realtime_audio=False, generate_blinks=True, audio_driven_animation_output_controls=ue.AudioDrivenAnimationOutputControls.FULL_FACE, audio_driven_animation_solve_overrides=o).items(): p.set_editor_property(k, v)
            if clock:
                try: p.set_editor_property('footage_capture_data', clock)
                except Exception: rep['clock'] = traceback.format_exc()
            ok = p.can_process(); p.set_blocking_processing(True); status = str(p.start_pipeline()) if ok else 'cannot process'; data = p.get_animation_data() if ok else []; names, frames, head = [], [], []
            for f in data:
                a = f.get_editor_property('animation_data'); names = names or sorted(str(k) for k in a.keys()); frames.append([round(float(a[k]), 5) if k in a else 0. for k in names]); x = f.export_text()[:400]; q = [[float(v) for v in re.findall(r'=(-?[0-9.]+)', re.search(key + r'=\(([^)]*)\)', x).group(1))] for key in ('Rotation', 'Translation')]; head.append(q[0] + q[1])
            (RAW / f'{take}-{label}.json').write_text(json.dumps(dict(take=take, mood=mood, intensity=amount, duration=man[take]['duration'], names=names, frames=frames, head=head)))
            rep['done'][f'{take}-{label}'] = [status, len(frames), len(names), round(time.time() - t, 1), memory_mb()]; keep()
            ue.EditorAssetLibrary.delete_loaded_asset(p) if os.environ.get('SG_DELETE') else None
def run():
    for part in parts:
        try: dict(check=check, poses=poses, voices=voices)[part]()
        except Exception: rep['error ' + part] = traceback.format_exc()
        rep['memory'].append(memory_mb()); keep()
finish(run)
