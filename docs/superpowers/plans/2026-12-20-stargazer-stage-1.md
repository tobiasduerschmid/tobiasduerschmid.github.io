# Stargazer stage 1: the foundation and exercise 1, Dead Air

**Goal:** a student can play exercise 1 (Dead Air) end to end through Listen, Diagnose, Design, Decide and Guard, then continue into missions 2 to 4 in their present form.

**Approach:** exercise content, the measuring adapter, the quality impact table, the quality sheet and the decision record are pure modules tested in Node. A new exercise room drives the five steps around the embedded Architecture Studio, through the host object that exists today, and saves products to one versioned `localStorage` entry. When Dead Air is finished, a bridge module turns its products into the legacy `deployed[0]` entry, so mission 4 and the log keep working unchanged.

**Implements:** `docs/superpowers/specs/2026-12-20-stargazer-exercises-design.md`, stage 1 of section 18. Section 21 wins where sections differ. Content follows `docs/stargazer-exercises.md`.

## Global constraints

- Before writing any file, run `find <path> -mmin -10`. If the file is listed and you did not write it in the last ten minutes, stop and report. `crew-dialogue.mjs` changed at 16:15 today and `cookies.html` / `settings.html` hold someone else's uncommitted edits.
- Never edit: `js/voidbound/crew-*.mjs`, `receiver-*.mjs`, `opening-acting.mjs`, `acting.mjs`, `edit.mjs`, the scene and shader modules (`cabin-*`, `yard-*`, `vista`, `planet`, `wanderer*`, `rescue-*`, `pioneer*`, `shader-program`, `optics`, `portrait-*`, `interview-motion`), `kite-lines.mjs` (recorded lines), `assets/voidbound/**`, and anything under `js/architecture-studio/`.
- No `git add`, commit, stash, branch switch or reset.
- One tick is one simulated millisecond. Control cycle: 2 ticks. Fans coast 10 ticks without a command. Warm spare: heartbeat timeout 4 ticks plus takeover 2 ticks, so a gap of 6. Period: 40 ticks. The rail fails at tick 10 and returns at tick 30. Every period starts with both rails up and the primary serving. Horizon: 120 ticks (3 periods). The card is met when a command reaches the fans within 10 ticks of either rail failing. Power: 1 unit for each deciding controller, 1/3 for a warm spare. Carbon dioxide rises about 0.9 mmHg an hour with 20 m³ of air per person and passes NASA's 3 mmHg limit after about an hour.
- All measurements for one design change finish in under 50 ms (a prototype took 2 to 8 ms per Studio run).
- Pure modules import nothing that touches `document`: not `console.mjs`, `sound.mjs`, `motion.mjs` or `score.mjs`.
- Browser output: WCAG 2.2 AA; the game palette (`:root, html.dark-mode` share tokens in `css/voidbound.css`) plus an `@media print` light block in every new stylesheet; no inline styles and no `style=`; no `rem`; `font: inherit` on controls; hints never under `0.9em`; a placeholder defines its field; no new key bindings (dialog Escape behaves as `#studio-room` does today).
- Feedback explains why the reasoning is off and never uses the word "misconception". Use SE Book terms.
- Spoken lines are not recorded in this stage. New crew and Kite sentences appear as on-screen text and are listed at the end.
- No saved progress exists today, because the game keeps everything in memory. The new save carries `version: 1`, and anything else is discarded.
- Unit tests: `LANG=en_US.UTF-8 node --test scripts/tests/stargazer-*.test.js`. The existing `scripts/tests/voidbound.test.js` must stay green apart from its one known facial-solve failure, because `simulation.mjs`, `studio-model.mjs` and `mission-checks.mjs` remain the engine for missions 2 to 4.

## Review focus

1. **The student changes a part the exercise holds fixed.** Examples: deleting the spare, editing a service time, adding a connection. The instrument must not throw. It must show the fixed-part sentence and a restore button. Pinned in A1 (`recognise` returns `fixedPart`) and C5 (`design step restores the last recognised design`).
2. **The student reloads or leaves mid-step.** The game must reopen the same step with the same products and apply the saved design to the frame. Pinned in B1 (round trip) and C11 (`reload resumes Design with the moved spare`).
3. **The student moves the primary instead of the spare, or puts both controllers on rail B.** The card must judge any-rail cuts correctly, Kite's patch must name the real rails, and the legacy plan must be `isolated`. Pinned in A2 (`both-on-b fails rail B`), C7 (`patch rail names follow the primary`) and C9 (`legacy plan from primary on B`).
4. **The student returns to Design after Decide and changes the design.** The record and the table must reopen, Guard must lock again, and the sheet must stay append-only without duplicating entries. Pinned in B3 (`a changed option reopens Decide`) and A4 (`appending the same entries twice adds nothing`).
5. **Unapplied or busy Studio edits.** The instrument must measure only applied designs, and announce its sentence at most once per change. Pinned in C5 (`unapplied edits are not measured`) and C1 (`same sentence is not re-announced`).

## File map

New (`js/voidbound/`):

| File | Responsibility |
|---|---|
| `exercises/dead-air-design.mjs` | Dead Air's starting Studio design, named options as builders, `recognise`, Kite's patch |
| `exercises/dead-air.mjs` | Dead Air teaching content as data, step predicates, interview extension |
| `measure.mjs` | The measuring adapter: `faultAtSetTime`, `warmSpare`, `measure`, `measureAll`, `meetsCard` |
| `quality-table.mjs` | Builds a quality impact table from content columns and measurements |
| `quality-sheet.mjs` | Append-only quality sheet |
| `decision-record.mjs` | Draft, validate and list a decision record; write it into a design's review |
| `exercise-loop.mjs` | Generic step states and the "Now" line from content predicates |
| `voyage-save.mjs` | Versioned save, load and clear of `stargazer-voyage` |
| `handbook-cards.mjs` | Handbook card data for exercise 1, built from `library-lessons.mjs` and the Studio tactic catalog |
| `air-instrument.mjs` | Air instrument view model and renderer |
| `exercise-room.mjs` | Room shell: step rail, Now line, Continue, toolbar; dispatches to step views |
| `exercise-flow.mjs` | Owns Dead Air progress, saves it, wires interviews and completion |
| `step-listen.mjs`, `step-diagnose.mjs`, `step-design.mjs`, `step-decide.mjs`, `step-guard.mjs` | One view per step |
| `exercise-studio.mjs` | Mounts the Studio frame with `frame.studioExercise` and reports applied designs |
| `handbook.mjs` | Handbook dialog, card pages and in-place term popovers |
| `quality-sheet-view.mjs` | Quality sheet dialog and printable table |
| `legacy-bridge.mjs` | Dead Air products to the legacy `deployed[0]` entry |

New elsewhere: `css/voidbound-exercise.css` (room, rail, coach, instrument, steps), `css/voidbound-handbook.css` (handbook, popovers, sheet), `scripts/tests/stargazer-logic.test.js`, `scripts/tests/stargazer-content.test.js`, `scripts/tests/stargazer-legacy.test.js`, `tests/stargazer-exercise-1.spec.js`.

Modified: `games/stargazer/index.html` (room, handbook, sheet dialogs, two stylesheet links), `js/voidbound/game.mjs` (delegate mission 1 to `exercise-flow.mjs`, `airDesign`, restart, print), `interviews.mjs` (scenario and saved-state parameters), `interview-frame.mjs` (unrecorded turns, proceed label), `library.mjs` (moved lessons hidden, redirect to handbook during exercise 1), `drills.mjs` (outage variation with the primary on rail B), `console.mjs` (`nextTask` for exercise 1), `cookies.html`, `settings.html`, `tests/voidbound.spec.js`.

## Parallel groups

- **Worker A** owns `exercises/dead-air-design.mjs`, `measure.mjs`, `quality-table.mjs`, `quality-sheet.mjs`, `decision-record.mjs`, `air-instrument.mjs`, `exercise-studio.mjs`, `step-design.mjs`, `step-guard.mjs`, and `scripts/tests/stargazer-logic.test.js`. Tasks: A1, A2, A4, then A3 and A5 after B2, then C1, C5 and C7.
- **Worker B** owns `exercises/dead-air.mjs`, `exercise-loop.mjs`, `voyage-save.mjs`, `handbook-cards.mjs`, `exercise-room.mjs`, `step-listen.mjs`, `step-diagnose.mjs`, `step-decide.mjs`, `handbook.mjs`, `quality-sheet-view.mjs`, both CSS files, `index.html`, `interviews.mjs`, `interview-frame.mjs`, `library.mjs`, `drills.mjs`, and `scripts/tests/stargazer-content.test.js`. Tasks: B1 to B4, then C2, C3, C4, C6 and C8.
- **Sequential, after both groups:** C9 (`exercise-flow.mjs`, `legacy-bridge.mjs`, `game.mjs`, `console.mjs`, `stargazer-legacy.test.js`), then C10, C11 and C12.
- Dependencies: A3 and A5 need B2's `columns`. C1 needs A2. C4 needs C1 and C2. C5 needs A1, A2, C1 and C2. C6 needs A3, A4, A5 and C2. C7 needs A1, A2 and C1.

---

## A1. Dead Air design, options and recognition

**Files:** `js/voidbound/exercises/dead-air-design.mjs`, `scripts/tests/stargazer-logic.test.js`. **Skills:** maintainable-code, test-design.

**Produces:**
- `startingDesign()` returns a Studio model, built with `example-constructors.mjs` exactly as follows. A prototype passed `validateArchitecture` and the process-control style check.
  - Hosts: `Reserve`, `RailA`, `RailB`.
  - Types:
    - `AirSensor {tick:Clock, level:Level}→{read:Sample, reading:Reading}`
    - `CabinAir {measure:Sample, circulate:Airflow}→{level:Level}`, where `circulate` emits nothing
    - `OxygenController {measure:Reading}→{command:FanCommand}` with `durationMs:1`
    - `FanDrive {command:FanCommand}→{drive:Airflow}`
  - Instances: `sensor`, `cabin` and `fans` on `Reserve`; `primary` and `spare` on `RailA`.
  - Connections:
    - `sample` sensor.read→cabin.measure
    - `level` cabin.level→sensor.level
    - `primaryReading` and `spareReading` from sensor.reading, mode `queue`
    - `primaryCommand` and `spareCommand` to fans.command
    - `airflow` fans.drive→cabin.circulate
  - Workload: `offer('cycles','sensor.tick','fans.drive',0,2)` with `schedule:'periodic', intervalMs:2, untilMs:40` and observation `{id:'commands', output:'fans.drive'}`.
  - `styleClaims: [claim('process-control',{sensor:['sensor'],controller:['primary','spare'],actuator:['fans'],plant:['cabin']})]`.
  - `experiment {horizonMs:40, replications:1, seed:17}`.
  - Title `Stargazer · Dead Air`.
- `options`, an array of `{ id, build(design) → design, readiness }`. The ids, in table order:
  - `as-found`: both on RailA, passive
  - `both-on-b`: both on RailB, passive
  - `passive-redundancy`: primary RailA, spare RailB, passive
  - `active-redundancy`: the same hosts, active
- `normalize(design) → design` replaces `workloads` and `experiment` with the starting ones, as `crewTrial` does.
- `recognise(design, controls) → { optionId: string|null, fixedPart?: string }`. Fixed parts:
  - the five instance ids with their types;
  - `sensor`, `cabin` and `fans` on `Reserve`;
  - every type equal to its starting definition (reuse the `equivalent` comparison from `mission-checks.mjs` by copying it into this file; do not import a private function);
  - the connection set (from, to, mode) equal to the start;
  - controllers on `RailA` or `RailB`.

  Mapping: the same rail gives `as-found` for A and `both-on-b` for B. Different rails give `passive-redundancy` or `active-redundancy` by `controls.readiness`.
- `kitePatch(design) → { design, sharedRail: 'A'|'B', otherRail: 'A'|'B' }` sets `spare.host` to the primary's host.

**Steps:**
- [ ] Write the failing tests:
```js
test('the starting loop conforms to process control and runs', async () => {
  const d = startingDesign();
  assert.deepEqual(validateArchitecture(d, { forRun: true }), []);
  assert.deepEqual(styleStatus(d), { label: 'Process control', violations: 0 });
  assert.equal(recognise(d, { readiness: 'passive' }).optionId, 'as-found');
});
test('recognise names every option and refuses changed given parts', () => {
  for (const o of options) assert.equal(recognise(o.build(startingDesign()), { readiness: o.readiness }).optionId, o.id);
  const swapped = startingDesign(); swapped.instances.find(i => i.id === 'primary').host = 'RailB'; swapped.instances.find(i => i.id === 'spare').host = 'RailA';
  assert.equal(recognise(swapped, { readiness: 'passive' }).optionId, 'passive-redundancy');
  for (const edit of [d => d.instances.pop(), d => { d.types[2].handlers[0].outcomes[0].durationMs = 3; }, d => d.connections.push({ ...d.connections[0], id: 'extra' }), d => { d.instances[0].host = 'RailA'; }]) {
    const d = startingDesign(); edit(d);
    const r = recognise(d, { readiness: 'passive' });
    assert.equal(r.optionId, null); assert.match(r.fixedPart, /\S/);
  }
});
test('Kite moves the spare onto the primary’s rail', () => {
  const d = options[2].build(startingDesign());
  const { design, sharedRail, otherRail } = kitePatch(d);
  assert.deepEqual([sharedRail, otherRail], ['A', 'B']);
  assert.equal(recognise(design, { readiness: 'passive' }).optionId, 'as-found');
});
```
- [ ] Run and see them fail. Implement. Run and see them pass.

## A2. The measuring adapter

**Files:** `js/voidbound/measure.mjs`, tests in `stargazer-logic.test.js`. **Skills:** maintainable-code, test-design.

**Consumes:** A1 and `analyzeArchitecture` from `../architecture-studio/analysis.mjs`.

**Produces:**
- `faultAtSetTime({ cycleTicks, periodTicks, faultTick, recoverTick, firstCommandAfterFault }) → number[]` gives the command ticks in one period. Commands come every cycle from 0 up to the fault, from `firstCommandAfterFault` (if not null) every cycle until `recoverTick`, and from `recoverTick` on. The Studio feature "fault at a set time" will replace it.
- `warmSpare({ faultTick, primaryUp, spareUp, readiness }) → number|null` gives the first command tick after the fault:
  - active, and any controller up: `faultTick`;
  - passive, primary up: `faultTick`;
  - passive, only the spare up: `faultTick + 6`;
  - otherwise `null`.

  The Studio feature "warm spare" will replace it.
- `measure(design, { stimulusId, readiness }) → Measurement`. The stimulus ids are `rail-a`, `rail-b`, `program-stop` and `both-rails`. `program-stop` stops the primary's program while its rail stays up.

  It runs `analyzeArchitecture` on the normalized design, and again with the failed controllers and their connections removed. A controller counts as up only if its host is up and the second run observes commands. Then it applies `warmSpare` and `faultAtSetTime`.
```js
Measurement = { stimulusId, faultTick: 10, recoverTick: 30, commandDelayTicks: number|null,
  stoppedTicks: number /* per period */, airShare: number /* horizon, 3 decimals */, powerUnits: number,
  servingAfterFault: 'primary'|'spare'|'both'|null,
  timeline: Array<{ tick, railA: boolean, railB: boolean, commanded: boolean, air: 'driven'|'coasting'|'stopped' }> /* 40 entries */ }
```
  - Air state at tick t, from the age of the last command: age 0 or 1 is `driven`, 2 to 10 is `coasting`, and over 10 is `stopped`.
  - `powerUnits` is 2 for active, and 4/3 for passive, both measured with both rails up.
- `measureAll(design, controls) → { 'rail-a': Measurement, 'rail-b': Measurement }`.
- `meetsCard(all) → boolean` is true when both delays are not null and at most 10.

**Steps:**
- [ ] Write the failing tests:
```js
test('a fault at a set time joins the runs at the fault tick', () => {
  assert.deepEqual(faultAtSetTime({ cycleTicks: 2, periodTicks: 40, faultTick: 10, recoverTick: 30, firstCommandAfterFault: 16 }).slice(0, 8), [0, 2, 4, 6, 8, 16, 18, 20]);
});
test('a warm spare closes the gap after heartbeat timeout plus takeover', () => {
  assert.equal(warmSpare({ faultTick: 10, primaryUp: false, spareUp: true, readiness: 'passive' }), 16);
  assert.equal(warmSpare({ faultTick: 10, primaryUp: false, spareUp: true, readiness: 'active' }), 10);
  assert.equal(warmSpare({ faultTick: 10, primaryUp: false, spareUp: false, readiness: 'active' }), null);
});
const by = id => options.find(o => o.id === id);
const m = (id, stimulusId) => measure(by(id).build(startingDesign()), { stimulusId, readiness: by(id).readiness });
test('as found, rail A stops the air for 11 ticks a period', () => {
  const r = m('as-found', 'rail-a');
  assert.equal(r.commandDelayTicks, null); assert.equal(r.stoppedTicks, 11); assert.equal(r.airShare, 0.725);
  assert.deepEqual([r.timeline[18].air, r.timeline[19].air, r.timeline[30].air], ['coasting', 'stopped', 'driven']);
});
test('passive redundancy gaps 6 ticks; active none; both meet the card', () => {
  assert.equal(m('passive-redundancy', 'rail-a').commandDelayTicks, 6);
  assert.equal(m('passive-redundancy', 'rail-b').commandDelayTicks, 0);
  assert.equal(m('active-redundancy', 'rail-a').commandDelayTicks, 0);
  assert.ok(Math.abs(m('passive-redundancy', 'rail-a').powerUnits - 4 / 3) < 1e-9);
  assert.equal(m('active-redundancy', 'rail-a').powerUnits, 2);
  for (const id of ['passive-redundancy', 'active-redundancy']) assert.equal(meetsCard(measureAll(by(id).build(startingDesign()), { readiness: by(id).readiness })), true);
});
test('both-on-b fails rail B; yesterday’s drill passes as found', () => {
  assert.equal(m('both-on-b', 'rail-b').commandDelayTicks, null);
  assert.equal(meetsCard(measureAll(by('both-on-b').build(startingDesign()), { readiness: 'passive' })), false);
  assert.equal(m('as-found', 'program-stop').commandDelayTicks, 6);
  assert.equal(m('passive-redundancy', 'both-rails').commandDelayTicks, null);
});
test('all measurements for one change take under 50 ms', () => {
  const d = by('passive-redundancy').build(startingDesign()); measureAll(d, { readiness: 'passive' });
  const t = performance.now(); measureAll(d, { readiness: 'passive' }); assert.ok(performance.now() - t < 50);
});
```
- [ ] Run and see them fail. Implement. Run and see them pass.

## A4. The quality sheet

**Files:** `js/voidbound/quality-sheet.mjs`, tests in `stargazer-logic.test.js`. **Skills:** maintainable-code, test-design.

**Produces:**
- `Entry = { quality, scenario, value, evidence: 'measured'|'counted'|'comes due'|'argued', exercise, decision, optionId }`.
- `appendEntries(sheet, entries) → Entry[]` returns a new array. It never removes or edits an entry. An entry equal in every field to an existing one is skipped.
- `sheetRows(sheet) → Entry[]` keeps insertion order.
- No function totals or averages.

**Steps:**
- [ ] Write the failing tests: `appending the same entries twice adds nothing`; `a revised decision appends without removing the first` (two entries differing in `value` both remain, in order); and `the module exports no total` (`assert.deepEqual(Object.keys(sheetModule).sort(), ['appendEntries', 'sheetRows'])`).
- [ ] Run and see them fail. Implement. Run and see them pass.

## A3. The quality impact table (after B2)

**Files:** `js/voidbound/quality-table.mjs`, tests in `stargazer-logic.test.js`. **Skills:** maintainable-code, test-design.

**Consumes:** `deadAir.table.columns` and `deadAir.options` from B2, and `options` and `measureAll` from A1 and A2.

**Produces:**
- `qualityTable(exercise, studentOptionId) → { columns: [{ id, quality, scenario, evidence }], rows: [{ optionId, label, isYours, meetsCard, cells: [{ columnId, value, evidence, rank }] }] }`. Rows follow option order. Each row's measurements come from `measureAll(option.build(startingDesign()), { readiness })`.
- `costsAgainst(table, optionId) → [{ columnId, text }]`. These are the cells where the row ranks worse than the other passing row. The text is ``${scenario}: ${value} (${evidence}), against ${otherValue} with ${otherLabel}``.
- `sheetEntriesFor(table, exercise) → Entry[]` gives one entry per column of the student's row.

**Steps:**
- [ ] Write the failing tests:
```js
test('Dead Air table cells match the exercises document', () => {
  const t = qualityTable(deadAir, 'passive-redundancy');
  const row = id => t.rows.find(r => r.optionId === id).cells.map(c => c.value);
  assert.deepEqual(row('active-redundancy'), ['None', '2 units', 'Both paths run all the time']);
  assert.deepEqual(row('passive-redundancy'), ['6 ticks', 'About 1⅓ units', 'The takeover runs only in a failure and needs its own drill']);
  assert.deepEqual(row('as-found').slice(0, 1), ['Air stops when rail A fails']);
  assert.deepEqual(row('both-on-b').slice(0, 1), ['Air stops when rail B fails']);
  assert.deepEqual(t.rows.filter(r => r.isYours).map(r => r.optionId), ['passive-redundancy']);
  assert.deepEqual(t.columns.map(c => c.evidence), ['measured', 'measured', 'argued']);
});
test('costs are the cells where the chosen design is worse', () => {
  assert.deepEqual(costsAgainst(qualityTable(deadAir, 'active-redundancy'), 'active-redundancy').map(c => c.columnId), ['power']);
  assert.deepEqual(costsAgainst(qualityTable(deadAir, 'passive-redundancy'), 'passive-redundancy').map(c => c.columnId), ['gap', 'testability']);
});
```
- [ ] Run and see them fail. Implement. Run and see them pass.

## A5. The decision record (after A3)

**Files:** `js/voidbound/decision-record.mjs`, tests in `stargazer-logic.test.js`. **Skills:** maintainable-code, test-design.

**Produces:**
```js
Record = { optionId, scenario, decision, costs: string[], alternatives: string[], revisitIf: string[] /* revisit ids */, sentence: string }
```
- `draftRecord(exercise, table, optionId) → Record`:
  - `scenario` is `exercise.card.statement`;
  - `decision` is the option's `decision` text;
  - `costs` comes from `costsAgainst`;
  - `alternatives` gets one line per other row: the passing row as ``${label}: meets the card; costs ${its worse cells}`` and a failing row as ``${label}: fails the card (${gap value})``;
  - `revisitIf` and `sentence` start empty.
- `revisitChoices(exercise, optionId) → [{ id, label }]` lists `exercise.revisit` entries whose `survives` is false for that option.
- `recordProblems(record) → string[]` is empty when complete. Problems:
  - `Choose at least one condition for revisiting this decision.`
  - `Write your reason in your own words.` when the trimmed sentence is empty;
  - `Keep your reason under 2,000 characters.`
- `recordLines(record) → [{ id: 'scenario'|'decision'|'costs'|'revisit'|'reason', label, text }]`.
- `withReview(design, { card, record, quotes, notes }) → design` returns a copy. It upserts:
  - requirement `{ id: 'dead-air-brief', title: 'Restore life support', markdown: quotes and notes joined by blank lines }`;
  - scenario `{ id: 'dead-air', ...card fields, quality: 'Availability', requirement: 'dead-air-brief', metric: 'manual' }`;
  - decision `{ id: 'dead-air-decision', driver: 'dead-air', choice: decision, alternatives: alternatives.join('\n'), consequences: costs + 'Revisit if: …' + sentence, evidence: quotes + measurement sentences, owner: 'Stargazer engineering' }`.

  The fields are the ones `studio.mjs` `decisionModel` writes today.

**Steps:**
- [ ] Write the failing tests: `a draft fills costs and alternatives from the table` (passive: `costs.length === 2`, `alternatives.length === 3`, `alternatives[0]` starts `Both controllers on rail A`); `revisit choices are the stimuli the design does not survive` (passive gives `['both-rails','shared-defect','tighter-card']`, active gives `['both-rails','shared-defect']`); `a record without a reason is incomplete` (whitespace sentence gives `['Write your reason in your own words.']` once a revisit is chosen); and `the decision lands in the Studio review` (`withReview(...).review.decisions[0].id === 'dead-air-decision'`, and `analyzeArchitecture` still runs on it).
- [ ] Run and see them fail. Implement. Run and see them pass.

---

## B1. Voyage save

**Files:** `js/voidbound/voyage-save.mjs`, `scripts/tests/stargazer-content.test.js`. **Skills:** maintainable-code, test-design, cookie-storage-tracker.

**Produces:**
- `SAVE_KEY = 'stargazer-voyage'` and `SAVE_VERSION = 1`.
- `emptyVoyage() → { version: 1, products: { 'dead-air': emptyProducts() }, sheet: [], handbook: { arrived: [], unread: [] }, checkIns: [], interviews: { 'dead-air': null } }`.
- `emptyProducts()`:
```js
{ card: { stimulus: null, quality: null },            // each { choice, correct, tries }
  diagnose: { prediction: null, ranBroken: false, loopPart: null, blocker: null },
  design: { model: null, readiness: 'passive', readinessChosen: false, optionId: null, meetsCard: false, spareHostAnswer: null, why: null },
  decide: { tableAnswer: null, record: null, sheetWritten: false },
  guard: { brokenLine: null, checks: [], done: false } }
```
- `parseVoyage(text) → Voyage`. Bad JSON, a wrong version or a missing `products` gives `emptyVoyage()`.
- `loadVoyage(storage = globalThis.localStorage)`.
- `saveVoyage(voyage, storage)` and `clearVoyage(storage)`, both of which swallow storage errors.

**Steps:**
- [ ] Write the failing tests: `a saved voyage round-trips` (with a fake storage `Map`-backed object); `another version or broken JSON starts fresh`; and `a storage that throws neither loses the voyage in memory nor throws`.
- [ ] Run and see them fail. Implement. Run and see them pass.

## B2. Dead Air teaching content

**Files:** `js/voidbound/exercises/dead-air.mjs`, tests in `stargazer-content.test.js`. **Skills:** maintainable-code, test-design, pedagogical-advisor (read only the content-design sections).

**Produces:** `export const deadAir`, plus `listenScenario(crewScenario0)`. Everything below is data. The predicates take `(products, view)`, where `view = { pins: Set, measurements, recognition }`. Write the text exactly.

**Header:** `{ id: 'dead-air', number: 1, title: 'Dead Air', objective: 'Restore life support', style: 'process-control' }`.

**Interview extension.** `listenScenario(s)` returns a copy of `crewScenario(0)`. It adds an `engineer` turn and sets two goals: `engineer` requires `[['outage'],['wiring'],['coast']]`, and `captain` requires `[['air-need']]`. Do not edit `crew-dialogue.mjs`. The added turn:
- `{ id: 'coast', kind: 'Probe', requires: ['outage'], unrecorded: true }`
- label: "How long do the fans keep the air moving without a command?"
- evidence: "The fans coast for ten ticks after their last command. Then the air stops moving."
- reply: the evidence plus "That's how long a controller has to reach them after a rail fails."

**Card.** `statement`: "When any one power rail fails after the jump, a controller keeps commanding the cabin fans, and a command reaches them within 10 ticks of the failure."

Given parts:
- Source: "Power distribution".
- Environment: "After the jump, 24 people on reserve air, cabin doors shut".

Parts filled by pinned quotes, as `{ id, label, quotes, text, smell, ask }`:

| id | quotes | text | smell (shown while empty) | ask (Now line) |
|---|---|---|---|---|
| stimulus | outage | (the student's stimulus choice) | Without a stimulus this is a metric without a scenario: nobody can say which failure the design must survive. | ask Mara what stopped when rail A tripped |
| artifact | wiring | The cabin air control loop: the oxygen controllers and the fans they command | Without an artifact the card does not say which part must respond. | ask the captain what he saw on the cabin deck, then ask Mara what the two controllers share |
| response | air-need | A controller keeps commanding the fans. | Without a response the card names a failure but not what must still happen. | ask the captain what must still work if a rail fails |
| measure | coast | A command reaches the fans within 10 ticks of the failure. | Without a response measure this is a scenario without a metric: no run can fail it. | ask Mara how long the fans keep the air moving without a command |

Stimulus choices, shown after `outage` is pinned. Each is `label`, then feedback:
- `rail-a`: "Rail A fails." Feedback: "The captain asked for air when either rail fails. A card that names only rail A lets a design pass that loses the air when rail B goes."
- `any-rail` (correct): "Any one power rail fails, A or B." Feedback: "Right. The captain's words cover either rail, so the test must cut each rail in turn."
- `program-stop`: "The primary controller's program stops." Feedback: "That is the stimulus of yesterday's drill, and the drill passed. Last night the fault was a power rail, which stops the spare too when the two share it."

Quality choices:
- `availability` (correct): "Right. The card asks that the service keeps working when a part fails. That is availability."
- `performance`: "Performance is about how fast the system responds under load. Nothing here is slow: the service stops when its power fails."
- `energy`: "Power matters to Mara, and the table will show it. The card itself asks whether the air keeps moving after a failure."
- `testability`: "Testability is about how easily a fault can be made visible. Yesterday's drill is a testability question. The card asks for service after a failure."

Quality smell while unnamed: "Until the quality is named, this card cannot be weighed against the cards for other qualities."

**Diagnose.**

Prediction: "Rail A trips again with the design as it is. What happens to the cabin air?"
- `spare-saves`: "The spare takes over within a few ticks and the air keeps moving." Feedback: "That is what yesterday's drill showed. The drill stopped the primary's program and left rail A on. The spare runs on rail A too, so a rail failure stops it at the same instant."
- `coast-then-stop` (correct): "The fans coast for ten ticks, then the air stops until rail A returns." Feedback: "Both controllers lose power together. No command reaches the fans, so they coast for ten ticks and stop."
- `stops-at-once`: "The air stops at once." Feedback: "The fans keep turning for ten ticks without a command. The loop is open, but the air slows only when they stop."

Any choice counts as a prediction. `correct` is recorded, and the feedback shows after the run.

Run button: "Run the rail A failure". After the run comes the loop part question: "In the process-control loop, which part did rail A take out?"
- `sensor`: "The air sensor runs on reserve power and kept measuring."
- `controller` (correct): "Both oxygen controllers run on rail A, so the loop lost the part that decides. Without a decision no command reaches the fans, and the loop is open."
- `actuator`: "The fans run on reserve power. They slow because no command arrives, not because they lost power."
- `plant`: "The cabin air is what the loop controls. It changes because the loop opened."

Blocker: "What blocks the response measure?"
- `shared-rail` (correct): "The two controllers share rail A, so one fault stops both." Feedback: "Right. Redundancy depends on what the copies share, not on how many there are."
- `slow-spare`: "The spare starts too slowly." Feedback: "The spare never starts. It lost power at the same moment as the primary, and a faster takeover cannot help a copy without power."
- `short-coast`: "The fans coast for too short a time." Feedback: "Ten ticks is a property of the fans, which the crew cannot change. The card asks the software to send a command within that time."
- `one-copy`: "There is only one controller." Feedback: "There are two. Counting copies is not enough when one fault reaches both."

**Design tasks.** These are coach items `{ id, text, done(products, view) }`.
1. `find-spare`: "In Studio, open Deployment. Which host runs the spare?" This is a question with choices `RailA` (correct), `RailB` and `Reserve`. Wrong feedback: "Look at the box the spare sits in on the Deployment diagram, or select it and read Assigned host in Properties."
2. `move-spare`: "Select the spare in the diagram, open Properties, set Assigned host to RailB and choose Save properties. Moving the primary to RailB works too." Done when the controllers are on different rails.
3. `readiness`: "Choose how ready the spare is. Passive redundancy keeps a warm spare that takes over when the primary's heartbeat stops. Active redundancy has both controllers decide every cycle." Done when `readinessChosen`.
4. `both-cuts`: "Read the air instrument for each rail cut. Both must bring a command within 10 ticks." Done when `meetsCard`.

Readiness control labels: "Passive redundancy: warm spare with heartbeat" and "Active redundancy: both decide every cycle".

Stuck ladder after a failing run:
- `hint` is `lessons.find(l => l.id === 'air').hint`;
- then the card `fault-isolation`;
- then "Show me", which applies `passive-redundancy` for `move-spare` and focuses the readiness control for `readiness`.

Simple controls, one per option: "Both on rail A (as found)", "Both on rail B", "Different rails, warm spare", "Different rails, both deciding".

Question after a passing run: "Why does your design survive a failure of either rail?"
- `different-rails` (correct): "The controllers draw power from different rails, so one rail failure leaves one of them running." Feedback: "Right. One fault can no longer reach both copies."
- `two-copies`: "There are two controllers." Feedback: "There were two in the design as found, and one rail stopped both. What matters is what the copies share."
- `fast-takeover`: "The spare takes over quickly." Feedback: "A takeover helps only a controller that still has power. Yours survives because it is on the other rail."

**Options' text** (`{ id, label, decision, readiness }`):
- `as-found`: "Both controllers on rail A, warm spare (as found)".
- `both-on-b`: "Both controllers on rail B, warm spare".
- `passive-redundancy`: "Passive redundancy on two rails". Decision: "Run the controllers on different rails, with the second as a warm spare that takes over when the primary's heartbeat stops."
- `active-redundancy`: "Active redundancy on two rails". Decision: "Run the controllers on different rails, and let both decide every cycle."

**Table columns** (`{ id, quality, scenario, evidence, cell(all, option) → { value, rank } }`; a lower rank is better):
- `gap`: Availability, "Air gap after a rail fails", measured. The worst delay over `rail-a` and `rail-b`: 0 gives `None`, n gives ``${n} ticks``, and null gives ``Air stops when rail ${X} fails`` with rank Infinity.
- `power`: Energy, "Power for life support with both rails up", measured. 2 gives `2 units`, and 4/3 gives `About 1⅓ units`.
- `testability`: Testability, "Exercising the recovery path", argued. Active gives "Both paths run all the time" (rank 0). Passive gives "The takeover runs only in a failure and needs its own drill" (rank 1).

Table question: "Your design and one other meet the card. What does yours give up compared with it?" Built for the student's option:
- the true costs, correct. For passive: "A 6-tick gap after a rail fails, and a takeover that runs only in a failure". For active: "Twice the power of a single controller: 2 units against about 1⅓".
- the other row's cost, with feedback "That is the cost of the other row. Read your own row."
- "Nothing; it meets the card", with feedback "Both rows meet the card. A design can meet the card and still cost something the other does not. The table shows what."

**Record.**
- Sentence field label: "Your reason, in your own words". Placeholder: "Why this design meets the card, and why its cost is acceptable".
- Help text with three starters: "We chose … because the card needs a command within 10 ticks of any rail failing." "We accept … because …" "We would choose differently if …"
- `revisit` entries, as `{ id, label, survives(optionId) }`:
  - `both-rails`: "Both rails fail together" (survived by none);
  - `shared-defect`: "A defect in the controller software stops every copy" (argued; survived by none);
  - `tighter-card`: "The crew needs a command within 5 ticks" (survived only by active).

**Guard.**
- Kite's patch text, built from `sharedRail` and `otherRail`: "I started the spare on rail ${shared}, because that computer has more free capacity. I ran yesterday's drill and the spare took over. Which check should I run before we go live?"
- Broken line prompt: "Which line of your decision record does Kite's patch break?" Feedback:
  - `decision` (correct): "Your decision put the copies on different rails so that one fault cannot stop both. The patch puts them back on one rail."
  - `scenario`: "The card still says what the crew needs. The patch changes the design underneath it."
  - `costs`: "The costs you accepted are unchanged. What the patch breaks is the decision itself."
  - `revisit`: "Revisit-if names a change in what the crew needs. Nothing about the crew changed."
  - `reason`: "Your reason is still true of your design. Kite's patch is no longer that design."
- Checks:
  - `drill`: "Stop the primary controller's program, as yesterday's drill did" (stimulus `program-stop`).
  - `other-rail`: "Cut rail ${other}" (stimulus `rail-${other}`).
  - `each-rail` (right): "Cut each rail in turn".
- After a weak check passes: "Passed. This check never cuts rail ${shared}, the rail both controllers now share. Here is the stimulus it missed." The instrument then replays `rail-${shared}`, followed by "Choose another check."
- After the right check fails: "Failed on rail ${shared}: no controller has power until the rail returns." Button: "Ask Kite to repair".
- Kite's correction: "You caught a shared power rail. I put the spare back on rail ${other} and cut each rail in turn. A command reached the fans ${gap ? 'within ' + gap + ' ticks' : 'without a gap'} both times."

**Steps** (`steps: [{ id, label, done(products, view), next(products, view) → { text, where } | null }]`):

| Step | done when | next, in order |
|---|---|---|
| listen | all four parts pinned, stimulus `correct`, quality `correct` | the first unpinned part's `ask` (where: Crew interviews); "choose the stimulus the card must survive" (Scenario card); "name the quality this card is about" (Scenario card) |
| diagnose | prediction set, `ranBroken`, loop part correct, blocker correct | "predict what the air does when rail A fails"; "run the rail A failure on the air instrument"; "name the part of the loop rail A took out"; "choose what blocks the response measure" (all where: Diagnose) |
| design | `optionId` recognised, `meetsCard`, `readinessChosen`, spare-host answer correct, `why` correct | the first open task's text (where: Coach panel); "say why your design survives a failure of either rail" |
| decide | table answer correct, record exists with `record.optionId === design.optionId`, and `recordProblems` empty | "compare your row of the quality impact table with the other design that passes" (Decide); "complete your decision record" (Decide) |
| guard | `brokenLine.correct` and a passed `each-rail` check | "read Kite's patch and name the line of your record it breaks" (Guard); "choose the check that catches Kite's patch" (Guard) |

**Handbook arrivals:** `{ listen: ['scenario'], diagnoseLoop: ['process-control'], afterDiagnose: ['fault-isolation'], design: ['active-redundancy', 'passive-redundancy', 'heartbeat', 'tactic'], decide: ['trade-off'] }`. `needed: ['process-control', 'fault-isolation', 'active-redundancy', 'passive-redundancy']`. `checkInsOnFinish: [{ lesson: 'air', due: 'exercise-2' }, { lesson: 'tactics', due: 'exercise-2' }, { lesson: 'tradeoffs', due: 'debrief' }]`.

**Steps:**
- [ ] Write the failing tests:
  - `every choice set has exactly one correct choice and feedback for every choice`;
  - `no on-screen string says misconception or uses an example in a placeholder`, which walks every string and asserts it does not match `/misconception|e\.g\.|for example/i`;
  - `the extended interview needs four pins and keeps the crew file untouched`: `listenScenario(crewScenario(0))` has goals whose requires flatten to `['outage','wiring','coast','air-need']`, and `crewScenario(0)` itself has no `coast` turn;
  - `the card statement keeps the exact numbers`: it matches `/any one power rail/` and `/within 10 ticks/`.
- [ ] Run and see them fail. Implement. Run and see them pass.

## B3. The loop and the Now line (after B2)

**Files:** `js/voidbound/exercise-loop.mjs`, tests in `stargazer-content.test.js`. **Skills:** maintainable-code, test-design.

**Produces:**
- `stepStates(exercise, products, view) → [{ id, label, state: 'done'|'open'|'locked' }]`. The first step not done is open. Steps after it are locked, and steps before it are done.
- `openStep(exercise, products, view) → id | 'finished'`.
- `nowLine(exercise, products, view) → { stepId, text: 'Next: …', where }`. When finished, the text is "Dead Air is done. Continue to the bridge." and `where` is "Bridge".

**Steps:**
- [ ] Write the failing tests:
  - `a fresh voyage opens Listen and asks Mara first`: `nowLine(...).text === 'Next: ask Mara what stopped when rail A tripped'` and `where === 'Crew interviews'`;
  - `steps open in order`;
  - `a changed option reopens Decide and locks Guard`: from a complete product set, set `design.optionId = 'active-redundancy'` while `record.optionId === 'passive-redundancy'`, then `openStep === 'decide'` and Guard is `locked`;
  - `finished`.
- [ ] Run and see them fail. Implement. Run and see them pass.

## B4. Handbook cards for exercise 1

**Files:** `js/voidbound/handbook-cards.mjs`, tests in `stargazer-content.test.js`. **Skills:** maintainable-code, test-design.

**Consumes:** `lessons` from `library-lessons.mjs` and `tacticCatalog` from `../architecture-studio/tactic-catalog.mjs`. Both import cleanly in Node.

**Produces:**
- `cards`, an array of `{ id, term, alsoCalled?, definition, example, promotes?, costs, hint?, lessonId?, usedBy: optionIds, book }`. `book` is a path such as `SEBook/architectural_tactics.html#passive-redundancy`, resolved in the UI with `new URL('../../' + book, import.meta.url)`.
- `cardUsage(card, sheet) → string[]` gives "Dead Air: " followed by the scenario and value of each sheet entry whose `optionId` is in `usedBy`.
- `movedLessons = ['air', 'tactics', 'tradeoffs']`.

The cards:

| id | term (also called) | definition, example, costs | book |
|---|---|---|---|
| scenario | Quality attribute scenario (quality scenario) | "A quality requirement stated so that a test can fail it: a source, a stimulus, the environment, the artifact it reaches, the response, and a response measure." Example: the Dead Air card statement. Costs: "Writing the measure down early forces a conversation about what counts as success." | quality_attributes.html#specifying-quality-requirements |
| process-control | Process control | "A sensor measures a process, a controller compares the measurement with a set point and decides, and an actuator acts on the process. The parts form a feedback loop through the physical world." Example: "Cabin air: the sensor measures the air, an oxygen controller decides, the fan and scrubber drive acts, and the cabin air changes. With no controller running, the loop is open." Promotes: "The process stays near its set point despite disturbances." Costs: "The loop's timing decides how well it works: a slow loop reacts late." | architectural_styles/catalog.html#process-control |
| fault-isolation | Fault isolation (failure domain) | lesson `air`: `answer`, `example`, `cost`, `hint` | architectural_tactics.html#redundancy |
| active-redundancy | Active redundancy (hot spare) | "Several replicas receive and process the same inputs at the same time, so when one fails another already-running replica continues at once." Example: "Both oxygen controllers decide every cycle, and the fans act on whichever command arrives." `promotes` and `costs` from the catalog entry's `promotes` and `inhibits`. `usedBy: ['active-redundancy']` | architectural_tactics.html#active-redundancy |
| passive-redundancy | Passive redundancy (warm spare) | "Only the primary processes requests and sends its state to a backup, the warm spare. When the primary fails, the spare takes over from the last state it received." Example: "The spare hears the primary's heartbeat every 2 ticks. After 4 silent ticks it takes over, which takes 2 more." `promotes` and `costs` from the catalog. `usedBy: ['passive-redundancy']` | architectural_tactics.html#passive-redundancy |
| heartbeat | Heartbeat | "Each monitored component periodically sends a heartbeat to a watchdog. If none arrives before a timeout, the watchdog starts recovery." Example: the passive-redundancy example. `promotes` and `costs` from the catalog | architectural_tactics.html#heartbeat |
| tactic | Architectural tactic | lesson `tactics` | architectural_tactics.html#choosing-a-tactic |
| trade-off | Trade-off | lesson `tradeoffs` | quality_attributes.html#trade-offs-and-synergies |

**Steps:**
- [ ] Write the failing tests:
  - `every needed card exists and Dead Air needs at most four`;
  - `tactic cards read promotes and costs from the Studio catalog`: the passive card's `costs` equals `tacticCatalog.find(t => t.id === 'passive-redundancy').inhibits`;
  - `moved lessons keep their words`: the fault-isolation `definition` equals the `air` lesson's `answer`;
  - `usage quotes the student's own numbers`: given a sheet entry `{ optionId: 'passive-redundancy', scenario: 'Air gap after a rail fails', value: '6 ticks' }`, the result contains `'Dead Air: Air gap after a rail fails: 6 ticks'`.
- [ ] Run and see them fail. Implement. Run and see them pass.

---

## C1. The air instrument (Worker A, after A2)

**Files:** `js/voidbound/air-instrument.mjs`, `css/voidbound-exercise.css`. Worker B creates that stylesheet in C2. Worker A appends an `/* air instrument */` block after C2 lands, or sends B the rules. **Skills:** wcag-aa-compliance, light-dark-mode, print-light-mode, maintainable-code, test-design.

**Produces:**
- `airReadout(measurement, design) → { sentence, gap, power, share, cells: [{ tick, air, commanded }] }`, a pure function tested in Node. The sentence comes from rail names, the serving controller's rail and the ticks. Exact forms:
  - passive, rail A: "Rail A fails at tick 10. The spare on rail B takes over at tick 16, 6 ticks later. The air never stops."
  - active: "Rail A fails at tick 10. The controller on rail B keeps commanding the fans. The air never stops."
  - shared rail: "Rail A fails at tick 10. No controller has power. The fans coast until tick 18, and the air stops from tick 19 until rail A returns at tick 30."
  - the rail with no controller on it: "Rail B fails at tick 10. No controller runs on rail B, so the fans keep their commands."
- `mountAirInstrument(container) → { show(readout), replay(readout) }` renders:
  - a heading "Air instrument";
  - numbers in a `<dl>`: "Air gap after the failure", "Power for life support", "Air moving over 120 ticks";
  - a 40-cell strip as an `aria-hidden` list, where the state shows as bar height and a letter (D, C, S) as well as colour, plus a visible legend;
  - the sentence in a `role="status"` element;
  - `<details><summary>What this assumes</summary>` with the physical basis text (the global numbers, in plain sentences, including the carbon dioxide sentence).

  There is no animation and no transition, so reduced motion needs no branch and nothing flashes. `show` skips the DOM write when the sentence equals the last one, which keeps announcements to one per change.

**Steps:**
- [ ] Write the failing Node tests for the four exact sentences, and for `same sentence is not re-announced`. Use a fake container whose status `textContent` setter counts writes, giving 1 after two equal `show` calls.
- [ ] Run and see them fail. Implement. Run and see them pass.

## C2. The exercise room (Worker B, after B3)

**Files:** `games/stargazer/index.html`, `js/voidbound/exercise-room.mjs`, `css/voidbound-exercise.css`. **Skills:** wcag-aa-compliance, light-dark-mode, print-light-mode, maintainable-code.

**Markup:** add `<dialog id="exercise-room" class="station-room" aria-labelledby="exercise-title">` after `#studio-room`. It contains:
- a bar: "Back to bridge"; `<h2 id="exercise-title">`; a "Handbook" button with a visible count of unread cards; a "Quality sheet" button; music; the audio settings include;
- `<p id="exercise-now">` holding the Now line, plus a `where` span;
- `<nav aria-label="Exercise steps"><ol id="exercise-steps">`;
- `<section id="exercise-step" aria-labelledby="exercise-step-title">`;
- `<div class="exercise-studio" hidden>` with `.exercise-frame`, `<aside id="exercise-coach" aria-labelledby="coach-title">` and `<section id="exercise-instrument">`;
- `<button class="action" id="exercise-continue" aria-describedby="exercise-now">Continue</button>`.

Link `voidbound-exercise.css` and `voidbound-handbook.css` before `print-light.css`.

**Produces:** `mountExerciseRoom({ exercise, getState, views, onBridge, onHandbook, onSheet }) → { open(stepId?), refresh(), close(), studioArea, coach, instrumentArea }`.
- `views` is a map from step id to `render(container, ctx) → { dispose() }`.
- Each rail item is a button. It shows its state as text ("done", "open", "locked"). The open step has `aria-current="step"`. A locked step has `aria-disabled="true"` and announces "Opens after <previous step>".
- Opening a step focuses `#exercise-step-title`.
- Continue is enabled only when the open step's `done` is true. It then opens the next step, or calls `onBridge('finished')`.
- Escape (dialog `cancel`) acts as "Back to bridge".

**Steps:**
- [ ] Write the failing Playwright test in `tests/stargazer-exercise-1.spec.js`: `the room shows five steps, the Now line and a disabled Continue`. Open the room from the bridge's Continue. Assert that the rail texts contain `Listen open`, `Diagnose locked` and the rest; that `#exercise-now` has text `Next: ask Mara what stopped when rail A tripped`; that Continue is disabled; and that `checkpoint(page, 'Exercise room')` passes.
- [ ] Run and see it fail. Implement. Run and see it pass.

## C3. Listen (Worker B)

**Files:** `js/voidbound/step-listen.mjs`, `js/voidbound/interviews.mjs`, `js/voidbound/interview-frame.mjs`. **Skills:** wcag-aa-compliance, maintainable-code, test-design.

**Changes:**
- `createInterview(index, { scenario, saved } = {})` uses `new Interview(scenario ?? crewScenario(index), saved)`.
- `interview-frame.mjs`:
  - `crewRecordings` skips turns with `unrecorded: true`, and their student question clips, so no 404 audio is requested;
  - the proceed button text becomes `voyage.proceedLabel ?? 'Open Architecture Studio'`;
  - `nextStep`'s first line becomes `voyage.doneText ?? <today's text>`.
- For Dead Air, the game passes `proceedLabel: 'Build the scenario card'` and `doneText: 'Every part of the card has a quote. Build the scenario card.'`.

**View:** "Crew interviews" button. The card is a `<dl>` with Source, Stimulus, Environment, Artifact, Response and Response measure. Each part shows its quote attributed to the crew member, or its smell in a hint style with the `ask` text. The stimulus fieldset appears once `outage` is pinned. Then comes the quality fieldset. Choices are radio buttons in a `<fieldset>` with a legend. Feedback goes to a `role="status"` element after the choice.

**Steps:**
- [ ] Write the failing Playwright test `Listen fills the card from four pins and needs the right stimulus and quality`. Pin `outage`, `deck`→`wiring`, `air-need` and `coast` in the frame by keyboard. Assert that the measure part shows the coast quote. Choose `Rail A fails.` and assert its feedback contains `either rail`. Choose `any-rail` and `availability`. Assert Continue is enabled.
- [ ] Run and see it fail. Implement. Run and see it pass.

## C4. Diagnose (Worker B, after C1 and C2)

**Files:** `js/voidbound/step-diagnose.mjs`. **Skills:** wcag-aa-compliance, maintainable-code, test-design.

**View:**
- the prediction fieldset;
- then "Run the rail A failure", which mounts the instrument on `measure(startingDesign(), { stimulusId: 'rail-a', readiness: 'passive' })`;
- then the prediction feedback, the loop question and the blocker question.

When Diagnose completes, the `fault-isolation` card arrives and its popover opens in place, keeping focus on the trigger.

**Steps:**
- [ ] Write the failing Playwright test `Diagnose runs the broken design before naming the blocker`. Assert the blocker fieldset is hidden before the run. After the run the instrument status reads `…the air stops from tick 19 until rail A returns at tick 30.` Choosing `slow-spare` shows `never starts`. After `shared-rail` the Handbook button shows `1 new`.
- [ ] Run and see it fail. Implement. Run and see it pass.

## C5. Design with the Studio and the coach (Worker A, after A1, A2, C1 and C2)

**Files:** `js/voidbound/exercise-studio.mjs`, `js/voidbound/step-design.mjs`. **Skills:** wcag-aa-compliance, light-dark-mode, maintainable-code, test-design.

**Produces:** `mountExerciseStudio(container, { design, onApplied(model), onReport(model, result, results) }) → { apply(model) → boolean, openView(id), dispose() }`.
- It sets `frame.studioExercise = { dark: true, project: projectOf(design), update, report, connect }`, as `workbench.mjs` does, with the same 12-second slow-load message.
- `update({ model, busy, unapplied })` calls `onApplied(model)` only when `!busy && !unapplied` and the model's JSON differs from the last one passed.
- `report` prepends one line to Results: "Ship's instruments: the design meets the card." or "…does not meet the card yet.", followed by "They add a rail failure at a set tick and a warm spare, which the Studio cannot simulate yet."

**View:**
- The coach panel shows the tasks with a visible state text (Done or Open), the readiness radio group, and the stuck ladder after a failing measurement. The "Why" question appears once the card is met.
- The instrument has two pressed-state buttons, "Cut rail A" and "Cut rail B".
- "Use simple controls" is a toggle, on by default when `matchMedia('(max-width: 760px)')` matches. It replaces the frame with the four option buttons.
- An unrecognised design shows `fixedPart` and "Restore my last recognised design", which calls `apply(lastRecognised)`.
- Every applied change runs `recognise`, then `measureAll`, then saves.

**Steps:**
- [ ] Write the failing Playwright tests:
  - `moving the spare in Studio changes the instrument sentence`: use Properties, as the old mission 1 test does, then check the status text for rail A changes to the 6-tick sentence;
  - `unapplied edits are not measured`: type into a property without saving and assert the status is unchanged;
  - `design step restores the last recognised design`: delete `spare` in Studio, see the fixed-part sentence, restore, and see `as-found` measured again;
  - `simple controls finish Design at 375 px`.
- [ ] Run and see them fail. Implement. Run and see them pass.

## C6. Decide (Worker B, after A3, A4, A5 and C2)

**Files:** `js/voidbound/step-decide.mjs`. **Skills:** wcag-aa-compliance, print-light-mode, maintainable-code, test-design.

**View:**
- A `<table>` with a `<caption>`, `scope`d headers, and an evidence kind shown as text in every cell. Each failing row says "Fails the card". The student's row is marked "Your design" in text.
- The table question.
- The record form, holding:
  - read-only scenario, decision, costs and alternatives, drafted with `draftRecord`;
  - "Revisit this decision if" checkboxes from `revisitChoices`;
  - the sentence textarea, with its label, placeholder, help starters and `maxlength="2000"`;
  - `recordProblems` shown on submit through `setCustomValidity`.

On completion:
- `appendEntries(sheet, sheetEntriesFor(table))` is called and `sheetWritten` is set;
- the `trade-off` card's page mentions the record as its worked example;
- `withReview` is applied to the frame if it is connected, and stored in `design.model`.

**Steps:**
- [ ] Write the failing Playwright test `Decide fills costs from the table and needs a reason`. With passive chosen, the costs read `Air gap after a rail fails: 6 ticks (measured), against None with Active redundancy on two rails`. Submitting with an empty reason shows `Write your reason in your own words.` After completion the Quality sheet lists `Availability`, `Air gap after a rail fails`, `6 ticks`, `measured`, `Dead Air`.
- [ ] Run and see it fail. Implement. Run and see it pass.

## C7. Guard (Worker A, after A1, A2 and C1)

**Files:** `js/voidbound/step-guard.mjs`. **Skills:** wcag-aa-compliance, maintainable-code, test-design.

**View:**
- Kite's text.
- "Compare Kite's patch to your design": reuse `pythonDiff` from `patch.mjs`, inside a `details` element as `review.mjs` does.
- The broken-line fieldset, built from `recordLines(record)`.
- The check buttons, with `aria-pressed`, shown after the broken line is named correctly.
- The instrument replay.
- "Ask Kite to repair", then Kite's correction, after which Guard is done.

Products record every check as `{ checkId, passed }`, so more than one try is visible.

**Steps:**
- [ ] Write the failing Playwright tests:
  - `a weak check passes, replays the missed rail, and the right check fails then repairs`: choose `drill` and see `Passed. This check never cuts rail A`, with the instrument showing the shared-rail sentence; then choose `each-rail`, see `Failed on rail A`, repair, and see Kite's correction containing `back on rail B`;
  - `patch rail names follow the primary`: with the primary moved to RailB in Studio, Kite says `rail B`.
- [ ] Run and see them fail. Implement. Run and see them pass.

## C8. Handbook, quality sheet, library and variation (Worker B, after C2)

**Files:** `js/voidbound/handbook.mjs`, `js/voidbound/quality-sheet-view.mjs`, `css/voidbound-handbook.css`, `games/stargazer/index.html` (`#handbook` and `#quality-sheet` dialogs), `js/voidbound/library.mjs`, `js/voidbound/drills.mjs`. **Skills:** wcag-aa-compliance, light-dark-mode, print-light-mode, keyboard-glossary-tracker (confirm that no shortcut is added), maintainable-code.

**Produces:**
- `mountHandbook({ getVoyage, openLibrary, openDrill }) → { arrive(ids), open(cardId?), termButton(cardId, text) }`.
  - A card page shows: term; "Also called"; definition; "From another ship system" with the example; promotes and costs; "Where you used it" from `cardUsage`; and "Read in the SE Book" as a link opening in a new tab.
  - The Dead Air page lists the arrived cards, with "Try a variation", which calls `openDrill(0)`, and "Ask the ship's library".
  - `termButton` opens a `popover="auto"` card summary. It closes with Escape or a click outside and does not trap focus.
- `mountQualitySheet({ getVoyage }) → { open() }` shows a table with columns Quality, Scenario, Value, Evidence, Exercise and Decision. There is no total row.
- `library.mjs`:
  - the topic index omits `movedLessons`;
  - `open()` calls the new `redirect()` option, given by the game, which opens the handbook while Dead Air is in progress, and returns.
- `drills.mjs`: `outage(board, report, { primaryRail = 'A' })`. The handbook variation passes `'B'`, and the wording follows the rail.

**Steps:**
- [ ] Write the failing Playwright tests:
  - `a card arrives after Diagnose and its popover closes with Escape, returning focus`;
  - `the handbook shows the student's own numbers and links to the SE Book`;
  - `the variation puts the primary on rail B`;
  - `the quality sheet prints in the light palette`: use `paletteOf` from `print-helpers` under `emulateMedia({ media: 'print' })`.
- [ ] Run and see them fail. Implement. Run and see them pass.

---

## C9. Flow, legacy bridge and game wiring (sequential)

**Files:** `js/voidbound/exercise-flow.mjs`, `js/voidbound/legacy-bridge.mjs`, `js/voidbound/game.mjs`, `js/voidbound/console.mjs`, `scripts/tests/stargazer-legacy.test.js`. **Skills:** maintainable-code, test-design, cookie-storage-tracker.

**Produces:**
- `legacyDeployment({ products, quotes, notes, card }) → { plan: { replication: readiness === 'active' ? 'active' : 'replicated', placement: 'isolated' }, design, airDesign: missionDesign(0, plan), verification: string[], trace: string[] }`.
  - `design` is `withReview(products.design.model, …)`, so the log's `review.requirements[0].markdown` and `review.decisions[0]` (`choice`, `alternatives`, `consequences`) exist.
  - `verification` lists the Guard checks with their outcomes.
  - `trace` holds the two instrument sentences.
- `createExerciseFlow({ room, handbook, sheet, interviewCrew, finish }) → { open(), nowLine(), interview, reset(), restore() }`. It loads the voyage, saves after every product change, sends handbook arrivals, and on Guard done appends `checkInsOnFinish` and calls `finish(legacyDeployment(...))`.
- `game.mjs`:
  - `startStage` for index 0 sets `stage = { index: 0, exercise: flow, label: 'Continue', resume: flow.open, interview: flow.interview }`;
  - `airDesign: deployed[0]?.airDesign ?? deployed[0]?.design`;
  - `updateTask` for index 0 writes `flow.nowLine().text` into `#next-step` and sets the button label to "Continue";
  - `interviewCrew` passes `scenario`, `proceedLabel`, `doneText`, and the `openStudio` callback goes to `flow.open()` for index 0;
  - `finish(entry)` pushes `entry` and plays `passages.restored`, as `deploy` does;
  - on load, a finished Dead Air rebuilds `deployed[0]` and the bridge opens at mission 2;
  - `restart` calls `flow.reset()`, and its message becomes "This clears all repairs, decisions, handbook cards, the quality sheet, library progress, drills and recordings from this voyage, including the progress saved in this browser.";
  - `logEntries` appends the quality sheet table, which therefore prints.
- `console.mjs`: `nextTask(stage)` returns `stage.exercise.nowLine().text` when present.

**Steps:**
- [ ] Write the failing Node tests:
  - `Dead Air hands mission 4 an air plan it accepts`: for both readiness values, `evaluateMission(3, missionDesign(3, { scheduling: 'deadline', voice: 'short', charts: 'full' }, entry.plan), undefined, entry.airDesign).passed === true`;
  - `legacy plan from primary on B` gives `placement: 'isolated'`;
  - `the log fields exist`.
- [ ] Write the failing Playwright test `after Dead Air, The Signal opens in its present form`. Complete exercise 1 with a `completeDeadAir(page)` helper (simple controls), then assert the bridge shows `Mission 02` and `Interview crew` opens the Signal interview.
- [ ] Run and see them fail. Implement. Run and see them pass.

## C10. Storage inventory

**Files:** `cookies.html`, `settings.html`. Both have someone else's uncommitted edits, so make the smallest insertion and re-check the mtime immediately before writing. **Skills:** cookie-storage-tracker, wcag-aa-compliance.

**Changes:**
- `cookies.html`: add a "Stargazer" `<h3 id="stargazer">` and a `storage-table` with `data-category="stargazer"`, following the Architecture Studio table, with the row `data-storage="localStorage" data-key="stargazer-voyage"`. Purpose: "Your progress in the Stargazer game: the exercise and step you reached, your scenario cards, predictions, design, measurements, quality impact answers, decision records, Kite's review, handbook cards and the quality sheet. Stored until you restart the voyage or delete it here."
- In the `architecture-studio-draft` row, replace "Voidbound keeps mission designs in the current page" with "Stargazer keeps its designs in `stargazer-voyage`".
- `settings.html`: add one sentence after the Stargazer interview voice description: "Stargazer saves your progress in this browser; Restart voyage in the game menu clears it."

**Steps:**
- [ ] Follow the skill's verification. Run `tests/browser-storage-management.spec.js` and confirm that "Delete everything" removes `stargazer-voyage`, adding the key to its fixture if the skill requires that.

## C11. Replace the old mission 1 tests

**Files:** `tests/voidbound.spec.js`, `tests/stargazer-exercise-1.spec.js`. **Skills:** test-design (including `references/playwright.md`), wcag-aa-compliance.

**Steps:**
- [ ] In `tests/voidbound.spec.js`, rewrite or delete every test that drives mission 1's old flow:
  - `the bridge guide starts an interview…`
  - `a quick repair opens in the full editor…`
  - `returning to quick setup protects…`
  - `quick setup progresses…`
  - `resuming a decision restores…`
  - `Studio edits invalidate…`
  - `the air drill teaches…`, which moves to the handbook variation
  - `the ship library connects…` and `ship library coaching follows…`, retargeted to mission 2's library

  In `completing the survey…`, replace step 1 with `completeDeadAir(page)` and update the project assertions: `decisions[0].id === 'dead-air-decision'`, and the evidence contains `Both instances stopped`. Delete rather than skip tests that describe removed behaviour.
- [ ] Add to the new spec:
  - `reload resumes Design with the moved spare`;
  - `the whole of Dead Air by keyboard`: Tab, Enter and Space only after the interview frame, with `a11yCheckpoint` at each step;
  - `room and handbook in the light and dark site themes`;
  - `the instrument never animates under reduced motion`: `getAnimations().length === 0` on `#exercise-instrument`.
- [ ] Run both specs with `PLAYWRIGHT_SERVE_BUILT_SITE=1 JEKYLL_PORT=4471` against the C12 snapshot until they are green. Report any failures unrelated to this work as pre-existing.

## C12. Browser verification on a scratch build

**Steps:**
- [ ] Build: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec jekyll build -d /private/tmp/stargazer-stage-1/site`.
- [ ] Serve: `bundle exec jekyll serve --skip-initial-build --no-watch -d /private/tmp/stargazer-stage-1/site --host 127.0.0.1 --port 4471`, in the background. Never use ports 4000, 4393, 4394, 4395 or 46420.
- [ ] At `http://127.0.0.1:4471/games/stargazer/`, walk Dead Air by keyboard:
  1. Skip the intro.
  2. Continue opens Listen.
  3. Pin four quotes.
  4. Choose the stimulus and the quality.
  5. Continue.
  6. Predict, run, name the loop part and the blocker.
  7. Read the arrived card.
  8. In Studio, move the spare to RailB and watch the sentence change.
  9. Choose readiness, answer "Why".
  10. Decide: answer and write a reason.
  11. Open the Quality sheet.
  12. Guard: name the line, choose the drill check and watch the replay, choose each rail, repair.
  13. Confirm the bridge shows Mission 02.

  Then reload mid-Design, print the log, and check at 375 px with simple controls.
- [ ] Leave the server running and report the URL and port.

---

## Self-check against stage 1

Every part of stage 1 has a task:
- the loop: B3 and C2;
- content as data: B2;
- the adapter's two behaviours: A2;
- scenario cards: B2 and C3;
- the air instrument: C1;
- the table: A3 and C6;
- the sheet: A4, C6 and C8;
- the record: A5 and C6;
- Guard with Kite's patch: A1 and C7;
- the handbook cards with the moved lessons: B4 and C8;
- the wayfinding (Now line, rail, Continue, resume): B3, C2 and C9;
- missions 2 to 4 kept playable: C9 and C11;
- storage: B1 and C10.

The scheduling behaviour is not needed for exercise 1 and comes in stage 2. Check-ins are stored in `checkIns` and asked in stage 2.

## To record later (on-screen text in this stage)

1. Student question (both voices), id `coast`: "How long do the fans keep the air moving without a command?"
2. Mara, id `coast`: "The fans coast for ten ticks after their last command. Then the air stops moving. That's how long a controller has to reach them after a rail fails."
3. Kite, the Dead Air patch: "I started the spare on rail A, because that computer has more free capacity. I ran yesterday's drill and the spare took over. Which check should I run before we go live?" Use rail B when the primary is on B.
4. Kite, the Dead Air correction: "You caught a shared power rail. I put the spare back on rail B and cut each rail in turn. A command reached the fans within 6 ticks both times." Say "without a gap" for active redundancy.
