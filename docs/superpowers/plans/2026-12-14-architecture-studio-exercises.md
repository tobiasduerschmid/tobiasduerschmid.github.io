# Architecture Studio Exercises Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exercise pages that host the Architecture Studio with an Exercise panel: a given design with read-only parts, a per-exercise choice of Studio features, tests that are quality attribute scenarios run in the simulator, and one shipped exercise, *Deadline Night at the Autograder*.

**Architecture:** An exercise is a YAML file in `_data/studio_exercises/` and a page with `studio_exercise: <id>`. Pure modules hold the rules (the file's rules, given parts, offered features, test evaluation, progress, storage); DOM modules hold the panel; the editor gains a third kind of session and two rules at its one commit step. Tests run in a worker of their own on copies of the student's design.

**Tech Stack:** ES modules in `js/architecture-studio/` (no build step for `.mjs`), Jekyll/Liquid includes, CSS modules under `css/`, `node --test` unit tests in `scripts/tests/`, Playwright specs in `tests/`.

**Spec:** [`docs/superpowers/specs/2026-12-13-architecture-studio-exercises-design.md`](../specs/2026-12-13-architecture-studio-exercises-design.md). Read it first; this plan argues from it and does not repeat it.

## Global Constraints

- WCAG 2.2 AA on every page, both themes; print in the light palette (`CLAUDE.md`; skills `wcag-aa-compliance`, `light-dark-mode`, `print-light-mode`).
- Text a student reads is paragraph size: inherit, `em`, or `font: inherit` on controls. Never `rem` below body size (`1rem` is 10 px on this site).
- No `<style>` blocks and no `style="…"` in includes, layouts or pages. Presentation lives in CSS modules with base, `html.dark-mode` and `@media print` rules.
- A field hint says what belongs in the field, never an example (`scripts/tests/field-hints.test.js`).
- Every page with its own `<head>` includes `ai-training-opt-out-meta.html`.
- A new browser storage key is listed on `/cookies/` (skill `cookie-storage-tracker`). No new keyboard shortcut is added.
- The Studio page and the tour pages behave as before: `node --test scripts/tests/architecture-studio-*.test.js` (1,665 passing, 4 skipped at the start) and the tour Playwright specs stay green.
- The engine is used as it is. `js/architecture-studio/analysis.mjs` is generated; never edit it by hand.
- The engine stops at 500,000 events: every accepted repair stays below 300,000 in every workload set.
- Student-facing text follows the tutorial rules: no technique names, no research claims, no hint that names the repair or a hidden number.
- Nothing is committed unless the user asks. Work stays in this worktree; the interview files are not touched.
- Commands: Jekyll needs `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`; build into a scratch directory and serve it with `jekyll serve -d <dir> --skip-initial-build --no-watch`; run one Playwright process at a time with `set -o pipefail`.

## Review Focus

Inputs the spec implies and a person will meet. Each has a test in the task named.

1. **A saved entry that cannot be used** (corrupt JSON, another exercise version, a design that breaks a given part): the page starts from the given design, says so, and offers the earlier design as a download. Task 6 (decode), Task 12 (browser).
2. **A design that cannot run when Test my work is pressed**: rows read *Could not run*, nothing throws, the Studio's own results are untouched. Task 5, Task 12.
3. **An edit while tests run**: the results are discarded with the sentence from the spec. Task 10 (host), Task 12.
4. **Storage that refuses writes** (private mode, full quota): the exercise works unsaved and says so in the status line. Task 8, Task 12.
5. **A student workload of their own, or an edited copy of a scenario**: tests ignore both and use the given design's. Task 5.

---

## File structure

| File | Responsibility |
| --- | --- |
| `js/architecture-studio/exercise-spec.mjs` (new) | The exercise file's rules: check, defaults, the public projection. Pure. |
| `js/architecture-studio/exercise-given.mjs` (new) | Given paths: resolve, compare, name the most specific broken one. Pure. |
| `js/architecture-studio/exercise-offer.mjs` (new) | Offered features: normalize `studio`, filter palette tools and choices, find what a design gained. Pure. |
| `js/architecture-studio/exercise-tests.mjs` (new) | Test variants, evaluation against runs, rows, hints, summary. Pure. |
| `js/architecture-studio/exercise-progress.mjs` (new) | What is done, what is locked, reducers for each element. Pure. |
| `js/architecture-studio/exercise-storage.mjs` (new) | The browser entry: key, encode, decode. Pure. |
| `js/architecture-studio/exercise-runner.mjs` (new) | Runs designs in a worker of its own (`compare-run`), with cancel. |
| `js/architecture-studio/exercise-host.mjs` (new) | What the panel may ask of the editor, built from the editor's seam. |
| `js/architecture-studio/editor-exercise.mjs` (new) | The panel: head, steps, navigation, hide, resets, finish, status. |
| `js/architecture-studio/editor-exercise-elements.mjs` (new) | Prediction, written answer, tests and knowledge check as DOM. |
| `js/architecture-studio/tour-expect.mjs` (modify) | `at_least`, `at_most`. |
| `js/architecture-studio/editor.mjs` (modify) | Session kinds, the two commit rules, assistant gating, mounting the panel. |
| `js/architecture-studio/diagram-editor.mjs`, `diagram-properties*.mjs`, `tactic-catalog.mjs`, `editor-results-summary.mjs`, `editor-tactic-catalog.mjs`, `editor-experiments.mjs` (modify) | Apply the offer where parts, types, tactics and remedies are listed; mark given parts. |
| `_includes/architecture-studio.html`, `_includes/head.html` (modify) | Exercise attributes, skip link, panel include, styles and quiz scripts. |
| `_includes/architecture-studio-exercise.html` (new) | Panel markup, the exercise as JSON, Markdown templates. |
| `css/architecture-studio-companion.css` (new), `css/architecture-studio-tour.css` (modify) | Placement rules the tour and exercise panels share. |
| `css/architecture-studio-exercise.css` (new) | The panel and given marks, all three palettes. |
| `_data/studio_exercises/autograder-deadline.yml` (new) | The first exercise. |
| `SEBook/architecture/autograder-exercise.md`, `SEBook/architecture/autograder-exercise/print.md` (new) | The page pair. |
| `_layouts/print-studio-exercise.html`, `_includes/studio-exercise-print.html`, `css/studio-exercise-print.css` (new) | The print view. |
| `SEBook/tutorials.md`, `SEBook/tools/index.md`, `SEBook/architectural_tactics.md`, `cookies.html` (modify) | Finding the exercise; the storage inventory. |
| `docs/architecture-studio-exercises.md` (new), `docs/architecture-studio.md`, `.agents/skills/tutorial-authoring/SKILL.md` (modify) | Documentation. |
| `scripts/tests/architecture-studio-exercise-*.test.js`, `scripts/tests/architecture-studio-exercises.test.js`, `scripts/tests/fixtures/studio-exercises/autograder-deadline/` (new) | Unit tests, the replay test and its fixtures. |
| `tests/architecture-studio-exercise.spec.js` (new) | Browser tests. |

Deviation from the spec, decided here: the page carries the exercise as **one** JSON block. `exercisePublic` (Task 1) is the only thing the panel renders from, and a test proves it holds no measure, threshold, workload text, fact, hint condition or solution. The spec asked for the guarantee; one block with a tested projection keeps the knowledge of what is hidden in one place.

---

### Task 1: The exercise file's rules

**Files:** Create `js/architecture-studio/exercise-spec.mjs`; test `scripts/tests/architecture-studio-exercise-spec.test.js`.

**Interfaces**

- Consumes: `ensure(condition, where, message)` and `TourError` style from `tour-error.mjs` (reuse the module; its errors carry `where`); `expectFault(entry)` from `tour-expect.mjs`; `scenarioMetrics` from `scenario-checks.mjs`.
- Produces:
  - `checkExercise(raw, studio) → exercise`, throwing on the first fault. `studio = { parseDesign(text) → design, applyWorkloads(design, text) → design }`.
  - The returned `exercise`: `{ version, id, title, description, estimatedMinutes, objectives, interview, requireTests, requireQuiz, offer (raw `studio` map), start: { view, design, text }, given: [{ path, name }], workloads: { name: text }, steps: [{ key, title, estimatedMinutes, number, predict?, written?, tests: [test], quiz?, solution? }] }`.
  - A `test`: `{ id, kind: 'modeled' | 'further', scenario?, description?, workloads: 'given' | name, measure?, expect: [], show: 'measure' | 'verdict' | 'hidden', hints: [{ title?, text?, when? }] }`. `id` of a modeled test is its scenario id. Defaults: `show` is `measure` for modeled and `verdict` for further; `workloads` is `given`.
  - `exercisePublic(exercise) → object` with only: ids, titles, minutes, flags, `interview`, each step's key/title/number and which elements it has, a prediction's option count, a written answer's `minWords` and self-check count, and for each test `{ id, kind, show, scenario }` unless `show` is `hidden` (a hidden test contributes only to `hiddenCount`).
  - `exerciseStepIndex(exercise, key) → number`.

- [ ] **Step 1: Write failing tests** in `scripts/tests/architecture-studio-exercise-spec.test.js` (load the engine as `scripts/tests/architecture-studio-dsl.test.js` does). A helper builds a minimal valid exercise around a three-component design text. Tests:
  - `accepts a minimal exercise and fills the defaults`: `requireTests` and `requireQuiz` true; modeled test `show === 'measure'`; further test `show === 'verdict'`, `workloads === 'given'`; `written.minWords === 15`; `quiz.min_score === 0.8`; step `number` 1-based.
  - `names the place of each fault`: one case per rule, asserting the error's `where`: `id` unlike a slug; missing `title`; `start.design` that does not parse; duplicate step `key`; duplicate test `id` across steps unless it is the same modeled scenario; `scenario` that the given design does not have; further test without `description` or `measure`; `measure.metric` not in `scenarioMetrics`; `measure.workload` absent from its workload set; `workloads` naming an unknown set; a workload set that does not apply; `show` not one of the three; `expect` entry with an `expectFault`; `given` path that selects nothing (uses Task 2's `givenFaults`, injected as `studio.givenFaults` so this task does not import it before it exists; wire the import in Task 2); unknown key at top level, in a step, in a test.
  - `the public projection holds nothing a test grades with`: build an exercise with a further test whose threshold is `97.5`, whose workload text contains `Interval 431 ms`, with a `when` and a solution; assert `JSON.stringify(exercisePublic(exercise))` contains none of `97.5`, `431`, `threshold`, `measure`, `expect`, `when`, `solution`, and that a `hidden` test's id is absent while `hiddenCount === 1`.
- [ ] **Step 2: Run** `node --test scripts/tests/architecture-studio-exercise-spec.test.js`; expect failures for the missing module.
- [ ] **Step 3: Implement** `exercise-spec.mjs`. One checker per level (`checkStep`, `checkTest`, `checkPrediction`, `checkWritten`), each given `where`. Known keys are lists at the top of the file, as `tour-turns.mjs` keeps them.
- [ ] **Step 4: Run** the test file; expect all passing.

### Task 2: Given parts

**Files:** Create `js/architecture-studio/exercise-given.mjs`; test `scripts/tests/architecture-studio-exercise-given.test.js`. Modify `exercise-spec.mjs` to import `givenFaults`.

**Interfaces**

- Produces:
  - `givenFaults(given, start) → string[]`: one sentence per path that selects nothing in `start`, or is malformed.
  - `brokenGiven(given, start, candidate, { elaborate } = {}) → { path, name } | null`: the most specific broken entry (longest path; ties in file order), with `{id}` filled in.
  - `givenSentence(name) → 'Given by the exercise: ' + name + ' cannot be changed here.'`
  - `givenNames(given, start, { kind, id }) → string[]`: the names of the given entries that cover a record of a list (`kind` is a top-level key such as `types`, `hosts`, `instances`), for the note in Properties.
  - `isGivenField(given, start, [kind, id, field]) → boolean`.
- Path rules: segments split on `.`; a segment on a list is a record `id` or `*`; `*` expands over the records of `start` only; `eventSizes` and `experiment` are maps. A whole-list path compares the two lists as sets of records by `id`. Every other value compares by canonical JSON (keys sorted, arrays in order). A path of three or more segments is also checked in `elaborate(candidate).model` where it resolves there.

- [ ] **Step 1: Write failing tests**: `a design equal to the start keeps everything`; `a changed field breaks its path` (`hosts.*.slots`); `a whole list refuses an added, a removed and a renamed record` (`hosts`); `a star path leaves added records free` (`types.*.handlers` with a new type); `the most specific name wins` (`types` and `types.*`: an edit inside names `the type Grader and its behavior`, an added type names `the set of component types`); `a tactic that sets a given value breaks it` (given `instances.*.queue`, candidate with an increase-waiting-capacity application, real `elaborateArchitecture`); `a whole-list path ignores records a tactic generates` (given `instances.*.type`, candidate with a replication application); `layout never breaks anything`; `givenFaults reports a path that selects nothing`; `givenNames and isGivenField answer for a record`.
- [ ] **Step 2: Run**; expect failures.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** this file and Task 1's; expect all passing.

### Task 3: Offered features

**Files:** Create `js/architecture-studio/exercise-offer.mjs`; test `scripts/tests/architecture-studio-exercise-offer.test.js`.

**Interfaces**

- Consumes: `lineModes`, `typedConnectorKinds`, `catalogEntryOf` from `connector-catalog.mjs`; `componentKinds` from `component-kinds.mjs`.
- Produces:
  - `studioOffer(raw) → offer`, throwing with `where` on an unknown key or id. `offer = { assistant: boolean, componentKind(id) → boolean, connector(id) → boolean, tactic(id) → boolean, everything: boolean }`. A key left out offers all; `assistant` left out is `false`. `everythingOffered` is the offer of the Studio page (all true, assistant as the page decides).
  - `offeredTools(offer, palette) → palette`: drops tools whose id is `component-kind:<id>` or `connector-kind:<id>` and is off; filters the `choices` of the tool `new-connectors`; drops a menu row left without entries.
  - `offeredChoices(offer, choices) → choices`: filters `direct:<mode>` and `kind:<id>` values; keeps Library types whose kind is offered (`typeKind(value)` passed in) and always keeps the `selected` one.
  - `connectorKindId(design, connector) → string`: `queue | call | dispatch` for a line, the catalog id for an instance (`call-return-async` when its type or instance sets `blocking: false`).
  - `notOffered(offer, start, candidate) → { name } | null`: a connector kind that is off and has more connectors in `candidate` than in `start`, or a tactic application whose `request.id` is off and whose id `start` lacks. `name` is the catalog label.
  - `offerSentence(name) → 'Not part of this exercise: ' + name + '.'`

- [ ] **Step 1: Write failing tests**: defaults; an unknown connector id names its place; `offeredTools` on a palette taken from `projectDiagram` of a bundled example with `connectors: [queue, dispatch]`; `offeredChoices` keeps the selected choice even when off; `connectorKindId` for each of the eleven kinds; `notOffered` for a gained pipe, for a pipe the start already has, and for a tactic that is off.
- [ ] **Step 2: Run**; expect failures. **Step 3: Implement.** **Step 4: Run**; expect passing.

### Task 4: `at_least` and `at_most` in the expect language

**Files:** Modify `js/architecture-studio/tour-expect.mjs`; test `scripts/tests/architecture-studio-tour-expect.test.js` (existing; add cases).

**Interfaces:** `{ value, at_least: n }` and `{ value, at_most: n }` are valid entries (`expectFault` returns nothing for them) and are read by `readValue`: a number at the path that is `>= n` or `<= n`.

- [ ] **Step 1: Add failing tests** `at_least holds at the bound and above` and `at_most holds at the bound and below`, and that a text value fails both with a message.
- [ ] **Step 2: Run** the file; the new cases fail. **Step 3: Implement.** **Step 4: Run** `node --test scripts/tests/architecture-studio-tour*.test.js`; all pass, so every tour script still validates.

### Task 5: Test evaluation

**Files:** Create `js/architecture-studio/exercise-tests.mjs`; test `scripts/tests/architecture-studio-exercise-tests.test.js`.

**Interfaces**

- Consumes: `brokenGiven`, `notOffered`; and, passed in as `studio`: `applyWorkloads`, `validate(design) → issues`, `checkScenario`, `scenarioTarget`, `evaluateExpectation`, `elaborate`.
- Produces:
  - `workloadSets(step) → string[]`: the distinct `workloads` of the step's tests, `given` first.
  - `testDesign(exercise, design, set, studio) → { design } | { refusal: sentence } | { problems: issues }`: checks given and offer first; for `given` replaces `workloads`, `experiment` and `review.scenarios` with the start design's; for a named set applies the workload text; then validates for a run.
  - `evaluateStep(exercise, step, design, runs, studio) → rows`. `runs` maps a set to `{ result }`, `{ error: message }`, or the `refusal`/`problems` of `testDesign`. A row: `{ id, kind, show, status: 'passed' | 'not-yet' | 'could-not-run', scenario?, target?, measured?, reason?, hints: [{ title, key }] }`. `hints` holds the keys of the hints that apply (`key` is the Markdown template key `step.<key>.test.<id>.hint.<n>`), never their text.
  - `testSummary(rows) → { listed, passed, hidden, hiddenPassed, allPassed, text }` with the spec's sentences: `4 of 6 passed`, and with hidden tests `4 of 5 listed tests passed. 1 more scenario is checked without being listed: not yet.`
- [ ] **Step 1: Write failing tests** on a small deterministic design (two components, one workload, a scenario `fast` met and a scenario `slow` missed, as text): `a modeled test reads the given scenario, not the student's copy` (student's design has `threshold` lowered and an added workload; the row is still `not-yet`); `a further test runs under its own workloads`; `a design that breaks a given part cannot pass` (status `could-not-run`, `reason` is the given sentence); `a design that cannot run reads could-not-run`; `an engine error reads could-not-run with its message`; `insufficient evidence is not a pass`; `facts are checked after the measure`; `a hint shows when its condition holds on that test's run and not otherwise`; `a hidden test has no row and counts in the summary`; `show: measure carries target and measured, show: verdict neither`.
- [ ] **Step 2: Run**; expect failures. **Step 3: Implement.** **Step 4: Run**; expect passing.

### Task 6: Progress and storage

**Files:** Create `js/architecture-studio/exercise-progress.mjs`, `js/architecture-studio/exercise-storage.mjs`; tests `scripts/tests/architecture-studio-exercise-progress.test.js`, `scripts/tests/architecture-studio-exercise-storage.test.js`.

**Interfaces**

- `exercise-progress.mjs`:
  - `startProgress() → { step: 0, predictions: {}, ran: {}, written: {}, tests: {}, quizzes: [], finished: false }`. `predictions[key] = optionIndex`; `ran[key] = true`; `written[key] = { text, compared, selfCheck: [bool] }`; `tests[key] = { passed: bool, rows: [{ id, status }] }`.
  - `readProgress(raw, exercise) → progress`: keeps only what fits the exercise (known step keys, option indexes in range, booleans); anything else falls back to `startProgress()` values.
  - `elementsOf(step) → string[]` in the order `predict`, `written`, `tests`, `quiz`.
  - `elementDone(exercise, progress, step, element) → boolean`; `stepDone(exercise, progress, step) → boolean`; `unlockedThrough(exercise, progress) → number` (index of the furthest step that may open; every step when both `require` flags are false); `lockReason(exercise, progress, step) → string | ''` with the sentences *Lock in your prediction to continue.*, *Compare your answer with the expert's to continue.*, *Pass the tests to continue.*, *Pass the knowledge check to continue.*
  - Reducers returning a new progress: `withPrediction(p, key, index)`, `withRun(p, key)`, `withWritten(p, key, text)`, `withComparison(p, key)`, `withSelfCheck(p, key, index, on)`, `withTests(p, key, rows)` (sets `passed` once and keeps it), `withQuiz(p, key)`, `atStep(p, index)`, `finishedProgress(p)`.
  - `wordCount(text) → number`.
- `exercise-storage.mjs`: `exerciseKey(id) → 'architecture-studio-exercise-' + id`; `encodeEntry({ version, project, progress }) → string` (JSON, `v: 1`); `decodeEntry(text) → { version, project, progress } | null` (null for anything that is not such an entry).

- [ ] **Step 1: Write failing tests.** Progress: `a step without elements is done`; one test per element's done rule; `credit for passed tests stays after a failing run`; `the next step unlocks only when every element is done`; `with both require flags false every step is open`; `readProgress drops what does not fit` (unknown step key, option 9 of 3, a string where a boolean belongs). Storage: `an entry survives a round trip`; `decodeEntry returns null for a project text, for broken JSON and for another shape`.
- [ ] **Step 2: Run**; expect failures. **Step 3: Implement.** **Step 4: Run**; expect passing.

### Task 7: The first exercise and its replay test

**Files:** Create `_data/studio_exercises/autograder-deadline.yml`, `scripts/tests/architecture-studio-exercises.test.js`, `scripts/tests/fixtures/studio-exercises/autograder-deadline/repairs.mjs`.

**Interfaces**

- Consumes: Tasks 1, 2, 3, 5; `js-yaml` (already installed) to read the file.
- Produces: the exercise file. Its given design is the spike's design: `Portal` (inputs `submit`, `status`; `submit` works 20 ms and emits `grade` then `received`; `status` works 10 ms and emits `page`), `Grader` (`job`: 70% 2,000 ms, 30% 6,000 ms, emits `result`), `Gradebook` (`record`: 30 ms, emits `recorded`); hosts `WebVM` (1 lane) and `GradeBox` (4 lanes); `portal`, `grader` and `gradebook` on `WebVM` (second check: the gradebook starves on `GradeBox` under over-replication); a queued line `run-tests` from `portal.grade` to `grader.job` and `save-grade` from `grader.result` to `gradebook.record`; waiting capacities 32, 8, 32; workloads `submissions` (random arrivals every 1,600 ms until 120,000 ms, completion `gradebook.recorded`, deadline 60,000 ms, milestone `receipt` at `portal.received` with deadline 2,000 ms) and `status-checks` (every 250 ms until 120,000 ms, completion `portal.page`, deadline 300 ms); experiment 200,000 ms, 8 runs, seed 17; scenarios `status-page` (on-time, `status-checks`, 95), `receipt` (on-time, `submissions`, milestone `receipt`, 95), `graded` (on-time, `submissions`, 100), each with its six parts and a title.
- Workload set `rush`: `submissions` until 60,000 ms, `rush` from 60,000 to 120,000 ms every 400 ms, both with deadline 150,000 ms and the `receipt` milestone, `status-checks` until 120,000 ms; experiment 290,000 ms, 20 runs, seed 17 (second check: fewer runs let some repairs pass by luck). `studio.connectors` is `[queue, dispatch]`: polling queues exceed the event limit here.
- Further tests: `rush-graded` (on-time, `rush`, 100), `rush-receipt` (on-time, `rush`, milestone `receipt`, 95), `rush-status` (on-time, `status-checks`, 95), all `show: verdict`.
- Steps, keys and tests as in the spec's section 7: `brief`, `wrong`, `machine` (status-page, receipt), `lanes` (status-page, receipt, graded), `last-minute` (all six), `costs`.
- `repairs.mjs` exports `repairs` and `mistakes`: each `{ name, build(design, studio) → design, fails?: [test ids] }`, covering every row of the spec's section 8 table and the findings of the second check.

- [ ] **Step 1: Write the replay test** `scripts/tests/architecture-studio-exercises.test.js`, which runs for every file in `_data/studio_exercises/`: `the file is valid` (`checkExercise`); `the given design fails the tests it must` (for the first exercise: all six); `every repair passes every test of the last tested step`; `every mistake fails exactly the tests it names`; `every repair stays below 300,000 events in every workload set`; `repairs pass and mistakes fail under seeds 1 to 10 as well` (the experiment's seed is replaced in a copy); `every conditional hint shows for at least one mistake or for the given design`; `no description or hint contains a hidden threshold` (the numbers of further tests' measures and workload texts do not appear in the Markdown of listed descriptions and hints); `steps follow the conventions` (title is Title Case, instructions open with `### Why this matters` then `### 🎯 You will learn to`, quiz title is `Step N — Knowledge Check`, `min_score` 0.8).
- [ ] **Step 2: Run**; fails for the missing file.
- [ ] **Step 3: Write the exercise file**: design, given list, `studio` block, workload set, tests, and the full student text of all six steps (instructions, prediction with four options and their `resolved` texts, written prompt with expert answer and self-check, hints, knowledge checks with feedback for each wrong option, a solution). Read `quiz-format`, `cs-tutorial-design` and `tutorial-authoring` §1 before writing student text.
- [ ] **Step 4: Run** the replay test; adjust rates, targets and seed within the verdicts of the spec's table until it passes. Record the final numbers in the fixtures' comments.

### Task 8: Exercise sessions in the editor

**Files:** Modify `js/architecture-studio/editor.mjs`, `_includes/architecture-studio.html`; create `js/architecture-studio/exercise-host.mjs`, `js/architecture-studio/exercise-runner.mjs`.

**Interfaces**

- `editor.mjs`:
  - Reads the exercise once: `const exercise = readPageExercise(root)` (from `exercise-host.mjs`; `null` off exercise pages), which parses the JSON block, runs `checkExercise`, and on a fault shows the fault in the panel and returns `null` with the page left as a plain unsaved Studio.
  - The session: storage key `exerciseKey(id)`, start project from the given design, encode and decode through `exercise-storage.mjs`; the draft's multi-tab rule and its failure messages apply unchanged. `readDraft` and `saveDraft` take the session's key, fallback and codec instead of the constant.
  - `commit` gains, after validation: `const refusal = exerciseRefusal(model, next)`; a refusal reports its sentence through `report()` and returns `false`.
  - The assistant is absent unless `exercise.offer.assistant`.
  - `tourSeam()` is used as it is and extended with `flush: () => diagram.flushProperties()`, `saveProgress(progress)`, `storedProgress()`, `storedNotice()`, `revision: () => revision`.
  - Mounts the panel: `mountStudioExercise(root, createExerciseHost(seam, exercise))`.
- `exercise-runner.mjs`: `runDesigns(designs, { signal }) → Promise<Map<key, { result } | { error }>>`, one worker per call, action `compare-run`, a 60-second limit per design, terminated on abort.
- `exercise-host.mjs`: `readPageExercise(root)`, `exerciseRefusalFor(exercise, studio) → (current, next) → sentence | ''`, and `createExerciseHost(seam, exercise) → { exercise, design(), project(), onChange(listener), runState(), hasResults(), openView(key), putGivenBack(), startOver(), addSolutionVersion(), test(step) → Promise<{ rows } | { discarded: true }>, progress(), setProgress(progress), instructor: boolean }`. `test` flushes Properties, builds the designs with `testDesign`, runs them, and returns `discarded` when `revision()` changed meanwhile.
- `_includes/architecture-studio.html`: `data-studio-exercise`, `data-studio-companion` (on tour pages too); *New design*, *Load example*, *Open DSL design*, *Add example as version* get `hidden` on exercise pages; the assistant's markup follows the exercise's `studio.assistant`; the Design path chip gets `hidden`; the Help group lists exercise pages.

- [ ] **Step 1: Write failing unit tests** in `scripts/tests/architecture-studio-exercise-host.test.js` for what is pure: `exerciseRefusalFor` returns the given sentence, the offer sentence, and `''`; and `test()` against a fake seam: `discards results when the design changed while they ran` and `returns could-not-run rows for a design with run problems`.
- [ ] **Step 2: Run**; expect failures. **Step 3: Implement** the three modules and the editor changes. Read `maintainable-code` before touching `editor.mjs`; keep each change beside the code it concerns.
- [ ] **Step 4: Run** the new tests and `node --test scripts/tests/architecture-studio-*.test.js`; all pass.

### Task 9: Offered features and given marks in the Studio's own UI

**Files:** Modify `diagram-editor.mjs` (palette and *New connectors* through `offeredTools`; Delete and Rename for given records), `diagram-properties-connectors.mjs` (type choices through `offeredChoices`), `tactic-catalog.mjs` or its callers (item offers), `editor-tactic-catalog.mjs` (*Use this tactic*), `editor-experiments.mjs` (the tactic field), `editor-results-summary.mjs` (remedies), `diagram-properties.mjs` and `diagram-properties-rules.mjs` (given note, unavailable controls, rules tagged *given*).

**Interfaces**

- Consumes: `offer` and `given` reach these modules through their existing hosts: `mountDiagramEditor(root, { …, exercise: { offer, givenNames(kind, id), isGivenField(kind, id, field) } })` and the tools' and results' contexts gain `offersTactic(id)`.
- Behavior:
  - A tool, choice, tactic or remedy that is off is not rendered. A finding keeps its text without its remedy.
  - Properties of a record with given names begins with `<p class="studio-given-note" id="…">Given by the exercise: {names}. They cannot be changed here.</p>`; each control whose `data-studio-field` is a given field gets `disabled` and `aria-describedby` to that note. A given type's rules render through the read-only rule rendering with the tag *given*.
  - Delete and Rename of a record that a given path keeps are unavailable, described by the same note.
- [ ] **Step 1: Read** `diagram-properties.mjs`, `diagram-properties-rules.mjs`, `tactic-catalog.mjs` and the call sites named above; note each insertion point in this file under this task before editing.
- [ ] **Step 2: Implement.** No behavior changes when `exercise` is absent: every new branch is behind it.
- [ ] **Step 3: Run** `node --test scripts/tests/architecture-studio-*.test.js`; all pass. Browser checks follow in Task 12.

### Task 10: The Exercise panel

**Files:** Create `_includes/architecture-studio-exercise.html`, `js/architecture-studio/editor-exercise.mjs`, `js/architecture-studio/editor-exercise-elements.mjs`, `css/architecture-studio-exercise.css`, `css/architecture-studio-companion.css`; modify `css/architecture-studio-tour.css`, `_includes/head.html`, `_includes/architecture-studio.html`, `_includes/architecture-studio-tour.html` (the shared class).

**Interfaces**

- The include renders: `<section class="studio-float studio-companion-panel studio-exercise-panel" data-studio-float="exercise" aria-label="Exercise">` with head, body, status; `<script type="application/json" data-studio-exercise-spec>` holding the exercise through `with_quiz_markdown`; one `<template data-studio-exercise-md="<key>">` per Markdown field of the spec's section 6.1, never for a `hidden` test. Template keys: `step.<key>.instructions`, `step.<key>.predict.question`, `…predict.option.<i>`, `…predict.resolved.<i>`, `step.<key>.written.prompt`, `…written.expert`, `…written.check.<i>`, `step.<key>.test.<id>.description`, `…test.<id>.hint.<n>`, `step.<key>.solution`. It loads `js/parsons-grading.js` and `js/tutorial-quiz.js` before the editor module.
- `mountStudioExercise(root, host)`: renders the current step; **Steps** (a popover list with states and minutes); **Previous step**, **Next step** with its lock reason as text beside it; `#step=<key>`; **Hide exercise panel** and the chip; the interview link; **Print the exercise**; **Put the given design back** and **Start the exercise over** (in the Steps popover and under Menu → Project) through `SebookConfirmation`; the finished state; a `role="status"` region.
- `editor-exercise-elements.mjs`: `predictionElement(step, state, on)`, `writtenElement(step, state, on)`, `testsElement(step, state, on)`, `quizElement(step, state, on)`; each returns a node built from the templates and calls `on.change(progress)`.
- CSS: placement rules move from `architecture-studio-tour.css` to `architecture-studio-companion.css`, keyed on `[data-studio-companion]` and `.studio-companion-panel`; the tour panel gets that class.

- [ ] **Step 1: Read** `wcag-aa-compliance`, `light-dark-mode`, `print-light-mode`; read `editor-tour.mjs`, `editor-tour-turn.mjs` and the tour stylesheet for the patterns to follow.
- [ ] **Step 2: Move the shared placement rules** and run the tour specs against a fresh build (`tests/architecture-studio-tour-layout.spec.js`, `tests/architecture-studio-tour.spec.js`); they pass before anything else changes.
- [ ] **Step 3: Implement** the include, the two modules and the stylesheet.
- [ ] **Step 4: Build and open the page** in the browser pane; walk the six steps by hand in both themes at 1280 × 720.

### Task 11: Pages, print view, finding and documents

**Files:** Create `SEBook/architecture/autograder-exercise.md`, `SEBook/architecture/autograder-exercise/print.md`, `_layouts/print-studio-exercise.html`, `_includes/studio-exercise-print.html`, `css/studio-exercise-print.css`, `docs/architecture-studio-exercises.md`; modify `SEBook/tutorials.md`, `SEBook/tools/index.md`, `SEBook/architectural_tactics.md`, `cookies.html`, `docs/architecture-studio.md`, `.agents/skills/tutorial-authoring/SKILL.md`.

- [ ] **Step 1:** The live page (front matter of the spec's section 6.1) and the print page. The print include prints what section 6.9 lists and, with `?instructor-mode=true`, the instructor block, hidden by the same script the tutorial print view uses.
- [ ] **Step 2:** `/SEBook/tutorials` section *Architecture Studio exercises*; one link in the tools index and one in the tactics chapter; the storage entry on `/cookies/` in the Architecture Studio table (read `cookie-storage-tracker` first).
- [ ] **Step 3:** `docs/architecture-studio-exercises.md` (how to write and check an exercise: the file, given paths, `studio`, tests, hints, the replay test, the rules for further scenarios), a section in `docs/architecture-studio.md`, a pointer in the tutorial-authoring skill.
- [ ] **Step 4: Build**; `npx playwright test tests/ai-training-opt-out.spec.js` passes for the new layout.

### Task 12: Browser tests and verification

**Files:** Create `tests/architecture-studio-exercise.spec.js`; extend `tests/helpers/architecture-studio.js` if a helper is shared.

- [ ] **Step 1: Read** `test-design` and its Playwright reference.
- [ ] **Step 2: Write the spec** with these tests (role and name locators, web-first assertions): `opens the given design and leaves the stored Studio draft as it was`; `a given field is unavailable and says why`; `applied text that changes a given part is refused with the sentence`; `a connector type that is off is in no list and is refused in applied text`; `the assistant is absent`; `a prediction locks and shows its resolved text after a run`; `a written answer needs fifteen words before it can be compared`; `tests report each scenario and unlock the next step when all pass` (apply a repair through applied text); `a design changed while tests run discards the results`; `a design that cannot run reads Could not run`; `reload restores the design and the progress`; `an unusable saved entry starts from the given design and offers a download`; `put the given design back keeps the answers; start over clears them`; `the panel hides to a chip and returns`; `the page works at 375 px`; `keyboard only: skip link, steps, test, next`; `the print page lists the steps and hides measures; instructor mode shows them`; `no axe violations in light and dark`.
- [ ] **Step 3: Run** the new spec, then the tour and Studio specs, then `tests/wcag22-complete-audit.spec.js` for the new pages, one Playwright process at a time.
- [ ] **Step 4: Run** `npm run test:unit` and `npm run check:architecture-studio`.
- [ ] **Step 5:** Request a review of the whole branch from a fresh reviewer; fix what it finds.
