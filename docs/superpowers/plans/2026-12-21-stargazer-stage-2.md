# Stargazer stage 2, part 1: the shared group (exercise-independent)

> **Scope of this document.** It covers **only the shared first group** of stage 2: what is generalised from exercise 1, the scaffolding of section 22, the crew check-ins, the decisions called in, and the contract an exercise module must meet. **It contains no per-exercise tasks, numbers or teaching text for exercises 2 to 4.** Tobias is deciding between the approved content of `docs/stargazer-exercises.md` and a second idea (one function in two styles compared under shared scenarios). The per-exercise part of stage 2 is planned on top of section "What each exercise must supply" once he decides.

> **Built so far (2026-12-21).** Wave 1 (S1, S2) is done, and with it the parts of S3 and S4 that take every Dead Air import out of the shared modules: the step views, the flow, the room, the quality table, the decision record, Guard, Kite's lines, the handbook and the library all reach the exercise through `exercise-registry.mjs`. Names and shapes as built differ from this plan in places (a light registry with `loadEntry`, `diagnose.run` instead of `brokenStimulus`, Guard texts built from one `guardWords` object, `design.plans` kept as a list); the interface as built is "Contract as built" at the top of `2026-12-21-stargazer-exercises-2-to-5.md`, which wins over "What each exercise must supply" below. Still to build from S3 and S4: the preface hook in `exercise-loop.mjs`, predicted and counted cells with `design-checks.mjs`, `costsAgainst`'s `compareWith`. S5 to S12 are untouched apart from `scaffold.mjs` reading `content.sampleWords` and allowing one reveal-everything reveal.

**Goal:** after this group, an exercise module that meets the contract in "What each exercise must supply" plugs into the five-step loop, the room, the quality impact table, the quality sheet, the decision record, Guard, the handbook, the save, the console scaffolding, the check-ins and the decisions called in, with no edit to any shared module. Dead Air is the first exercise on the contract and plays exactly as it does today.

**Approach:** replace every Dead-Air-specific import in the shared modules with an *exercise entry* looked up in one registry. Exercise-specific behaviour (building and recognising designs, measuring, the instrument, Kite's patch, Guard's checks) moves behind functions the entry supplies. The scaffolding is data in each exercise plus one small module that wraps the Studio's mission mode, which does not exist yet; until it lands, the wrapper reports itself unavailable and the game shows Kite's words in the coach panel with the full Studio visible.

**Implements:** `docs/superpowers/specs/2026-12-20-stargazer-exercises-design.md`, stage 2 of section 18, as far as it is independent of exercise content: section 5 (products, predicted cells from exercise 2), 8 (counted cells), 11 (Guard, called in), 12 (check-ins, handbook), 13 (wayfinding), 16 (storage), section 21 and its dated notes, and section 22 (scaffolding). Section 22 and the dated notes win where they differ from earlier sections.

## Global constraints

- **The main checkout is shared and live.** Exercise 1 is being moved onto the real Studio features right now by another worker (uncommitted edits to `exercises/dead-air-design.mjs`, `dead-air.mjs`, `measure.mjs`, `air-instrument.mjs`, `exercise-studio.mjs`, `step-design.mjs`, `kite-clips.mjs`, `handbook-cards.mjs` and three Stargazer tests, modified 00:59 on 2026-12-21). **Do not start S1 until that work is finished and its tests pass**; then re-read those files, because this plan names their exported functions as of 01:00 (`passiveDesign`, `activeDesign`, `readinessOf`, `controllerHosts`, `withControllerHosts`, `withReadiness`, `measure(design, { stimulusId })`, `measureAll(design)`, `meetsCard(all)`, `yesterdaysDrill(design)`) and they may still change. Before writing any file, run `find <path> -mmin -10`; if it is listed and you did not write it, stop and report.
- **Never edit:** `js/voidbound/crew-*.mjs` except `crew-dialogue.mjs`, `receiver-*.mjs`, `opening-acting.mjs`, `acting.mjs`, `edit.mjs`, the scene and shader modules (`cabin-*`, `yard-*`, `vista`, `planet`, `wanderer*`, `rescue-*`, `pioneer*`, `shader-program`, `optics`, `portrait-*`, `interview-motion`), `kite-lines.mjs`, `assets/voidbound/**`, and **anything under `js/architecture-studio/`**. `crew-dialogue.mjs` is not edited in this group either: new crew turns are added by wrappers, as `listenScenario` does.
- No `git add`, commit, stash, branch switch or reset. No commit steps.
- Pure modules import nothing that touches `document` (`console.mjs`, `sound.mjs`, `motion.mjs`, `score.mjs`).
- Browser output: WCAG 2.2 AA; the game palette (`:root, html.dark-mode` tokens in `css/voidbound.css`) and an `@media print` light block in every stylesheet touched; no inline styles, no `style=`; no `rem`; `font: inherit` on controls; hints at least `0.9em`; a placeholder defines its field; reduced motion shows the final state; one polite announcement per change.
- Feedback says why the reasoning is off and never uses the word "misconception". Terms are the SE Book's.
- **Spoken lines.** Every new sentence a character says (Kite's console explanations, a crew member's check-in framing) is on screen as text, marked unrecorded, and listed under "To record". `scripts/tests/voidbound-recordings.test.js` must stay green: each such line gets an entry in its `silent` map with a reason.
- Unit tests: `LANG=en_US.UTF-8 node --test scripts/tests/stargazer-*.test.js scripts/tests/voidbound-recordings.test.js`. `scripts/tests/voidbound.test.js` stays green apart from its one known facial-solve failure, because missions 2 to 4 still run on the old engine after this group.
- Browser tests: `PLAYWRIGHT_SERVE_BUILT_SITE=1 JEKYLL_PORT=4472` against a scratch build (`LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec jekyll build -d /private/tmp/stargazer-stage-2/site`). Never use ports 4000, 4393–4395, 4471 or 46420.
- **Mission mode.** Tasks marked **[waits for mission mode]** can be written and their pure parts tested now, but their browser tests cannot pass until the Studio branch `feature/studio-mission-features` (Feature 4 of `docs/superpowers/plans/2026-12-20-studio-mission-features.md`, extended by section 22) is merged into `master`. Write those tests with `test.fixme` and the reason, and turn them on in the task that adopts mission mode (S11).

## Review focus

Five student-facing failure modes, each pinned by a test:

1. **A returning student is taught the console again, or loses what was revealed.** Reveals must survive a reload and never replay their highlight. Pinned in S6 (`a reveal is recorded once and survives the save`) and S12 (`reload keeps revealed parts and shows no highlight`).
2. **A hidden part is reachable, or a revealed part has no task.** Every reveal must name the task that uses it, and a part not yet revealed must be absent. Pinned in S5 (`every reveal names a task of its own exercise`) and S12 (`a hidden part cannot be reached by keyboard`, waits for mission mode).
3. **A check-in blocks the student or forgets a missed check.** Any answer lets the student go on; a wrong answer comes back at the next check-in and only there. Pinned in S8 (`a missed check returns once at the next check-in`, `any answer opens Listen`).
4. **A decision called in changes what passed, or blames the student.** Called-in replays write "comes due" sheet entries and never touch products or step states. Pinned in S9 (`called in leaves every step state unchanged`, `Dead Air's called-in gap follows the primary's rail`).
5. **An old save breaks the game after the update.** A version-1 save of a student mid-way through or finished with Dead Air must open at the same step with the same products. Pinned in S2 (`a version 1 voyage migrates without loss`) and S12 (`a version 1 save reopens Design`).

## File map

New (`js/voidbound/`):

| File | Responsibility |
|---|---|
| `exercise-registry.mjs` | The ordered exercise entries, `entryById`, `entryForMission(index)`, `nextEntry(id)` |
| `exercise-contract.mjs` | `contractProblems(entry) → string[]`: what an entry lacks, in words |
| `design-checks.mjs` | Counted evidence from the Studio: `partsTouched`, `styleViolations`, `moduleViolations` |
| `scaffold.mjs` | Pure: visible parts, reveals due at a moment, recording a reveal, "Show the whole Studio" |
| `console-parts.mjs` | The catalogue of console parts: id, label for the handbook, the Studio's own name for it |
| `studio-console.mjs` | The one wrapper over the Studio's mission mode: `available`, `missionFor`, `reveal`, `highlight`, `on` |
| `kite-reveal.mjs` | Renders a reveal: Kite's line in the coach panel, the highlight through `studio-console.mjs`, the announcement |
| `console-page.mjs` | The handbook page "The console" with "Show me again" |
| `check-ins.mjs` | Pure: which checks are due, recording answers, missed checks returning |
| `check-in-view.mjs` | The check-in panel at the top of Listen |
| `called-in.mjs` | Pure: the earlier decisions called in at an exercise, their sheet entries |
| `called-in-view.mjs` | The called-in panel at the top of Listen, with each replay |

New tests: `scripts/tests/stargazer-shared.test.js` (registry, contract, design checks, products and save migration, loop preface), `scripts/tests/stargazer-scaffold.test.js` (scaffold, console parts, wrapper fallback), `scripts/tests/stargazer-check-ins.test.js` (check-ins, called in), `tests/stargazer-shared.spec.js` (browser).

Modified: `exercises/dead-air.mjs`, `exercises/dead-air-design.mjs` (exports only), `voyage-save.mjs`, `exercise-loop.mjs`, `exercise-flow.mjs`, `exercise-workspace.mjs`, `exercise-room.mjs`, `exercise-studio.mjs`, `step-listen.mjs`, `step-diagnose.mjs`, `step-design.mjs`, `step-decide.mjs`, `step-guard.mjs`, `quality-table.mjs`, `decision-record.mjs`, `handbook-cards.mjs`, `handbook.mjs`, `kite-clips.mjs`, `legacy-bridge.mjs`, `library.mjs`, `console.mjs`, `game.mjs`, `games/stargazer/index.html`, `css/voidbound-exercise.css`, `css/voidbound-handbook.css`, `cookies.html`, `settings.html`, `shortcuts.html`, `scripts/tests/voidbound-recordings.test.js`, `scripts/tests/stargazer-logic.test.js`, `scripts/tests/stargazer-content.test.js`, `scripts/tests/stargazer-legacy.test.js`, `tests/helpers/stargazer.js`, `tests/stargazer-exercise-1.spec.js`.

## Parallel groups

The shared group has dependencies through the entry shape, so it runs in three waves.

- **Wave 1, one worker (Opus, medium effort):** S1 (registry, contract, Dead Air as the first entry) and S2 (products and save v2). Everything else consumes their shapes. Files: `exercise-registry.mjs`, `exercise-contract.mjs`, `exercises/dead-air.mjs`, `exercises/dead-air-design.mjs`, `voyage-save.mjs`, `stargazer-shared.test.js`, `stargazer-content.test.js`, `stargazer-logic.test.js`.
- **Wave 2, three workers in parallel:**
  - **Worker A, steps and evidence:** S3 (step views and the flow on the entry), S4 (table with predicted and counted cells, record, Guard, Kite's lines). Owns `design-checks.mjs`, `quality-table.mjs`, `decision-record.mjs`, `exercise-flow.mjs`, `exercise-workspace.mjs`, `exercise-room.mjs`, `exercise-loop.mjs`, `step-*.mjs`, `kite-clips.mjs`, `legacy-bridge.mjs`, `stargazer-legacy.test.js`, `voidbound-recordings.test.js`.
  - **Worker B, scaffolding:** S5 (scaffold data and logic), S6 (save of reveals), S7 (wrapper, Kite's reveal, the console page, the menu toggle). Owns `scaffold.mjs`, `console-parts.mjs`, `studio-console.mjs`, `kite-reveal.mjs`, `console-page.mjs`, `console.mjs`, `stargazer-scaffold.test.js`, the `/* kite reveal */` block of `css/voidbound-exercise.css`, the `/* console page */` block of `css/voidbound-handbook.css`, and the menu template in `index.html`. It edits `exercise-studio.mjs` and `step-design.mjs` only through two hooks Worker A adds in S3 (`ctx.console`, `missionFor`), and `handbook.mjs` through the one page hook named in S7.
  - **Worker C, check-ins and called in:** S8, S9, S10. Owns `check-ins.mjs`, `check-in-view.mjs`, `called-in.mjs`, `called-in-view.mjs`, `stargazer-check-ins.test.js`, the `/* check-in */` and `/* called in */` blocks of `css/voidbound-exercise.css`, `library.mjs`, `handbook-cards.mjs`, `handbook.mjs` (apart from S7's page hook).
- **Wave 3, sequential:** S11 (game wiring, storage inventory, shortcuts), then S12 (browser tests and verification).
- Dependencies: S3 and S4 need S1 and S2. S5 needs S1. S7 needs S3's hooks. S8 and S9 need S1, S2 and S3's preface hook in `exercise-loop.mjs` (Worker A adds it first, within its first hour, and tells B and C). S11 needs everything.

---

## S1. The registry, the contract, and Dead Air as the first entry

**Files:** `js/voidbound/exercise-registry.mjs`, `js/voidbound/exercise-contract.mjs`, `js/voidbound/exercises/dead-air.mjs`, `js/voidbound/exercises/dead-air-design.mjs`, `scripts/tests/stargazer-shared.test.js`. **Skills:** maintainable-code, test-design.

**What is generalised.** Today ten shared modules import Dead Air directly (`quality-table.mjs` `designsOf`, `decision-record.mjs` default `exercise = deadAir`, `handbook.mjs`, `handbook-cards.mjs`, `exercise-flow.mjs`, `exercise-workspace.mjs`, `kite-clips.mjs` `guardedDesigns`, `legacy-bridge.mjs`, and every `step-*.mjs` through `startingDesign`, `options`, `recognise`, `measure`, `airReadout`, `listenScenario`, `crewScenario(0)`). After S1 they receive an **entry**:

```js
Entry = {
  content,      // the teaching data: exercises/<id>.mjs's export (today `deadAir`), unchanged in shape apart from the additions below
  design,       // exercises/<id>-design.mjs as a module namespace: startingDesign, options, recognise, normalize, kitePatch, …
  measuring: { measureAll(design, controls) → All, meetsCard(all) → boolean, measure(design, { stimulusId, ...controls }) → Measurement },
  instrument: { readout(measurement, design) → Readout, mount(container) → { show(readout), replay(readout) }, label },
  scenario: (crewScenario) => Scenario, // the crew interview for this exercise (today listenScenario)
}
```

**Produces:**
- `exercise-registry.mjs`:
  - `export const entries`: `[deadAirEntry]` in exercise order. Each later exercise appends its entry here and nowhere else.
  - `entryById(id)`, `entryForMission(index)` (by `content.missionIndex`), `nextEntry(id) → Entry | null`.
  - The registry imports `air-instrument.mjs` lazily: `instrument` holds `load() → Promise<{ readout, mount }>` plus a synchronous `readout` imported from a pure module, because `air-instrument.mjs` touches no `document` until `mount`. Keep `airReadout` pure as today.
- `exercise-contract.mjs`: `contractProblems(entry) → string[]`, each a sentence naming a missing or malformed part, for example `"dead-air: content.steps must have the ids listen, diagnose, design, decide and guard, in that order."`. It checks every item of "What each exercise must supply" that can be checked without a browser.
- Additions to `deadAir` (data only, words unchanged): `missionIndex: 0`, `handbook.page: { title: 'Dead Air' }`, `stimuli: [{ id: 'rail-a', label: 'Cut rail A' }, { id: 'rail-b', label: 'Cut rail B' }]` (today the `CUTS` constant in `step-design.mjs`), `diagnose.brokenStimulus: 'rail-a'`, `console` (S5), `checkIns` (S8), `calledIn` (S9).
- `dead-air-design.mjs`: no behaviour change. It must export everything `step-design.mjs` and `step-guard.mjs` call today under the names the contract uses (`startingDesign`, `options`, `recognise`, `normalize`, `kitePatch`); if the migration renamed one, add an alias export rather than renaming callers twice.

**Steps:**
- [ ] Write the failing tests in `stargazer-shared.test.js`:
```js
test('every registered exercise meets the contract', async () => {
  const { entries } = await import('../../js/voidbound/exercise-registry.mjs');
  const { contractProblems } = await import('../../js/voidbound/exercise-contract.mjs');
  assert.ok(entries.length >= 1);
  for (const entry of entries) assert.deepEqual(contractProblems(entry), [], entry.content.id);
});
test('the contract names what an entry lacks', async () => {
  const { entries } = await import('../../js/voidbound/exercise-registry.mjs');
  const { contractProblems } = await import('../../js/voidbound/exercise-contract.mjs');
  const broken = { ...entries[0], content: { ...entries[0].content, steps: entries[0].content.steps.slice(0, 4) } };
  assert.match(contractProblems(broken).join(' '), /listen, diagnose, design, decide and guard/);
  const noRecognise = { ...entries[0], design: { ...entries[0].design, recognise: undefined } };
  assert.match(contractProblems(noRecognise).join(' '), /recognise/);
});
test('the registry finds Dead Air by id, by mission and as the first', async () => {
  const { entries, entryById, entryForMission, nextEntry } = await import('../../js/voidbound/exercise-registry.mjs');
  assert.equal(entryById('dead-air'), entries[0]);
  assert.equal(entryForMission(0).content.id, 'dead-air');
  assert.equal(entryForMission(1), null);   // until The Signal is registered
  assert.equal(nextEntry('dead-air'), entries[1] ?? null);
});
test('no shared module imports an exercise directly', () => {
  const dir = path.join(root, 'js/voidbound');
  const shared = readdirSync(dir).filter(f => f.endsWith('.mjs') && f !== 'exercise-registry.mjs');
  const direct = shared.filter(f => /from '\.\/exercises\//.test(readFileSync(path.join(dir, f), 'utf8')));
  assert.deepEqual(direct, ['measure.mjs']);   // Dead Air's own adapter; S3 and S4 empty the rest of this list
});
```
  The last test starts failing with the ten files listed above and passes when S3 and S4 are done; keep it in the file and expect it red until then.
- [ ] Run and see the first three fail. Implement S1. Run and see them pass.

## S2. Products and the save, version 2

**Files:** `js/voidbound/voyage-save.mjs`, tests in `stargazer-shared.test.js`. **Skills:** maintainable-code, test-design, cookie-storage-tracker.

**What is generalised.** `emptyProducts()` holds Dead Air's own fields (`loopPart`, `blocker`, `spareHostAnswer`, `readiness`, `readinessChosen`). Every exercise has the same five steps, so the shape is shared and the exercise-specific answers move into keyed maps.

**Produces:**
- `SAVE_VERSION = 2`.
```js
emptyProducts() = {
  card:     { stimulus: null, quality: null },
  diagnose: { prediction: null, ranBroken: false, questions: {} },        // questions[id] = { choice, correct, tries }
  design:   { model: null, controls: {}, controlsChosen: [], optionId: null, meetsCard: false, answers: {}, why: null },
  decide:   { tableAnswer: null, predictions: {}, draft: null, record: null, sheetWritten: false },  // predictions[columnId] = { choice, correct }
  guard:    { brokenLine: null, checks: [], done: false },
}
emptyVoyage() = {
  version: 2,
  current: 'dead-air',                          // the exercise the bridge continues
  products: { 'dead-air': emptyProducts() },    // others are added by ensureProducts
  sheet: [],
  handbook: { arrived: [], unread: [] },
  console: { revealed: [], wholeStudio: false, shownAgain: {}, showMe: {} },   // S6
  checkIns: [],                                 // S8: { lesson, due, from, answers: [{ at, choice, correct }] }
  calledIn: {},                                 // S9: { [exerciseId]: { seen: string[] } }
  interviews: { 'dead-air': null },
}
```
- `ensureProducts(voyage, exerciseId) → products`, creating them on first use.
- `migrateVoyage(v1) → v2`: moves `diagnose.loopPart` and `diagnose.blocker` to `diagnose.questions['loop-part']` and `['blocker']`; `design.spareHostAnswer` to `design.answers['find-spare']`; `design.readiness` to `design.controls.readiness`, and `readinessChosen: true` to `controlsChosen: ['readiness']`; adds `current`, `console`, `calledIn`; gives each check-in `answers: []`. Section 5 said old progress is discarded; that was before Tobias played version 1, so it is migrated instead. A save of any other version, or one that does not parse, still gives `emptyVoyage()`.
- `parseVoyage` calls `migrateVoyage` for version 1.
- Dead Air's predicates in `dead-air.mjs` read the new paths. If the exercise-1 migration derived readiness from the design (`readinessOf`), keep `controls.readiness` only as the coach's last choice and say so in a comment.

**Steps:**
- [ ] Write the failing tests:
```js
test('a version 1 voyage migrates without loss', async () => {
  const { parseVoyage } = await import('../../js/voidbound/voyage-save.mjs');
  const v1 = { version: 1, products: { 'dead-air': {
    card: { stimulus: right('any-rail'), quality: right('availability') },
    diagnose: { prediction: right('coast-then-stop'), ranBroken: true, loopPart: right('controller'), blocker: right('shared-rail') },
    design: { model: { title: 'x' }, readiness: 'active', readinessChosen: true, optionId: 'active-redundancy', meetsCard: true, spareHostAnswer: right('RailA'), why: right('different-rails') },
    decide: { tableAnswer: null, draft: null, record: null, sheetWritten: false },
    guard: { brokenLine: null, checks: [], done: false } } },
    sheet: [], handbook: { arrived: ['scenario'], unread: [] }, checkIns: [{ lesson: 'air', due: 'exercise-2', from: 'dead-air' }], interviews: { 'dead-air': null } };
  const v2 = parseVoyage(JSON.stringify(v1));
  const p = v2.products['dead-air'];
  assert.equal(v2.version, 2);
  assert.deepEqual(p.diagnose.questions, { 'loop-part': right('controller'), blocker: right('shared-rail') });
  assert.deepEqual(p.design.answers, { 'find-spare': right('RailA') });
  assert.deepEqual([p.design.controls, p.design.controlsChosen], [{ readiness: 'active' }, ['readiness']]);
  assert.deepEqual(v2.checkIns, [{ lesson: 'air', due: 'exercise-2', from: 'dead-air', answers: [] }]);
  assert.deepEqual(v2.console, { revealed: [], wholeStudio: false, shownAgain: {}, showMe: {} });
  assert.deepEqual(v2.handbook.arrived, ['scenario']);
});
test('a version 3 or broken save starts fresh', …);          // version: 3 → emptyVoyage(); 'not json' → emptyVoyage()
test('the migrated Dead Air products open the same step', …); // openStep on v1-finished products (tests/helpers finishedDeadAirVoyage, written as v1) is 'finished'
```
  (`right = choice => ({ choice, correct: true, tries: 1 })`.)
- [ ] Update `tests/helpers/stargazer.js` `finishedDeadAirVoyage` to write version 2 directly, and add `finishedDeadAirVoyageV1` for S12's migration test.
- [ ] Run and see them fail. Implement. Run and see them pass, with `stargazer-content.test.js` and `stargazer-logic.test.js` updated to the new product paths.

## S3. The step views and the flow on the entry (Worker A)

**Files:** `exercise-loop.mjs`, `exercise-flow.mjs`, `exercise-workspace.mjs`, `exercise-room.mjs`, `exercise-studio.mjs`, `step-listen.mjs`, `step-diagnose.mjs`, `step-design.mjs`, `step-decide.mjs`, `step-guard.mjs`. **Skills:** maintainable-code, test-design, wcag-aa-compliance.

**What is generalised, file by file:**

| File | Dead-Air-specific today | After |
|---|---|---|
| `exercise-flow.mjs` | `deadAir`, `listenScenario(crewScenario(0))`, `checkIns.some(from === 'dead-air')` | `createVoyageFlow({ … })` holds the voyage and **one open exercise** (`voyage.current`); `entry.scenario(crewScenario(entry.content.missionIndex))`; `finished(id)`; `advance()` moves `current` to `nextEntry` |
| `exercise-workspace.mjs` | `exercise: deadAir` | `mountWorkspace({ entry, … })`; the room is re-titled when the entry changes |
| `exercise-loop.mjs` | none | adds the **preface**: `stepsWithPreface(content, preface)`; Listen is done only when `preface.pending` is empty, and its `next` names the first pending preface item (check-in, then called in) before the card. `view.preface = { pending: [{ kind: 'check-in'|'called-in', text, where }] }` |
| `step-listen.mjs` | `quotesById()` from `listenScenario(crewScenario(0))` | quotes from `ctx.scenario`; renders the preface panels (S8, S9) above the card through `ctx.preface.render(container)` |
| `step-diagnose.mjs` | `startingDesign`, `measure(…'rail-a')`, `airReadout`, `mountAirInstrument`, the loop-part copy | `entry.measuring.measure(entry.design.startingDesign(), { stimulusId: content.diagnose.brokenStimulus })`, `entry.instrument`; the questions are `content.diagnose.questions` (array of `{ id, prompt, choices, intro?, termCard? }`), saved under `diagnose.questions[id]` |
| `step-design.mjs` | `CUTS`, `REDUNDANCY`, readiness radio, `spareHostAnswer`, the Rail B scroll note | stimulus buttons from `content.stimuli`; coach controls from `content.design.controls` (`[{ id, prompt, choices, apply?(design, value) }]`), saved in `design.controls` and `controlsChosen`; task questions saved in `design.answers[task.id]`; exercise-only notes come from `content.design.notes` (`[{ text, shown(products, view) }]`). Adds `ctx.console` (S7) and passes `missionFor` to the Studio |
| `exercise-studio.mjs` | `INSTRUMENTS_ADD` sentence about rails and the warm spare | the sentence comes from `content.studio.instrumentsAdd`; `mission` passed through to `frame.studioExercise` when `studio-console.mjs` says mission mode is available |
| `step-decide.mjs` | `pinnedQuotes` from Dead Air's scenario, measurement sentences from `airReadout` on `rail-a`/`rail-b` | quotes from `ctx.scenario`; sentences from `content.stimuli` through `entry.instrument.readout` |
| `step-guard.mjs` | `kitePatch`, `runCheck` with `CARD_LIMIT_TICKS`, rail wording | S4 |

**Steps:**
- [ ] Write the failing tests in `stargazer-shared.test.js`:
```js
test('a pending preface keeps Listen open and leads the Now line', async () => {
  const { nowLine, openStep } = await import('../../js/voidbound/exercise-loop.mjs');
  const { deadAir } = await import('../../js/voidbound/exercises/dead-air.mjs');
  const products = finishedListenProducts();                 // card answered right
  const view = { pins: new Set(['outage']), preface: { pending: [{ kind: 'check-in', text: 'answer Mara’s check-in', where: 'Listen' }] } };
  assert.equal(openStep(deadAir, products, view), 'listen');
  assert.deepEqual(nowLine(deadAir, products, view), { stepId: 'listen', text: 'Next: answer Mara’s check-in', where: 'Listen' });
  assert.notEqual(openStep(deadAir, products, { ...view, preface: { pending: [] } }), 'listen');
});
```
- [ ] Update `tests/stargazer-exercise-1.spec.js` only where a selector named a removed constant; every Dead Air browser test must pass unchanged in behaviour.
- [ ] Run, see the new test fail, implement, run `stargazer-*.test.js` and `tests/stargazer-exercise-1*.spec.js` green.

## S4. Table with predicted and counted cells, record, Guard and Kite's lines (Worker A)

**Files:** `design-checks.mjs`, `quality-table.mjs`, `decision-record.mjs`, `step-decide.mjs`, `step-guard.mjs`, `kite-clips.mjs`, `legacy-bridge.mjs`, `scripts/tests/voidbound-recordings.test.js`, tests in `stargazer-shared.test.js`. **Skills:** maintainable-code, test-design, wcag-aa-compliance, print-light-mode.

**Produces:**
- `design-checks.mjs`, the counted evidence, all read from the Studio's own functions:
  - `partsTouched(before, after) → { added: string[], removed: string[], changed: string[] }`, each `kind:id`, from `designDifferences` in `../architecture-studio/design-differences.mjs`. A setting difference (`id === null`) counts as `kind`. Positions are not differences (the Studio already ignores them).
  - `styleViolations(design) → [{ claimId, ruleId, message }]` over every top-level style claim, with `evaluateStyleClaim`.
  - `moduleViolations(design) → [{ id, message }]`: the `modules` findings of `assessArchitectureReview`.
- `quality-table.mjs`:
  - `qualityTable(entry, studentOptionId, products?)` builds rows from `entry.design.options` and `entry.measuring.measureAll(option.build(entry.design.startingDesign()), option.controls ?? {})`. `designsOf` is gone.
  - A column may carry `predict: { choices: [{ id, label }], correct(optionId) → choiceId }`. While `products.decide.predictions[column.id]` is missing, that column's cell in the student's row is `{ value: null, hidden: true }` and `qualityTable` lists it in `pending`. Other rows show their cells; the prediction is about the student's own design.
  - A column's `cell(all, option, context)` receives `context = { design, startingDesign, checks: { partsTouched, styleViolations, moduleViolations } }`, so counted cells are computed, never written.
  - `costsAgainst` unchanged except: with more than one other passing row it compares against `table.compareWith ?? the first other passing row`, and an exercise may set `content.table.compareWith(optionId) → optionId`.
- `decision-record.mjs`: `exercise` becomes a required parameter everywhere (no default). `withReview` keeps its ids (`${id}-brief`, `${id}`, `${id}-decision`), so a later exercise's records sit beside Dead Air's in one Architecture review.
- `step-decide.mjs`: before the table question, one fieldset per pending prediction: "Predict this cell before the table shows it", the column's scenario as legend, its choices; feedback after the cell is revealed. `decide.done` gains `pending.length === 0` in the generic loop wrapper, so Dead Air (no `predict` column) is unaffected.
- `step-guard.mjs`: Guard is driven by `content.guard` and `entry.design.kitePatch`:
  - `kitePatch(design, controls) → { design, words }` where `words` is what the patch text and the check labels are built from (Dead Air: `{ sharedRail, otherRail }`).
  - `content.guard.checks(words) → [{ id, label, right, run(patchDesign, entry, controls) → { passed, sentence, replay?: stimulusId } }]`. Dead Air's three checks keep their labels and outcomes; the `CARD_LIMIT_TICKS` comparison moves into Dead Air's `run`. A Studio check for a later exercise is a `run` that calls `styleViolations` or `moduleViolations`; Guard knows only `passed`.
  - Everything else (broken line, weak check replays what it missed, the right check fails and Kite repairs, every run kept as `{ checkId, passed }`) is unchanged.
- `kite-clips.mjs`: `guardLines(entry) → [{ kind, words }]` over `entry.design.guardedDesigns()` (each design that can reach Guard, with its controls). Dead Air's `guardedDesigns` moves into `dead-air-design.mjs`.
- `voidbound-recordings.test.js`:
  - collect Guard lines per registry entry (`guardLines(entry)`), instead of from every export's `.guard`;
  - apply each exercise's `scenario` wrapper only to `crewScenario(entry.content.missionIndex)`, not to all four missions;
  - read Kite's console lines (S5) and check-in framings (S8) as lines, with clip `kiteClip(words)` and `checkin-${id}`;
  - add to `readers`: `'kite-reveal.mjs': 'Kite’s console explanations'`, `'console-page.mjs': 'Kite’s console explanations, shown again'`, `'check-in-view.mjs': 'crew check-in framings'`, `'called-in-view.mjs': 'none spoken; shows the instrument'` (only if it matches the speaking pattern);
  - add one `silent` entry per new line, reason `'new in stage 2: recorded with the story script'`.
- `legacy-bridge.mjs`: becomes `entry.logEntry(products, { quotes, notes }) → { plan?, design, verification, trace, airDesign? }`, which every exercise supplies for the ship log; Dead Air's keeps the `plan` and `airDesign` mission 4 reads. The file stays until mission 4 is rebuilt (see "Old missions' code").

**Steps:**
- [ ] Write the failing tests (numbers verified in a scratch run against the Studio on 2026-12-21, 01:00):
```js
test('parts touched are read off the Studio’s differences', async () => {
  const { partsTouched } = await import('../../js/voidbound/design-checks.mjs');
  const { passiveDesign } = await import('../../js/voidbound/exercises/dead-air-design.mjs');
  assert.deepEqual(partsTouched(passiveDesign('RailA', 'RailA'), passiveDesign('RailA', 'RailB')),
    { added: [], removed: [], changed: ['tacticApplications:warmSpare'] });
});
test('the module check names a layer bypass', async () => {
  const { moduleViolations } = await import('../../js/voidbound/design-checks.mjs');
  const { passiveDesign } = await import('../../js/voidbound/exercises/dead-air-design.mjs');
  const modules = [{ id: 'consoles', layer: 4, uses: ['services'] }, { id: 'services', layer: 3, uses: ['messaging', 'radio'] },
    { id: 'messaging', layer: 2, uses: ['radio'] }, { id: 'radio', layer: 1 }];
  const found = moduleViolations({ ...passiveDesign('RailA', 'RailB'), review: { modules } });
  assert.deepEqual(found.map(f => f.id), ['services']);
  assert.match(found[0].message, /uses radio on layer 1/);
});
test('a predicted cell stays hidden until predicted', async () => { … });   // a test-only entry with one `predict` column: pending = ['c'], value null; after predictions.c set, value shown and pending empty
test('Dead Air’s table, record and Guard are unchanged', …);                  // the stage 1 assertions of A3, A5 and C7, run through the entry
```
- [ ] Run and see them fail. Implement. Run `stargazer-*.test.js` and `voidbound-recordings.test.js` green.

## S5. Scaffolding as data (Worker B)

**Files:** `scaffold.mjs`, `console-parts.mjs`, `exercises/dead-air.mjs` (the `console` block only, after S1), `scripts/tests/stargazer-scaffold.test.js`. **Skills:** maintainable-code, test-design, pedagogical-advisor (section 22's rules only).

**The data an exercise supplies** (`content.console`):
```js
console: {
  visibleAtStart: string[],          // part ids, in addition to every part revealed earlier in the voyage
  reveals: [{
    id: string,                      // unique in the game, e.g. 'dead-air-spare-row'
    moment: string,                  // a moment the exercise raises: 'design-open', 'task-done:<taskId>', 'step-open:<stepId>', or its own
    parts: string[],                 // one part, at most two (section 22, rule 3)
    highlight: string,               // the part the highlight points at
    kite: string,                    // what the part is and what to do with it now; two sentences at most
    task: string,                    // the id of the task that uses it at once: a design task, a Guard check, a Decide fieldset
    style: 'highlight' | 'line',     // 'highlight' in exercises 1 and 2, 'line' from exercise 3 (rule 6)
  }],
}
```

**The part catalogue** (`console-parts.mjs`): `consoleParts = [{ id, label, studio }]`, where `label` is how the handbook names the part and `studio` the name the Studio's mission mode uses, which is written in this one table only. The ids section 22's table needs, with the Studio name left as `null` until mission mode publishes its names:

| id | label |
|---|---|
| `deployment-view` | The Deployment view |
| `properties-host` | Properties: Assigned host |
| `warm-spare-row` | The warm spare's row |
| `run` | Run simulation |
| `result-card` | The result card |
| `architecture-view` | The Architecture view |
| `connection-type` | A connection's type |
| `style-check` | The style check |
| `tactic-apply` | Applying a tactic, with preview and compare |
| `host-scheduling` | A host's scheduling |
| `where-time-goes` | Where the time goes |
| `execution-sequences` | Execution sequences |
| `module-check` | The module rules check |
| `publish-subscribe` | Publish–subscribe connections |
| `requirements-view` | The Requirements view |
| `compare-versions` | Compare versions |

An exercise may add parts; parts listed here and used by no exercise are kept only if section 22's table names them.

**Dead Air's console data** (exercise 1 is outside the pending decision, so it is written here as the worked example; check it against the migrated Dead Air tasks before building, and adjust the task ids if the migration renamed them):

| moment | parts | highlight | Kite | task |
|---|---|---|---|---|
| start | `deployment-view` | `deployment-view` | "This is the Deployment view: each box is a computer, and every part inside a box runs on it. Find the box the spare sits in." | `find-spare` |
| `task-done:find-spare` | `warm-spare-row` | `warm-spare-row` | "The spare is a copy that the warm spare tactic adds, and this row says which host it stands by on. Set its host to RailB." | `move-spare` |
| `task-done:move-spare` | `run`, `result-card` | `run` | "Run plays both rail cuts on your design, and the result card shows what the Studio measured. Run it now and compare the card with the air instrument." | `both-cuts` |

Two of section 22's exercise-1 reveals are moved, as rule 2 requires: **Properties with one field** has no task once the spare is moved in the tactic's row (moving the primary instead remains possible through "Show the whole Studio"), and **the Architecture view with the loop's roles labelled** has no task in Design, because Diagnose asks for the loop part before the Studio opens. Both move to the first exercise whose tasks use them; that decision belongs to the per-exercise plan. Say so to Tobias.

**Produces** (`scaffold.mjs`, pure):
- `visibleParts(entry, consoleState) → string[] | 'all'`: `'all'` when `wholeStudio`; otherwise the union of every registered exercise's `visibleAtStart` up to and including this one, and `consoleState.revealed`.
- `revealsAt(entry, moment, consoleState) → Reveal[]`: the reveals of that moment whose parts are not all revealed yet.
- `recordReveal(consoleState, reveal) → consoleState` (a copy) adds its parts once.
- `revealProblems(entry) → string[]`: a reveal with more than two parts; a `kite` text with more than two sentences (count `.`, `?`, `!` followed by a space or the end) or naming no part; a `task` that is no task, fieldset or check of the same exercise; a part not in the catalogue; a part revealed twice in the game. `contractProblems` (S1) includes these.

**Steps:**
- [ ] Write the failing tests:
```js
test('every reveal names a task of its own exercise and keeps to two sentences', async () => {
  const { entries } = await import('../../js/voidbound/exercise-registry.mjs');
  const { revealProblems } = await import('../../js/voidbound/scaffold.mjs');
  for (const entry of entries) assert.deepEqual(revealProblems(entry), [], entry.content.id);
});
test('a reveal with three parts or three sentences is refused', …);  // a test entry: two problems, worded
test('Dead Air starts with the Deployment view only', async () => {
  const { visibleParts } = await import('../../js/voidbound/scaffold.mjs');
  const { entryById } = await import('../../js/voidbound/exercise-registry.mjs');
  assert.deepEqual(visibleParts(entryById('dead-air'), { revealed: [], wholeStudio: false }), ['deployment-view']);
  assert.equal(visibleParts(entryById('dead-air'), { revealed: [], wholeStudio: true }), 'all');
});
test('a revealed part is not revealed again', async () => {
  const { revealsAt, recordReveal } = await import('../../js/voidbound/scaffold.mjs');
  const entry = (await import('../../js/voidbound/exercise-registry.mjs')).entryById('dead-air');
  const [first] = revealsAt(entry, 'task-done:find-spare', { revealed: [] });
  assert.equal(first.highlight, 'warm-spare-row');
  const state = recordReveal({ revealed: [] }, first);
  assert.deepEqual(revealsAt(entry, 'task-done:find-spare', state), []);
});
test('no Kite line says misconception or gives an example value', …);
```
- [ ] Run and see them fail. Implement. Run and see them pass.

## S6. Saving what was revealed (Worker B)

**Files:** `scaffold.mjs`, `exercise-flow.mjs` (the one call `flow.reveal(reveal)`, added by Worker A in S3 as a stub), tests in `stargazer-scaffold.test.js`. **Skills:** cookie-storage-tracker, test-design.

**Produces:** `flow.reveal(reveal)` records it in `voyage.console` and saves; `flow.showAgain(partId)` and `flow.showMe(taskId)` increment `console.shownAgain[partId]` and `console.showMe[taskId]`, the counts section 22 asks the debrief to show instructors. "Reset voyage" clears them with the rest.

**Steps:**
- [ ] Failing tests: `a reveal is recorded once and survives the save` (record, `saveVoyage` to a `Map`-backed storage, `loadVoyage`, `revealed` holds each part once); `show-again counts add up per part` (three calls give `{ 'warm-spare-row': 3 }`).
- [ ] Run, see them fail, implement, see them pass.

## S7. The mission-mode wrapper, Kite's reveal, the console page and "Show the whole Studio" (Worker B)

**Files:** `studio-console.mjs`, `kite-reveal.mjs`, `console-page.mjs`, `console.mjs`, `games/stargazer/index.html` (the `menu-content` template), `handbook.mjs` (one hook: `pages.console`), `css/voidbound-exercise.css` (`/* kite reveal */`), `css/voidbound-handbook.css` (`/* console page */`). **Skills:** wcag-aa-compliance, light-dark-mode, print-light-mode, keyboard-glossary-tracker, maintainable-code.

**The assumed shape of mission mode.** The Studio plan's Feature 4 adds `mission` to the host object and a `run()` to the `connect` handle; section 22 adds four capabilities. This plan assumes, and `studio-console.mjs` is the only file that knows:
```js
frame.studioExercise.mission = { visible: string[] | 'all', /* Studio part names */ given?: [...], studio?: {...} };
api.mission = {
  show(parts: string[]): void,                                   // add to the visible list while open
  highlight(part: string, text: string): Promise<'acted' | 'dismissed'>, // the tours' highlight with a text; settles when the student acts on the part or presses Escape
  clear(): void,
  on(type: 'view-opened' | 'element-selected' | 'tactic-applied' | 'style-claim-saved', handler: (detail) => void): () => void,
};
```
If the merged Studio differs, only `studio-console.mjs` and the `studio` column of `console-parts.mjs` change.

**Produces:**
- `studio-console.mjs`: `createStudioConsole(api) → { available: boolean, missionFor(parts | 'all') → mission | undefined, reveal(parts), highlight(part, text) → Promise<'acted'|'dismissed'|'unavailable'>, clear(), on(type, handler) → off }`. With no `api.mission`, `available` is false, `missionFor` returns `undefined` (the Studio shows everything, as today), `reveal` does nothing, `highlight` resolves `'unavailable'` at once, and `on` returns a no-op. Pure apart from the handle; tested in Node with a fake handle.
- `kite-reveal.mjs`: `showReveal(reveal, { coach, studioConsole, announce }) → Promise`. It always writes Kite's line in the coach panel, in a `kite-channel` block labelled "Kite · Coding agent", with a "Show me" button (counts `showMe`). In `'highlight'` style and with mission mode available it also calls `highlight`; in `'line'` style it does not. The line is announced once through the coach's polite status. No modal, no focus move. Under reduced motion nothing animates; the line enters in the place it keeps.
- `console-page.mjs`: `renderConsolePage(container, { voyage, studioConsole, onShowAgain })`: heading "The console"; one item per revealed part, in reveal order, with its label, Kite's line and "Show me again", which re-runs the highlight when the Studio is open and otherwise opens the exercise room at Design and then highlights. With nothing revealed: "Parts of the console appear here as Kite brings them back online."
- `handbook.mjs`: a link "The console" on every exercise page, opening `console-page.mjs` in the handbook dialog.
- `console.mjs` and the menu template: a toggle button "Show the whole Studio" with `aria-pressed`, and the hint below it: "Shows every part of Architecture Studio now, for students who know it and for instructors. Turn it off to go back to the parts Kite has brought back." It sets `voyage.console.wholeStudio` through `flow.setWholeStudio(on)`. While on, reveals are still recorded but shown as `'line'`.
- No new key binding. Escape dismissing Kite's highlight is the Studio's; add it to `shortcuts.html` in S11 under Stargazer if the Studio does not document it there.

**Steps:**
- [ ] Failing Node tests in `stargazer-scaffold.test.js`: `without mission mode the console is unavailable and harmless` (`available === false`, `missionFor(['run']) === undefined`, `await highlight('run','x') === 'unavailable'`); `with a fake mission handle, parts are mapped to the Studio’s names` (a catalogue entry with `studio: 'RunButton'` reaches `show(['RunButton'])`); `whole Studio gives the Studio 'all'`.
- [ ] **[waits for mission mode]** Browser tests in `tests/stargazer-shared.spec.js`, as `test.fixme` until S11 turns them on: see S12.
- [ ] Run the Node tests, see them fail, implement, see them pass. In a light and a dark site theme and in print, check the coach line and the console page by eye.

## S8. Crew check-ins (Worker C)

**Files:** `check-ins.mjs`, `check-in-view.mjs`, `exercises/dead-air.mjs` (`checkIns` block), `library.mjs`, `handbook-cards.mjs`, `scripts/tests/stargazer-check-ins.test.js`, `css/voidbound-exercise.css` (`/* check-in */`). **Skills:** maintainable-code, test-design, wcag-aa-compliance, pedagogical-advisor (retrieval practice only).

**The mechanism.** A finished exercise appends its `checkInsOnFinish` (`{ lesson, due }`, where `due` is the id of a later exercise or `'debrief'`). At the start of the exercise `due` names, Listen's preface asks each due check, and also every check whose last answer was wrong at an earlier check-in. A check answered right is never asked again; a check answered wrong comes back at the next check-in only, and from there at each one until it is right. Any answer opens Listen (section 22, rule 9, and review focus 3): a check-in is practice, not a gate.

The checks are the existing ones in `library-lessons.mjs` (`lesson.check`: a prompt about another ship system and three choices with feedback), asked in the voice of a crew member. The exercise that holds the check-in says who asks and how, so the framing is exercise data:

```js
checkIns: { askedBy: 'engineer' | 'captain' | 'pilot', framing: { [lessonId]: string } }   // on the exercise where they are asked
```

The checks due before exercise 2 come from Dead Air and do not depend on the pending decision, so their framing is written here; whichever exercise 2 becomes, it supplies `checkIns.askedBy` and may replace these words:
- `air`: Mara: "Before we start on the signal, one thing from the air repair. Kite asked me this about the camera relay, and I want to hear your answer."
- `tactics`: Mara: "And one more. When you chose how to fix the air, what kind of decision was that?"

**Produces:**
- `check-ins.mjs`: `dueCheckIns(voyage, exerciseId) → [{ lesson, check, from }]`; `answerCheckIn(voyage, lessonId, exerciseId, choiceIndex) → voyage` (a copy, appending `{ at: exerciseId, choice: choiceIndex, correct }`); `pendingPreface(voyage, exerciseId) → [{ kind: 'check-in', text, where: 'Listen' }]`, empty once every due check has an answer at this exercise.
- `check-in-view.mjs`: a panel "Check-in" with the crew member's name and framing in a quote block, the check's prompt as the legend of a radio fieldset, and its feedback in a status element after the choice. The framing is text with a disabled-free "Play voice" omitted until recorded (the recordings test lists it as silent).
- `library.mjs`: checks answered at a check-in count as the library's completed checks for that lesson (`library.completed`), so the log's "Ship library · Checks passed" stays true.
- `handbook-cards.mjs`: a card whose lesson has a right check-in answer shows "Checked in: answered at <exercise title>".

**Steps:**
- [ ] Write the failing tests:
```js
test('checks due at an exercise are those it names and those missed before', async () => {
  const { dueCheckIns, answerCheckIn } = await import('../../js/voidbound/check-ins.mjs');
  let voyage = { ...emptyVoyage(), checkIns: [
    { lesson: 'air', due: 'exercise-2', from: 'dead-air', answers: [] },
    { lesson: 'tactics', due: 'exercise-2', from: 'dead-air', answers: [] },
    { lesson: 'tradeoffs', due: 'debrief', from: 'dead-air', answers: [] }] };
  assert.deepEqual(dueCheckIns(voyage, 'exercise-2').map(c => c.lesson), ['air', 'tactics']);
  const wrong = lessons.find(l => l.id === 'air').check.choices.findIndex(c => !c.correct);
  voyage = answerCheckIn(voyage, 'air', 'exercise-2', wrong);
  assert.deepEqual(dueCheckIns(voyage, 'exercise-3').map(c => c.lesson), ['air']);
});
test('a missed check returns once at the next check-in, and not after a right answer', …);
test('any answer opens Listen', …);           // pendingPreface is empty after one wrong answer to each due check
test('a check-in framing is at most two sentences and names no answer', …);  // no choice label of the check appears in its framing
```
  Exercise ids: the `due` values Dead Air writes today are `'exercise-2'` and `'debrief'`. S8 changes them to the registry ids of the exercises they precede through `dueId(exerciseNumber)` in `check-ins.mjs`, so a later rename of an exercise's id needs no edit to Dead Air; the migration of S2 maps `'exercise-2'` to `dueId(2)`.
- [ ] Run and see them fail. Implement. Run and see them pass.

## S9. Decisions called in (Worker C)

**Files:** `called-in.mjs`, `called-in-view.mjs`, `exercises/dead-air.mjs` (`calledIn` block), tests in `stargazer-check-ins.test.js`, `css/voidbound-exercise.css` (`/* called in */`). **Skills:** maintainable-code, test-design, wcag-aa-compliance.

**The mechanism.** Each exercise may declare what is called in later:
```js
calledIn: [{
  at: number,                              // the exercise number where it is called in (section 11: 4)
  stimulusId: string,                      // a stimulus its own measuring knows, not in the tests the student ran
  label: string,                           // what happened, as a heading
  measure(products, entry) → { measurement, design },
  sentence(measurement, design, products) → string,          // on-screen teaching text, not spoken
  entry(measurement, design, products) → SheetEntry,         // evidence 'comes due'
}]
```
At the start of the exercise with that number, Listen's preface shows one item per earlier exercise that is finished and declares one: its label, its sentence, a "Replay" button that runs the earlier exercise's own instrument on the measurement (loaded through its entry), and the sheet entry appended with `appendEntries`. The student marks each as read ("Seen"); that is the preface item's product (`voyage.calledIn[exerciseId].seen`). It never changes products, step states or which designs pass (review focus 4).

**Dead Air's entry** (exercise 1's content is fixed, so it is written here; numbers from a scratch run of the migrated `measure.mjs` on 2026-12-21, 01:00):
- `at: 4`, `stimulusId: 'rail-b'`, `label: 'Rail B failed for real'`.
- `sentence`:
  - passive, primary on rail B (gap 6): "Rail B failed for real before docking. Your warm spare on rail A took over 6 ticks later, the gap you accepted in Dead Air, and the air never stopped."
  - passive, primary on rail A (gap 0): "Rail B failed for real before docking. It took your warm spare with it; the primary on rail A kept the air moving, and life support now runs with no spare."
  - active: "Rail B failed for real before docking. The controller on rail A kept commanding the fans without a gap, which is what the 2 units of power you accepted in Dead Air paid for."
- `entry`: `{ quality: 'Availability', scenario: 'Air gap when rail B failed for real', value: '6 ticks' | 'None', evidence: 'comes due', exercise: 'Dead Air', decision: <option label>, optionId }`.

**Steps:**
- [ ] Write the failing tests:
```js
test('Dead Air’s called-in gap follows the primary’s rail', async () => {
  const { calledInAt } = await import('../../js/voidbound/called-in.mjs');
  const { passiveDesign, activeDesign } = await import('../../js/voidbound/exercises/dead-air-design.mjs');
  const cases = [[passiveDesign('RailB', 'RailA'), 'passive-redundancy', '6 ticks', /took over 6 ticks later/],
    [passiveDesign('RailA', 'RailB'), 'passive-redundancy', 'None', /runs with no spare/],
    [activeDesign('RailA', 'RailB'), 'active-redundancy', 'None', /2 units of power/]];
  for (const [model, optionId, value, words] of cases) {
    const voyage = finishedDeadAirVoyageWith(model, optionId);
    const [item] = calledInAt(voyage, 4);
    assert.equal(item.entry.value, value); assert.equal(item.entry.evidence, 'comes due'); assert.match(item.sentence, words);
  }
});
test('called in leaves every step state unchanged', …);   // stepStates of every finished exercise equal before and after calledInAt and markSeen
test('nothing is called in before the exercise that calls it', …);  // calledInAt(voyage, 2) and (voyage, 3) are empty
test('a called-in replay takes under 50 ms', …);
```
  Verified on the migrated adapter: `rail-b` against passive with the primary on B gives `commandDelayTicks 6`, `powerUnits 1.333`, serving `spare`; passive with the primary on A gives `0`, `1.333`, `primary`; active either way gives `0`, `2.000`. One measurement took 3 to 18 ms.
- [ ] Run and see them fail. Implement. Run and see them pass.

## S10. The ship's library and the handbook across exercises (Worker C)

**Files:** `library.mjs`, `handbook-cards.mjs`, `handbook.mjs`. **Skills:** maintainable-code, wcag-aa-compliance.

**What is generalised:** `movedLessons` becomes the union of every registered exercise's `handbook.movedLessons`; `library.open()` redirects to the handbook while **any** registered exercise is open, not only Dead Air; `cards` is the shared list plus each exercise's `handbook.cards`; `cardUsage` prefixes the entry's exercise title instead of "Dead Air"; the handbook's exercise page is the open exercise's, with a list of the finished exercises' pages above "The console". "Try a variation" calls `openDrill(entry.content.handbook.variation)` when the exercise supplies one.

**Steps:**
- [ ] Failing tests in `stargazer-content.test.js`: `moved lessons are the union of the registered exercises’`; `card usage names the exercise the sheet entry came from` (an entry with `exercise: 'The Signal'` gives a line starting `The Signal: `).
- [ ] Run, see them fail, implement, see them pass.

## S11. Game wiring, storage inventory and shortcuts (sequential)

**Files:** `game.mjs`, `console.mjs`, `exercise-flow.mjs`, `cookies.html`, `settings.html`, `shortcuts.html`, `tests/voidbound.spec.js`. **Skills:** maintainable-code, cookie-storage-tracker, keyboard-glossary-tracker, wcag-aa-compliance.

**Changes:**
- `game.mjs`: `startStage` asks `entryForMission(deployed.length)`; an index with an entry runs the exercise flow, any other the old mission flow. `finish(entry)` pushes `entry.logEntry(...)` and calls `flow.advance()`. `restoreDeadAir` becomes `restoreFinished()`, which rebuilds `deployed` from every finished exercise in order. `logEntries` takes `design`, `trace` and `verification` from those entries; the special case for mission 2's `'blocking'` plan stays until The Signal is registered.
- `console.mjs` `showMenu`: the `data-for` switch reads `stage.exercise` as today; "Show the whole Studio" (S7) is in the exercise part of the menu.
- `cookies.html` (smallest insertion, mtime checked just before writing): the `stargazer-voyage` purpose adds "check-in answers, which earlier decisions you have seen called in, which parts of the design console you have opened, whether the whole Studio is shown, and how often you asked Kite to show a part again".
- `settings.html`: after the Stargazer sentence, "The game menu’s Show the whole Studio is saved with your progress."
- `shortcuts.html`: only if the Studio's mission mode documents no Escape for its highlight, add under Stargazer "Escape: close Kite’s explanation of a console part".
- **Turn on the mission-mode browser tests** (S12) once the Studio branch is merged; until then they stay `test.fixme` with the reason "Architecture Studio mission mode is not on master yet".

**Steps:**
- [ ] Failing Playwright test `after Dead Air, the bridge continues with the next registered exercise or mission 2` in `tests/stargazer-shared.spec.js`; it passes with mission 2's old flow while only Dead Air is registered.
- [ ] Run the storage skill's verification and `tests/browser-storage-management.spec.js`.

## S12. Browser tests and verification

**Files:** `tests/stargazer-shared.spec.js`, `tests/helpers/stargazer.js`. **Skills:** test-design (with `references/playwright.md`), wcag-aa-compliance, print-light-mode.

Tests that run now:
- `a version 1 save reopens Design` (seed `finishedDeadAirVoyageV1` cut back to an unfinished Design; the room opens at Design with the spare's host as saved).
- `the check-in asks before Listen and lets a wrong answer through` (a seeded voyage finished at Dead Air and a test-only second exercise registered through a test route is not possible in the built site, so this test runs once exercise 2 is registered; until then it is `test.fixme` with that reason). Its Node half is S8.
- `Kite's line appears in the coach panel and is announced once` (Dead Air Design: after answering `find-spare`, the coach shows the `warm-spare-row` line inside a `kite-channel`, and the coach status changed once).
- `the console page lists what was revealed, and Show me again counts` (handbook → The console lists "The Deployment view" and "The warm spare's row").
- `Show the whole Studio is a pressed toggle saved with the voyage` (reload keeps `aria-pressed="true"`).
- `room, coach line, console page and check-in in light, dark and print`, with `checkpoint` and `paletteOf`.

**[waits for mission mode]**, as `test.fixme` until S11 turns them on, one per exercise as section 22 asks:
- `Dead Air walks its reveals by keyboard`: at Design only the Deployment view is reachable (Tab through the frame reaches no Properties, palette, menu or Results control); after `find-spare`, the warm spare's row appears and is highlighted with Kite's text, the announcement happens once, and `move-spare` can be done with the keyboard; after `move-spare`, Run and the result card appear and `both-cuts` can be done.
- `reload keeps revealed parts and shows no highlight`.
- `Show the whole Studio shows everything, and turning it off hides what was not revealed`.
- The per-exercise walks for exercises 2 to 4 are written with their exercises.

Verification: build to `/private/tmp/stargazer-stage-2/site`, serve with `bundle exec jekyll serve --skip-initial-build --no-watch -d /private/tmp/stargazer-stage-2/site --host 127.0.0.1 --port 4472` in the background, walk Dead Air by keyboard from a fresh voyage and from a version 1 save, read the coach line and the console page at normal zoom in both themes, print the log. Leave the server running and report `http://127.0.0.1:4472/games/stargazer/`.

---

## What each exercise must supply

An exercise plugs into the shared group by adding one entry to `exercise-registry.mjs`. `contractProblems` checks every item marked ✓ in Node.

**`exercises/<id>.mjs`, the content (data and small pure functions):**
1. ✓ Header: `id`, `number`, `title`, `objective`, `style` (a Studio style profile id, or a list for a combination), `missionIndex` (the old mission it replaces).
2. ✓ `scenario(crewScenario) → Scenario`, exported as `<name>Scenario`: the crew interview with any added turns (each added or reworded turn `unrecorded: true`), and goals naming the quotes the card rests on.
3. ✓ `card`: `quotesNeeded` (1), `statement`, `given` (source, environment), `parts` (stimulus, artifact, response, measure, each with `quotes`, `text`, `smell`, `ask`), `stimulus` and `quality` questions with exactly one correct choice and feedback for every choice.
4. ✓ `diagnose`: `prediction`, `runLabel`, `brokenStimulus`, `questions: [{ id, prompt, choices, intro?, termCard? }]`, the last naming the blocker.
5. ✓ `stimuli: [{ id, label }]`: the stimuli the card's check runs, shown as instrument buttons in Design; and further stimuli (and a change request) as entries with `further: true`, measured for the table but not for the card.
6. ✓ `design`: `tasks: [{ id, text, question?, done(products, view) }]`, `controls: [{ id, prompt, choices, apply?(design, value) }]` for what the Studio cannot express, `stuck` (hint, card, show-me actions), `simpleControls` (one per named option), `notes`, `why` (the question after a passing run).
7. ✓ `options: [{ id, label, decision?, controls? }]` in table order; every passing option has a `decision`.
8. ✓ `table.columns: [{ id, quality, scenario, evidence: 'measured'|'counted'|'comes due'|'argued', cell(all, option, context) → { value, rank }, predict? }]`; a counted cell uses `context.checks`; an argued cell is fixed text from the SE Book's promotes and costs. From exercise 2 at least one column has `predict`.
9. ✓ `tableQuestion(optionId)`, `record` (sentence label, placeholder that defines the field, starters), `revisit: [{ id, label, evidence, survives(optionId) }]`.
10. ✓ `guard`: `patchText(words, controls)`, `checkQuestion`, `brokenLine` (correct line id and feedback for every line), `checks(words) → [{ id, label, right, run(patchDesign, entry, controls) → { passed, sentence, replay? } }]` with exactly one `right`, `weakPassed`, `chooseAnother`, `rightFailed`, `repairLabel`, `correction`.
11. ✓ `steps`: listen, diagnose, design, decide, guard, each with `done` and `next`; and `finished`.
12. ✓ `handbook`: `arrivals` per moment, `needed` (at most four), `movedLessons`, `cards` (new cards, SE Book terms, `book` link), `variation?`.
13. ✓ `checkInsOnFinish: [{ lesson, due }]`, and `checkIns: { askedBy, framing }` for the check-ins asked at its start.
14. ✓ `calledIn: [...]` (S9) for what a later exercise calls in, if anything.
15. ✓ `console`: `visibleAtStart`, `reveals` (S5), passing `revealProblems`.
16. ✓ `studio.instrumentsAdd`: the Results line saying what the ship's instruments add, or `null` when the Studio measures everything.

**`exercises/<id>-design.mjs`, the architecture:**
17. ✓ `startingDesign()`: passes `validateArchitecture(d, { forRun: true })` and, where a style is claimed at the start, its style check.
18. ✓ `options: [{ id, build(design) → design, controls? }]`, the same ids as the content's options.
19. ✓ `recognise(design, controls) → { optionId | null, fixedPart? }`, with a fixed-part sentence for every given part (hosts and their lanes, service times, workloads, and the exercise's own).
20. ✓ `normalize(design)`, `kitePatch(design, controls) → { design, words }`, `guardedDesigns() → [{ design, controls }]`.

**The measuring and the instrument:**
21. ✓ `measuring.measure(design, { stimulusId, ...controls })`, `measureAll(design, controls)`, `meetsCard(all)`: pure, deterministic, through the Studio's features (scheduling policy, outage at a set time, warm spare, style and module checks), under 50 ms for one change.
22. ✓ `instrument.readout(measurement, design) → { sentence, … }` (pure; the sentence is the text alternative) and `instrument.load() → { mount(container) → { show, replay } }` with "What this assumes".
23. `logEntry(products, { quotes, notes })` for the ship log; the last rebuilt exercise also supplies what `ending(plan)` reads until the debrief is rebuilt.

## Findings about exercises 2 to 4 that hold whatever the content

**1. Recorded interview answers that state or hint at the old solutions** (in `crew-dialogue.mjs`; to be reworded with the story script whichever content is chosen):

| Mission | Clip (speaker) | What it gives away |
|---|---|---|
| 2 The Signal | `queue` (Mara) | "The archive held the processor for 4 ticks. The beacon was waiting behind it." states the blocker |
| 2 | `beacon` (Minho), its context | "The coordinator waited for the archive to reply." names the blocking call |
| 2 | `intro-1-engineer` (Mara) | "Once it starts one, it has to finish before it can switch." gives away non-preemption, the reason a faster processor does not help |
| 2 | `bridge-1` (Minho, bridge line) | "The archive is tying up the processor, and life support needs it too." |
| 3 Double Echo | `intent` (Malik) | "Orders 41 and 42 were separate launches with identical wording." says the content cannot be the key; "I saw the link retry 41" names the retry |
| 3 | `retry` (Mara) | "Retries keep the original number." gives the key away |
| 3 | `memory` (Mara) | "Until the flight ends… it has to recover its records." gives how long to remember |
| 3 | `arrival` (Mara) | "Three messages, all with the same words." hints that comparing content fails |
| 3 | `lost-ack` (Malik) | "I couldn't tell whether the first order or its receipt had gone missing." states the twist, that the sender cannot know |
| 4 Last Light | `window` (Minho) | "Voice and full charts are optional." gives the degradation away |
| 4 | `cut` (Mara) | "Now we have to give both air services time on the processor." hints at prioritising air |
| 4 | `voice` (Minho) | "I know that costs us time. Check with Mara before you give it to me." frames the trade-off for the student |
| 4 | `bridge-3` (Mara, bridge line) | "Keep the air running, guide the teams in and copy the route" orders the priorities |

The missions' on-screen `briefing` and `hint` fields in `voyage.mjs` give the old solutions outright; they go with the old flow and are not recorded.

**2. Old missions' code the shared group replaces, or that goes when the last old mission is rebuilt:**
- Replaced by the shared group for every exercise: the four-step flow in `game.mjs` (`resumeAt`, steps 1 to 4 in `updateTask`, `openStudio`, `deploy`, the interview `close` branch to "Start design"), `workbench.mjs`, `quick-setup.mjs`, `review.mjs` and `kite-lines.mjs` (Guard replaces Kite's proposals and corrections), `studio.mjs` `evidencePanel` and `openDecision` (Listen and Decide replace them), `mission-checks.mjs` and `simulation.mjs` (the entry's recognition and measuring replace `crewTrial`, `inferPlan` and `evaluateMission`), `library-coaching.mjs`'s use of `stage.step` 1 to 4 (follow the open step instead), `console.mjs` `nextTask` for missions.
- Each goes in the per-exercise task that removes its last user. Keep until then: `studio-model.mjs` (`drills.mjs` uses `queueJobs` and `rescueJobs`, `legacy-bridge.mjs` uses `missionDesign(0)` for mission 4's air plan); `legacy-bridge.mjs` until mission 4 no longer reads `deployed[0].plan`/`airDesign`; `studio.mjs` `projectDownload` and `patch.mjs` `pythonDiff`, which the log and Guard still use; `voyage.mjs` `missions[i].lesson`, `log` and `recap`, which the log and the bridge read; `ending(plan)`, which needs `{ voice, charts }` until the debrief (stage 3).
- Tests to replace, not keep green by exception: `tests/voidbound.spec.js` tests of missions 2 to 4's four-step flow, `scripts/tests/voidbound.test.js` cases for `mission-checks.mjs` and `simulation.mjs`, `scripts/tests/stargazer-legacy.test.js`.

**3. A Studio behaviour any scheduling exercise must plan around.** A host's scheduling policy chooses only among jobs already waiting when a lane frees. Two jobs that reach an idle one-lane host at the same tick are taken in event order (the workload listed first), under every policy. Verified in a scratch run: a 3-tick and a 2-tick job arriving together at tick 0 finish at 3 and 5 under first come, first served *and* earliest deadline first; with the lane busy until tick 5, earliest deadline first does take the later-arriving urgent job first (`reordered: 1`). An exercise whose urgent and long jobs arrive together must therefore have the lane busy when they arrive, or the policy shows no effect. The Studio is not edited by this work; if Tobias wants simultaneous arrivals ranked, that is a Studio change.

## Self-check

- Loop, room, Now line, preface: S3. Table with predicted and counted cells: S4. Sheet: unchanged, S9 appends "comes due". Record: S4. Handbook across exercises: S10. Save v2 with migration: S2. Named-option recognition and Kite's patch with Guard's checks: S1 and S4. Measuring through Studio features: the contract item 21, Dead Air already on them.
- Section 22: data (S5), saving (S6), the wrapper, Kite's line, the console page, "Show the whole Studio" (S7), browser tests (S12), counts for instructors (S6). Rules 1 and 9 depend on mission mode and are marked.
- Check-ins: S8. Called in: S9. Storage, settings, shortcuts: S11.
- Not here, by the coordinator's instruction: per-exercise tasks, numbers and teaching text for exercises 2 to 4.

## To record (on screen as text in this group)

Kite's console explanations (Dead Air):
1. "This is the Deployment view: each box is a computer, and every part inside a box runs on it. Find the box the spare sits in."
2. "The spare is a copy that the warm spare tactic adds, and this row says which host it stands by on. Set its host to RailB."
3. "Run plays both rail cuts on your design, and the result card shows what the Studio measured. Run it now and compare the card with the air instrument."

Mara, check-in framings before exercise 2:
4. "Before we start on the signal, one thing from the air repair. Kite asked me this about the camera relay, and I want to hear your answer."
5. "And one more. When you chose how to fix the air, what kind of decision was that?"

The check questions themselves are the library lessons' existing checks; whether they are spoken in a crew voice is decided with the story script. Section 22 estimates about twenty Kite explanations in all; the rest come with exercises 2 to 5.
