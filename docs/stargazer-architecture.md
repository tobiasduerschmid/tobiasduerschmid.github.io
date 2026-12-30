# Stargazer architecture

The game runs at `/games/stargazer/`. The older name, Voidbound, survives in source, assets and tests. Module paths below are relative to [js/voidbound/](../js/voidbound/) unless otherwise indicated.

- For navigation, start at [the game page](../games/stargazer/index.html) and [game.mjs](../js/voidbound/game.mjs).
- For lesson content, find the exercise in [exercise-registry.mjs](../js/voidbound/exercise-registry.mjs).
- For a board interaction, start with the `ctx` contract in [board-view.mjs](../js/voidbound/board-view.mjs).

## Trace a visit

1. The page supplies the bridge, dialogs, print container and `css/voidbound*.css` stylesheets. `game.mjs` connects sound, motion, the library, exercise flow, ship log, bridge and film player. It paints the bridge before dispatching the address in `begin()`.
2. [voyage-address.mjs](../js/voidbound/voyage-address.mjs) parses a mission first, then a clip, then the bridge. The game decides whether that destination is available. `restoreFinished()` starts even when the opening plays. Explicit destinations wait for restoration.
3. [bridge-story.mjs](../js/voidbound/bridge-story.mjs) selects the scene. `sceneAt()` combines the registered exercise with the station and readings in `voyage.mjs`, reusing the last set for the fifth exercise. A content-level `bridge` supplies the replacement speaker and dialogue. `bridge-view.mjs` renders transmissions, readings, stations, the next task and menus. Continue calls `flow.open()`.
4. [exercise-flow.mjs](../js/voidbound/exercise-flow.mjs) loads the selected workspace and full exercise entry in parallel. It rechecks the exercise ID after the imports return. Opening the handbook from the library can also trigger this load. Closing the room keeps the exercise session. Changing exercises or restarting disposes the workspace.

| Address after `/games/stargazer/` | Destination |
| --- | --- |
| Empty query | Intro with Play and Skip controls |
| `?screen=bridge` | Bridge at the current mission or the ending |
| `?mission=dead-air&phase=design&view=deployment` | Current exercise, optionally with a board phase and earned view. Here `deployment` maps to Studio’s `deployment-diagram`. |
| `?clip=dead-air`, `?clip=new-instrument`, `?clip=keep-watching` or `?clip=last-light` | Covered film after that exercise. The first ends at the bridge arrival. The others open the current exercise if one remains. |
| `?clip=all` | Opening and every registered story film in order, then the bridge |

An unknown clip or a mission other than the current unfinished one falls back to the intro. A board ignores an unknown phase and uses its usual view when a requested view is unavailable. `showPlace()` preserves other query parameters and the hash. It replaces the current history entry unless the transition passes `{ step: true }`, as when leaving the intro for the bridge. On `popstate`, returning to the bridge with an open film skips it. Other history moves reload the address.

## Save, finish and resume

[createVoyageSession](../js/voidbound/voyage-session.mjs) owns the in-memory voyage, current content and live interview. Read `getState()` for the voyage, the exercise’s products and a view of pins, heard lines and pending work. Read it again after a change because answering a check-in can replace the voyage object. Use the flow’s `change` and `refresh` hooks to save and redraw. Recording a reveal only needs a save. Changing guide settings refreshes the guide.

- [voyage-save.mjs](../js/voidbound/voyage-save.mjs) stores version 2 under `localStorage['stargazer-voyage']`. Products and interview snapshots are keyed by exercise ID. The voyage also carries the handbook, quality sheet, console and guide state, check-ins and earlier decisions called in. Version 1 migrates named answers to keyed maps and derives finished IDs from check-ins. Older saves gain missing slots. Unreadable data or an unsupported version starts an empty voyage. If storage is blocked or full, play continues in memory.
- **A film visit has a separate return position.** `visitAfter(id)` can bind the next unfinished exercise after an unfinished mission. `forSave()` snapshots the active interview and preserves the original saved `current`, even after completing work during the visit. Replaying a finished exercise’s film leaves the binding alone. Reset clears the temporary return position too.
- **Build the log before saving completion.** The session records the ID and its `checkInsOnFinish` once. Only the first completion starts the handoff. The flow awaits `entry()` because `session.logEntry()` uses that exercise’s quotes and notes and updates the quality sheet. [refreshedSheet()](../js/voidbound/called-in.mjs) refreshes previously seen consequences. [appendEntries()](../js/voidbound/quality-sheet.mjs) adds missing measurements, including those from boards that finish outside the shared Decide form. The flow then saves and calls `finish()` in `game.mjs`.
- **Advancement skips finished exercises.** The game updates the deployments and calls `flow.advance()`, which stops at the end of the registry. When there is a successor, the flow saves the outgoing interview, disposes the workspace and saves the new binding. A registered film takes precedence over passages.
- **The log follows registry order.** Each deployment occupies its own `missionIndex`, even when a film visit leaves a gap. `restoredMissions()` stops at the first unfinished exercise. `updateDeployments()` loads missing entries in that consecutive prefix at startup and whenever a completion closes a gap. For example, if the player finishes A New Instrument Before Dawn first, a reload still opens Dead Air. Finishing Dead Air restores both decisions and takes the player to Keep Watching the Star.
- **Only recorded decisions count.** [ship-log.mjs](../js/voidbound/ship-log.mjs) uses `orderedDeployments()` for the count, exercise titles, debriefs, print view and Studio project versions. The runtime log also holds drill results and recovered station recordings for this visit. Drills and export tools load on demand. `voyageEnding()` uses the last deployment with a plan, currently Last Light. `passagesAfter()` considers docking only for the mission just completed. Restoring an earlier plan never plays its passage. Reunion requires both the end of the voyage and all station recordings.

At the end of the voyage, the interactive log opens with the warehouse scanner problem in `scannerDebrief()`, then the final check-ins. The printable log and the interactive log share the decision records. [studio.mjs](../js/voidbound/studio.mjs) exports one named version per recorded decision, in the same order.

Keep the save key and migration compatible when adding fields. The student’s interview voice uses a separate shared `sebook-interview-student-voice` cookie. Update the [storage inventory](../cookies.html) and [settings](../settings.html) as applicable when stored data or preferences change. Restart asks for confirmation before clearing the saved voyage, workspace, session, library and runtime log.

## Choose the exercise and workspace

The registry eagerly imports `exercises/<id>.mjs` for `content` and the interview `scenario`. Its `load()` imports `exercises/<id>-entry.mjs` on demand. Keep the simulator, instruments, ledgers and room code out of the opening bridge’s static imports. Restoring completed deployments can load entries before any room opens.

| Exercise and entry | Where to make a change | Browser scenario under `tests/` |
| --- | --- | --- |
| 1. [Dead Air](../js/voidbound/exercises/dead-air-entry.mjs) | Board. Change beats in `exercises/dead-air-board.mjs`, phase decisions in `exercises/dead-air-board-phases.mjs` and controls in `exercises/dead-air-board-play.mjs`. The board’s runs and measurements use Studio results. | `stargazer-exercise-1-studio.spec.js` |
| 2. [A New Instrument Before Dawn](../js/voidbound/exercises/new-instrument-entry.mjs) | Board. Follow `exercises/new-instrument-board-play.mjs` to the phase rules. `exercises/new-instrument-board-replay.mjs` and `exercises/new-instrument-board-judge.mjs` evaluate the pipeline. | `stargazer-new-instrument-board.spec.js` |
| 3. [Keep Watching the Star](../js/voidbound/exercises/keep-watching-entry.mjs) | Steps. `exercises/keep-watching-design.mjs` defines the connections. `measure-stream.mjs` reads guidance and archive behavior under a stall. | `stargazer-exercise-3.spec.js` |
| 4. [Last Light](../js/voidbound/exercises/last-light-entry.mjs) | Steps. `measure-frame.mjs` checks job deadlines. `exercises/last-light-frame.mjs` supplies buffer arithmetic. The log entry’s `plan` comes from `dockingPlan(controls)`. | `stargazer-exercise-4.spec.js` |
| 5. [The Builders’ Machine](../js/voidbound/exercises/builders-machine-entry.mjs) | Steps. `exercises/builders-machine-measure.mjs` simulates the shell outage in Studio and calls `measure-trace.mjs` for the twelve probes’ fixed clock trace. Keep that distinction in the readout. | `stargazer-exercise-5.spec.js` |

Both workspaces export `mountWorkspace()` and expose `room.open/refresh/close/shownStep`, `handbook`, optional guide updates, `noticeProgress()` and `dispose()`. [workspace-references.mjs](../js/voidbound/workspace-references.mjs) ties handbook and quality sheet listeners to the workspace’s abort signal. The step workspace can offer a handbook variation when all steps are done, before the bridge records completion.

Kite’s concept pictures register once per page. `concept-picture.mjs` reads [the picture data](../games/stargazer/concepts.json) and loads [the stage frame](../games/stargazer/concepts.html) when a picture opens. The parent panel owns its description and controls.

### Change a step or place

[exercise-workspace.mjs](../js/voidbound/exercise-workspace.mjs) uses `exercise-room.mjs` for the rail, active view and Continue. `exercise-loop.mjs` finds the first incomplete step using `done(products, view)` and uses `next(products, view)` for guidance. Listen waits for pending check-ins and earlier decisions. Decide waits for required predictions and a correct table answer where configured. Editing earlier work can lock later steps again.

1. Change the exercise’s data and predicates for Listen, Diagnose, Design, Decide or Guard. The shared renderers are `step-listen.mjs` through `step-guard.mjs`. Check `exercise-kinds.mjs` before choosing a card or plan type. Exercise-specific renderers go in `entry.views.card` and `entry.views.plan`.
2. Return a view with `dispose()` and optional `update()` and `missing()`. If Continue is premature, `missing()` supplies text and a focus target. Use `scaffold.mjs` for console reveal rules and `studio-console.mjs` for mission mode.
3. If `content.places` is supplied on this route, `place-view.mjs` maps the same five steps to ship locations. `place-services.mjs` connects talks, panels and the shared design session in `design-session.mjs`. When `content.board` is present, the flow selects the board workspace first.

### Change a board action

[board-workspace.mjs](../js/voidbound/board-workspace.mjs) adapts the saved `products.board` to `mountBoard()`. [board-model.mjs](../js/voidbound/board-model.mjs) describes the data contract. A phase contains ordered beats. Each beat has stops, identified in the save by `beatId/stopId`. [board-navigation.mjs](../js/voidbound/board-navigation.mjs) separates completion from the displayed position. On a forward path the first unfinished stop is current. After manual navigation, `place` remembers the phase and any stop being reread in each phase. Back leaves `done` intact.

1. Add the stop to the board data with stable IDs and Kite’s required `say` text. Both the task (`todo`) and the action (`act`) are optional. The default action is `next`, handled by `board-kite.mjs`. Keep the combined text before the action within `MAX_WORDS` (40). Declare any new stimulus, concept, view or follow-up it references. [board-acts.mjs](../js/voidbound/board-acts.mjs) dispatches `run`, `pick` and the exercise’s `entry.board.acts`, which can override either built-in.
2. Implement a custom renderer as `(area, stop, beat, finish, ctx, visit)`. Read `ctx.state()` and pass a function returning the next board state to `ctx.change()`. On `visit.revisited`, show the earlier result without undoing it. Use `finish()` for success at this stop. Reserve `ctx.finish()` for completion of the whole exercise.
3. Return a cleanup function for resources acquired by the renderer. Pass `visit.signal` to asynchronous work, including `ctx.studio.run(stimulus, visit.signal)`. Check it after awaits and before updating controls, playing results or writing progress. Leaving a stop aborts the visit, even if the phase stays mounted. The guarded `finish` cannot cancel a custom handler’s separate side effects.
4. For an instrument shared across stops, use `entry.board.onPhase(phaseId, ctx)`. [board-instruments.mjs](../js/voidbound/board-instruments.mjs) owns gauge mounting and disposal, the strip, ship signals, deck pages and skip controls. [board-dialogs.mjs](../js/voidbound/board-dialogs.mjs) owns conversations, voice controls, picture and record covers, and focus recovery. Keep the reading order of phases, Kite or crew, terminal and instruments.

### Trace a run and its evidence

[board-runs.mjs](../js/voidbound/board-runs.mjs) waits for `studio.ready()`, prepares the stimulus with `entry.board.prepare(entry.board.design(), stimulus)`, imports `analyzeArchitecture` and passes its result to `entry.board.read(result, model, stimulus)`. The fault belongs to this fresh run model. The editable design stays clean. Dead Air’s [run adapter](../js/voidbound/exercises/dead-air-board-runs.mjs) translates measurements to facts for the air strip. Its Design phase assesses edits through [dead-air-board-measure.mjs](../js/voidbound/exercises/dead-air-board-measure.mjs).

Built-in playback saves `runs[stimulus]` after the strip finishes, then completes the stop. Aborting during playback clears the interrupted replay. Submitting or skipping a guess locks both the diagram and the list. If playback fails, the status keeps the error while the player can edit the guess and retry. On a revisit only the replay is available.

[board-evidence.mjs](../js/voidbound/board-evidence.mjs) selects the last completed run with saved facts up to the displayed stop in that phase. A `null` result clears the strip and `undefined` leaves the exercise’s own display alone. When reopening the board, `evidenceOnReturn()` can fill an empty strip. For example, Dead Air’s `jump/run-jump` and `where/pick` share `rail-a`. The saved guess alone cannot reveal the lost parts. `where/pick` must have finished.

### Trace a Studio connection

- **Phase.** `mountBoard()` assembles `ctx` and owns the abort signal for this mount. When the player changes phase through manual navigation, the workspace disposes and remounts from saved state, then focuses Kite’s words. A visit can end earlier than the mount.
- **Frame.** [board-stage.mjs](../js/voidbound/board-stage.mjs) owns readiness, highlights, fitting, focus, text descriptions and input locking. `relock(given)` replaces the connection while retaining phase subscriptions and view choices. The outgoing connection releases its resize observer, listeners, refusal watcher, timers and scheduled frame work. [exercise-studio.mjs](../js/voidbound/exercise-studio.mjs) exposes `frame.studioExercise` to the embedded [Studio editor](../js/architecture-studio/editor.mjs). It ignores callbacks from disposed frames. Keep controls usable outside a locked frame on narrow screens.
- **View.** [board-views.mjs](../js/voidbound/board-views.mjs) offers views through the furthest beat reached. An earned address choice applies at the opening phase, beat and stop. Advancing during loading invalidates that request. Once connected, an explicit choice survives a reconnect or equivalent state copy until progress changes. Reveal earned mission steps before opening them. If Studio refuses a switch, keep the address and pressed key on the actual view.
- **Pipeline.** Exercise 2 supplies `entry.board.stage`. Its [stage adapter](../js/voidbound/exercises/new-instrument-board-studio-stage.mjs) embeds Studio itself. [new-instrument-board-studio.mjs](../js/voidbound/exercises/new-instrument-board-studio.mjs) translates designs and edits. The saved game state drives the diagram, including after undo or redo. The board uses its own replay, a paged deck and no air strip.

[Exercise 2’s replay](../js/voidbound/exercises/new-instrument-board-replay.mjs) merges the optical, heat and laser recordings with processor events and filter timers. Only consuming a reading advances its source. At equal times, recordings go first in source order, then each processor in number order (completion before crossing), then timers. A free processor takes a job directly only when its queue is empty. A filter can emit while older work is waiting. Check the report, processor waits and the deck’s event timeline together when changing this loop.

The [Studio embedding guide](architecture-studio.md#embed-the-studio-in-a-page) covers the shared interface. For simulator behavior, trace [analysis.ts](../js/architecture-studio/analysis.ts) into [simulator.ts](../js/architecture-studio/simulator.ts). `js/architecture-studio/analysis.mjs` is generated by `npm run build:architecture-studio`. Keep exercise-specific translations in the game’s adapters.

## Extend the voyage

Use the closest existing entry as a template. Add the content, scenario and lazy entry loader in registry order, keeping `number` one-based and `missionIndex` zero-based. Other shared modules should use the registry. A new exercise needs the common five-step contract even when its active workspace is a board. Check [contractProblems](../js/voidbound/exercise-contract.mjs) against all entries together.

- Keep option IDs in the same order in content and design. Each built option must be recognized as itself. Supply measurements, instrument readouts, Guard feedback, a log entry and `loadLedger()`. Check the handbook, console reveals, later check-ins and decisions called in by subsequent exercises.
- Walk each line in order with [student-ledger.mjs](../js/voidbound/student-ledger.mjs). Record what each line needs and adds, test the paths including skips, then play them with only that knowledge. Flag recorded lines needing a new take. Keep captions faithful to the audio.
- Check the new successor, bridge scene, restored log, ending and Studio export. Update the order assertions in [stargazer-shared.test.js](../scripts/tests/stargazer-shared.test.js) and the ending scenario in [voidbound.spec.js](../tests/voidbound.spec.js) when the roster changes.

## Interviews, films and recordings

### Crew interviews

`interviews.mjs` creates the live interview from `crew-dialogue.mjs` and the registered scenario. [interview-dialog.mjs](../js/voidbound/interview-dialog.mjs) places that session on `frame.voidboundInterview` and owns timeout, retry, exit, audio and focus. [The interview page](../games/stargazer/interview/index.html) loads `interview-frame.mjs`. A talk hosted by `place-crew-talk.mjs` supplies `place` on that channel so the frame uses `interview-place.mjs`.

### Films

[film-transitions.mjs](../js/voidbound/film-transitions.mjs) sends the opening, replay, linked clips, passages and full reel through one [story-film.mjs](../js/voidbound/story-film.mjs) player. Keep sound gated by the user’s choice, including direct links and skips. [story-films.mjs](../js/voidbound/story-films.mjs) maps exercise IDs to films. It combines `opening-film.mjs`, `dead-air-film.mjs` and the Cold Plates sequence with `passage-films.mjs` for separate passages. Trace timing through `story-reel.mjs`, `film-clock.mjs` and `film-sound.mjs`. Dialogue sets the playback clock. Keep captions and transcripts in `film-in-words.mjs` synchronized and preserve `film-stills.mjs` for reduced motion. Live pictures load separately through `clip-pictures.mjs` or `cold-plates.mjs`.

The bridge and films share [the camera](../js/voidbound/vista.mjs). Each linked shader program owns its uniform locations. Use `uniformLocation(gl, pass, name)` from [shader-program.mjs](../js/voidbound/shader-program.mjs) for optional inputs. A shader may omit an input, so `null` is a result worth keeping. A new program gets fresh locations after context loss. The cabin window keeps its starting geometry and light in `groundNet()` and computes each frame from the requested time, so seeking backwards works.

For the opening, Eyes on the Star and Cold Plates, [film-detail.mjs](../js/voidbound/film-detail.mjs) checks the device before compiling shaders. Guard extra material code with `#ifdef FILM_DETAIL` and check `filmDetail()` for each exposure. This lets the frame budget drop expensive shading mid-shot. The compact camera skips the larger sky and the extra shader code. Append `&fine=0` to a clip address to compare the compact materials on the same screen.

The [frame clock](../js/voidbound/frame-clock.mjs) reads completed GPU queries without blocking playback. Some drivers count overlapping work against several pictures. The clock bounds the reported GPU cost by the elapsed time since submission and the recent rate of completed queries. CPU work and missed frames can still lower the live resolution. Fixed recordings use their own clock.

The [off-screen recorder](../scripts/stargazer-render/record.mjs) always requests the finest materials. For a 4K frame, run `node scripts/stargazer-render/record.mjs --film dead-air --from 128.6 --width 3840 --samples 4 --output /tmp/probe.png` from the repository root. This draws at 7680 × 4320 and filters in linear light. Use `opening` or `new-instrument` for the other films. To rebuild the larger sky alone, follow the two steps in [paint.mjs](../scripts/voidbound-veil/paint.mjs) with `--fine` on both.

For a full take with the local soundtrack and selectable English captions, use a fresh MP4 path. The inspector decodes every frame, checks its timestamp and compares the audio duration and subtitle cues with the edit. Both commands use FFmpeg from the path or the `FFMPEG` environment variable.

```sh
node scripts/stargazer-render/record.mjs --film opening --width 3840 --samples 4 --fps 60 --output /tmp/opening.mp4
node scripts/stargazer-render/inspect.mjs --film opening --width 3840 --fps 60 --input /tmp/opening.mp4
```

For the glass library in Clip 3, [the edit](../js/voidbound/first-word/glass-edit.mjs) restores 30.76 seconds of the recorded score and repeats a 10.16-second phrase during the ascent. The camera, poses and effects use the same timing curve. The music plays at its original speed. [The scene clock](../js/voidbound/first-word/glass-scenes.mjs) puts the insert between 338.4 and 520.14 seconds of The First Word. Give the recorder the exact interval so it uses the archive camera. At 30 fps the last exposure brings the standalone movie to 5,453 frames, or about 181.767 seconds.

[The plate inventory](../js/voidbound/first-word/glass-gather.mjs) identifies all twelve panes. The camera follows six into Malik’s carrier. Once the last pane is seated, Sophia slides both straps over the rims, presses the catch and withdraws her hand. [The catch](../js/voidbound/first-word/glass-retainer.mjs), the glove and the webbing all follow the same point on Malik’s moving pack. Measure contact in the frame of the pack so his drift never pulls the catch away from her fingers.

At 10.44 seconds into the collection, the six edges on Malik’s pack give way to six on Sophia’s. The cut stands for the time it took to fill her pack. Keep both stacks in register if you change [the camera path](../js/voidbound/first-word/archive-gather-camera.mjs). The ascent then lasts 43.65 seconds. The music starts to rise six frames before the cut. The two jets follow that musical cue.

[The helmet camera](../js/voidbound/first-word/archive-helmet-camera.mjs) follows Sophia’s head three times. After the Captain’s question, she looks down the shaft and along the walls. In the aisle, she turns the plate toward herself so she can compare the engraving with its projection on her palm. On the return she looks up through the arch. [The scene clock](../js/voidbound/first-word/glass-scenes.mjs) gives each view its boundaries. Change exposure and the density of distant dust at those boundaries so neither jumps in the middle of her answer. The audible breaths follow the shaft and arch shots. [The gas pulses](../js/voidbound/first-word/glass-glide.mjs) drive the valves, the glides and the sound edit.

The [swimmers’ motion](../js/voidbound/first-word/glass-swimmers.mjs), their reflection, the corresponding light and the sound at contact share a single clock. The swimmers have the shared builder’s body with [resting heads of their own](../js/voidbound/first-word/archive-echo-heads.mjs). The heads are fitted to corner numbers of its `near1` mesh, so work them out again if that mesh changes. Run `node --test scripts/tests/stargazer-glass-library.test.js` to check the timing, poses and framing.

The following commands use the local Clip 3 recording workshop on macOS. [The audio export](../scripts/stargazer-render/glass-audio.py) reads the original takes, prepares the game tracks and gives the standalone insert short fades and a silent end to the last frame. To render from the game's existing tracks alone, omit the workshop step and `--mix`, then inspect `picture.mp4` directly.

```sh
take=$(mktemp -d)
uv run scripts/stargazer-render/glass-audio.py tmp/stargazer-interludes/clip-3 "$take"
node scripts/stargazer-render/record.mjs --film keep-watching --from 338.4 --duration 181.74 \
  --width 3840 --fps 30 --samples 1 --shutter 0 --no-rays --mix "$take/whole.wav" --output "$take/picture.mp4"
"${FFMPEG:-ffmpeg}" -n -i "$take/picture.mp4" -i "$take/glass.wav" \
  -map 0:v:0 -map 1:a:0 -map 0:s:0 -c copy -c:a aac -b:a 256k -metadata:s:a:0 language=eng \
  -write_btrt 0 -movflags +faststart "$take/glass.mp4"
node scripts/stargazer-render/inspect.mjs --film keep-watching --from 338.4 --duration 181.74 \
  --width 3840 --fps 30 --stereo --input "$take/glass.mp4"
```

Keep `glass.en.vtt` beside the movie. It carries the same cues as the English track inside the MP4 and positions the captions above the marks on the glass. To change just the music, line up `glass-dialogue-effects.wav` and the replacement for `glass-music.wav` at frame zero. The original two tracks sum to `glass.wav` at unity gain. Export the new mix as 48 kHz stereo with exactly 8,724,800 samples per channel. Repeat the last two commands with that mix and a fresh movie name to keep the picture and caption streams intact.

[The flight hull](../js/voidbound/wanderer-geometry.mjs) sets the silhouette for every film. [The shared dimensions](../js/voidbound/wanderer-fit.mjs) keep the closed door, the opening in Clip 4 and the shuttle approach aligned. The approach still aims for the original mark in the hall. The 34 × 15 m door follows the point where that oblique path crosses the skin. [The boarding loader](../js/voidbound/other-astronomers/ship-fittings.mjs) fits the glazed bridge and recessed hall to both versions. The earlier close-ups use the Blender tracks and coil mounts in `ship-berth.bin` with the pressure doors shut. Compact flight draws the simpler closed frame. Compact boarding combines the flight hull with `ship-berth.bin`, while the high detail boarding camera uses the complete Blender exterior in `ship-exterior.bin`.

To rebuild the Blender scene and both models, run these commands at the repository root with Blender on the path. If the original Clip 4 bridge or hall sculpt changes, first run `node scripts/voidbound-other-astronomers/flight-bridge.mjs` to extract those sections again.

```sh
dir=$(mktemp -d)
node scripts/voidbound-other-astronomers/boarding-reference.mjs "$dir/design"
blender --background --factory-startup --python-exit-code 1 \
  --python scripts/voidbound-other-astronomers/boarding_blender.py -- \
  "$dir/design" assets/voidbound/other-astronomers/models "$dir/Stargazer.blend"
```

Open `$dir/Stargazer.blend` and edit the meshes in collections 01–03 in metres. Collection 02 contains the bay hardware common to both versions. The bridge and hall in 04–05 are references. To export a saved edit, repeat the Blender command with `--export` after the file name. Without that flag, the script rebuilds the scene from the reference files. Run `node --test scripts/tests/stargazer-boarding.test.js` to check the shuttle clearance, plating and glazing on both versions.

For a performance change, compare the same scene, playhead and resolution before and after. Measure repeated work once the scene has loaded, separately from preparing the next shot. The clip after Keep Watching the Star, [first-word-film.mjs](../js/voidbound/first-word/first-word-film.mjs), uses the sheets and faces of Cold Plates with painters of its own in `js/voidbound/first-word/`. Whatever such a painter keeps between shots must not be kept while `isRehearsal(gl)` holds, because the stage deletes what a rehearsal has made. Its scene in the glass library is drawn with Three.js, through the lens of the clip after Last Light, on a canvas of its own over the sheets: `archive-in-film.mjs` loads it while the earlier scenes play, gives its memory back afterwards and shows the stills of its scenes if it cannot be loaded. `archive-set.mjs` lists its parts. The clip after Last Light, [other-astronomers-film.mjs](../js/voidbound/other-astronomers-film.mjs), is drawn with Three.js, unlike the others. Its modules are in `js/voidbound/other-astronomers/`, with the library of the archive in `library/`, and load only when the film opens. `film.mjs` maps shots to sets, `edit.mjs` holds the cuts and `times.mjs` the speech and music cues. Its models, textures and stills are in `assets/voidbound/other-astronomers/`. After Last Light the docking passage plays first, then this film.

[The rendering tests](../tests/voidbound-performance.spec.js) cover shader lookups, warm and direct draws, worker decoding and the phone overlays. [The player tests](../tests/stargazer-story-film.spec.js) cover clock and scene text, seeking, sound sync and context recovery.

### Recorded words

The [English performance notes](stargazer-english.md) explain [the approved script](../scripts/stargazer-english.json) and `scripts/join_stargazer_english.py`. Track revisions live in `film-recordings.mjs`. See the `film/`, `music/` and `speech/` directories under `assets/voidbound/`.

- For bridge and interview lines, follow `scripts/voidbound-cast.mjs`, `scripts/voidbound-exercise-cast.mjs` and `scripts/render_voidbound.py`.
- For board recordings, see `scripts/render_kite_voice.py`, `scripts/render_board_crew.py` and `scripts/render_board_student.py`. Their runtime indexes are `kite-clips.mjs`, `crew-clips.mjs` and `student-clips.mjs`. Check for missing Kite lines with `node scripts/stargazer-kite-board-lines.mjs --missing` or `node scripts/stargazer-exercise-2-lines.mjs --missing`.
- For playback, `board-kite-reply.mjs` handles replies held until a replay ends. `board-crew-voice.mjs` coordinates the student and crew voices. Clearing a replay can release waiting work during phase teardown. The phase signal cancels pending replies and prevents new lines or a handoff from the crew to Kite. A disposed Kite voice ignores even an explicit replay request.
- `board-crew-face.mjs` lets the greeting and facial motion load within one 4.5-second deadline. When a module starts or stops reading dialogue, update the `readers` inventory in [voidbound-recordings.test.js](../scripts/tests/voidbound-recordings.test.js).

## Verify changes

Run from the repository root with Node 22, the project dependencies, Playwright Chromium and `uv` for the Python audio checks. Playwright starts Jekyll through `make test-run` or reuses a local server. Select an unused `JEKYLL_PORT` when another checkout is running. Run timing and graphics checks serially on an idle machine.

These focused suites cover session policy, navigation, cancellation and stage ownership.

```sh
node --test --test-concurrency=1 scripts/tests/stargazer-voyage-session.test.js \
  scripts/tests/stargazer-address.test.js scripts/tests/stargazer-bridge-story.test.js \
  scripts/tests/stargazer-board-engine.test.js scripts/tests/stargazer-board-navigation.test.js \
  scripts/tests/stargazer-board-views.test.js scripts/tests/stargazer-board-stage.test.js
```

For a change to imports, check the static dependency graph from startup without executing the browser modules. This uses Node 22’s experimental module parser and follows relative static imports only.

```sh
node --experimental-vm-modules --input-type=module <<'NODE'
import { readFileSync } from 'node:fs'
import { SourceTextModule } from 'node:vm'
import { resolve, dirname } from 'node:path'
const seen = new Set()
function check(file) {
  if (seen.has(file)) return
  seen.add(file)
  if (/\/(?:[^/]+-entry|board-workspace|exercise-workspace|analysis)\.mjs$/.test(file))
    throw Error('Eager import of ' + file)
  for (const path of new SourceTextModule(readFileSync(file, 'utf8')).dependencySpecifiers)
    check(resolve(dirname(file), path))
}
check(resolve('js/voidbound/game.mjs'))
console.log(seen.size, 'static modules checked')
NODE
```

Run the game suites under both names, including Kite’s voice and the shared Studio layout and pipeline tests. Some Node tests launch Chromium themselves. For browser tests, [stargazer-voyages.js](../tests/helpers/stargazer-voyages.js) builds saves at different missions.

For a film that stalls on a second seek, check the response to the browser’s `Range` and `If-Range` headers. WEBrick 1.9.2 can send an empty 304 response when the recording matches. During local Jekyll serving, [stargazer_audio_ranges.rb](../_plugins/stargazer_audio_ranges.rb) keeps the requested bytes for a match (206) and sends the full recording for a stale validator (200). It applies only to MP3 and M4A files under `/assets/voidbound/`. Restart a running Jekyll server after changing the plugin. [The range tests](../tests/stargazer-audio-ranges.spec.js) check the returned bytes and ordinary cache revalidation.

```sh
node --test --test-concurrency=1 scripts/tests/stargazer*.test.js scripts/tests/voidbound*.test.js \
  scripts/tests/architecture-studio-surface-layout.test.js
uv run --no-project --python 3.12 --with pytest --with numpy --with scipy --with soundfile \
  --with pyloudnorm python -B -m pytest -q -p no:cacheprovider scripts/tests/test_voidbound*.py
npx playwright test --project=chromium --workers=1 tests/stargazer*.spec.js tests/voidbound*.spec.js \
  tests/kite-*.spec.js tests/architecture-studio-pipeline-stage.spec.js
WCAG_AUDIT_URL_FILTER='/games/stargazer/' npx playwright test --project=chromium \
  tests/wcag22-complete-audit.spec.js tests/wcag22-print-audit.spec.js
```

For browser changes, also try a pasted link, Back during a pending run, reload after an interrupted guess, switching views while Studio connects and reopening the room. Check keyboard focus, the phone layout, sound off, captions, reduced motion, blocked storage and the printed log from a dark theme.
