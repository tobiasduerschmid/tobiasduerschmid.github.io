# Filming the Stargazer crew

Mara, Sophia, Malik and the Captain share one actor interface. Each has a fitted MetaHuman head, a groom, costumes and a library of facial controls. The recording, the direction of a scene and the chosen camera can change independently. The [research notes](CREW-RESEARCH.md) explain which details the source art constrains and which require artistic judgment.

Run the commands here from the Clip 5 directory. The local studio serves `sketches/` on port 4795. If it is down, run `(cd sketches && PORT=4795 node tools/serve.mjs)` in a separate terminal. The renderer and all its modules share the same Three.js instance at `/three/three.module.js`.

## Inspect the cast

- [Play the opening exchange](http://127.0.0.1:4795/lab/clip5.html?script=/assets/clip5/film-ember-dialogue-v3.json&at=9.64&fine=2) and [the four replies](http://127.0.0.1:4795/lab/clip5.html?script=/assets/clip5/film-ember-dialogue-v3.json&at=551.25&fine=2) in the film.
- Compare [Sophia from the front](http://127.0.0.1:4795/lab/clip5.html?bare&script=/assets/clip5/rehearsal.json&actor=sophia&compare=front&at=13.8&fine=2) and [in the turn](http://127.0.0.1:4795/lab/clip5.html?bare&script=/assets/clip5/rehearsal.json&actor=sophia&compare=turn&at=13.8&fine=2). Change the actor to `mara`, `malik` or `captain`. Add `&shut` for the eyelid seal or `&lit=lamp` to change the lighting. These views run the actor against its original camera calibration.
- [The Blender notes](blender/lounge/README.md) describe the early fixed-camera setup. The current cast uses the shared geometry, poses and materials described below.

The paintings in `film/assets/faces/sources/` define identity. The front portraits are named `engineer`, `sophia`, `pilot` and `captain`. The turned portraits use the actor keys above. Neither painting appears as a screen layer in the film. The images supply samples on the rest surface. Both views lose confidence at the original jaw shadow, hair and equipment. The fitted visible surface carries the samples through movement. Geometry, skin normals, lights, shadow maps and eye direction respond at the requested film time.

A reference camera only checks the appearance seen there. The reverse three-quarter view, ears under equipment, interior of the mouth and back of the skull depend in part on the fitted geometry and the artist’s choices. Inspect both turns and a held close-up before changing an established shot in another film.

## Put an actor in another scene

Import from [the crew entry point](../sketches/js/crew/index.mjs). Supply a Three.js scene, camera, renderer and a light rig. Keep a single scene clock in seconds and dimensions in metres. This example puts Mara in a separate portrait setup using the shared wardrobe. The new scene owns the named gaze targets. The director can animate their positions at any time.

```js
import {ensemble, library, part, performer, restingExpression} from '/js/crew/index.mjs'
import {portraitStudio} from '/js/film-cabin-light.mjs'

export async function portraitScene({renderer, scene, camera, master, faces}) {
  const assets = library('/assets/clip5/', {faces})
  const light = Object.assign(portraitStudio(), {renderer, camera, master})
  const actor = await performer('mara', {assets, light, master})
  scene.add(actor.root)
  const lines = await part('dialogue.json', 'json', assets)
  const takes = lines.filter(line => line.speaker === 'Mara')
  const start = takes[0].onset
  camera.position.copy(actor.eyeCenter)
  camera.position.z += 1.1
  camera.lookAt(actor.eyeCenter)
  const track = {
    takes,
    baseline: restingExpression('mara'),
    attention: [{at: start - 1, target: 'listener'}],
    beats: [[start - .23, start, start + .35, start + .95, {question: .23}, .31]]
  }
  const cast = ensemble({mara: actor}, {mara: track}, {listener: camera.position})
  return {
    update(seconds) {
      cast.act(seconds)
      camera.updateMatrixWorld(true)
      scene.updateMatrixWorld(true)
      actor.shade()
    },
    dispose() { actor.dispose() }
  }
}
```

Render the scene after `update`. The full working example in [crew-recast.mjs](../sketches/tools/crew-recast.mjs) changes the camera, reverses time, compares the returned pixels and checks the resources left after disposal. An omitted `faces` folder selects the shared actors. A standalone scene may override `faces`, `groom` and `costumes` separately. Keep the files in any replacement folder consistent with that actor’s topology and joint order.

### Direction

Each beat contains a start, a time to reach full expression, a time to start releasing, an end, a set of controls and an optional bias toward one side. Use `question`, `knit`, `worry`, `lift`, `sink`, `resolve`, `breathe` and `cheek` in combination. A side suffix such as `liftL` addresses only that side. A blink can be a timestamp or a triple with time, depth and duration scale. The lid follow, cheek squint and widened eyes release on a full blink. For an existing directed performance, supply `poseAt(seconds)` in place of the built-in beat reader.

For a group, create one `ensemble` with all actors. Use their keys in `attention` to look at moving partners. Each cue needs a strictly increasing time and a target that exists when the ensemble is created. Update moving props, camera marks and seat transforms before calling `act`. The ensemble evaluates the torsos and heads first. It then solves both eyes against the current positions of the listeners. A motion can therefore be sought or sampled backwards without replaying earlier frames.

For the seated wardrobe, pass `seated: true` to `performer` and load a matching `bodyTrack(actor, {take, palms, grip})`. Supply the result as `track.motion` for automatic torso and hand sampling. A grip returns a number between zero and one. The optional preview camera can cull clothing completely outside the live view. Omit it from the offline pass. Dispose the motion before the actor. The [table scene](../sketches/js/film-hand-action.mjs) demonstrates the separate handoff to a standing performance. Its hand positions, chair and carried lamp are specific to the blocking. A new prop or a walk needs its own motion and contact work.

### Light

The studio and the cabin have different [fixture layouts](../sketches/js/film-cabin-light.mjs). The actor accepts up to eight world-space fixtures and a separate portable lamp. A fixture has a position, a tint, an intensity and an emitter radius. Optional focus and angle fields shape a beam. The filament field contributes small source reflections in the eye. Use the same physical fixtures to illuminate the set. The lamp position, power, star and page return are mutable. After updating placement and pose, call `shade` for each visible actor to refresh the shadow atlas. Release the actor when the scene closes. Props lent by the scene remain its responsibility.

## Compile another scene

Use Python with NumPy, SciPy and Pillow. Rebuilding from solved performances uses the local RigLogic library without starting the editor. The optional audio capture step uses the local Unreal Engine installation, its MetaHuman plug-in, the original per-actor topology and the project’s C++20 RigLogic adapter. `UE_ENGINE` and `CREW_HEAD_DNA` select the engine directory and the corresponding head rig. The default is the installed 5.9 engine on this Mac. Keep the engine version, rig definition and fitted vertex order together. A previously compiled take plays without Unreal or Python.

### From solved controls

A solved take is one complete MetaHuman Animator recording in the format used by `film/assets/faces/expressions/`. There is a channel array for each active control, with separate left and right motion. The manifest specifies the new scene clock. A take path is relative to its manifest. This example reuses a single line with a different line number and start time. Choose a fresh output directory.

```sh
work=$(mktemp -d)
cp film/assets/faces/expressions/02.json "$work/performance.json"
cat > "$work/scene.json" <<'TAKE'
[{
  "actor": "mara",
  "n": 101,
  "start": 9.646,
  "take": "performance.json",
  "phones": "0SIL 45AE*0.83 273N 392D. 405D 548OUT 605SIL 669IN*0.63 990SIL 1082K. 1172K 1251UH*1.09 1329D. 1438DH 1454EY*1.22 1797OUT 1861SIL"
}]
TAKE
export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
nice -n 15 python3 -B sketches/tools/sets/faces/dialogue.py \
  --manifest "$work/scene.json" --banks "$work/banks" --dest "$work/heads" --package
nice -n 15 node sketches/tools/crew-recast.mjs "$work/heads" mara live
nice -n 15 node sketches/tools/crew-recast.mjs "$work/heads" mara master
```

Each phonetic marker starts with a millisecond offset from the isolated recording. Preserve the marker string from the matching voice take. It can be omitted when unavailable. In that case the timed speech remains, but the explicit contact corrections cannot follow individual consonants. Line numbers are unique integers. Repeating a line only needs an additional row with a new number and time. Simultaneous speakers have independent tracks. Avoid overlapping utterances for the same mouth.

**Keep each compiled package together.** Its `dialogue.json` coefficients refer to the deformation basis in its own actor files. Every new solve can change the basis. For distribution, give the complete `heads/` directory a distinct URL and supply that folder to `library`. The shared textures for hair and clothes stay in their own folders. The package contains pose data and facial textures. The scene still owns the recording, audio clock and subtitles. The recast check supplies the files privately to its own browser without modifying the film.

### Rebuild the existing film

The approved expression files are the source for this step. A complete private rebuild from them uses the same flags as above with no manifest. To refresh only the runtime from the existing native banks, add `--assemble-only` and point `--banks` to `film/assets/faces`.

```sh
work=$(mktemp -d)
export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
nice -n 15 python3 -B sketches/tools/sets/faces/dialogue.py \
  --rank 80 --gain .503 --banks "$work/banks" --dest "$work/heads" --package
```

A change to face geometry can affect other layers. Check the attachment points of hair, eye equipment and collar, the neutral visibility field, both projections, the line solves and native shapes. After installing a matched package in `sketches/assets/clip5/faces/`, run `python3 -B sketches/tools/sets/complexion/reflectance.py` to refresh the fitted light fields. A new performance, seat or camera also needs a new Blender movement export and new film frames.

## Verification

```sh
nice -n 15 node --test sketches/tools/crew.test.mjs sketches/tools/wardrobe.test.mjs
nice -n 15 python3 -B -m unittest discover -s sketches/tools/sets/faces -p 'test_*.py'
```

The 35 spoken takes in the first calibration pass contain 4,250 original samples and 4,810 after padding. The compiler evaluates the facial rig and compresses each performer’s speech shapes separately. The following measurements describe the error introduced by compression in that pass. Recheck after changing the take or the head geometry. They cannot establish resemblance to a painting or the emotional quality of a performance.

| Actor | Lines | Source frames | Root mean square error in mm | Largest vertex error in mm | Largest gap error in mm |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sophia | 10 | 1,361 | 0.00605 | 0.243 | 0.055 |
| Mara | 7 | 1,002 | 0.00605 | 0.249 | 0.040 |
| Malik | 9 | 965 | 0.00572 | 0.367 | 0.035 |
| Captain | 9 | 922 | 0.00554 | 0.168 | 0.046 |

The film test checks B, M and P contacts on the 24 fps time base. An additional geometric review at the centres of 30 F or V sounds and 52 dental fricatives found no intersections in 1,080 sampled lip and tooth sections and 416 tongue and incisor sections. The samples cover specific consonants only. Inspect the lit motion between them as well. At 17.750 s Malik rounds the vowel in “universe” before his lower lip rises to his teeth at 17.917 s. At 22.375 s Sophia’s tongue briefly comes into view on “three.” For the final lamp movement check both sides of 684.326 s, including a reverse seek. Keep this cast in Clip 5 until the art and motion are approved for other films.
