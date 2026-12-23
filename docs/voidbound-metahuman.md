# Export facial acting from MetaHuman Animator for Stargazer

The offline tools animate interview and bridge recordings and the on-camera lines from the prologue. Unreal Editor generates the facial motion. The web game needs only the exported curves. The character art, voice recordings, camera, gaze and head movement stay in the game. The web renderer maps each performance to the original textured head mesh. It uses the recorded phoneme timings for consonant contact and as a fallback while a take is unavailable. Interviews pick up late files on the next playback. The prologue loads one bundle for the whole film and uses the local phoneme timings for a missing or incompatible line.

## Prepare Unreal Editor

1. Create a project in Unreal Engine 5.9 with **MetaHuman Animator**, **Python Editor Script Plugin** and **Editor Scripting Utilities** enabled. Restart the editor after enabling plugins. The default workflow reads curves directly from a [solved audio performance](https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/MetaHumanAnimatorScripting/UMetaHumanAnimatorScriptingSubsy-/GenerateAnimatio-_1). You can use a blank project without assembling a character. Check [Epic’s licensing terms](https://www.metahuman.com/license?lang=en-US) before using the tools.
2. Copy `solve.py` and `voidbound_curves.py` from `scripts/voidbound-metahuman/` into a fresh working directory outside the checkout. Use a path without spaces. From that directory, run `python3 -B solve.py --prepare --wav-dir Audio --speech-dir /path/to/assets/voidbound/speech --ffmpeg /path/to/ffmpeg`. This decodes the recordings to mono 48 kHz, 16-bit PCM and records each MP3 fingerprint, waveform fingerprint and sample count in `Audio/manifest.json`.
3. In that directory, run `python3 solve.py --wav-dir Audio --check-input` with Python 3.9 or newer. Add `--speech-dir /path/to/assets/voidbound/speech` to compare the source MP3 fingerprints with the manifest. Check them after a script change even if the take IDs stayed the same.

## Preview one performance

Close the project first. On macOS, replace the editor and project paths in this shell example. Run from the working directory containing the two scripts. The Python bindings are experimental, so verify a single take again after an engine update.

```sh
editor="/Users/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
project="/path/to/Project.uproject"
job="$PWD/solve.py --wav-dir $PWD/Audio"
"$editor" "$project" -ExecutePythonScript="$job --clip outage --output $PWD/Preview"
python3 solve.py --wav-dir Audio --clip outage --check-output --output Preview
```

On Windows the equivalent PowerShell command uses the full editor executable.

```powershell
$editor = "C:/Program Files/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor.exe"
$project = "D:/Project/Project.uproject"
$job = "D:/Crew/solve.py --wav-dir D:/Crew/Audio"
& $editor $project "-ExecutePythonScript=$job --clip outage --output D:/Crew/Preview"
py -3 D:/Crew/solve.py --wav-dir D:/Crew/Audio --clip outage --check-output --output D:/Crew/Preview
```

Check the editor log for the frame count and mapped controls. The preview should contain `index.json` and `outage.json` with a changing `jawOpen` curve. Each run keeps its SoundWaves and Performance assets in a fresh `/Game/Voidbound/Take_…` folder. Use `--clip orders` and `--clip voice` to check Malik and Minho. You can repeat `--clip` in one invocation and use the same selection with `--check-output`.

For an optional 3D preview, add `--face-mesh /Game/MetaHumans/Ada/Face/Ada_FaceMesh` to the editor job, using an existing assembled character’s face Skeletal Mesh path. This route also [exports an Animation Sequence](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MetaHumanPerformanceExportUtils) and samples its [float keys](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AnimationLibrary). Open `P_outage` and play Mara’s line with sound to check closures and pauses. Inspect `A_outage` for facial curves.

## Export the interview and bridge recordings

Close the editor and run the same job without any `--clip` argument. Choose a fresh output path. The macOS commands reuse the variables above.

```sh
"$editor" "$project" -ExecutePythonScript="$job --output $PWD/Tracks"
python3 solve.py --wav-dir Audio --check-output --output Tracks
```

After validation, copy the contents of `Tracks/` to `assets/voidbound/metahuman/` and rebuild the game. For a complete export, include `index.json` and every take listed in it. For a partial export with `--clip`, copy only the updated performance files and keep the full index. Run `node --test scripts/tests/voidbound-delivery.test.js` from the checkout to catch a stale take, even when its duration matches. Check all three voices in the game before publishing. Keep Unreal project files and source audio outside the web export.

## Regenerate the prologue

Run these commands from the repository root with the editor and project paths set as above. Keep the Unreal project and temporary workspace outside the site. The first step extracts the individual turns from the finished scene recordings, excluding the silence before the next speaker. The solve uses the direction for each performance in `opening.py`.

```sh
script="$PWD/scripts/voidbound-metahuman/opening.py"
work="$(mktemp -d)"
python3 -B "$script" prepare "$work" --ffmpeg /path/to/ffmpeg
"$editor" "$project" -ExecutePythonScript="$script solve $work" -unattended -nullrhi -NoSound
python3 -B "$script" combine "$work"
node --test scripts/tests/voidbound.test.js scripts/tests/voidbound-expressions.test.js
```

The last command verifies the source mix, extracted audio and all 26 controls before publishing the curves and the line fingerprints. The mastering script hashes each line's PCM before MP3 encoding so a retake preserves the fingerprints of its neighbours. Scenes prepared from older masters can use fingerprints from a verified cache replay, or the extracted waveform when no prior fingerprint is available.

To replace one solve, pass `--clip preface-5` to both `solve` and `combine`. Run `prepare` in a fresh workspace after the retake. The exporter keeps solves whose own line is still current. Add new performances to `DIRECTION` in `opening.py`.

The exporter uses `coverage` from `js/voidbound/opening-acting.mjs` to put the opening's primary speakers in `opening-performances.json`. It saves Sophia's narration over the three listeners and the crew's replies after repairs in `opening-cutaways.json`. The player loads the opening performances first for a new game and the cutaways first when resuming at a repair. It fetches the other file in the background and keeps the selected animation for the whole scene. Run `node --test scripts/tests/voidbound-passage-faces.test.js` to check the post-repair performances against the published recordings.

For a visual review, play with motion enabled. Sophia should meet the viewer’s eyes as she narrates, glance up at seven, then return to the viewer for eleven. During roll call, Mara, Malik and the captain appear in turn and listen silently. Sophia returns for “And you are our software architect.” Check her private call on a narrow screen. During the jump, the camera stays with the ship for the count. In “Under another sun”, Sophia watches the light with her mouth at rest between counts. In the engineering bay, the same figure should speak, listen and steady the microphone.

## What the exporter checks

The [offline audio solver](https://dev.epicgames.com/documentation/metahuman/audio-driven-animation?lang=en-US) uses one mood per take from the cast directions, full-face controls and generated blinks. The script waits for each [performance](https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/MetaHumanPerformance/UMetaHumanPerformance) and reads the expression map from each [animation frame](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/FrameAnimationData) using `get_animation_data()`. Unreal 5.9 generates audio animation at a [fixed 30 frames per second](https://dev.epicgames.com/documentation/metahuman/metahuman-known-issues-5-9-in-unreal-engine?lang=en-US) regardless of the project display rate.

The mapping follows [Epic’s expression controls](https://github.com/EpicGames/MetaHuman-DNA-Calibration/blob/main/data/additional_assemble_script.py). The game uses 26 channels. It tracks the inner and outer brow and each mouth corner separately on both sides, and averages the remaining paired or four-part controls. The jaw can move down, sideways and forward independently of the lip seal. When Unreal pads a resampled recording with an empty final frame, the exporter holds the preceding pose through the end of the recording. Missing optional controls produce a warning. A missing or static jaw, incomplete frames, invalid keys, or more than two frames of duration drift stops the batch. For engine-specific troubleshooting, inspect the editor log and compare Epic’s [Animator scripting examples](https://dev.epicgames.com/documentation/en-us/metahuman/python-scripting-for-metahuman-animator), particularly `process_audio_performance.py` and `export_performance.py` in the installed plugin.

The index lists the successful clip IDs under `clips`. Each take declares `version` 1, `clip`, `fps` 30, `duration` in seconds and a `channels` dictionary. Each channel holds normalized values from 0 to 1 at times `i / fps`, including the last sample needed to interpolate through the end of the audio. The script verifies the complete selected batch before moving it to the requested output directory.
