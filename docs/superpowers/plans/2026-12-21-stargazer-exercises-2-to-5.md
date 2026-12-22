# Stargazer stage 2, part 2, and stage 3's exercise: exercises 2 to 5

## Contract as built (2026-12-21, after W0 and the shared plan's Wave 1)

This section is the interface the four exercise workers code against. It matches the code; where it and the rest of this plan (or the shared plan's "What each exercise must supply") differ, this section wins. `js/voidbound/exercise-contract.mjs` checks every item below in Node (`contractProblems(entry, entries)`), `scripts/tests/stargazer-shared.test.js` runs it on every registered exercise, and Dead Air (`js/voidbound/exercises/dead-air.mjs`, `dead-air-entry.mjs`) is the worked example of every field.

### Files an exercise owns

| File | Exports | Loaded |
|---|---|---|
| `exercises/<id>.mjs` | the content object (data and small pure functions) and `<name>Scenario(crewScenario) → Scenario` | statically by the registry: keep it free of the Studio and of `document` |
| `exercises/<id>-design.mjs` | the architecture: designs, builders, recognition | with the entry |
| `exercises/<id>-entry.mjs` | `entry`, below | lazily, when the room opens or a test asks |
| `exercises/<id>-ledger.mjs` | `ledger`, below | only by tests and the walk script, through `entry.loadLedger()` |

**Registration** is one line in `exercise-registry.mjs` (W1 adds them): `{ content, scenario, load: () => import('./exercises/<id>-entry.mjs') }`. The registry stays light so the bridge never loads the simulation engine; the shared plan's `entries`/`entryById`/`entryForMission`/`nextEntry` are, as built, `exercises` (registrations), `exerciseById(id)`, `exerciseForMission(index)`, `nextExercise(id)`, plus `loadEntry(id) → Promise<Entry>` and `loadEntries()`. No shared module imports an exercise; `stargazer-shared.test.js` fails if one does (Dead Air's `measure.mjs` and `air-instrument.mjs` are Dead Air's own and exempt).

### The entry (`exercises/<id>-entry.mjs`)

```js
export const entry = {
  content,                                   // the content object below (the same object the registry holds)
  scenario,                                  // (crewScenario) → Scenario; the flow calls it with crewScenario(content.missionIndex)
  design: {
    startingDesign(),                        // must pass validateArchitecture(d, { forRun: true })
    options: [{ id, build(design) → design }],   // same ids and order as content.options
    recognise(design) → { optionId } | { optionId: null, fixedPart: sentence },  // every option recognised as itself
    normalize(design) → design,
    kitePatch(design, controls) → { design, ...words },
    guardedDesigns() → [{ design, controls }],   // every design that can reach Guard (kite-clips.mjs guardLines)
    controlValues(design) → { [controlId]: value },            // what the design says each coach control is
    applyControl(design, controlId, value) → design,           // the coach control applied to the frame
    simpleValues(design) → { [simpleControlId]: choiceId },
    applySimple(design, simpleControlId, choiceId) → design,
  },
  measuring: {
    measure(design, { stimulusId, ...controls }) → Measurement,   // pure, deterministic, < 50 ms per change
    measureAll(design) → { [stimulusId]: Measurement },          // the card's stimuli (content.stimuli without `further`)
    meetsCard(all) → boolean,
    meetsMeasure(measurement) → boolean,                          // one stimulus against the card (Guard's checks)
  },
  instrument: { label, readout(measurement, design) → { sentence, … }, mount(container) → { show(readout), replay(readout) } },
  guardWords(design, controls) → words,      // the one object every Guard text is built from (Dead Air: { sharedRail, otherRail, readiness, gap, longest })
  logEntry(products, { quotes, notes }) → { design, verification, trace, plan?, airDesign? },  // the ship log; Last Light adds plan: { voice, charts }
  loadLedger() → Promise<ledger>,
  views: { card?(container, ctx), plan?(container, ctx) },   // only for a card mode or plan kind the shared steps do not build
};
```

`instrument.mount` is direct (the shared plan had `instrument.load()`): the whole entry is already loaded lazily, and `mount` touches `document` only when called. `controls` is `products.design.controls`.

### The content (`exercises/<id>.mjs`), item by item

Every text a character says that is not recorded is marked `unrecorded: true` and gets a `silent` entry in `scripts/tests/voidbound-recordings.test.js`. Item numbers are the shared plan's 1 to 23 and this plan's 24 to 31.

1. **Header:** `id`, `number` (from 1, in play order), `title`, `objective` (the Studio review's requirement title), `style`, `missionIndex` (unique), `sampleWords` (an object that fills every text-building function, for the ledger and the contract), `words: { listenIntro, diagnoseIntro, designIntro, decideIntro, studioGuide?, railBNote?, stimulusGroupLabel? }` (`stimulusGroupLabel` names the instrument's stimulus buttons; default "Stimulus to run").
2. **Scenario:** `<name>Scenario`, exported beside the content and registered as `scenario`.
3. **Card** (`card`): `mode`, `statement`, `given` (`source`, `environment`). For mode `'choose-measure'` (built in, step-listen.mjs) also `quotesNeeded`, `parts` (stimulus, artifact, response, measure, each `{ id, label, quotes, text | chosenBy, smell, ask }`) and the questions `stimulus`, `measure`, `quality` (each `{ prompt, choices: [{ id, label, feedback, correct }] }`, exactly one correct; `stimulus` and `measure` add `source`, `whoKnows`).
24. **Card modes that fade:** `'choose-measure'` is built in. `'choose-stimulus-and-measure'`, `'type-and-compare'`, `'rank-and-write'` and `'write'` are built by the exercise as `entry.views.card(container, ctx) → { update?(), missing?() → { text, focus }, dispose?() }`, mounted under Listen's intro and Crew interviews button. `ctx` is the room's: `{ exercise, entry, scenario, getState() → { voyage, products, view }, change(mutate(products, voyage)), handbook, interview() }`. Save what the student writes in `products.card` (`stimulus`, `measure`, `quality` as answers `{ choice, correct, tries }`, `written` for typed parts, `ranking` for an order). Listen's `done` is the exercise's own `steps[0].done`. Mode `'choose-stimulus-and-measure'` (exercise 2) is close enough to the built-in one that W1 may promote it to built in; until then it is a view.
4. **Diagnose** (`diagnose`): `prediction` (a question, feedback shown after the run), `run: { id, label, stimulusId, optionId, regionLabel }` (the design as found, `optionId`, against `stimulusId`; `regionLabel` names the instrument region), `questions: [{ id, prompt, choices, intro? }]` asked in order after the run, the last naming the blocker. `intro` is the question's lead-in as parts: strings and `{ card, text }` (a term that opens a handbook card). Answers go to `products.diagnose.questions[id]`. (Not `brokenStimulus`: the run's fields live in `run`.)
5. **Stimuli:** `stimuli: [{ id, label, further? }]`. Those without `further` are the card's: Design's instrument buttons, `measureAll`, and the record's run choices (`label` is the run's name there, e.g. "Cut rail A on …"). `further: true` ones are measured for the table only.
6. **Design** (`design`): `tasks: [{ id, text, now, aside?, done(products, view) }]` (`now` is the Now line); `controls: [{ id, prompt, choices: [{ id, label }], cards?: [{ card, text }] }]` (coach radio groups; values come from the design through `controlValues`, use is saved in `products.design.controlsChosen`); `simpleControls: [{ id, legend, choices: [{ id, label }] }]`; `notes: [{ text, shown(products) }]` (shown until the student acts in the frame); `stuck` (below); `why` (a question asked after a passing run unless the plan already said why); `plan` (below).
25. **Plan before the run** (`design.plan`): `{ kind, title, sentence(plan) → text, saysWhy?(plan) → boolean, … }`. Committed plans are appended to `products.design.plans` (an array, kept in order; not a single `design.plan`); the frame stays locked and the instrument hidden until one exists. Kind `'blanks'` is built in: `intro`, `blanks: [{ id, legend, choices: [{ id, label }] }]`, `commitLabel`, `reviseLabel`, `missing`, `committed`; the plan is `{ [blankId]: choiceId }`. Kinds `'predict-cells'`, `'mark-connections'`, `'predict-buffer'`, `'free'` are `entry.views.plan(container, ctx) → { update?(), dispose?() }`, which commits with `ctx.commitPlan(plan)` (any JSON value) and handles its own revising. Design shows "Your plan: " + `sentence(latest)` and the first plan when revised; Decide and the ship log show the same sentences.
29. **No coach:** `design.stuck = null` (The Builders' Machine): no hint, card, Show me or More help. Otherwise `stuck: { hint, card, showMeLabel, showMe: { [taskId]: { applyOption } | { focusControl } } }`.
31. **Payoff:** `payoff: { shownWhen(products), speaker, text, unrecorded: true }`, shown in the coach panel as a quote while `shownWhen` holds.
7. **Options:** `options: [{ id, label, decision? }]` in table order; every option that meets the card has a `decision` (checked by measuring each built option).
8. **Table** (`table`): `columns: [{ id, quality, scenario, evidence: 'measured'|'counted'|'comes due'|'argued', cell(all, option) → { value, rank }, predict? }]`, `notes?: string[]` (shown under the table). `predict: { choices: [{ id, label }], correct(optionId) → choiceId }` is consumed, and a cell receives a counted-evidence context: see "Added by the shared stage 2" below.
27. **A second table:** `tables: [{ caption, build(entry, products) → { columns: [{ quality, scenario }], rows: [{ label, isYours, meetsCard, cells: [{ value, evidence }] }] } }]`, each drawn under the first table in Decide (`quality-table.mjs extraTables`).
9. **Record** (`record`): `title`, `mechanism`; each field is asked only if present: `cost: { label, placeholder, askForNumber }` (the cost must cite a number from the student's row, asked once), `evidence: { prompt, right, wrong(label) }` (the run that could have proved it wrong, from the student's own runs), `revisitLegend` with `revisit: [{ id, label, evidence, survives(optionId) }]`.
26. **Record fields:** `record.fields: [{ id, label, lineLabel?, placeholder, problems(value, products) → string[] }]`, text fields saved in `record.fields[id]`, shown as record lines (`lineLabel ?? label`) and in the Studio review's consequences. A record must ask `cost` or at least one field. `tableQuestion` is not used by the shared Decide (Dead Air has none); an exercise that wants one builds it into a field or asks the coordinator.
10. **Guard** (`guard`): every text is built from `words = entry.guardWords(design, controls)`: `patchText(words)`, `checks(words) → [{ id, label, right, stimulusId | stimulusIds | run(design, entry, controls) → boolean }]` (exactly one `right`; a Studio check such as the module rules is a `run`), `weakPassed(words)`, `rightFailed(words)`, `correction(words)`, `missedStimulus(words)` (the stimulus replayed after a weak check), `repairPassed(words)` (the line after Kite's repair), and the texts `checkQuestion`, `chooseAnother`, `repairLabel`, `diffUnavailable`. `brokenLine: { prompt, correct, feedback }` with feedback for every record line id: `scenario`, `decision`, `mechanism`, `alternatives`, plus `costs`, `evidence`, `revisit` and each field id when the record asks them.
11. **Steps:** `steps` with ids listen, diagnose, design, decide, guard in order, each `{ id, label, done(products, view), next(products, view) → { text, where } }`; `finished: { text, where }`; `questions`: each answered question as a path into the products (`['diagnose', 'questions', 'blocker']`) for the debrief's first-try count.
12. **Handbook** (`handbook`): `arrivals: { listen?, diagnoseLoop?, afterDiagnose, design, decide }` (card ids; `diagnoseLoop` arrive when the run shows, `afterDiagnose[0]` is the card named after Diagnose), `needed` (at most four), `movedLessons`, `cards?` (new cards, the shape of `handbook-cards.mjs`: `id, term, definition, example, costs, promotes?, assumes?, assumedIn?, usedBy, book`), `variation?: { text, drill, options }`.
13. **Check-ins:** `checkInsOnFinish: [{ lesson, due }]` (written to `voyage.checkIns` with `from` and `answers: []` when the exercise finishes) and `checkIns?: { askedBy, framing: { [lessonId]: text } }` for those asked at its start.
28. **Own checks:** `checks: [{ id, prompt, choices: [{ text | label, correct, feedback }] }]`, the library lesson's check shape, for a check-in no library lesson holds. Checked by the contract and asked at check-ins.
14. **Called in:** `calledIn?: [{ at, stimulusId, label, sentence(...), entry(...) }]`. Shown in Listen's preface at exercise `at`.
15. **Console:** `console: { visibleAtStart, moments?, reveals: [{ id, moment, parts, highlight, task, kite, style }], revealAllAtOnce? }`, passing `scaffold.mjs revealProblems` over the game so far (moments are `step-open:<step>`, `task-done:<task or question id>` and the exercise's own `moments`; at most two parts and two sentences; a task, question, run or Guard check of the same exercise; a part revealed once in the game). **Reveal everything:** with `revealAllAtOnce: true` one reveal may have `parts: ['all-remaining']`, which `revealedParts(reveal, revealed)` expands to every catalogue part not yet back. New parts (`change-count`, `connection-properties`, `queue-depth`) are added to `console-parts.mjs` by W1. Kite's line shows in the coach panel now; the highlight and hiding wait for mission mode.
16. **Studio:** `studio: { startView }`, the view the frame opens on in Design.

### The ledger (`exercises/<id>-ledger.mjs`), item 30

Kept in the code's shape, not this plan's `terms/start/walk`: `ledger = { vocabulary: [{ id, pattern, by }], facts: [{ id, kind: 'told'|'seen'|'done', by, text }], findings: [{ id, pattern, by }], moments: [{ id, where, speaker?, recorded?, question?, needs?, text(src) → string[] }], recordedBreaks: [{ moment, rule, why }], offScreen: [{ text, why }], worthFindingOut: { listen, diagnose, design, decide, guard }, sources() → src }`. `by` is a moment id, `'opening'`, or `'carried'` (an earlier exercise's ledger holds it). `js/voidbound/student-ledger.mjs` provides `walkProblems(ledger, src, carried)`, `ledgerProblems`, `ledgerAt`, `carriedLedger(earlierLedgers)` and `unwalkedTexts(content, ledger, src)`; `scripts/tests/stargazer-ledger.test.js` walks every registered exercise and fails on a word before its moment, a finding told early, a question asked before (or at) the moment its facts arrive, a content text of three words or more that no moment shows and `offScreen` does not list, and a step with nothing worth finding out. `node scripts/stargazer-walk-script.mjs <id>` prints the walk for the reader; Dead Air's reader walk is `docs/stargazer-exercise-1-walk.md`.

### Products (save version 2, `voyage-save.mjs`)

```js
products = {
  card:     { stimulus, measure, quality, written, ranking },
  diagnose: { prediction, ranBroken, questions: { [questionId]: answer } },
  design:   { model, controls: { [controlId]: value }, controlsChosen: [], optionId, meetsCard, answers: { [taskId]: answer }, why, plans: [], runs: [{ optionId, stimulusId }] },
  decide:   { draft, record, evidenceRun, sheetWritten, predictions: { [columnId]: { choice, correct } } },
  guard:    { brokenLine, checks: [{ checkId, passed }], done },
}
voyage = { version: 2, current, products: { [id]: products }, sheet, handbook, console, checkIns, calledIn, interviews }
```

`ensureProducts(voyage, id)` creates an exercise's products on first use; a slot missing from an older version 2 save is filled empty. A version 1 save is migrated (`migrateVoyage`), so a student mid-way through Dead Air keeps every answer.

### Added by the shared stage 2 (S3 to S11, 2026-12-21)

Everything above still holds; these are additions, built and tested (`stargazer-shared.test.js`, `stargazer-scaffold.test.js`, `stargazer-check-ins.test.js`, `tests/stargazer-shared.spec.js`).

- **Predicted and counted cells (item 8).** `cell(all, option, context)` now receives `context = { design, startingDesign, checks: { partsTouched, styleViolations, moduleViolations } }` (`design-checks.mjs`; `partsTouched` gives `kind:id` strings in `added`, `removed`, `changed`). A column's `predict` is consumed: the student's cell stays hidden until `products.decide.predictions[columnId]` exists, Decide asks one question per predicted column before the table, the record waits, and Decide is not done while one is pending. Optional `predict.feedback: { [choiceId]: text }` words the feedback; without it the game says what the cell shows. Optional `table.compareWith(optionId) → optionId` names the passing row a cost is weighed against.
- **Moments (item 15).** The shared steps raise `step-open:<step>`, `task-done:<id>` (card questions `stimulus`/`measure`/`quality` answered right, `diagnose.run.id` once run, diagnose questions and `design.answers` right, design tasks done, record fields written, Guard checks run: `scaffold.mjs doneTasks`), `plan-committed` and `studio-run` (after each run in the Studio frame). An exercise's own view raises its own moments with `ctx.moment(name)`. Kite's line shows in the coach panel while the Studio frame is on screen; a reveal at a moment without it (Diagnose, Listen) is recorded and its line waits on the handbook's page "The console".
- **Check-ins (items 13, 28).** `due` is an exercise id, `'exercise-<number>'` (`check-ins.mjs dueId`), or `'debrief'`. The exercise that asks supplies `checkIns: { askedBy: 'engineer' | 'captain' | 'pilot', framing: { [lessonId]: text } }`; a framing is at most two sentences and names no choice. Framings are read by the recordings test as silent lines (`checkin-<exerciseId>-<lessonId>`).
- **Called in (item 14).** `measure(products, entry)` is optional: without it the saved design is measured against `stimulusId`. `sentence` and `entry` receive `(measurement, design, products)`. The item is shown at the start of the exercise numbered `at`, with a replay on the earlier exercise's own instrument (`instrument.mount`, `readout`).
- **Finished.** `voyage.finished: string[]` lists finished exercises in order (an older save derives it from its check-ins). The bridge plays any registered exercise at its `missionIndex`, and `flow.advance()` opens the next registered one after it.
- **An exercise beyond the old missions** (`missionIndex` 4): its `scenario(base)` receives `null` instead of an old mission's crew; it may supply `bridge: { speaker, dialogue, clip? }` for the bridge (`speaker` as in `voyage.mjs`; without a `clip` the line is read on screen only), otherwise the bridge shows its objective.
- **Unrecorded lines in an interview.** A stakeholder or turn marked `unrecorded: true` is silent in `voidbound-recordings.test.js` without a further entry, and so is the student's question for it. Each exercise's wrapper is read on its own `missionIndex` only.
- **Exercise-owned modules.** `measure-*.mjs`, `*-readout.mjs` and `*-instrument.mjs` may import their exercise; other shared modules may not.
- **Test helpers.** `tests/helpers/stargazer-voyages.js` (no Playwright, loadable from `node --test`) exports `finishedDeadAirVoyage(readiness)` and `finishedDeadAirVoyageV1(readiness)`; `tests/helpers/stargazer.js` re-exports them.

### Added at the wiring (W1 to W3, 2026-12-21)

- **Registered:** all five exercises, in play order, in `exercise-registry.mjs`; `console-parts.mjs` adds `change-count`, `connection-properties` and `queue-depth`. The bridge counts "Mission 0n / 05" from the registry, and the voyage ends after the last exercise.
- **Bridge (item 1):** `bridge: { speaker, dialogue, recap?, clip? }` replaces the old mission's line and ship-log recap at the exercise's `missionIndex` (`game.mjs sceneAt`); without a `clip` the line is on-screen text, read as silent by the recordings test (`bridge-<id>`). An exercise without `bridge` keeps the old mission's recorded line (Last Light).
- **Plans of an exercise's own kind (item 25):** every plan has a `reviseLabel`. Design shows one Revise button for every kind; for a view's plan it shows the form again and calls `views.plan(...).revise?(latest)`. `ctx.planResult` is the place under "Your plan" for what a committed plan gives (Last Light's calculation, Keep Watching's comparison).
- **Decide (items 8, 9):** `table.question` (one question, `{ prompt, choices }`) is asked under the table; Decide is done only once it is answered right (`products.decide.tableAnswer`). A stimulus marked `cannotFail` is never the evidence run; `record.evidence.cannotFail` says why. With no other passing design, "Alternative considered" lists every other design as "does not meet the card". A record without `evidence` offers no runs.
- **Moments (item 15):** `task-open:<taskId>` is raised when a Design task becomes the first one not done after the plan is committed (`scaffold.mjs openTask`).
- **Interviews:** a person marked `unrecorded` has no clip for the opening, the turns or the student's questions (`interviewer.mjs crewRecordings`); every evidence quote must appear in its reply (the Interview refuses otherwise). A card of mode `'write'` gets the interview wording "Pin the quotes you want beside you while you write the card" and needs no quote count. `crewScenario(index)` is null past the old missions.
- **Kite:** a Guard line without a recording (`guard.unrecorded`, and a check question of its own) is shown without a voice control (`kite-clips.mjs kiteRecorded`).
- **Called in:** the sheet entry names the exercise and the student's decision unless the exercise words them.
- **Retired:** the four-step flow and Quick setup (`workbench.mjs`, `quick-setup.mjs`, `review.mjs`, `simulation.mjs`, `mission-checks.mjs`, `legacy-bridge.mjs`), the Studio panel's evidence and decision dialogs in `studio.mjs` (only the project download stays), `patch.mjs proposePatch`, the mission coaching in `library-coaching.mjs`, the missions' `task`, `briefing`, `hint`, `choices` and (but for Last Light's drill) `initial`, and Dead Air's air plan for mission 4. `missions[i]` keep their station, readings, recorded line, recap, `lesson` and `log`; the drills keep `studio-model.mjs`.

### What the four workers must know before starting

- Build only in your own files. The shared views already read everything above from the entry; a card mode or plan kind you need is your `entry.views.card` / `views.plan`. If you need a shared change, write it down for W1 instead of editing a shared file.
- Built since (see the section above): predicted cells and counted-cell context, the check-in and called-in preface, Kite's reveals in the coach panel and the console page. Not built: mission mode itself (the Studio branch), and the registration of your exercise (W1).
- Run `contractProblems` and the ledger walk on your entry before registering it: in a scratch test, `contractProblems(entry, [deadAirEntry, entry])` and `walkProblems(await entry.loadLedger(), …)` with `carriedLedger([deadAirLedger])`.

**Goal:** a student finishes Dead Air and plays A New Instrument Before Dawn, Keep Watching the Star, Last Light and The Builders' Machine through Listen, Diagnose, Design, Decide and Guard. Every line makes sense at the moment it appears (design section 23), and every number on screen comes from a Studio run, a count over the design, or a fixed trace that says it is one.

**Approach:** W0 extends the contract and adds the student's ledger with its walker, proven on Dead Air. Four workers then build one exercise each in files only they own. Sequential wiring registers them, removes the old missions and runs the browser suites.

**Spec:** `docs/stargazer-exercises.md` (third version, approved 2026-12-21) for content and numbers; `docs/superpowers/specs/2026-12-20-stargazer-exercises-design.md` sections 21, 22, 23 and the dated notes, which win over earlier sections; the shared plan `docs/superpowers/plans/2026-12-21-stargazer-stage-2.md` ("What each exercise must supply" is the interface); the owner's brief `Box/UCLA/130/SWA/Stargazer-Architecture-Exercises.md` for exercise 3's fixture, with the review's correction (the control's archive queue holds 16).

## Global constraints

- Starts after the shared plan's S1 to S4 and the exercise-1 worker's change are done and green. Re-read `exercise-contract.mjs`, `step-*.mjs` and `exercises/dead-air*.mjs` first; names here are as of 01:30, 2026-12-21.
- The main checkout is shared and live. Before writing any file, `find <path> -mmin -10`; if listed and not yours, stop and report.
- Never edit the shared plan's protected list (faces, receivers, acting, edit, scenes and shaders, `kite-lines.mjs`, `assets/voidbound/**`, anything under `js/architecture-studio/`), nor `crew-dialogue.mjs`: interviews are built in each exercise's own module.
- No `git add`, commit, stash, branch switch or reset. No commit steps.
- Pure modules import nothing that touches `document`. One measurement for one design change finishes in under 50 ms (exercise 3's runs took 4 to 33 ms in scratch).
- Browser output follows the shared plan's rules (AA, dark and print blocks, no inline styles or `rem`, `font: inherit`, hints at least `0.9em`, placeholders define their field, reduced motion, one polite announcement). Every instrument has a text line, a pause control and a table.
- Feedback says where the student's likely picture breaks and never uses the word "misconception". The coach names actions, never answers. SE Book terms; a term appears only after the ledger holds it.
- **Nothing is recorded.** Every sentence a character says is on-screen text with `unrecorded: true`, listed under "To record", with a `silent` entry in `scripts/tests/voidbound-recordings.test.js`, reason `'new in exercises 2 to 5: recorded with the story script'`.
- Unit tests: `LANG=en_US.UTF-8 node --test scripts/tests/stargazer-*.test.js scripts/tests/voidbound-recordings.test.js`. Browser tests: scratch build `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec jekyll build -d /private/tmp/stargazer-ex/site`, `PLAYWRIGHT_SERVE_BUILT_SITE=1 JEKYLL_PORT=4481`. Never ports 4000, 4393–4395, 4471, 4472 or 46420.
- **[blocked: Studio feature]** marks a task part that needs a feature on `feature/studio-mission-features`, not on master. Its stand-in is specified; its browser test is `test.fixme` with the reason, turned on in W4 after the merge.

## Review focus

Five student-facing failure modes, each pinned:

1. **A line assumes something the student has not met** (a term, a number, a console part), or a question is a guess or a look-up. Pinned by W0 `every exercise walks its ledger without a gap`, run on each exercise in its task X.9, and by the reader's walk X.10.
2. **A student passes by naming a style.** Each exercise's control carries the right name and fails a card or a check. Pinned in E2.2 (`the raw-format repository breaks a module rule`), E3.3 (`the waiting broker lets guidance go stale`), E4.3 (`publishing pod air loses docking's answer`), E5.3 (`a plan without expiry acts on a superseded plan`).
3. **A number on screen is wrong or claims a source it lacks.** Every measured cell comes from a Studio run or names its stand-in; the fixed trace says it is one. Pinned in E3.3 and E4.3 (numbers from Studio runs), E5.3 (`the trace says it is not a simulation`), E2.3 (counts computed from the module sheet, never written).
4. **A student's design is not recognised, or a fixed part is changed silently.** Every exercise's `recognise` returns a named option or a fixed-part sentence. Pinned in each X.2 (`every named option is recognised; a changed fixed part is named`).
5. **Last Light's ending does not follow the student's choice.** Pinned in E4.6 (`the ending follows what was kept in full`) and W3 (`ending after Last Light`).

## File map

Shared, W0 (one worker, before the groups):

| File | Responsibility |
|---|---|
| `js/voidbound/student-ledger.mjs` | Pure: `ledgerAt`, `walkProblems`, `textRefs`, `carriedLedger` |
| `js/voidbound/exercises/dead-air-ledger.mjs` | Dead Air's ledger, the walker's first user |
| `js/voidbound/exercise-contract.mjs` | Extended: items 24 to 31 below |
| `scripts/stargazer-walk-script.mjs` | Prints an exercise's walk in order as Markdown, for the reader |
| `scripts/tests/stargazer-ledger.test.js` | The walker's own tests and the walk of every registered exercise |
| `docs/stargazer-walks/dead-air.md` | The reader's walk of Dead Air |

Group E2 (`new-instrument`): `exercises/new-instrument.mjs`, `-design.mjs`, `-ledger.mjs`, `-interview.mjs`, `-entry.mjs`; `measure-change.mjs`; `change-readout.mjs`, `change-instrument.mjs`; `css/voidbound-change-instrument.css`; `scripts/tests/stargazer-new-instrument.test.js`; `tests/stargazer-exercise-2.spec.js`; `docs/stargazer-walks/new-instrument.md`.

Group E3 (`keep-watching`): `exercises/keep-watching*.mjs` (same five); `measure-stream.mjs`; `stream-readout.mjs`, `stream-instrument.mjs`; `css/voidbound-stream-instrument.css`; `scripts/tests/stargazer-keep-watching.test.js`; `tests/stargazer-exercise-3.spec.js`; `docs/stargazer-walks/keep-watching.md`.

Group E4 (`last-light`): `exercises/last-light*.mjs`; `measure-frame.mjs`; `frame-readout.mjs`, `frame-instrument.mjs`; `css/voidbound-frame-instrument.css`; `scripts/tests/stargazer-last-light.test.js`; `tests/stargazer-exercise-4.spec.js`; `docs/stargazer-walks/last-light.md`.

Group E5 (`builders-machine`): `exercises/builders-machine*.mjs`; `measure-trace.mjs`; `probe-readout.mjs`, `probe-instrument.mjs`; `css/voidbound-probe-instrument.css`; `scripts/tests/stargazer-builders-machine.test.js`; `tests/stargazer-exercise-5.spec.js`; `docs/stargazer-walks/builders-machine.md`.

All paths under `js/voidbound/` unless shown. Each `<id>-entry.mjs` exports `entry` in the shared plan's Entry shape; only W1 imports it into `exercise-registry.mjs`.

Sequential, W1 to W4: `exercise-registry.mjs`, `console-parts.mjs`, `step-listen.mjs`, `step-design.mjs`, `step-decide.mjs`, `step-guard.mjs`, `game.mjs`, `voyage.mjs`, `legacy-bridge.mjs`, `games/stargazer/index.html`, `scripts/tests/voidbound-recordings.test.js`, `scripts/tests/voidbound.test.js`, `tests/voidbound.spec.js`, `cookies.html`, `settings.html`, removals listed in W2.

---

## W0. Contract extensions and the student's ledger (one worker, first)

**Skills:** maintainable-code, test-design, pedagogical-advisor (section 23 only), wcag-aa-compliance for the step changes.

**Where the shared contract is not enough** (items 1 to 23 stay; these are added, and `contractProblems` checks each):

24. `content.card.mode`: `'choose-measure'` (Dead Air), `'choose-stimulus-and-measure'` (2), `'type-and-compare'` (3: `modelAnswer`, `checklist: [{ id, text, holds(text) }]`, the student marks each item and may revise; no grading of free text), `'rank-and-write'` (4: `cards: [{ id, text, quality, speaker }]`, `rankRule(order) → { ok, feedback }`, `write: { partId, checklist }`), `'write'` (5: every part typed, `checklist` only). Listen's `done` reads the mode.
25. `content.plan`: the line before the instrument reacts. `{ kind: 'blanks' | 'predict-cells' | 'mark-connections' | 'predict-buffer' | 'free', ... }`; Design's instrument stays paused until `products.design.plan` is committed. Shapes per exercise below.
26. `content.record.fields`: which fields the record asks for beyond Dead Air's (`'revisit'`, `'evidenceRun'`, `'whoPays'`, `'free'`), each with label, hint and a `problems(value, products)` check.
27. `content.tables`: an optional second table (Last Light's schedule table); `table` stays the first.
28. `content.checks`: check-in questions an exercise owns, in the library lesson's `check` shape, for lessons the library lacks. `dueCheckIns` resolves a lesson id from `library-lessons.mjs` or any registered `content.checks`.
29. `content.design.stuck` may be `null` (The Builders' Machine has no coach): no hint, card or Show me, and task `text` states the goal only.
30. `content.ledger` (section 23): see below. `walkProblems(entry)` must be empty.
31. `content.payoff`: `{ shownWhen(products), speaker, text, unrecorded: true }`, the story moment after a passing run.

**The ledger.**
```js
ledger = {
  carries: string,                       // previous exercise id, or null: its end state is this one's start
  terms:   [{ id, pattern: RegExp }],    // words that need an introduction before use (whole-word, case-insensitive)
  start:   { terms: [], facts: [], parts: [], done: [] },   // added to what is carried
  moments: [{ id, step, adds: { terms?, facts?, parts?, done? } }],   // in play order
  discoveries: { [factId]: momentId },   // what the student finds out; no earlier line may add or name it
  walk: [{ at: momentId, ref: 'card.parts.1.smell', kind: 'line'|'question'|'choice'|'feedback'|'task'|'reveal'|'card'|'patch',
           speaker?, needs: string[], adds: string[], answerFrom?: string[] }],
  worthFindingOut: { listen, diagnose, design, decide, guard },  // one sentence each
}
```
`student-ledger.mjs`:
- `ledgerAt(entry, momentId, entries) → { terms: Set, facts: Set, parts: Set, done: Set }`: the carried end states, `start`, and the adds of every moment before `momentId`.
- `textRefs(content) → string[]`: every dotted path to a string of three words or more (text-building functions called with the exercise's `sampleWords`).
- `walkProblems(entry, entries) → string[]`, one sentence per problem: (1) a walk item needs something not held at its moment; (2) a term pattern matches an item's text and the term is neither held nor in the item's `adds`; (3) an item before `discoveries[f]`'s moment adds `f` or matches a term tied to `f`; (4) a `question` whose `answerFrom` is not all held, or is all added at its own moment (a look-up); (5) a text ref no walk item covers; (6) a walk item whose `ref` resolves to nothing; (7) a step whose `worthFindingOut` is missing.
- `carriedLedger(entries, id)`: the end state of every exercise before `id`.

**Steps:**
- [ ] Failing tests in `stargazer-ledger.test.js`:
```js
test('a term used before it is introduced is named', () => {
  const entry = fakeEntry({ terms: [{ id: 'heartbeat', pattern: /heartbeat/ }],
    walk: [{ at: 'listen', ref: 'card.statement', kind: 'card', needs: [], adds: [] }], text: { 'card.statement': 'The heartbeat stops.' } });
  assert.deepEqual(walkProblems(entry, [entry]), ['fake: card.statement uses “heartbeat” at listen before the student has met it.']);
});
test('a discovery told early is refused', …);       // an item at 'listen' adding 'shared-rail' with discoveries { 'shared-rail': 'diagnose-blocker' } → one problem naming both moments
test('a question answered by what was just shown is a look-up', …);  // answerFrom ['x'], 'x' added at the same moment → 'is a look-up'
test('every text in the content is walked', …);     // an uncovered 'diagnose.prediction.choices.0.feedback' is named
test('Dead Air walks its ledger without a gap', async () => {
  const { entries } = await import('../../js/voidbound/exercise-registry.mjs');
  for (const entry of entries) assert.deepEqual(walkProblems(entry, entries), [], entry.content.id);
});
```
- [ ] Write `dead-air-ledger.mjs` by walking Dead Air as played today; where the walk finds a real gap, list it in the report to the coordinator instead of editing `dead-air.mjs` (owned elsewhere). Known candidates: "watchdog" in `fixedParts` sentences before the Architecture view; "tactic warmSpare" in the `move-spare` task before the tactic is named.
- [ ] `scripts/stargazer-walk-script.mjs <id>` prints, in walk order, each moment's ledger delta and every item's speaker and text. The reader's brief, used in every X.10: "You are a first-year student. You know only what this script has shown you so far. At every line, write what you think is going on, what you expect next, and how you would answer and why. Mark every line where you had to guess, felt told the answer, or met a word you did not know." The reader is a fresh Opus subagent given only the script's output.
- [ ] Extend `exercise-contract.mjs` with items 24 to 31; extend `step-listen.mjs` (card modes), `step-design.mjs` (plan before the run), `step-decide.mjs` (record fields, second table), `voyage-save.mjs` (`design.plan`, `card.written`, `card.ranking`, `decide.record.fields`; still version 2, new keys default when missing). Dead Air's behaviour does not change: its mode is `'choose-measure'`.
- [ ] Run, see the new tests fail, implement, see them pass with every existing Stargazer test green. Dead Air's reader walk goes to `docs/stargazer-walks/dead-air.md`.

---

## Group E2. A New Instrument Before Dawn (`new-instrument`, mission index 1, replaces The Signal)

**Skills:** maintainable-code, test-design, software-architecture, responsibility-driven-design, c4-model, pedagogical-advisor, wcag-aa-compliance, light-dark-mode, print-light-mode.

**Learning outcomes, decision, twist:** as in the exercises file. Quality: modifiability. About 13 minutes.

### E2.1 Starting design and growth

New beside Dead Air's parts: the analysis computer, pipes, and code modules in layers. As found (constructors from `example-constructors.mjs`; one host `Analysis`, 4 lanes):
```js
types: OpticalInput{frame:Frame → out:Frame, 1 ms}, Normalize{in → out, 1 ms}, DetectPulses{in:Frame → pulse:Pulse, 2 ms}, Report{pulse → line:ReportLine, 1 ms}
instances: optical, normalize, detect, report  (all on Analysis)
connectorTypes: FramePipe {kind:'pipe', writer/reader Frame, capacity 8}, PulsePipe {kind:'pipe', Pulse, capacity 8}
connectorInstances: p1 optical.out→normalize.in, p2 normalize.out→detect.in, p3 detect.pulse→report.pulse
workloads: replay {target optical.frame, completion report.line, periodic 10 ms until 100}; experiment horizon 200, seed 17
styleClaims: pipes-and-filters {source:[optical], filter:[normalize, detect], sink:[report]}
review.modules: [{id:'opticalInstrument',layer:1}, {id:'opticalInput',layer:2,uses:['opticalInstrument']},
  {id:'normalize',layer:3,uses:['opticalInput']}, {id:'detectPulses',layer:3,uses:['normalize']}, {id:'report',layer:3,uses:['detectPulses']}]
```
Verified in scratch: validates, the pipes-and-filters claim passes, the replay gives 10 report lines of 10.

### E2.2 Named designs, recognition, what is held fixed

`new-instrument-design.mjs`:
- `pipelineWithHeat(d)`: adds `heatInstrument`(1), `heatInput`(2), `matchHeat`(3, `uses ['detectPulses','heatInput']`, param `windowMs: 100`), `matchLog`(3); splices `matchHeat` into `p3` (detect → match → report, pulses pass through unchanged; matches to `matchLog`); `report.uses` becomes `['matchHeat']`. Claim: pipes-and-filters.
- `repositoryWithHeat(d)`: `opticalAdapter`, `heatAdapter` (2) write `Observation` to `store: ObservationStore` (2; the Studio's repository pattern: `write` sets state, guarded `read` emits); `normalize`, `detectPulses`, `matchHeat`, `report`, `matchLog` (3) read and write through the store. Claim: repository `{writer:[optical, heat], reader:[detect, match, report], store:[store]}` (pattern verified in scratch: claim passes, replay 10 of 10, module check clean).
- `repositoryRawHeat(d)`: the control. As `repositoryWithHeat`, with `matchHeat.uses` gaining `heatInstrument`. Its repository claim passes; its module check fails.
- Options in table order: `as-found` (no heat), `pipeline-heat`, `repository-heat`, `repository-raw-heat`.
- `recognise(design)`: by the claim's profile, the modules present and `matchHeat.uses`. Fixed, each with a sentence: the cameras' raw formats, service times, the replay, each pipe's capacity and single reader ("A New Instrument keeps each pipe with one reader, as the crew wired them."), the module list ("A New Instrument counts changes against the crew's module list, so it keeps the modules as they are named there.").
- The exercise text says once, in Decide's notes: "Each count starts from the same design without the heat stream. Moving today's pipeline onto a store is a one-time cost this table leaves out."

**Test (E2.2):**
```js
test('every named option is recognised; a changed fixed part is named', () => {
  for (const o of options) assert.equal(recognise(o.build(startingDesign())).optionId, o.id);
  const faster = structuredClone(pipelineWithHeat(startingDesign())); faster.types.find(t => t.id === 'DetectPulses').handlers[0].outcomes[0].durationMs = 1;
  assert.deepEqual(recognise(faster), { optionId: null, fixedPart: 'A New Instrument keeps every service time as the crew measured it.' });
});
test('the raw-format repository breaks a module rule', () => {
  assert.deepEqual(moduleViolations(repositoryRawHeat(startingDesign())).map(v => v.id), ['matchHeat']);
  assert.match(moduleViolations(repositoryRawHeat(startingDesign()))[0].message, /matchHeat on layer 3 uses heatInstrument on layer 1/);
  assert.deepEqual(styleViolations(repositoryRawHeat(startingDesign())), []);
});
```

### E2.3 Stimuli, counting, and the module sheet

Exercise 2 has no measured column: its stimuli are change requests. `measure-change.mjs` counts over a **module sheet**, exercise data that extends each Studio module record with what the Studio does not hold:
```js
sheet row = { id, layer, uses: [], contract: string, params: {}, reads: string[], writes: string[] }   // reads/writes: schema record kinds
```
Counting rules, exactly as the file states them: every existing module whose row differs counts one edit (a changed `uses`, `params` or `contract`); every changed `contract` counts one more; every reader of a schema kind whose shape changed counts one. Added modules and added schema kinds are listed, not counted.
- `changeFootprint(before, after) → { added: string[], edited: string[], contracts: string[], schemaReaders: string[], counted: number }`
- Changes: `addHeat(option)`, `widenWindow(design)` (`matchHeat.params.windowMs` 100 → 200), `replaceOptical(design)` (`opticalInstrument.contract` changes to the new camera's raw format).
- `measure(design, { stimulusId })` for `'add-heat' | 'widen-window' | 'replace-optical'` returns the footprint plus `rulesBroken: moduleViolations(design).length` and `replayLines` from one Studio run (`analyzeArchitecture`, `observed` of `replay`).
- `meetsCard(all)`: `all['add-heat'].contracts.length === 0 && rulesBroken === 0 && replayLines === 10`.

| Option | add heat: added / counted | widen window | replace optical | rules broken |
|---|---|---|---|---|
| pipeline-heat | heatInstrument, heatInput, matchHeat, matchLog / 1 (report: its input now comes from matchHeat) | 1 (matchHeat) | 1 (opticalInput) | 0 |
| repository-heat | heatInstrument, heatAdapter, matchHeat, matchLog / 0 | 1 (matchHeat) | 1 (opticalAdapter) | 0 |
| repository-raw-heat | same as above / 0 | 1 | 1 | 1 |

Counted by hand from the rules; the test computes them. Verified in scratch: the module check message and both claims.

**Test (E2.3):** `assert.deepEqual(changeFootprint(...))` for each row above; `widenWindow` counts 1 in both passing designs; `meetsCard` true for `pipeline-heat` and `repository-heat`, false for `as-found` (no match log) and `repository-raw-heat`.

### E2.4 Quality impact table

| Column | Quality, scenario | Evidence | Cell |
|---|---|---|---|
| `add-heat` | Modifiability: adding the heat stream | counted | `counted` with the edited names; **predicted** (choices 0, 1, 2) |
| `widen-window` | Modifiability: widening the match window from 100 to 200 ms | counted | **predicted** (0, 1, 2) |
| `replace-optical` | Modifiability: replacing the optical camera | comes due in Last Light | "Its input filter" / "Its adapter" |
| `rules` | Modifiability: module rules broken | counted | `rulesBroken` |
| `mid-run` | Availability: a part fails mid-run | argued | "Half-processed data stays in the pipes" / "Every reader waits on the store" |

`tableQuestion`: "Both designs meet the card. Which change tells them apart?" Choices: adding the heat stream (right: "Right. The pipeline has to change where the report's input comes from; the store's readers stay as they are."); widening the window ("That change costs one edit in both, to the matcher's window. It is in the table on purpose: not every change tells designs apart."); replacing the optical camera ("That one costs one module in both. Whether it stays that way comes due in Last Light.").

### E2.5 Instrument: the change footprint

`change-readout.mjs` `changeReadout(measurement, design) → { sentence, rows: [{ module, layer, mark: 'added'|'edited'|'contract'|'reader'|'same' }], rule? }`. Text line, for example: "Adding the heat stream: 4 modules added, 1 existing module edited (report: its input now comes from matchHeat), no public contract changed, module rules hold." `change-instrument.mjs` draws the module list in its three layers with a mark and a word per row (never colour alone), stepping through the rows one by one; **Pause** stops the stepping and shows all marks; the table lists module × change. "What this assumes": "The module list is the crew's. A module counts as edited when what it uses, its settings or its public contract changes."

### E2.6 Listen: interview, card, quality

Interview `new-instrument-interview.mjs` `newInstrumentScenario(crewScenario1)`: stakeholders Sophia, Mara, the captain; every turn `unrecorded: true`; turns are T2.1 to T2.5 under "To record". Card mode `'choose-stimulus-and-measure'`:
- Statement once complete: "When Sophia's heat camera joins the analysis before dawn, the change edits as few existing modules as it can, changes no public contract and breaks no module rule, and last night's replay gives the same optical report."
- Given: Source "Sophia, the ship's astrophysicist"; Environment "The analysis computer, the night before the star's next count".
- Stimulus choices: "The heat camera joins the analysis." (right: "Right. Sophia's question needs the heat data in the analysis, and the card asks what that change costs."); "The heat camera fails during the night." ("That would be a question for availability, as in Dead Air. Sophia is asking for something new to be added."); "The optical report is printed." ("Printing happens either way. The card needs the event the design must absorb, and that is the new camera.").
- Measure choices: "No existing contract changes, no module rule breaks, and the replayed report is the same." (right: "Right. Each part can be checked: a contract either changed or did not, and the replay either matches or does not."); "The analysis is easy to change." ("Easy for whom, by what count? Nobody could run a test that fails this."); "The change takes under an hour." ("Mara and the captain care about the change, not the clock. Time also depends on who types it; what the design decides is how many parts it touches.").
- Quality: Modifiability (right: "Right. The card asks what a change costs, not how the system behaves while it runs."); Availability ("Availability asks whether a service keeps working after a fault. Nothing fails here; something is added."); Performance ("How fast matches arrive matters, and the exercise leaves it argued. This card is about the change itself.").

### E2.7 Diagnose

- Prediction (needs: the pipeline diagram, `the report reads from detectPulses`, `pipes have one reader`; answerFrom those): "Kite adds the heat stream to today's pipeline. Which existing modules must change?" Choices: "None: new filters are added beside it." ("A pipe in this pipeline has one reader. The matcher needs the pulses, so it has to sit in the pipe between the detector and the report, and the report's input moves."); "The report, because its input now comes from the matcher." (right: "Right. Nothing in the report's code changes, but where its input comes from does, and that is an edit to a module that was finished."); "Every filter." ("Normalize and the detector produce what they always did. Only the module after the new filter feels it.").
- Run label: "Run the heat stream on today's pipeline" (applies `pipelineWithHeat` in a scratch copy and shows the footprint).
- Blocker question: "What makes adding a stream cost an edit here?" Choices: "Each filter is wired to the next, so a filter put in between changes the next one's input." (right: "Right. In a pipeline the order of the filters is part of the design, so adding a step moves a connection."); "The heat camera has its own format." ("Its format is handled by its own input filter, which is new anyway. The edit lands on the report."); "The pipeline is too slow." ("Nothing here is about time. The count is about which finished modules have to change.").
- After it, the handbook card **Pipes and filters** arrives.

### E2.8 Design: plan, tasks, controls, payoff

- Plan (`predict-cells`): "Before you build, predict two cells for the design you will choose. Adding the heat stream edits how many existing modules? Widening the window edits how many?" Choices 0, 1, 2 for each; saved as `decide.predictions`; feedback after the table opens.
- Tasks (goal plus where, never which design): `build` "Build a design that adds the heat stream. Your Studio has both the pipeline and the shared repository styles; the module list in Architecture review stays as the crew wrote it." `rules` "Run the module rules check on your design." `compare` "Save your design as a version and compare it with the design without the heat stream." `count` "Read the change count for each change request."
- Coach controls (simple controls for narrow screens): "Add the heat stream as a filter in the pipeline" and "Move the analysis onto a shared store with an adapter per camera", each applying its builder to the frame.
- Why question after a passing run: "Why does your design pass the card?" Choices adapt to the option: pipeline "The report's code and contract stay as they are; only where its input comes from moves." (right); repository "Each camera writes through its own adapter, so readers see observations, never a camera." (right); and for either "It has fewer boxes." ("Box counts are not the measure. The card counts contracts, rules and the replay.").
- Payoff (after the first passing run, Sophia, unrecorded): S2.P.

### E2.9 Decide, Guard, handbook, check-ins, reveals

- Record: Dead Air's fields plus `'revisit'`, chosen from: "A second team needs to replay old observations with new questions" (survives: repository yes, pipeline no; argued); "The analysis must keep up with a stream faster than the store can write" (survives: pipeline yes; argued); "The store fails mid-run" (survives: neither; argued).
- Guard: `kitePatch(design) → { design: matchHeat.uses += heatInstrument (pipeline: += heatInstrument, bypassing heatInput), words: { reader: 'matchHeat' } }`. Patch text K2.1. Broken line: decision (feedback: "Your decision kept each camera behind its own input or adapter. The patch lets the matcher reach past it."; scenario: "The card still asks for no broken rule. The patch breaks one underneath it."). Checks: `replay` "Replay last night's data and compare the report" (weak: passes, 10 of 10; weakPassed: "Passed. The replay never looks at which module reads which. Here is what it missed."); `window` "Count what widening the window touches" (weak: 1); `rules` "Run the module rules check" (right; rightFailed: "Failed: matchHeat on layer 3 uses heatInstrument on layer 1."). Correction K2.2.
- Handbook cards (SE Book terms, `book` links): `pipes-and-filters` (SEBook/architectural_styles/pipes_and_filters.md), `repository` (SEBook/architectural_styles/catalog.md, Shared repository), `layers` (SEBook/architectural_styles/layers.md), `modifiability` (SEBook/quality_attributes.md), `intermediary` ("Use an intermediary", from *Software Architecture in Practice*; the card says the SE Book's tactics chapter covers availability and performance only). `needed`: pipes-and-filters, repository, layers, modifiability.
- Check-ins asked at its start: `air`, `tactics`, asked by Mara with framings M2.1, M2.2. `checkInsOnFinish`: `change-cost` and `layer-bypass` (this exercise's own `content.checks`, below) due at `keep-watching`.
  - `change-cost`: "Two designs read the galley's recipe file. In one, the menu board and the shopping list each parse the file. In the other, an adapter parses it and both read its records. The file's format changes. How many modules are edited in each?" Choices: "Two, and one." (right: "Right. Every module that reads the format changes, and the adapter keeps that to one."); "One, and one." ("Each reader that parses the file has to change, so the first design edits both."); "Two, and two." ("The board and the list read records from the adapter, so they do not see the format.").
  - `layer-bypass`: "The bridge display sits on the top layer, the ship's records below it, the sensors at the bottom. To save a step, the display reads one sensor's raw value. It still shows the right numbers. What broke?" Choices: "The rule that a layer uses only the one below it: the display now changes whenever that sensor's format does." (right); "Nothing: the numbers are right." ("Right numbers today say nothing about the next sensor swap. The rule is about what a change will touch."); "The display got slower." ("One read fewer is, if anything, faster. The cost shows up at the next change.").
- Console (style `'highlight'`): visible at start: everything from Dead Air. Reveals: `module-check` at `task-open:rules`, Kite R2.1, task `rules`; `compare-versions` at `task-open:compare`, R2.2, task `compare`; `change-count` (a game part, added to `console-parts.mjs` by W1: label "The change count") at `task-open:count`, R2.3, task `count`.
- `calledIn` (at 4): `stimulusId 'replace-optical'`, label "The optical camera was replaced", sentence by option: "Rail B took the optical camera with it, and Mara fitted the pods' camera in its place. In your design that touched one module, its input filter, as your table said." / "...its adapter, as your table said."; entry `{ quality: 'Modifiability', scenario: 'Replacing the optical camera', value: '1 module', evidence: 'comes due' }`.

**Each step's thing worth finding out:** Listen: Sophia's question is about the cost of a change, and the replay is how the crew will know nothing broke. Diagnose: in a pipeline, a finished module pays for a new one. Design: the window change costs the same in both, and the plates are mirrors. Decide: the store buys cheap additions and makes every reader wait on one part. Guard: a shortcut that passes the replay still breaks the rule that keeps the next change cheap.

**Ledger (E2):** carries `dead-air`. Terms introduced here, at their moment: `pipe` and `filter` (Diagnose opening text: "A filter does one step and passes its output down a pipe to the next filter."), `module` and `layer` (the module list's caption at Design), `public contract` (card measure choice feedback), `repository` (Design control label: "A shared repository: every part reads and writes one store"), `adapter` (same caption), `modifiability` (quality choice). Discoveries: `downstream-edit` at `diagnose-run`; `mirrors` at `design-pass`; `layer-bypass` at `guard-check`. Facts from interviews: `heat-question`, `replay-same`, `raw-formats-differ`, `camera-wearing-out`, `fewer-parts-touched`, `dawn-deadline`.

**Tasks:**
- [ ] E2.1–E2.3: failing tests above plus `startingDesign validates and its claim passes`; see them fail; implement `new-instrument-design.mjs` and `measure-change.mjs`; see them pass.
- [ ] E2.4–E2.5: failing tests `predicted cells stay hidden until predicted` (through `qualityTable`), `the readout sentence names the edited module`, `rows mark every module once`; implement; pass.
- [ ] E2.6–E2.9: `new-instrument.mjs`, `-interview.mjs`, `-entry.mjs`; failing test `contractProblems(entry)` is empty and `revealProblems(entry)` is empty; pass.
- [ ] E2.9 Guard test: `the weak checks pass the patch and the rules check fails it` with the three `run` results above.
- [ ] Ledger: write `new-instrument-ledger.mjs`; `walkProblems` empty.
- [ ] Browser spec `tests/stargazer-exercise-2.spec.js` (`test.fixme` until W3): one keyboard path; the footprint sentence changes after applying the other design; the instrument pauses; narrow screen with simple controls; light, dark, print; scoped WCAG audit; **[blocked: mission mode]** the three reveals by keyboard.
- [ ] E2.10 reader's walk to `docs/stargazer-walks/new-instrument.md`; change every line the reader marked; rerun the ledger test.

---

## Group E3. Keep Watching the Star (`keep-watching`, mission index 2, replaces Double Echo)

**Skills:** as E2. Quality: freshness against completeness. About 16 minutes.

### E3.1 Starting design and growth

The analysis from exercise 2 now feeds a collector. New element kinds: a blocking call, a connector with a capacity, a job that holds a component. As found (one host `Ship`, 4 lanes):
```js
types: Collector{tick → out:Reading, 0 ms}, Dispatcher{in:Reading → archive, guide (emitted in that order)},
  Archive{store:Reading → stored, 25 ms; recalibrate:Stall → resumed, 2000 ms}, Guidance{update:Reading → steered, 10 ms}
instances: collector, dispatcher (WaitingCapacity 64), archive (1), guidance (8)
connections: c collector.out→dispatcher.in (queue); a dispatcher.archive→archive.store (call); g dispatcher.guide→guidance.update (call)
workloads: readings per 200 ms window (30 workloads 'r0'…'r5800', periodic 50 ms, deadline 200, observation stored deadline 5000)
           + recalibrate {once at 1000, target archive.recalibrate}; experiment horizon 10000, seed 17
styleClaims: call-return {caller:[dispatcher], callee:[archive, guidance]}
```
The student sees one periodic workload; `windowed(design)` splits it before running, because a run holds at most 32 workloads and 300 trace events.

### E3.2 Named designs and recognition

- `as-found`; `reordered` (dispatcher emits guide, then archive); `publish-subscribe` (a Publish–subscribe connector `readings`: publisher collector, subscribers archive and guidance, each WaitingCapacity 64; the dispatcher is removed); `dispatcher-queues` (accepted: the dispatcher sends through two Message queue connectors, capacity 64, overflow drop newest; archive and guidance WaitingCapacity 0 and 1 as needed); `waiting-broker` (control: a `broker` component and two Message queues, archive capacity 16, guidance 64, overflow **block**).
- Fixed: the readings, the stall, service times, the dispatcher's inbox of 64 where it exists, and the archive's single waiting place. Sentences: "Keep Watching the Star keeps the collector's rate, the archive's recalibration and every service time as Mara measured them."
- **Finding for the owner:** the Studio's publish–subscribe check refuses the waiting broker (its channel-to-subscriber binding is a message queue, which the profile does not permit). The control is a publish–subscribe design by its builder's label and claim; the check, which reads the connections, rejects that claim. Decide's note says: "Its builder called it publish–subscribe. The Studio's style check disagrees, because a channel that waits is not the style's channel." Guard's right check stays the stall replay, as the file says.

### E3.3 Stimuli and measurement

`measure-stream.mjs`: `measure(design, { stimulusId: 'stall' | 'calm' | 'long-stall' })`: one Studio run of `windowed(design)` with the recalibration at 1000 ms for 2000 ms (`long-stall`: 4000 ms; `calm`: no recalibration). Reads per window `latency.maxMs`, `latency.minMs`, `arrivals`, `latency.n`, and the `stored` observation's `observed` and `latency.maxMs`. Returns `{ worstAgeMs, gapBoundMs, missingGuidance, worstArchiveDelayMs, missingArchive, firstStaleWindowMs, windows: [{ atMs, ageMs, archiveDelayMs }] }`. `meetsCard(all)`: stall: `worstAgeMs <= 200 && gapBoundMs <= 200 && missingArchive === 0 && worstArchiveDelayMs <= 5000`.

- **The stall is a Studio job, not a stand-in.** The recalibration is a 2-second job on the archive; the archive does one job at a time, so readings wait in its queue or in the connection, which is what "a stall that keeps the waiting work" means. "What this assumes" says: "The archive's stall is a recalibration job that holds it for two seconds; readings wait for it." When the Studio's stall at a set time lands, `stallJob` is replaced and the text names it.
- **[blocked: longest gap between completions]** Stand-in `longestGapBound(windows)`: completions of consecutive readings are 50 ms apart plus the difference of their ages, so the gap is at most `50 + worstAge − bestAge`. It decides every named design (fresh designs: 50 ms; stale ones fail on age first). The instrument says "at most" until the Studio reports the gap.
- **[blocked: queue depth over time]** Stand-in: the per-window archive delay series. The instrument's second row shows "how late the archive is" per 200 ms window; the reveal `queue-depth` is skipped until the merge and its task is done on the stand-in row.

Verified by Studio runs in scratch (2026-12-21, 4 to 33 ms each):
- as-found: worst guidance age 2010 ms, archive worst 2000 ms, none missing, stale from the window at 1000 ms.
- reordered: 1985 ms (the first stall reading took 10 ms), archive worst 2025 ms.
- publish-subscribe (64): 10 ms, gap bound 50 ms, archive worst 2000 ms, none missing, the window from 5000 ms at 25 ms.
- dispatcher-queues (64, drop): as publish-subscribe.
- waiting-broker (16, block): 1135 ms, stale from the window at 1800 ms, archive complete, worst 2000 ms.
- Long stall (4 s): publish-subscribe 64 loses 16 with guidance at 10 ms; dispatcher-queues drop loses 15; queues of 64 that block keep every reading and let guidance reach 735 ms.

The waiting broker's queue fills 850 ms into the stall, not 800: the archive's own waiting place holds one more reading. The file's "0.8 s" becomes "about 0.85 s" on screen; tell the owner.

**Tests (E3.3)**, with these exact values: `as-found` `worstAgeMs 2010`, `worstArchiveDelayMs 2000`, `missingArchive 0`; `reordered` `worstAgeMs 1985`; `publish-subscribe` `worstAgeMs 10`, `gapBoundMs 50`, `worstArchiveDelayMs 2000`, `windows.find(w => w.atMs === 5000).archiveDelayMs === 25`; `waiting-broker` `worstAgeMs 1135`, `firstStaleWindowMs 1800`, `missingArchive 0` (test name: `the waiting broker lets guidance go stale`); `meetsCard` true for exactly `publish-subscribe` and `dispatcher-queues`; one `measureAll` under 50 ms after a warm-up run.

### E3.4 Table

| Column | Evidence | Cell |
|---|---|---|
| Guidance stays fresh | measured | "Yes" / "No: readings up to 2.0 s old" |
| Archive is complete | measured | "Yes, worst reading 2.0 s late" / "No: N lost" |
| Adding a third consumer | counted, **predicted** (0 or 1 existing components edited) | `partsTouched(design, addConsumer(design)).changed` filtered to `types:` and `instances:` ids that existed before |

`addConsumer`: a `BridgeDisplay` (5 ms) as a new subscriber or a new dispatcher output. Verified: call-and-return gives `types:Dispatcher changed` (1); publish–subscribe gives only additions and `connectorInstances:readings changed` (0 components). The note under the table: "Freshness comes from the connection; who has to know the consumers comes from the style. The dispatcher with its own queues is accepted: it differs from publish–subscribe in the last column only."

`tableQuestion`: "Your design and one other meet both cards. What does yours give up?" `costsOf`: publish-subscribe "Nothing measured; a new consumer edits no existing part, but nobody knows who receives a reading" (argued half in words); dispatcher-queues "A third consumer means editing the dispatcher". `compareWith`: the other passing row.

### E3.5 Instrument: the stream timeline

`stream-readout.mjs` `streamReadout(m) → { sentence, rows: { guidance: [{ atMs, ageMs }], archive: [{ atMs, delayMs }] }, limitMs: 200 }`. Sentence examples: "During the stall guidance's readings were up to 2.0 seconds old; the archive was complete, its worst reading 2.0 seconds late." / "Guidance stayed fresh, every reading at most 10 ms old; the archive caught up by second 5." Two rows of 30 bars (0 to 6 s) with the 200 ms line drawn and labelled, values in words on focus; Pause stops the sweep; table of windows. "What this assumes": the collector's rate, the recalibration job, windows of 200 ms, the gap bound.

### E3.6 Listen

Interview T3.1 to T3.5 (Malik, Sophia, Mara). Two cards: **Timeliness** (Malik) and **Completeness** (Sophia, given in full). Mode `'type-and-compare'` on Timeliness's measure: field label "Response measure", hint "What a test of guidance would count, with its limit and unit". Model answer: "Every guidance update is at most 200 ms old, and no gap between updates exceeds 200 ms." Checklist: "Names what is counted" (holds: `/old|age|gap/`), "Gives a limit with a unit" (`/\d+\s*(ms|milliseconds?|s)\b/`), "Covers both: age and gap" (`/old|age/` and `/gap|between/`). The student marks each, may revise, then continues; the model answer replaces theirs on the card and theirs is kept in the record. Completeness: "Every reading is in the archive within 5 seconds of capture, none missing."

### E3.7 Diagnose

- Prediction (answerFrom: `dispatcher-calls-archive-first`, `call-waits` from the Studio's `{caller = waits}` label met in Dead Air's Architecture view, `archive-stall`): "The archive recalibrates for two seconds at second 1. What does guidance do?" Choices: "It keeps updating; the archive is a different component." ("They are different components, but one dispatcher serves both and waits for each reply in turn."); "It gets nothing new for about two seconds, then catches up." (right: "Right. The dispatcher waits for the archive's reply before it calls guidance."); "It stops for good." ("When the archive resumes, the dispatcher's waiting readings go through. Guidance gets them late, not never.").
- Run label "Run the archive's stall".
- Blocker: "Why does the archive's stall reach guidance?" Choices: "The dispatcher waits for the archive's reply, so guidance waits with it." (right); "Guidance is too slow." ("Guidance takes 10 ms per reading; it sat idle for two seconds."); "The archive's queue is too small." ("The archive held its readings; nothing was lost. The time went into waiting.").
- Card arrives: **Call–return** (SE Book connectors chapter, Synchronous call–return).

### E3.8 Design

- Plan (`mark-connections`): for each connection in the student's planned design, three fields: "Does the sender wait?" (yes / no), "How many readings can it hold?" (number, hint "Readings it can hold before it is full"), "When it is full" (the sender waits / the new reading is dropped / the oldest is dropped). Committed before the instrument reacts; compared with the run afterwards, one sentence per connection.
- Tasks: `connections` "Open a connection's properties and set how it behaves when full." `fresh` "Make a design whose guidance stays fresh through the stall, with the archive complete." `style` "Claim a style for your design and run the style check."
- Coach controls / simple controls: "Swap the order of the dispatcher's calls", "Publish readings to subscribers, each with its own queue", "Give each consumer its own queue behind the dispatcher".
- Why question: "Why does guidance stay fresh in your design?" Right: "Nothing between the collector and guidance waits for the archive." Others: "It is publish–subscribe." ("A broker that waits is publish–subscribe by name and goes stale. What keeps guidance fresh is a connection that does not wait."); "The archive is faster." ("The archive's speed is fixed; it still stops for two seconds.").
- Payoff: Malik M3.P.

### E3.9 Decide, Guard, handbook, check-ins, reveals

- Record: Dead Air's fields, revisit, and `'evidenceRun'`: "The run that could have proved your decision wrong", chosen from the runs the student made (each listed with its numbers), with feedback if they cite the calm run ("A run with no stall could not have failed your design; the stall run could."). Revisit choices: "Readings rise to 60 a second for longer than 3.2 seconds" (survives: no; measured by arithmetic: 64 places fill at 20 a second net, 64 / 20 = 3.2 s; it comes due in Last Light's buffer question); "A fourth consumer joins" (survives: publish-subscribe yes); "The archive stalls for 4 seconds" (survives: no, measured as `long-stall`).
- Guard: `kitePatch(design) → { design: waitingBroker(design), words: { consumers: ['archive', 'guidance'] } }` (same shape for either passing design). Text K3.1. Checks: `calm` "Run normal collection with no stall" (weak: passes); `complete` "Check that every reading reaches the archive during the stall" (weak: passes, 0 missing); `stall` "Replay the stall and read guidance's worst age" (right; rightFailed: "Failed: after the archive's queue filled, about 0.85 s into the stall, guidance's readings were up to 1.1 seconds old."). Correction K3.2.
- Handbook: `publish-subscribe` (SEBook/architectural_styles/pubsub.md), `call-return` (SEBook/architecture/connectors.md), `bound-queue-sizes` and `introduce-concurrency` (SEBook/architectural_tactics.md, Performance Tactics), `safe-to-repeat` (the `retry` lesson's card; also called idempotence; the archive discards repeats by source and sequence number; redelivery is left out because the Studio has no acknowledgements). `needed`: call-return, publish-subscribe, bound-queue-sizes, introduce-concurrency.
- Check-ins at start: `change-cost`, `layer-bypass`, asked by Sophia (S3.1, S3.2). `checkInsOnFinish`: `styles` and `retry` due at `last-light`.
- Console (style `'line'`): `connection-properties` at `task-open:connections` (R3.1); `queue-depth` at `step-open:decide` (R3.2) **[blocked: queue depth over time]**; `style-check` at `task-open:style` (R3.3). `connection-properties` and `queue-depth` are added to `console-parts.mjs` by W1.
- `calledIn` (at 4): `stimulusId 'long-stall'`, label "The archive stalled again, for four seconds". Sentences: publish-subscribe "The archive stalled for four seconds. Guidance stayed fresh, and the archive's queue of 64 overflowed: 16 readings were lost. Your record named a longer stall as the condition to revisit." / dispatcher-queues same numbers with 15 lost. Entry `{ quality: 'Completeness', scenario: 'A four-second stall', value: '16 readings lost' | '15 readings lost', evidence: 'comes due' }`.

**Worth finding out:** Listen: two crew members need different promises from the same readings. Diagnose: a stall in one consumer reaches the other through a connection that waits. Design: reordering the calls saves one reading, and a style's name does not keep guidance fresh. Decide: which run could have failed the design. Guard: a broker that waits keeps every reading and loses freshness.

**Ledger (E3):** carries `new-instrument`. Terms: `dispatcher`, `call` (with "waits for the reply"), `queue`, `capacity`, `publish–subscribe`, `subscriber`, `broker` (each introduced in the caption of the part that shows it), `freshness`, `completeness` (card titles). Discoveries: `waiting-connection-spreads-stall` at `diagnose-run`; `reorder-saves-one` at `design-run:reordered`; `broker-waits` at `guard-check`. Facts: `newest-reading`, `fifth-of-second`, `every-reading`, `five-seconds`, `archive-recalibrates`, `memory-tight`, `display-froze-yesterday`.

**Tasks:** as E2's eight, with E3's tests; browser spec `tests/stargazer-exercise-3.spec.js` adds `the timeline's sentence changes when the dispatcher's calls are reordered`. E3.10 reader's walk.

---

## Group E4. Last Light (`last-light`, mission index 3, replaces the old Last Light)

**Skills:** as E2. Quality: performance under overload, with competing stakeholders. About 15 minutes.

### E4.1 Starting design and growth

Rail B has failed (called in from Dead Air). New: a host's scheduling, deadlines per scenario, a call among subscriptions. As found:
```js
hosts: Pods (4 lanes), Processor (1 lane, scheduling 'arrival')
types: Tracker{fix → publish:Position}, Docking{fix → ask:Position; acted:Done → confirmed:Docked},
  CrewAir{report → done, 2 ms}, PodAir{report → done, 2 ms}, Voice{report → done, 3 ms}, Charts{report → done, 4 ms}
instances: tracker, docking on Pods; crewAir, charts, voice, podAir on Processor, in that order
connections (as found, "every listener called in turn"): tracker calls crewAir, charts, voice, then docking calls podAir (all 'call')
workloads: crewAir (deadline 2), charts (10), voice (7), podAir (4), each once at 0, listed in that order, priorities 9, 3, 5, 8
```
**Held fixed and stated on screen:** the workload order, crew air's report first. Verified Studio behaviour (shared plan finding 3): two jobs reaching an idle one-lane host at the same tick start in listed order under every policy; only the jobs still waiting are ranked by the policy.

### E4.2 Named designs

Two independent parts, as the file insists:
- **Connection** (the table's rows): `called-in-turn` (as found), `all-subscribe` (one Publish–subscribe connector, pod air a subscriber), `call-for-pod-air` (subscriptions for crew air, voice, charts; docking calls pod air). Control: `all-subscribe` is named "publish–subscribe" and fails "docking knows".
- **Frame plan** (controls, recognised from the design): `scheduling` ∈ `arrival | deadline | priority` (the Processor's policy), `voice` ∈ `full (3) | sampled (1)`, `charts` ∈ `full (4) | sampled (2)`: sampling is a shorter service time, as section 21 says; "What this assumes" states it.
- `recognise(design) → { optionId, controls: { scheduling, voice, charts } }`; fixed: hosts and lanes, crew air's and pod air's times, deadlines, listed order.

### E4.3 Measurement

`measure-frame.mjs` `frameModel(design)`: the four workloads aimed at each listener directly on the Processor with the design's policy, priorities and durations (the connection structure is counted, not timed). `measure(design, { stimulusId: 'frame' })` → `{ finish: { crewAir, podAir, voice, charts }, late: string[] }` from each workload's `latency.maxMs`. Verified in scratch:

| Policy | voice / charts | crew air | pod air | voice | charts |
|---|---|---|---|---|---|
| arrival | full / full | 2 | 11 late | 9 late | 6 |
| arrival | sampled / sampled | 2 | 7 late | 5 | 4 |
| deadline or priority | full / full | 2 | 4 | 7 | 11 late |
| deadline or priority | sampled / full | 2 | 4 | 5 | 9 |
| deadline or priority | full / sampled | 2 | 4 | 7 | 9 |
| deadline or priority | sampled / sampled | 2 | 4 | 5 | 7 |

`meetsCard`: nothing late. Three passing plans; pod air finishes exactly at its deadline in each ("no slack" goes in the record's costs).

Counted, `docking-knows(design)`: `styleViolations` of the claim `call-return {caller:[docking], callee:[podAir]}` is empty (verified: empty with the call, two violations when pod air subscribes). `bridge-display(design)`: existing components edited when a `BridgeDisplay` listener is added (called-in-turn: the tracker; otherwise 0).

**The buffer prediction** (plan kind `'predict-buffer'`), arithmetic in `bufferLastsFrames(bufferFrames)`: with crew air, pod air and voice in full, the charts get 3 ticks a frame and need 4, so they fall one tick behind per docking frame; a buffer holding 2 frames of charts (8 ticks) lasts 8 frames, a buffer of 4 lasts 16. Docking that runs 20 frames loses the charts in both, silently. **Not a Studio run:** in the Studio, buffered charts on the same non-preemptive lane delay crew air (scratch run: crew air up to 6 ticks late), so the honest model is the charts' backlog deferred off the frame; the instrument says "calculated". Tests: `bufferLastsFrames(2) === 8`, `bufferLastsFrames(4) === 16`, `lostAt(2, 20) === 9`, `lostAt(4, 20) === 17`.

**Tests (E4.3):** each row of the table above as `assert.deepEqual(measure(...).finish, …)`; `publishing pod air loses docking's answer`: `docking-knows` false for `all-subscribe` and for Kite's patch, true for `call-for-pod-air`.

### E4.4 Tables

Table 1 (connections, counted): "Docking knows pod air acted", "Adding the bridge display" (predicted: 0 or 1). Table 2 (`tables[1]`, the frame, measured): rows are the three passing frame plans plus as-found; columns crew air, pod air, voice, charts with "tick N, on time / late"; the student's row marked.

`tableQuestion`: "Three plans meet every card. Who is served worse in yours?" Choices built from the student's sampling (right: their own sampled listener or both, and the person who pays); "Nobody: everything is on time." ("Everything is on time because something runs sampled. Someone agreed to less, and the record names them.").

### E4.5 Instrument: the frame

`frame-readout.mjs` `frameReadout(m) → { sentence, bars: [{ listener, from, to, due, late }], limit: 10 }`. Sentence: "Crew air finished at tick 2 and pod air at tick 4, exactly on its deadline; the voice channel ran sampled and finished at 5, the charts in full at 9." A ten-tick ruler with each job's bar, its deadline marked and labelled in words; Pause; table.

### E4.6 Listen, Diagnose, Design, Decide, Guard

- Preface: called-in items from exercises 1 to 3.
- Interview T4.1 to T4.6. Mode `'rank-and-write'`: four cards in the Requirements view (crew air: captain; pod air with docking knowing: Mara; voice: Malik; charts: Sophia). `rankRule`: crew air and pod air must be first and second, in either order (feedback when not: "Both air cards keep people breathing; voice and charts can run sampled. Put the two air cards first."); voice and charts in either order, saved as `card.ranking` (no right answer; Decide reads it). Write: the charts card's response measure, hint "What a test of the charts would count, with its limit", checklist "Has a limit in ticks", "Says what happens to a position that is not charted in full".
- Diagnose prediction (counter-intuitive): "Kite runs the voice channel and the charts sampled, with the processor taking reports in arrival order. Is pod air on time?" Choices: "Yes: sampling frees four ticks." ("It frees them, but in arrival order pod air still waits behind the charts and the voice, and finishes at tick 7."); "No: the order still puts pod air last." (right: "Right. Sampling changes how long the jobs take, not which goes first."). Run "Run the docking frame". Blocker: "What makes pod air late?" right "The processor takes the reports in the order they arrive." Card **Schedule resources** arrives.
- Design plan (`predict-buffer`): "Kite suggests a buffer for the charts so both run in full. A buffer of 2 frames lasts how long? And a buffer twice as large?" Choices for the second: "Twice as long" (right after the instrument: "Right: 16 frames instead of 8. Docking that runs 20 frames still loses the charts, and nobody is told."); "For as long as docking needs" ("A buffer fills whenever work arrives faster than it leaves. Doubling it doubles the time, not the rate."). Tasks: `schedule` "Choose how the processor picks the next job." `sample` "Decide what runs sampled, and who you will tell." `pod-air` "Make sure docking learns that pod air acted." Controls: scheduling policy (the Studio's own field), voice and charts full or sampled.
- Decide: record fields plus `'whoPays'`: "Who is served worse, and did they agree?" (problems if empty, or if it names no crew member). Revisit: "Docking runs longer than planned" (survives: sampled plans yes), "A fifth listener needs the processor" (survives: none).
- Guard: patch K4.1 (`kitePatch`: pod air becomes a subscriber). Checks: `frame` "Replay the docking frame and read pod air's finish tick" (weak: 4, passes); `display` "Add the bridge display and count what it touches" (weak: 0, passes); `style` "Run the style check on the claim that docking calls pod air" (right; rightFailed: "Failed: docking no longer calls pod air, so nothing tells it that pod air acted."). Correction K4.2.
- Ending: `logEntry` supplies `plan: { voice, charts }` from controls (`'full'|'sampled'`); `ending(plan)` unchanged: neither full → "A Second Reading", voice full → "First Rain", charts full → "Another Blue World". Test `the ending follows what was kept in full`: three plans, three titles.
- Handbook: `schedule-resources`, `prioritize-events`, `manage-sampling-rate`, `bound-queue-sizes` (from exercise 3, with "used again"), `degradation` (the `overload` lesson's card, retitled to the book's term). `needed`: schedule-resources, prioritize-events, manage-sampling-rate, call-return.
- Check-ins at start: `styles`, `retry`, asked by Malik (L4.1, L4.2). `checkInsOnFinish`: `overload`, `queue` due at `builders-machine`; `tradeoffs` stays due at the debrief.
- Console (`'line'`): `requirements-view` at `step-open:listen` (R4.2, task `rank`); `host-scheduling` at `task-open:schedule` (R4.1).

**Worth finding out:** Listen: eleven ticks of work, ten ticks of time, and someone must get less. Diagnose: sampling alone does not save pod air; the order does. Design: a buffer twice as large buys twice the time, not safety. Decide: who pays, and that pod air has no slack. Guard: publishing pod air keeps the timing and loses the answer.

**Ledger (E4):** carries `keep-watching`. Terms: `tick` (carried), `scheduling`, `deadline`, `priority`, `sampled`, `frame`. Discoveries: `order-not-sampling` at `diagnose-run`, `buffer-buys-time` at `design-plan-result`, `answer-lost` at `guard-check`.

**Tasks:** as E2's eight with E4's tests, plus `the ending follows what was kept in full`. E4.10 reader's walk.

---

## Group E5. The Builders' Machine (`builders-machine`, mission index 4, new)

**Skills:** as E2. Availability and safety, read then decided. About 14 minutes, no coach.

### E5.1 Part 1, read: the shell's control (Diagnose)

Read only, the largest design yet: eight plates in two rings of four, each plate on its own host `PlateA1`…`PlateB4` (2 lanes): `PlateSensor` (tick → position, 1 ms), `PlateRule` (position → turn and tell, 1 ms; neighbour → nothing), `MirrorDrive` (turn → turned, 1 ms); queued connections sensor → rule → mirror, and each rule tells the next plate's rule in its ring. Workloads: one per plate, periodic 10 ms until 400. Claims: peer-to-peer over the eight rules. Verified: validates, the peer-to-peer claim passes; with ring B's hosts down from 100 to 300 ms (outage at a set time, on master) ring A turns 40 of 40, ring B 20 of 40.

Diagnose (no coach; feedback still explains): "Which style does the shell's control follow?" (peer-to-peer, right; "process control, one loop per plate" also right as the second of two marks; central control wrong: "Nothing in this design gives another part orders; every plate runs the same rule."). "Which tactic from Dead Air do you see?" (redundancy across many plates, right; heartbeat: "The plates tell neighbours their position, but nothing watches for silence."). Prediction: "Ring B loses power for 200 ms. What happens to ring A?" (keeps turning, right; stops: "Ring A's plates sense and turn on their own; nothing in them waits for ring B."; "Ring A takes over ring B's mirrors" — "No plate can turn another's mirrors.") Run "Cut ring B's power". Then the reading question: "What could stop every plate at once?" right "A flaw in the rule they all share" ("as in Dead Air: one shared thing is one shared way to fail").

### E5.2 Part 2, decide: twelve probes (Design)

`builders-machine-design.mjs` (Studio design shown, read and edited in the Studio for structure): `central` (the Stargazer's `coordinator` sends `Open` to each probe over a link, with acknowledgements) and `delegated` (the coordinator sends a `Plan {version, opensAtMs, expiresAtMs}`; each probe has a local `ShutterTimer`). Claims: central `client-server`; delegated: none required. Recognition by which component sends the `Open`.

### E5.3 The fixed trace (not a Studio simulation)

`measure-trace.mjs` is plain arithmetic over a fixed trace. It is **not** a Studio simulation, because the Studio has no clocks, no clock uncertainty and (on master) no link failing at a set time. Everything it shows says "calculated on a fixed trace". The fixture:
- The dim is at `t = 0`. The link takes 100 ms each way. Probe clock offsets, fixed: `[-9, -7, -5, -3, -1, 0, 1, 2, 4, 6, 8, 10]` ms (Mara: within 10 ms).
- Plan v7 authorised at −60 000 ms: open at 0, expires at +1 000. Plan v6, the previous count's: open at −1 140 000 (19 minutes earlier), expired at −1 139 000. Sophia's revision moves the next dim from v6's predicted +300 to 0.
- Stimuli: `link-fails` (link down from −250 ms); `late-command` (v6's `Open`, delayed in a relay, arrives at every probe at −500 ms); `cut-off-probe` (probe 7's link fails before v7 reaches it; it holds v6, which in Kite's patch has no expiry and repeats every count, so it would open at +300).
- `traceRun(design, stimulusId) → { opened: [{ probe, atMs }], onTime: number /* within ±20 ms */, wrongMoment: number, restingAndSaidWhy: number[] }`.

| Design | link-fails | late-command | cut-off-probe |
|---|---|---|---|
| central, no versions | 0 of 12 open | 12 open at −500 (wrong moment) | — (central sends live) |
| central, with versions | 0 of 12 | 0 | — |
| delegated, with expiry | 12 of 12 within ±10 ms | 0 (expired) | probe 7 rests and reports why; 11 open on time |
| delegated, no expiry (Kite's patch) | 12 of 12 | 0 | probe 7 opens at +300: 1 wrong moment |

`meetsCard`: `link-fails.onTime === 12 && late-command.wrongMoment === 0 && cut-off-probe.wrongMoment === 0`. Tests assert every cell above, and `the trace says it is not a simulation` (`readout.sentence` and `assumes` both contain "fixed trace").

**[blocked: a link that fails at a set time]** only for showing the link failure inside the Studio's own run; the trace does not need it.

### E5.4 Steps without a coach

- Listen, mode `'write'`: the student types every part of one card (stimulus, artifact, response, measure, quality) after interviews T5.1 to T5.5. Checklist per part; the model answer appears only after they continue: "When the link to the probes fails up to 250 ms before a dim, all twelve shutters open within 20 ms of the dim, and no shutter ever acts on an expired or replaced plan." Quality: availability and safety.
- Diagnose: E5.1.
- Design: plan `'free'` ("Your plan, in one line: which design, and why."); tasks state goals only: "Choose who holds the authority to open the shutters, and run the three tests." No hint, card or Show me (`stuck: null`). Simple controls: central / delegated, versions on or off, expiry on or off.
- Table: measured columns from the trace (three stimuli), argued: "Changing the plan at the last moment": central "Possible while the link is up"; delegated "Not possible once a probe is cut off".
- Decide: record fields `'free'` (one text, problems only if empty or under 15 words) plus the rubric's prompts as a checklist beside it: names the cause, cites a number and its evidence kind, names the cost and who pays, gives a reversal condition.
- Guard: patch K5.1. Checks: `link` "Cut the link 250 ms before the dim" (weak: passes, 12 of 12); `late` "Deliver last count's command late" (weak: passes, 0); `cut-off` "Cut one probe off before the new plan reaches it, and run to the next dim" (right; rightFailed: "Failed: probe 7 opened at +300 ms on a plan that had been replaced."). Correction K5.2.
- Decide's notes carry the file's "What the exercise never claims", verbatim.
- Handbook: `peer-to-peer` (catalog.md), `delegated-authority` ("also called a bounded authorisation"; argued from the brief: versioned plan, expiry, safe default), `safe-default`, `heartbeat` (used again). Check-ins at start: `overload`, `queue` asked by Mara (B5.1, B5.2). `checkInsOnFinish`: `delegated` (own check, due `debrief`): "A rover is given a drive plan valid until noon. Its radio fails at eleven. At one, it still has the plan. What should it do?" right "Stay put and report that its plan expired."; "Finish the plan" ("The plan's authority ended at noon; acting on it now is acting on nobody's orders."); "Drive back to base" ("That is a new action nobody authorised either. The safe default is to stop.").
- Console: `visibleAtStart: 'all'` minus nothing: one reveal R5.1 at `step-open:diagnose`, parts `['all-remaining']`, which `scaffold.mjs` expands to every catalogue part not yet revealed (a contract gap: reveals may hold more than two parts here only; W1 relaxes rule 3 for an exercise with `console.revealAllAtOnce: true`).

**Worth finding out:** Listen: the student can write a measurable card unaided. Diagnose: a machine with no centre survives losing a ring, and shares one way to fail. Design: who holds authority decides what a cut link does. Decide: delegation cannot be revoked once a probe is cut off. Guard: authority without expiry outlives the plan.

**Ledger (E5):** carries `last-light`. Terms: `peer`, `probe`, `shutter`, `authority`, `plan version`, `expiry`, `safe default`. Discoveries: `ring-independent` at `diagnose-run`, `link-kills-central` at `design-run`, `no-expiry-acts` at `guard-check`.

**Tasks:** as E2's eight with E5's tests; E5.10 reader's walk.

---

## W1. Registration and console parts (sequential)

**Files:** `exercise-registry.mjs`, `console-parts.mjs`, `scaffold.mjs` (`revealAllAtOnce`), `scripts/tests/voidbound-recordings.test.js`.
- [ ] Failing test: `entries.map(e => e.content.id)` equals `['dead-air','new-instrument','keep-watching','last-light','builders-machine']`; `entryForMission(1..4)` returns them; every entry passes `contractProblems`, `revealProblems`, `walkProblems`.
- [ ] Add parts `change-count`, `connection-properties`, `queue-depth`, `all-remaining`. Add every line under "To record" to `silent`; add readers `'exercises/*-interview.mjs': 'crew interviews for exercises 2 to 5'`.
- [ ] Run; see failures; register the four entries; pass.

## W2. Removing the old missions 2 to 4 (sequential)

Remove, each with the test that described it (replace, never skip):
- When `new-instrument` is registered: The Signal's `briefing`, `hint` and step text in `voyage.mjs` `missions[1]`; `game.mjs`'s special case for the `'blocking'` plan; `mission-checks.mjs` and `studio-model.mjs` parts for mission index 1; `tests/voidbound.spec.js` mission 2 tests; `scripts/tests/voidbound.test.js` cases for mission 1's checks.
- When `keep-watching` is registered: Double Echo's `briefing`, `hint`; `mission-checks.mjs` idempotence plans; `studio-model.mjs` mission 2 design (keep `queueJobs`, `rescueJobs` while `drills.mjs` uses them); its spec tests.
- When `last-light` is registered: `legacy-bridge.mjs` (mission 4 no longer reads `deployed[0].plan` or `airDesign`); `simulation.mjs`, `mission-checks.mjs`, `workbench.mjs`, `quick-setup.mjs`, `review.mjs`, `studio.mjs` `evidencePanel` and `openDecision` once `rg` shows no importer; `library-coaching.mjs`'s `stage.step` 1 to 4; `console.mjs` `nextTask` for missions; the four-step flow in `game.mjs`; `scripts/tests/stargazer-legacy.test.js`. Keep `voyage.mjs` `missions[i].lesson`, `log`, `recap` and `ending(plan)`.
- The old missions' recorded clips stay in `crew-dialogue.mjs`, unreached; list them for the story script.
- [ ] `rg` every removed export first; `voidbound.test.js` stays green apart from its known facial-solve failure.

## W3. Game wiring and storage (sequential)

**Files:** `game.mjs`, `cookies.html`, `settings.html`, `tests/stargazer-shared.spec.js`.
- [ ] Failing Playwright tests: `after each exercise the bridge continues with the next`; `Last Light's preface shows three called-in decisions, in exercise order`; `ending after Last Light` (seeded plans give the three titles); `a check-in before exercise 3 asks Sophia's two checks`.
- [ ] `cookies.html`: the `stargazer-voyage` purpose adds "your written scenario cards, the plan you commit before each run, your card ranking in Last Light". No new key or storage.
- [ ] Turn on every `test.fixme` that does not wait for a Studio feature.

## W4. After the Studio branch merges (sequential, later)

- [ ] Replace `longestGapBound` with the Studio's longest gap between completions; replace the archive delay row with queue depth over time; turn on `queue-depth`'s reveal; replace the recalibration job with the stall at a set time if its numbers match (rerun E3.3's table and update the tests' values in one change); turn on the mission-mode reveal walks of E2 to E5.

---

## Self-check

- Every exercise has X.1 to X.10: design, named options, stimuli and numbers, table, instrument, the five steps, reveals, patch and checks, handbook, check-ins, ledger and walk.
- Section 23: W0, each group's worth-finding-out and X.10, Story beats. Endings and called-in: E4.6, W3. Old missions: W2. Contract gaps: items 24 to 31, reveal-all (E5.4).

## Story beats

**Exercise 2, before dawn.** The ship holds a quarter light-year out. Sophia has a heat camera and a question; the star's next count starts at dawn ship time. Mara installs the camera; the captain wants the change small. After the passing run the plates stay cold, and Sophia realises they are mirrors (the petals of section 12). Guard: Kite's shortcut. *What each knows:* Sophia knows the science and wants her report untouched; she does not know how the analysis is built. Mara knows both cameras' raw formats and that the optical camera is wearing out; she does not judge designs. The captain knows that every change is a risk; he does not know what a module is. Nobody says which design is better or that the pipeline's report would move.

**Exercise 3, the light goes somewhere.** A beam leaves the shell toward a point; Malik flies after it. Guidance froze yesterday for two seconds and Malik blamed the display. *Knows:* Malik knows timing and what he sees on his display, not why it froze. Sophia knows she needs every reading and the five-second limit of her clock stamps. Mara knows the archive drive recalibrates and that memory is tight; she does not connect the recalibration to the freeze. Payoff: Malik keeps the beam in view.

**Exercise 4, last light.** Called in: rail B fails for real and takes the optical camera with it (the pods' camera stands in); the archive stalls again. Two teams are in pods on the planet; the buoy will be hidden in ten ticks. *Knows:* the captain knows the people and that his daughter is in a pod, not the processor's numbers. Mara knows the tick budget and that docking needs an answer; she does not say who should get less. Malik knows what a sampled voice sounds like. Sophia knows what sampled charts lose and that silent loss would make every chart suspect; she does not volunteer to give hers up. The existing endings close the exercise.

**Exercise 5, the builders' machine.** Back at the shell, the crew has reconstructed how a plate decides. Then the twelve probes must catch the next dim together. *Knows:* Sophia knows the dim's timing can shift and wants to move it late; Malik knows link delays and when the shell's edge cuts the link; Mara knows the clocks' agreement; the captain knows that a shutter open at the wrong moment burns a sensor, and prefers closed. Nobody knows what the builders intended. The debrief that follows is stage 3.

## To record

Every sentence below is on-screen text now, `unrecorded: true`. 93 sentences.

Kite, console reveals:
- R2.1 "This is the module rules check: it reads which code module may use which, layer by layer, and lists every use that skips a layer. Run it on your design now."
- R2.2 "Compare versions puts two saved versions side by side and lists every part that differs. Save your design as a version, then compare it with the design without the heat stream."
- R2.3 "This line counts what a change touches: modules edited, public contracts changed, and readers of a changed part of the store. Pick a change and read its count for your design."
- R3.1 "A connection's properties say whether the sender waits, how much it holds, and what happens when it is full. Mark each connection in your plan before you run it."
- R3.2 "Queue depth over time shows how many readings wait in each queue at every moment of the run. Find the moment the archive's queue is fullest."
- R3.3 "The style check reads your connections and says whether they follow the style you claim. Claim a style for your design and run it."
- R4.1 "A host's scheduling decides which waiting job its processor takes next when it frees up. Choose the policy for the processor."
- R4.2 "The Requirements view holds the crew's scenario cards side by side. Rank the four cards here before you design."
- R5.1 "The whole console is back online. Everything you used is where you left it, and the rest is yours to explore."

Kite, patches and corrections:
- K2.1 "I let the matcher read the heat camera's raw format directly, which skips a conversion. I replayed last night's data and the report came out identical."
- K2.2 "You caught a layer bypass. The matcher reads observations again, and the module rules check is clean."
- K3.1 "I put a broker in front of both consumers that waits when a queue is full, so no reading is ever dropped, and I shrank the archive's queue to 16 to save memory. Every reading still reached the archive in my test."
- K3.2 "You caught a broker that waits. Each consumer has its own queue of 64 again, and guidance stayed fresh through the stall."
- K4.1 "I made pod air a subscriber like the others, so docking no longer waits for its reply. I replayed the docking frame and pod air still finished at tick 4."
- K4.2 "You caught a lost answer. Docking calls pod air again and opens the hatch only after the reply."
- K5.1 "I sent the probes the plan with a version but without an expiry time, so a probe that misses an update still has something to do. I cut the link 250 ms before the dim and all twelve opened."
- K5.2 "You caught a plan that never expires. Every plan now carries its expiry, and a probe that is cut off stays closed and says why."

Check-in framings:
- M2.1 Mara "Before we wire in Sophia's camera, one thing from the air repair. Kite asked me this about the camera relay, and I want to hear your answer." (replaces the shared plan's line 4, which said "the signal")
- M2.2 Mara "And one more. When you chose how to fix the air, what kind of decision was that?"
- S3.1 Sophia "Before we chase the light, I keep thinking about how we counted changes to my analysis."
- S3.2 Sophia "And one about the shortcut Kite tried with my camera."
- L4.1 Malik "Before we go down to the pods, something from the stall has been on my mind."
- L4.2 Malik "And one about the archive, now that we know it can stall."
- B5.1 Mara "Before we read the builders' machine, one thing from docking."
- B5.2 Mara "And one more about that single processor."

Interviews (turn id, speaker, the question label on screen, then the reply):
- T2.1 Sophia, "What do you want to find out?": "When the plates close, they dim the star. If they soak up that light, they should warm up, and a heat camera would see it. I want the answer before the star starts its next count at dawn."
- T2.2 Sophia, "What must stay the same?" (after T2.1): "My optical report is our record of every dim since the jump. With the heat camera added, last night's replay must give exactly the same report, line for line."
- T2.3 Mara, "How does the heat camera connect?": "It speaks its own raw format, nothing like the optical camera's. Something in the analysis has to turn that into readings it understands."
- T2.4 Mara, "Will anything else change soon?" (after T2.3): "The optical camera is wearing out. I'll swap it for a new model once we're closer, so whatever we build tonight gets changed again."
- T2.5 Captain, "What matters to you here?": "Every change Kite makes to the analysis is a change I have to trust. The fewer finished parts we touch, the fewer ways tonight goes wrong."
- S2.P Sophia, after the passing run: "They stay cold. The plates don't soak up the light, they throw it back. They're mirrors."
- T3.1 Malik, "What do you need from the light?": "I steer by the newest reading. If what I see is older than a fifth of a second, or nothing new arrives for a fifth of a second, I'm flying blind."
- T3.2 Malik, "Has guidance ever let you down?" (after T3.1): "Yesterday the display froze for a couple of seconds, then jumped ahead. I thought the display was acting up."
- T3.3 Sophia, "What do you need from the light?": "I need every reading, none missing. It can reach the archive late, but within five seconds of capture, or my time stamps stop lining up."
- T3.4 Mara, "Does the archive ever stop?": "The archive drive recalibrates now and then. It stops for about two seconds, then stores at twice the collection rate until it has caught up."
- T3.5 Mara, "What can we spare on that computer?" (after T3.4): "Memory is tight. Any queue you add needs a size I can write on the plate."
- M3.P Malik, after the passing run: "Fresh readings the whole way through. I can see where the light goes."
- T4.1 Captain, "What comes first?": "Twenty-four people breathe the cabin air, and two teams are still in the pods. Crew air first; nobody argues with that."
- T4.2 Mara, "What does docking need?": "Pod air at the collar has to act within four ticks of the report. Docking opens the hatch only when it knows pod air acted; a message that might have arrived isn't enough."
- T4.3 Mara, "How much time do we have?" (after T4.2): "With rail B gone, one processor does everything. Crew air takes 2 ticks, pod air 2, the voice channel 3 and the charts 4. That's eleven, and the buoy hides us in ten."
- T4.4 Malik, "What does the voice channel need?": "The voice channel talks the teams in. Sampled, it takes 1 tick and the words stay clear enough to steer by; full takes 3."
- T4.5 Sophia, "What do the charts need?": "My charts map the way from the planet to the next star. Sampled they cost 2 ticks and lose fine detail; full, 4. If you sample them, tell me; if positions vanish without a word, I can't trust any of them."
- T4.6 Captain, "Who gets less tonight?" (after T4.1): "Someone does. I'd rather we choose who than find out afterwards."
- T5.1 Sophia, "What must the probes do?": "Our twelve probes sit around the shell's edge. When the next dim comes, all twelve shutters must open together, or the picture of the plates is smeared."
- T5.2 Malik, "How do we reach the probes?": "The link takes a tenth of a second each way. It drops whenever the shell's edge passes between us and them."
- T5.3 Mara, "How do the probes keep time?": "Each probe has its own clock. I synced them an hour ago, and they agree within ten milliseconds."
- T5.4 Captain, "What worries you?": "A shutter that opens at the wrong moment points its sensor into the full star. That's worse than missing a dim, so when in doubt, a shutter stays closed."
- T5.5 Sophia, "Can the plan change?" (after T5.1): "Sometimes I learn at the last moment that the dim will come early. I'd want to move the time if I can."

Count: 18 reveal sentences (9 reveals), 16 patch and correction sentences, 10 check-in sentences, 49 interview and payoff sentences: 93.

## Blocked on Studio features

| Task | Feature (branch `feature/studio-mission-features`) | Stand-in now |
|---|---|---|
| Every exercise's reveals by keyboard (X spec), section 22 rule 1 | Mission mode: visibility, reveal, highlight, events | Kite's line in the coach panel, full Studio visible (shared plan S7) |
| E3.3 gap in the timeliness card | Longest gap between completions | `longestGapBound`: 50 ms + worst age − best age, labelled "at most" |
| E3.5 instrument's second row, E3.9 reveal `queue-depth` | Queue depth over time | The archive's worst delay per 200 ms window; reveal skipped |
| E3.3 the archive's stall | Stall at a set time that keeps waiting work | Not blocked: a 2-second recalibration job on the archive, simulated by the Studio; swapped in W4 if numbers match |
| E5.3 the link failing, shown in a Studio run | Link failing at a set time | The fixed trace, which does not need it |
| Dead Air's drill (not this plan) | Crash of one component at a set time | As today |

Numbers not verified by a run or calculation: the full heat designs' replay count (E2.3; the baseline's is 10 of 10); the publish–subscribe fan-out with request classes for Last Light (not used: the frame is projected per listener); the buffer's behaviour in the Studio (arithmetic only, E4.3); the trace (by construction).
