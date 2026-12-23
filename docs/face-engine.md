# Fitting and animating a Stargazer face

The source of each identity is an editable neutral MetaHuman in Unreal Editor 5.9. Each shot has a calibrated camera and a portrait. The browser projects the indexed outer skin into that camera, fits the lid and lip loops to the portrait and builds three curved hair meshes against the skull. The portrait supplies the colour of each part. Head turns stay close to that view. A reverse shot needs its own portrait and calibration.

## Where surfaces meet

The cabin behind a person is its own still layer and never moves. The torso in front of it is a mesh that rises with `breath` and shifts with `lean`. One rule places every surface: the vertex shader computes where the chest would carry a point (`torsoTravel`) and where the skull would carry it, then blends the two by the weight with which the point follows the head. The torso follows the chest alone, the face and hair follow the skull, and the nape lies in between, so it rises with the collar. The motion fades to nothing at the edge of the portrait. `chestRise` and `headCarry` in `pose-units.mjs` set how far the chest rises and how much of that reaches the head.

A head turns on two joints. `skullJoints` in `pose-units.mjs` places them in millimetres of the skull, on its midline, with y down and z forward: the atlas under the skull and the middle of the lower neck. Every person uses the same numbers, because `portraitModel` maps them through the fitted camera of each portrait. The lower neck takes `neckShare` of every turn, nod and tilt and carries the head with it. The rest happens on the atlas. The throat is part of the torso mesh and follows the lower neck fully at the jaw and not at all at `collar`, the height in the profile where the clothes begin.

A shoulder moves by a fraction of a pixel per frame, so its outline has to blend. The torso takes its coverage from its own layer of the material map, filtered to about one pixel. In the film portrait the fade at the bottom and sides belongs to the frame. The cloth moves through it.

The torso owns the visible throat. At bind time, `skeleton.mjs` excludes the lower neck of the exported bust from the head triangles. The jaw can now rotate in front of the throat. Both cameras reject the reverse side of the skin because it would show a second copy of the face from the same photograph. Under the far jaw, skin that faced away in the photograph can turn towards the lens. The shader drops it there when it would show the photograph mirrored. Do not extend that test to the lids or the lips: their skin folds as it moves, and the background would show through.

The renderer draws the cabin and the torso first, then the head and attachments. Mara’s microphone has its own geometry fixed to the earcup. The skin behind it follows the mandible. The last pass draws hair with premultiplied alpha and depth testing. The fringe, crown and nape have separate triangles with matching positions and motion weights along their joins. Keep skin under the roots for the small relative motion of the brow and hair. The hair takes its depth from the skin it grows from, so that both turn as one. `portraitModel` first moves the far cheek and temple a little outside the photographed outline and then has the hair built on the finished skin, through the `shape` argument of `geometry(compact, shape)`.

When a part moves, the original background can reveal another image of it. Trace the occluding part in `crew-silhouettes.mjs` for portraits or `receiver-surfaces.mjs` for the wide shots. Include a margin for the texture filter. At upload time `borders.mjs` locates visible material to fill exposed areas. The throat takes its colour only from below the jaw. Where a slanted edge leaves nothing below a point, it shares the source of the point beside it. Other parts use the nearest visible border. Filter colour after choosing a source texel because averaging offsets across a narrow obstruction can sample the obstruction itself. On the moving torso and in the wide shots, blend the colours that the four nearest texels borrow (`texelsAround` in `borders.mjs`). In the wide shots the hair has its own sources, because it continues behind the headset.

## The two large figures

Minho in `signal` and Mara in `blackout` fill half of the picture. They use the same heads and add a body, a hand and a headset.

**The room.** Behind a large figure stands the room without that figure, `signal-empty.webp` or `blackout-empty.webp`. `scripts/empty-voidbound-rooms.py` derives both from the photographs and the outlines in `receiver-surfaces.mjs`. Run it again after you change an outline. Because the room is known, the hair needs no exact outline. `hair` marks the dense hair and `strays` the area in which single strands stand away from it. There the shader takes the empty room away from the photograph, and what is left is hair. Keep `strays` off the face and off the body. `hairline` is the part of the dense outline that lies on the person: the hair stays solid along it, while it thins out towards the room. `cheek` is the edge of a far cheek that hides hair behind it, and `cheekEdge` in `receiver-geometry.mjs` says how deep that edge lies, so that hair and cheek turn as one. `shaded` marks a place on the body in deep shadow, where the bright edges around it must not fill in.

**The rig.** `receiver-rig.mjs` turns a pose into bones. The head turns on the same two joints as in the portraits, and the headset belongs to the skull, so give it the depth of the ear in `receiver-geometry.mjs`: a headset that lies too far in front swings past the hair beside it. Minho's hand hangs free and follows. Mara leans on one straight arm, whose palm never moves, and holds the boom of the headset with the other. The raised arm goes along with the headset as a whole, a little later, with a free elbow behind the console. Between two fixed ends a forearm has to tilt towards the camera and back, and in the picture that looks as if it stretched. `front` in `receiver-surfaces.mjs` names what stands before a figure, so that a sleeve can slide behind it.

**The acting.** A pose names angles against the body in radians (`nod`, `turn`, `tilt`), the trunk (`lean`, `twist`, `sway`), `sink` for the shoulders in pixels and `breath`. `engineer-report.mjs` holds what Mara does, tied to her words. Give a mark the moment at which she decides to move, not the one at which she arrives. `attitudes.mjs` lets the head take it up softly and the trunk follow later. Eyes leap by themselves (`eye-motion.mjs`), so put a look a little before the attitude it belongs to. Minho's cues stay in `receiver-actor.mjs`.

**The engine bay.** `engine-bay.mjs` draws the room around Mara. What never changes is painted once at the size of the film: the room and the console (`bay-room.mjs`) and the view through the window (`bay-window.mjs`), which is the planet of the bridge. Every frame adds the lamps, a thin haze (`bay-air.mjs`, computed small), the smoke (`bay-smoke.mjs`) and the sparks (`bay-sparks.mjs`). The smoke is one plume from a real simulation, a loop of 64 small pictures that `scripts/bake-voidbound-smoke.py` writes into `smoke.webp`. Each picture holds the light from the left, the light from the right and how much the smoke hides, so the plumes take the colours of the deck, the alarm and the sparks at every moment. `bay-light.mjs` says when the lamps breathe and when the torn cable spits. The room, the smoke, the cable and Mara all read it, so change the light only there. Outside the window the star goes on counting (`count` in `narrative.mjs`), so the view is painted twice, in full light and at the deepest point of a dim. Two people talk in front of it, so the dims are slow and faint there (`windowDepth` in `bay-light.mjs`), and the room keeps its own light.

## Eyelids that close over a painted eye

Young Sophia’s close-up uses `js/face-engine/lids.mjs`. Her upper lid is a stiff surface of its own that turns about the axis through the two corners of the eye. Trace four lines of the open eye from the inner to the outer corner: the fold, the roots of the lashes, the wet edge of the lid and the edge of the lower lid. `bindLid` takes them with the angles at which they stand in the portrait. `lidShell` gives the grid of the lid, including the skin that was folded away, `turned` moves a point of it, and `growLash` grows a lash that turns along. Her lines are in `young-sophia-eyes.mjs`.

The lid needs skin that the portrait never shows. `ridge-lid-skin.mjs` splits each painted eye into two layers: the skin that covers it, and in front of that skin what the painter saw there. One over the other gives the painting again, so an open eye is the painted one. Keep these rules when you change it:

- Light and colour belong to the place on the face. The lid reads them where it is at the moment, and only the grain of the skin rides on it. A lid that carries its own light shows as a patch.
- Whatever you add to the light of a shut lid has to fade out before its border, in value and in slope.
- The painted lash line and lashes turn with the lid while a picture of them still looks right. Drawn lashes take over when the lid is about half shut.
- The painting begins again along the edge of the lower lid in a soft passage, never in a step from pixel to pixel. It sinks at the inner corners, so the line of the shut eye thins out there. At the outer corner of her near eye the painted shadow carries it on.
- A shut lid ends a little below the edge of the lower one. If it only touched it, the eye would show in between.
- The brow has no part in a blink.

Her mouth follows the same idea. `ridge-teeth.mjs` keeps the painted teeth without the shadow of the lip, and continues them only where the lip can uncover more. The shader reads that shadow from the painting at the place that the lip has come from, so it moves with the lip while the teeth stay in the skull. With her lips as painted, the mouth is the painted one.

All moments of her acting are in `ridge-acting.mjs`, those of the head, the breath and the stance included. `ridge-life.mjs` adds the small movements that nobody writes down. Both run on `settled`, a clock that comes to rest at 13.3 s, because the next shot fades in over the star in her far eye. `ridge-aim.mjs` works out where that light lies on the screen and aims the lens so that it stays on the star. If you change her pose, the lens follows by itself.

The star counts from the first second. `count.mjs` gives its light for the hill, her eyes, the Earth and the start page alike, so no picture may keep dims of its own. The start page builds the portraits and opens the audio before its star begins to count, because both stop the page for a moment. `carryOver` leads that count over into the film.

## Eyes that look elsewhere than in the painting

A portrait shows one gaze. `eye-layers.mjs` takes each painted eye apart when its face is first drawn, and `eyeball` in `eyes.mjs` puts it together again for any gaze as `light * ball + glass`. `light` is how plain white would look at each place between the lids, and it stays with the lids. `ball` is the share of that light which the eyeball gives back, and it turns with the gaze. `glass` holds the reflections on the cornea, which move 0.78 times as far as the iris. An eye that looks where the painter had it shows the painting. Keep these rules when you change it:

- The painter’s colours come first. The iris is read ring by ring, below the reflections and above the lower lid, and each ring continues where a lid or a light hides it. The white under the old iris passes from the painted white on its left to that on its right. It begins on the ring where the painted white is brightest, because the blur of the rim further in would leave an arc. Where the ball soon turns away into a corner, that crest makes a bright, even slab: enter a ring further out for that eye in `whiteJoins`. The new white is then brightest in the middle and falls towards the corner. Go out only as far as the painted white beside the iris keeps its look.
- Shade belongs to the lids. The shader reads it at the place where a point lay while the eye was open. The iris has its own light in the alpha channel, because the cornea mirrors the lashes and is dark under the upper lid even where the white is bright.
- New white needs the grain of the painted white. Look at it with five times the local contrast, at rest, to the camera and to both sides: no arc, no seam and no smooth patch.
- `paintedRims` says where the painter drew each iris. The gaze turns around the centre in `irises`, so a better rim never changes where somebody looks.
- Take the size of a pixel from `footprint`. A derivative inside the branch for the eye differs from one draw to the next.

The large figures have no layers. `cornea` separates the same parts at every pixel.

## Add a character

1. Give the person one stable key and one Unreal asset name. Add the name to `scripts/voidbound-metahuman/sculpts.json`. Each group of Creator landmark indices takes three offsets in millimetres, positive outwards, forwards and up. Use each landmark once. Match the person's jaw, eyes, cheek width, nose and mouth to the reference. Treat the hidden profile as an estimate.
2. Add the key to `CAST` and a primary view with the same key to `CAMERAS` in `scripts/fit-voidbound-heads.py`. Add a separate camera for each additional angle. Supply square portraits or square crops of a sheet under `assets/voidbound/`. Use the same person key for every angle of that head.
3. Rebuild the heads locally as described below. In `js/voidbound/portrait-heads.mjs`, enter the hair bounds as left, top, right and bottom in the capture camera. Set `ear` to the horizontal split below the crown and `part` to the vertical split between the nape and fringe. Set `reverse` for a view with the nape on the right. The compact renderer uses the same skull with fewer hair and lip subdivisions.
4. Supply a measured profile in `js/voidbound/crew-geometry.mjs`. The portrait square is 724 units across, with its origin at the upper left and positive depth towards the lens. Enter skin, skull, outline and jaw rows as ordered triples of y, left x and right x. Enter each eye as x, upper lid y and lower lid y. Enter the centre and the two radii of each iris as painted in `paintedRims`, to about a third of a unit, because the eye is cut out along them. Trace the closed lip seam from left to right. Check the jaw pivot, lip corners, iris radii and reflections at full resolution. Include a cutout in `crew-silhouettes.mjs` for an overlay.
5. Give the person `marks` in `js/voidbound/poses.mjs`: where they find the viewer and the people and things they talk about. `lens` is the look straight at the camera. First turn the head and lower the chin (`turn`, `nod`), and lean the crown to the viewer's side (a negative `incline`), then find the gaze: `node scripts/measure-voidbound-lens.mjs http://127.0.0.1:4000 <person> <picture.jpg> turn=-.3 nod=.28 incline=-.7` draws a grid of gazes. Choose the cell in which both irises point at you at film size while the lids stay open.
6. Run the geometry and browser checks. Inspect the person's actual words, including a closed consonant, a rounded vowel and a blink. Check occlusion at any microphone, hand and hair crossing the brow. Bake the reduced-motion portrait with `node scripts/render-voidbound-portraits.mjs http://127.0.0.1:4351` against the local build after registering the new portrait with that script.

## Local build

Use a local MediaPipe Face Landmarker task file and two empty 5.9 projects with MetaHuman, MetaHumanCharacter, PythonScriptPlugin and EditorScriptingUtilities enabled. Set `UE` to UnrealEditor-Cmd, `BASE` and `FINAL` to the project directories, `TASK` to the task file and `TARGETS` to a working directory for the fitted targets. Use absolute paths. The exporter needs an editor session with a Content Browser. It refuses to overwrite existing characters or geometry.

Run from the repository root. The first pass moves Creator landmarks, the second conforms the neutral geometry to measured proportions. The last command registers all cameras and packs the shared topology for playback.

```sh
SCULPT="$PWD/scripts/voidbound-metahuman/sculpt.py"
"$UE" "$BASE/Stargazer.uproject" -ExecutePythonScript="$SCULPT" -nullrhi -unattended -nosound -NoSplash -RenderOffscreen
uv run scripts/fit-voidbound-heads.py "$TASK" "$BASE/Saved/Heads" --targets "$TARGETS"
STARGAZER_TARGETS="$TARGETS" "$UE" "$FINAL/Stargazer.uproject" -ExecutePythonScript="$SCULPT" -nullrhi -unattended -nosound -NoSplash -RenderOffscreen
uv run scripts/fit-voidbound-heads.py "$TASK" "$FINAL/Saved/Heads"
```

For a camera-only edit, run just the last command against the existing exports or the archive's `SourceArt/Heads`. Use `--output` to compare a candidate with `js/voidbound/head-data.mjs`. The packer expects Creator 5.9 LOD0 vertex ordering, 33,845 vertices and 79 landmarks. Review the topology filters and the landmark map before switching Creator versions.

## Runtime contract

Import from `js/face-engine/index.mjs`. The host owns the animation clock, scene, camera choice, recorded lines, canvas size and still fallback.

- `bindHead(data, view, fit, margins, sculpt)` binds a camera to its person. Supply the hair fit and the three ordered loops from `head-loops.mjs`. The optional sculpt function edits a neutral point once per identity. Call `geometry(compact, shape)` to obtain the projected vertices, indices and hair layers. The optional `shape` function moves the projected points before the hair is built on them. Treat the shared vertex and index arrays as read-only. Positions are in millimetres with y down and z towards the camera. The packed coordinates have a 0.01 mm step.
- `defineFace({ model, ...measurements })` validates one portrait profile. Assign its zero-based column in a horizontal strip of square portraits. Reuse the profile across frames.
- `solvedPose(track, seconds)` samples a take in seconds from the beginning of that line. Keep the track object stable so the channel filters run once. The source keys retain their recorded rate. The interpolator evaluates them at the displayed frame time.
- `mandible` moves the jaw, chin and lower teeth. `jaw` means visible lip aperture. A lip seal can set aperture to zero while the jaw stays lowered. `raise` and `depress` move the two margins independently. These controls and `blink` run from 0 to 1. Use signed values between −1 and 1 for smile, brow, inner brow, arch, tilt, squint and gaze. Positive squint narrows the eye. Give gaze in cabin space, as if the head did not move: the engine undoes the turn and nod of the head by their exact angle.
- `createFaceRenderer(gl, image, { masks, compact, detailURL, features, headroom })` accepts WebGL2 and a decoded image. Pass one silhouette per column in `masks` for a transparent overlay. For a portrait with its background, supply the silhouettes on the face profile. Set `headroom` in camera units to clear the crown. Call the returned function as `draw(face, pose, light, radio)`. It applies `expressivePose` once, including the person's cheek and brow response. Pass unprocessed controls to draw. For an isolated portrait, light can supply direction, key and fill.
- Keep a still visible if the context or renderer is unavailable. Recreate the renderer after context restoration. Call `draw.dispose()` when retiring a renderer.

## Facial textures

The optional `features` atlas stores fine hair, brows, lashes and lip lines in the neutral pose. A value of 128 leaves the portrait unchanged. Each camera has a 1024-pixel square tile, or 512 pixels on compact devices. The shader samples the original skin coordinates so detail follows the face during speech. The full renderer also uses `detailURL` for skin, lips and irises.

For a new view, set its origin and square size in `js/voidbound/feature-atlas.mjs`. Measure the hair regions and brow contours in that camera's own coordinates in `scripts/voidbound-textures/`. Check the hairline, brow lift, blink and lip seal in motion before refreshing the stills. Run the generators from the checkout with Node 22, Playwright Chromium and a local preview serving this checkout.

```sh
node scripts/render-voidbound-features.mjs
node scripts/render-voidbound-portraits.mjs http://127.0.0.1:4351
node scripts/render-voidbound-stills.mjs http://127.0.0.1:4351 signal blackout
node scripts/export-voidbound-hair.mjs /path/to/SourceArt/Hair
```

The last command is optional. It exports the experimental groom in `js/voidbound/head-model.mjs` for a 3D editor. The browser uses only the three textured meshes from `portrait-heads.mjs`. For the editor export, use sRGB for base colour and linear sampling for roughness and height. Connect the height map to a low-strength bump input. The camera atlas belongs to the browser views and cannot wrap around a whole head.

## Direct a performance

Run `node scripts/tools/voidbound-audition/serve.mjs` from the repository root and open [the local editor](http://127.0.0.1:4386/). It starts muted. Select an interview, bridge or opening line. Scrub to a word, choose **Add cue** for a new expression, then choose **Inspect expression**. Try changing Mara’s reaction on “never” in `drill` while listening to the same line. Cues can overlap. The editor shows the speaker in isolation, including for shots with a hand or a headset in the foreground. Each recording keeps its draft in memory until reload.

Use **Copy settings** to add or replace the value for that recording. An interview or bridge recording has its settings in `js/voidbound/delivery-cues.mjs`. A line of the film has them in its notes in `js/voidbound/film-score.mjs`, as `cues` and `speech`. Reload to play the saved version. The local server only reads files. Opening clips use a scene ID and zero-based line number. Interview clips use the recording ID. The editor converts a word-based `until` to the current hold length in seconds. Keep the word in the source if the end should move with a future retake.

```js
drill: {
  speech: { jaw: 1.14, lips: 1.04, lead: 0 },
  cues: [
    { at: 'never', emotion: 'regret', intensity: .74, offset: -.12,
      attack: .39, hold: .7, release: .62 },
    { at: 'fails', emotion: 'resolve', intensity: .45, offset: -.28 },
  ],
},
```

- All times are seconds relative to the start of the recording or individual film line. A word uses its aligned start. A negative offset anticipates it. After the rise (`attack`), the expression holds for `hold` seconds, for good with `Infinity`, or until the optional `until` word or time. The release eases back to the underlying performance. Attack and release take at least 0.04 seconds each.
- Choose `interest`, `joy`, `concern`, `alarm`, `regret`, `relief`, `resolve`, `affection`, `longing`, `strain` or `hope`. An object can instead specify signed targets from −1 to 1 for `brow`, `inner`, `arch`, `tilt`, `squint`, `smile`, `asymmetry`, `nod`, `incline` and `lean`. Lip pressure (`press`) runs from 0 to 1. Cue intensity and overall intensity each run from 0 to 1. Overlapping targets blend separately for each control, leaving the speech articulators, gaze and blinks independent.
- Adjust jaw and lip gains between 0.7 and 1.3. A gain of 1 keeps the original range. Both endpoints stay fixed so a closed consonant stays closed. Positive `lead` advances speech relative to the audio by up to 0.08 seconds. Negative values delay it by up to the same amount.

For live preview, compile `auditionLine(person, clip, duration, track, settings)` from `js/voidbound/delivery.mjs` when the settings change. Call the returned sampler with `audio.currentTime` and pass that pose to the renderer. For the film, use `portraitCuts(shot, tracks, overrides)` and `performanceAt(shot, cut, sceneSeconds)` to retain gaze and breathing across lines. Both `portraitCuts` and `createPerformance(stage, meter, tracks, overrides)` accept an optional map of clip IDs to settings as a plain object.

A line of the film can also have a `mood`, an emotion with its level from 0 to 1. It is on the face from before the first word. Where a cue moves the same control, the face shows the average of both, weighted by their levels, so a warm mood takes away part of a sad cue. Give such a cue more, or the control a cue of its own. With `end:'hold'` the mood and the last cue stay up to the cut, whatever `hold` says. With `'ease'` the mood leaves in the 0.9 seconds after the last cue. `stress`, 0 to 1, is how much of an emergency it is: it sets the tension of the breath, and above 0.5 the eyes hurry from one point of a display to the next.

Where a line looks is in its `looks`. `toward('pilot')` finds the place in the speaker's `marks`, and `toward('pilot', alarm)` brings the expression of another pose along. Somebody who tells the viewer something for more than four seconds looks away now and then to think. Use `toward('lens')` for words said straight to whoever watches: nobody looks away there, the eyes only go from one eye of the viewer to the other, and the head stays turned to them with every new phrase. `stay` keeps the eyes with the listener for a phrase that matters, without turning the head. When the eyes go to a thing on one word and a later word names it at the same place, half of the later expression comes up as soon as the eyes land. In `blocking`, a step with only `gazeX` and `gazeY` is a glance: the head and the face stay as they are.

Outside Stargazer, import `createEmotionTrack({words, cues, intensity, mood, end})` and `createSpeechTrack({track, duration, articulate, speech, preRoll})` from `js/face-engine/index.mjs`. Both return samplers taking seconds and an optional base pose. Supply word starts in seconds. An absent word skips that cue and appears in the emotion sampler’s `missing` list. The optional `articulate(seconds, solve)` callback receives the sampled mouth or a nullish value and returns the complete set of mouth controls. It can supply phoneme contacts when no solve is available. A loud voice makes the solver hold the brows up for a whole take. That level is taken away, so brows and lids only play around the feeling you give. `createBodyTrack({seed, period, phrases, beats, follow, nods, energy, tension})` from the same file returns a sampler for the breath and the small movements of the head and chest, driven by the phrases and stressed words of a speaker or by the speaker a listener follows. Its `pitch`, `yaw` and `roll` are radians, so divide them by `headRadians` before adding them to a pose, while `lean` and `brow` are pose units already. `tension`, 0 to 1, makes the breath quick, high and shallow. `createHeldFeeling({seed, changes, beats, phrases, holdFrom})` turns the levels of a performance into curves. Its sampler takes seconds, the pose and optionally the pose a moment before. A feeling that is held for two or three seconds eases to about two thirds, brows first and mouth last. A new expression brings all of it back, a stressed word half, and from `holdFrom` on it returns to full strength within a second. On top the brows, lids, smile and resting lips move by a few hundredths in slow waves, so a held face never stands still. Sample emotion first, let the held feeling shape it, then add the body, and pass the result into speech.

Use `arrived`, `stroke` and `followed` from the same file for a movement that code generates, such as a nod or a change of place, so that it starts softly and eases into its end. `arrived(x)` is the share of a step that has arrived `x` time constants after the command: it is fastest at `x = 3`, with .224 of the step per time constant, and has settled at about `x = 10`; `stroke(u, rise, fall)` goes there and back, and `followed(command, seconds, pace)` gives the same response to a command that changes all the time, at the price of ten calls of `command`. Authored poses keep their own eases.

For somebody who follows a series of events without a word, a signal they count for instance, add `watchBeats({beats, seed, build})` to the pose: about two of three events get a small answer (the lips begin to form the number, the lower lids tighten, or the chin dips), the face draws together over the last share `build`, and the lips part when it is over. Give `heldBreath(beats)` to `createBodyTrack` as one of its `holds`, the stretches in which the breath stands still. In the film `before:{follows:'count'}` in the score does all of this.

Between two phrases `createRestingMouth({phrases, start, end, shapeAt, draws})` completes the spoken mouth: the jaw and the corners let go more slowly than the lips, the lips rest a little apart or lightly pressed, and a breath before the next sound parts them. Silences under 0.36 s stay as the recording has them. Give each phrase as `{from, to, sealed, seed}`: `sealed` if its first sound closes the lips (M, B, P), so that no breath opens them, and a `seed` that belongs to the recording. `draws` picks which silences rest open and which breaths go through the nose. Lips only press together in a silence of at least a second. A take with a `start` or an `end` has closed lips there. The film leaves both out, because the face stays on screen. For somebody who only listens, add `createSilentLips(seed)` to `press`.

Use `arrived`, `stroke` and `followed` from the same file for a movement that code generates, such as a nod or a change of place, so that it starts softly and eases into its end. `arrived(x)` is the share of a step that has arrived `x` time constants after the command: it is fastest at `x = 3`, with .224 of the step per time constant, and has settled at about `x = 10`; `stroke(u, rise, fall)` goes there and back, and `followed(command, seconds, pace)` gives the same response to a command that changes all the time, at the price of ten calls of `command`. Use `followed` only for a command that changes smoothly, and `arrived` for one that jumps. Authored poses keep their own eases.

Use `arrived`, `stroke` and `followed` from the same file for a movement that code generates, such as a nod or a change of place, so that it starts softly and eases into its end. `arrived(x)` is the share of a step that has arrived `x` time constants after the command: it is fastest at `x = 3`, with .224 of the step per time constant, and has settled at about `x = 10`; `stroke(u, rise, fall)` goes there and back, and `followed(command, seconds, pace)` gives the same response to a command that changes all the time, at the price of ten calls of `command`. Authored poses keep their own eases.

## Verification

```sh
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/voidbound*.test.js
npx playwright test tests/voidbound-heads.spec.js tests/voidbound-faces.spec.js tests/voidbound-receiver.spec.js tests/voidbound-ridge-face.spec.js tests/voidbound-ridge-life.spec.js --project=chromium
```

The calibration checks isolate one action at a time, following [Epic's likeness calibration poses](https://dev.epicgames.com/documentation/en-us/metahuman/expressions-for-likeness-calibration). The browser uses its own real-time deformation and shading. The editable Unreal project contains the neutral characters and exported heads. It does not include a cloud-generated rig, texture download or native Unreal strand groom.
